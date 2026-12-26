/**
 * Experience is paid here and nowhere else (experience-systems-review, Zach 2026-12-24).
 *
 * Every accomplishment waiting in the log (experienceLogService) is added up and paid once, at
 * session end: the full total to the player character and to each companion who was there, half to
 * one away on a task, a fifth to one who was absent. Rows, experience and the session's own mark are
 * written in one transaction, so the award lands whole or not at all, and paying again pays nothing.
 *
 * Nobody gains a level here. What is written down is that one is owed; it is taken between games.
 */
import db, { dbGet } from '../database.js';
import { getLevelFromXP, getXPForLevel, hasASI } from '../config/levelProgression.js';
import { DIFFICULTIES, benchmark } from '../config/experienceBenchmarks.js';
import { safeParse } from '../utils/safeParse.js';

/** The highest level there is for now (Zach 2026-12-24, EQ6). Experience past it is kept. */
export const LEVEL_CAP = 20;
/** HOUSE RULE (Zach 2026-12-26): up to the next 50 when that is the nearest one, else the exact total. Never below what was earned. */
export const CLEAN_STEP = 50;
export const cleanTotal = (n) => (n > 0 ? Math.max(n, Math.round(n / CLEAN_STEP) * CLEAN_STEP) : 0);

/** The level this much experience is good for, never past the cap. */
export const earnedLevel = (xp) => Math.min(LEVEL_CAP, getLevelFromXP(Math.max(0, Number(xp) || 0)));

/** The level somebody has really taken: their classes' levels together, or the level on their sheet. */
export function takenLevel(row, column = 'class_levels', level = 'level') {
  const list = safeParse(row?.[column], null);
  const sum = Array.isArray(list) ? list.reduce((n, c) => n + (Number(c?.level) || 0), 0) : 0;
  return sum || Number(row?.[level]) || 1;
}
/** The level they may take between games, or null. */
export function levelOwed(taken, xp) {
  const earned = earnedLevel(xp);
  return earned > taken ? earned : null;
}

/** What one recipient gets for these shares: [{ full, value }]. A clean total, and of it the part they were there for. */
export function payFor(shares) {
  const full = shares.reduce((n, s) => n + s.full, 0);
  const own = shares.reduce((n, s) => n + s.full * s.rate, 0);
  return full ? Math.round(cleanTotal(full) * (own / full)) : 0;
}

/**
 * HOUSE RULE (Zach 2026-12-24): a quest finished on a dramatic high counts as Deadly when that alone
 * is the difference between falling just short of a level and reaching it. The row to raise, or null.
 */
export function questToRaise(rows, { taken, xp }) {
  if (taken >= LEVEL_CAP) return null;
  const need = getXPForLevel(taken + 1) - xp;
  const total = rows.reduce((n, r) => n + r.value, 0);
  if (need <= 0 || cleanTotal(total) >= need) return null;
  return rows.find((r) => r.kind === 'quest' && r.difficulty === 'Hard' && cleanTotal(total - r.value + benchmark(r.level, 'Deadly')) >= need) || null;
}

const RATE_SAID = { 1: 'full', 0.5: 'half', 0.2: 'a fifth' };

/**
 * Pay everything this character's log has waiting, for the session that ends (or ended) and for
 * what was done between sessions. Returns the account that is read back to the player. A session
 * already paid returns the account it was paid by.
 */
export async function payExperience(characterId, sessionId) {
  const tx = await db.transaction('write');
  const all = async (sql, args) => (await tx.execute({ sql, args })).rows;
  try {
    const [mark] = await all("SELECT status, detail_json FROM session_end_runs WHERE session_id = ? AND stage = 'xp'", [String(sessionId)]);
    if (mark?.status === 'complete') { await tx.commit(); return { ...(safeParse(mark.detail_json, {}) || {}), again: true }; }
    const [pc] = await all('SELECT id, name, class, level, experience, class_levels, level_up_pending_choices FROM characters WHERE id = ?', [characterId]);
    if (!pc) throw new Error(`Character not found: ${characterId}`);
    const waiting = (await all(`SELECT * FROM session_accomplishments WHERE character_id = ? AND state IN ('earned', 'missed') AND paid_session_id IS NULL
      AND (session_id IS NULL OR session_id = ? OR session_id IN (SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'completed')) ORDER BY id`, [characterId, sessionId, characterId]))
      .map((r) => ({ ...r, id: Number(r.id), value: Number(r.value), level: Number(r.level), companions: safeParse(r.companions_json, []) || [] }));
    // A quiet entry is a floor under a session that earned nothing else (EQ5).
    const more = waiting.some((r) => r.kind !== 'quiet' && r.value > 0);
    const folded = waiting.filter((r) => r.kind === 'quiet' && more);
    const rows = waiting.filter((r) => r.state === 'earned' && !folded.includes(r));
    const missed = waiting.filter((r) => r.state === 'missed');

    const taken = takenLevel(pc);
    // Nobody's experience is below what their level took: a character made above level 1 starts on its floor.
    const before = Math.max(Number(pc.experience) || 0, getXPForLevel(Math.min(LEVEL_CAP, taken)) || 0);
    const raise = questToRaise(rows, { taken, xp: before });
    if (raise) {
      raise.raised = raise.difficulty;
      raise.difficulty = DIFFICULTIES.at(-1);
      raise.value = benchmark(raise.level, raise.difficulty);
      raise.companions = raise.companions.map((c) => { const full = benchmark(c.level, raise.difficulty); return { ...c, full, value: Math.round(full * c.rate) }; });
      raise.why = `${raise.why} It came at the height of things, and is counted for all it was.`;
      await tx.execute({ sql: 'UPDATE session_accomplishments SET difficulty = ?, raised_from = ?, value = ?, companions_json = ?, why = ? WHERE id = ?', args: [raise.difficulty, raise.raised, raise.value, JSON.stringify(raise.companions), raise.why, raise.id] });
    }
    for (const r of [...rows, ...missed]) await tx.execute({ sql: "UPDATE session_accomplishments SET state = CASE state WHEN 'earned' THEN 'paid' ELSE state END, paid_session_id = ? WHERE id = ?", args: [sessionId, r.id] });
    for (const r of folded) await tx.execute({ sql: "UPDATE session_accomplishments SET state = 'folded', paid_session_id = ? WHERE id = ?", args: [sessionId, r.id] });

    const earned = rows.reduce((n, r) => n + r.value, 0);
    const total = cleanTotal(earned);
    const experience = before + total;
    const owed = levelOwed(taken, experience);
    if (total) {
      const choices = owed ? mergePendingChoices(parsePendingChoices(pc.level_up_pending_choices), queueLevelUpChoices(pc, taken, owed)) : null;
      await tx.execute({ sql: `UPDATE characters SET experience = ?${choices ? ', level_up_pending_choices = ?' : ''}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, args: [experience, ...(choices ? [serializePendingChoices(choices)] : []), characterId] });
    }

    const companions = [];
    const paying = rows.filter((r) => r.value > 0);
    for (const id of [...new Set(paying.flatMap((r) => r.companions.map((c) => c.id)))]) {
      const shares = paying.flatMap((r) => r.companions.filter((c) => c.id === id));
      const paid = payFor(shares);
      const [c] = await all('SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [id]);
      if (!c) continue;
      const own = c.progression_type === 'class_based' ? takenLevel(c, 'companion_class_levels', 'companion_level') : null;
      const floor = getXPForLevel(Math.min(LEVEL_CAP, own || shares[0].level)) || 0;
      const now = Math.max(Number(c.companion_experience) || 0, floor) + paid;
      if (paid) await tx.execute({ sql: 'UPDATE companions SET companion_experience = ? WHERE id = ?', args: [now, id] });
      companions.push({ id, name: String(c.name), class: c.companion_class, xp: paid, experience: now, level: own, ...attendance(shares, paying.length), levelOwed: own ? levelOwed(own, now) : null });
    }
    const open = (await all("SELECT title FROM session_accomplishments WHERE character_id = ? AND state = 'open' AND session_id = ? ORDER BY id", [characterId, sessionId])).map((r) => String(r.title));
    const account = {
      entries: rows.map((r) => ({ title: r.title, why: r.why, kind: r.kind, difficulty: r.value ? r.difficulty : null, value: r.value, ...(r.raised ? { raised: true } : {}) })),
      missed: missed.map((r) => ({ title: r.title, why: r.why })), unfinished: open,
      earned, total, experience, level: taken, levelOwed: owed, atCap: taken >= LEVEL_CAP, companions,
    };
    await tx.execute({
      sql: `INSERT INTO session_end_runs (session_id, stage, status, detail_json, completed_at) VALUES (?, 'xp', 'complete', ?, CURRENT_TIMESTAMP)
        ON CONFLICT(session_id, stage) DO UPDATE SET status = excluded.status, detail_json = excluded.detail_json, completed_at = excluded.completed_at`,
      args: [String(sessionId), JSON.stringify(account)],
    });
    await tx.commit();
    return account;
  } catch (e) {
    await tx.rollback().catch(() => {});
    throw e;
  }
}

/** How much of the award a companion takes and why, from what they were there for: { share, why }. */
function attendance(shares, count) {
  const rates = [...new Set(shares.map((s) => s.rate))];
  const whys = [...new Set(shares.map((s) => s.why).filter(Boolean))].join('; ');
  const late = shares.length < count ? `with the party for ${shares.length} of the ${count}` : '';
  if (rates.length > 1) return { share: 'part', why: [late, `${whys} for part of it`].filter(Boolean).join(', ') };
  return { share: late ? 'part' : RATE_SAID[rates[0]], why: [late, whys].filter(Boolean).join(', ') || 'there for all of it' };
}

/** Where a character stands, for the sheet: { taken, earned, owed }. */
export async function levelStanding(characterId) {
  const row = await dbGet('SELECT level, class_levels, experience FROM characters WHERE id = ?', [characterId]);
  if (!row) return null;
  const taken = takenLevel(row);
  return { taken, earned: earnedLevel(row.experience), owed: levelOwed(taken, row.experience) };
}

// ---------------------------------------------------------------------------
// Waiting level-up choices (characters.level_up_pending_choices, JSON array of
// { level, type, prompt }). A choice is identified by its level + type.
// ---------------------------------------------------------------------------
const choiceKey = (c) => `${c?.level}:${c?.type}`;

/** Parse the stored column; anything unreadable is treated as no list. */
export function parsePendingChoices(text) {
  if (!text) return [];
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list.filter(c => c && typeof c === 'object') : [];
  } catch {
    return [];
  }
}

/** The stored form: JSON, or null for an empty list. */
export function serializePendingChoices(list) {
  return Array.isArray(list) && list.length ? JSON.stringify(list) : null;
}

/** Waiting choices first, untouched and in their order; then each added
 *  choice in its order, skipping any already waiting (or already added). */
export function mergePendingChoices(waiting, added) {
  const out = [...(waiting || [])];
  const seen = new Set(out.map(choiceKey));
  for (const c of added || []) {
    const k = choiceKey(c);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

/** Remove the one choice that was made (first match on level + type); every
 *  other waiting choice stays, in order. */
export function removePendingChoice(waiting, { level, type }) {
  const list = [...(waiting || [])];
  const i = list.findIndex(c => c.level === level && c.type === type);
  if (i >= 0) list.splice(i, 1);
  return list;
}

// The choices each new level brings, by the level-up screen's own rules
// (PM decision, 2026-11-26): an ability-score choice is queued only where
// hasASI(class, class level) — the same check POST /api/character/level-up
// makes — grants one, so a Fighter queues 6 and 14 and a Rogue 10. The class
// and class level are worked out the way that route works them out: the
// character's class_levels, or, when there are none, one entry of the
// character's class at its current level; a new level goes to the route's
// default class (the character's class) unless the player picks another at
// level-up, which the level-up route then reconciles.
export function queueLevelUpChoices(char, oldLevel, newLevel) {
  const cls = String(char?.class || '');
  let classLevels;
  try { classLevels = char?.class_levels ? JSON.parse(char.class_levels) : null; } catch { classLevels = null; }
  if (!Array.isArray(classLevels) || classLevels.length === 0) classLevels = [{ class: cls, level: oldLevel }];
  const appliedTotal = classLevels.reduce((sum, c) => sum + (Number(c?.level) || 0), 0);
  const own = classLevels.find(c => String(c?.class || '').toLowerCase() === cls.toLowerCase());
  const ownApplied = Number(own?.level) || 0;
  const choices = [];
  for (let l = oldLevel + 1; l <= newLevel; l++) {
    const classLevel = ownApplied + (l - appliedTotal);
    if (cls && hasASI(cls, classLevel)) choices.push({ level: l, type: 'asi_or_feat', prompt: 'Choose: Ability Score Improvement or a feat.' });
    choices.push({ level: l, type: 'level_up_review', prompt: `Review level ${l} features with the DM.` });
  }
  return choices;
}
