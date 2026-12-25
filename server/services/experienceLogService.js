/**
 * The session experience log (experience-systems-review, Zach 2026-12-24).
 *
 * One row for each thing the party accomplished, written when it happens, with how hard it was and
 * what it is worth. Nothing here pays: xpService pays every waiting row once, at session end.
 *
 * What the engine sees for itself it writes itself: a fight's end, a retreat, a quest settled, a
 * secret come out, a trap made safe. The rest the DM proposes with [ACCOMPLISHED: ...], and the
 * record decides whether it stands and how high it may be called.
 *
 * HOUSE RULES, all Zach 2026-12-24: benchmark values for deeds of every kind (EQ1), an unfinished
 * fight pays nothing until it is finished (EQ2), the quiet session's one small entry (EQ5), the full
 * value to everybody (EQ8). The numbers are config/experienceBenchmarks.js.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { DIFFICULTIES, benchmark, fightDifficulty } from '../config/experienceBenchmarks.js';
import { registerHandler } from './markerPipeline.js';
import { lookupBestiaryFull } from './bestiaryLookupService.js';
import { BESTIARY_ENTRIES } from '../data/bestiaryData.js';
import { placeById } from './campaignChapterService.js';
import { placeNow } from './meetingService.js';

/** What of the award each companion takes, by where they were when it happened (Zach 2026-10-18). */
export const RATES = { active: 1, away: 0.5, absent: 0.2 };

const base = (n) => String(n || '').replace(/\s+\d+$/, '').trim();
const key = (n) => base(n).toLowerCase().replace(/^(?:the|an?)\s+/, '');
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const listed = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const clean = (s, max) => String(s || '').replace(/[\[\]<>⚙]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

/** The session being played, or null between sessions. */
export async function openSession(characterId) {
  return (await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [characterId]))?.id ?? null;
}

/** The level a new companion joins at: one behind the party, and never below 1 (EQ3). */
export const joiningLevel = (partyLevel) => Math.max(1, (Number(partyLevel) || 1) - 1);

/** Everybody the award could reach, as they stand now: { pc, companions: [{ id, name, level, rate, status, why }] }. */
export async function roster(characterId) {
  const pc = await dbGet('SELECT id, name, level, campaign_id FROM characters WHERE id = ?', [characterId]);
  if (!pc) return null;
  const rows = await dbAll(`SELECT c.id, c.companion_level, c.progression_type, c.status, c.absent_why, n.name, es.activity
    FROM companions c JOIN npcs n ON n.id = c.npc_id LEFT JOIN entity_schedule es ON es.id = c.away_activity_id
    WHERE c.recruited_by_character_id = ? AND c.status IN ('active', 'away', 'absent') ORDER BY c.id`, [characterId]);
  return {
    pc,
    companions: rows.map((c) => ({
      id: c.id, name: c.name, status: c.status, rate: RATES[c.status],
      // Somebody who follows without a class of their own has no level on record: the one they would join at.
      level: c.progression_type === 'class_based' && c.companion_level ? c.companion_level : joiningLevel(pc.level),
      why: c.status === 'away' ? `away on a task${c.activity ? ` (${String(c.activity).replace(/_/g, ' ')})` : ''}` : c.status === 'absent' ? c.absent_why || 'not with the party' : null,
    })),
  };
}

/** What a deed of this difficulty is worth to each of them. */
export const sharesOf = (companions, difficulty) => companions.map((c) => {
  const full = benchmark(c.level, difficulty);
  return { ...c, full, value: Math.round(full * c.rate) };
});

/** Write one row, once for its key. Returns the row's id, or null when it is in the log already. */
async function write({ characterId, sessionId = null, openedIn = null, source, kind, title, why, difficulty = null, detail = {}, state = 'earned', place }) {
  const who = await roster(characterId);
  if (!who) return null;
  const r = await dbRun(`INSERT OR IGNORE INTO session_accomplishments
    (character_id, campaign_id, session_id, opened_session_id, source_key, kind, title, why, difficulty, level, value, companions_json, detail_json, place, state)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [characterId, who.pc.campaign_id ?? null, sessionId, openedIn, source, kind, title, why, difficulty, who.pc.level || 1,
    state === 'earned' ? benchmark(who.pc.level, difficulty) : 0, JSON.stringify(state === 'earned' ? sharesOf(who.companions, difficulty) : []),
    JSON.stringify(detail), place === undefined ? await placeNow(characterId) : place, state]);
  return Number(r.changes) ? Number(r.lastInsertRowid) : null;
}

/** This character's rows, details read. */
export async function entries(characterId, where = '1 = 1', args = []) {
  return (await dbAll(`SELECT * FROM session_accomplishments WHERE character_id = ? AND ${where} ORDER BY id`, [characterId, ...args]))
    .map((r) => ({ ...r, detail: safeParse(r.detail_json, {}) || {}, companions: safeParse(r.companions_json, []) || [] }));
}

// ── Fights ─────────────────────────────────────────────────────────────────

/** Ways a fight ends that finish it, and ways the party only lived through it (EQ2). */
const FINISHED = { won: 'Beat', settled: 'Came to terms with', enemy_surrendered: 'Took the surrender of', enemy_fled: 'Drove off' };
const LIVED = {
  escaped: ['Got away from', 'You were beaten back and got everybody out.'], hidden: ['Slipped away from', 'You broke off and went to ground before they could finish it.'],
  driven_off: ['Lived through', 'They drove you off, and you lived to know it.'], spared: ['Lived through', 'They had you, and let you go.'],
  robbed: ['Lived through', 'They took what they wanted and left you alive.'], captured: ['Taken alive by', 'You were taken, and you are still breathing.'],
  surrendered_captured: ['Taken alive by', 'You laid down your weapons and lived.'], surrendered_robbed: ['Lived through', 'You laid down your weapons, and it cost you your belongings and not your life.'],
  surrendered_driven_off: ['Lived through', 'You laid down your weapons and were sent off alive.'], surrendered_spared: ['Lived through', 'You laid down your weapons and were let go.'],
  saved: ['Lived through', 'Somebody got you out alive when it was all but over.'],
};

let shelf = null;
/** A creature nobody wrote a book entry for counts as the entry most like it in what it can take and dish out. */
function nearest(e) {
  shelf ??= Object.values(BESTIARY_ENTRIES).filter((b) => b.xp > 0 && b.hp > 0)
    .map((b) => ({ xp: b.xp, hp: b.hp, ac: b.ac, hit: Math.max(0, ...(b.actions || []).map((a) => Number(a.attackBonus) || 0)) }));
  const far = (b) => Math.abs(Math.log((Number(e.max_hp) || 1) / b.hp)) * 4 + Math.abs((Number(e.armor_class) || 12) - b.ac) * 0.4 + Math.abs((Number(e.attack_bonus) || 0) - b.hit) * 0.6;
  return shelf.reduce((best, b) => (far(b) < far(best) ? b : best)).xp;
}
const xpOf = async (e) => {
  const block = safeParse(e.stats_json, null);
  const known = Number(block?.xp) || Number((await lookupBestiaryFull(base(e.name)).catch(() => null))?.xp);
  return known > 0 ? { xp: known } : { xp: nearest(e), likened: true };
};

/** "3 Giant Rats and Captain Vosk". */
export function foesText(foes) {
  const n = new Map();
  for (const f of foes) n.set(base(f.name), (n.get(base(f.name)) || 0) + 1);
  return listed([...n].map(([name, c]) => (c === 1 ? name : `${c} ${/s$/i.test(name) ? name : /[^aeiou]y$/i.test(name) ? `${name.slice(0, -1)}ies` : /(?:ch|sh|x)$/i.test(name) ? `${name}es` : /olf$/i.test(name) ? `${name.slice(0, -1)}ves` : `${name}s`}`)));
}
const STANDING = { Easy: 'an easy', Medium: 'an even', Hard: 'a hard', Deadly: 'a deadly' };
const at = (place) => (place ? `, ${place}` : '');

/** A foe pays once. One who ran and came back another day is a new fight. */
function paidAlready(foe, sessionId, rows) {
  return rows.some((r) => ['earned', 'paid'].includes(r.state) && r.detail.foes?.some((f) => f.record && f.record === foe.record && !(f.out === 'fled' && r.session_id !== sessionId)));
}
/** How many of a kind were got past without a fight in this place: they are not paid for again when somebody fights them after all. */
function gotPast(rows, place) {
  const n = {};
  for (const r of rows) if (r.kind === 'bypass' && ['earned', 'paid'].includes(r.state) && r.place === place) for (const f of r.detail.foes || []) if (!f.record) n[key(f.name)] = (n[key(f.name)] || 0) + 1;
  return n;
}

/**
 * A fight has ended (defeatOutcomeService.finishFight, once for each fight). Won, talked down,
 * surrendered to or run from: it pays what it was. Anything else leaves it open, with an entry for
 * having lived through it; meeting any of the same people again and finishing it pays for the whole.
 */
export async function logFight(sessionId, encounterSeq, characterId, ending) {
  const who = await roster(characterId);
  if (!who) return null;
  const rows = await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? ORDER BY id', [sessionId, encounterSeq]);
  const log = await entries(characterId);
  const place = await placeNow(characterId);
  const past = gotPast(log, place);
  const foes = [];
  for (const e of rows) {
    const out = e.status === 'dead' || Number(e.current_hp) <= 0 ? 'dead' : e.status === 'active' ? 'standing' : e.status;
    const foe = { name: e.name, record: e.record_id ? Number(e.record_id) : null, out, ...(await xpOf(e)) };
    if (paidAlready(foe, sessionId, log)) continue;
    if (past[key(e.name)] > 0) { past[key(e.name)] -= 1; continue; }
    foes.push(foe);
  }
  if (!foes.length) return null;
  const unfinished = log.filter((r) => r.state === 'open' && r.detail.foes.some((f) => f.record && foes.some((x) => x.record === f.record)));
  const source = `fight:${sessionId}:${encounterSeq}`;
  const placeName = (await placeById((await dbGet('SELECT place_id FROM fight_records WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]))?.place_id))?.name || null;
  if (!FINISHED[ending]) {
    const hard = fightDifficulty(foes.map((f) => f.xp), [who.pc.level, ...who.companions.filter((c) => c.status === 'active').map((c) => c.level)]);
    let row = unfinished[0];
    if (row) await dbRun('UPDATE session_accomplishments SET detail_json = ? WHERE id = ?', [JSON.stringify({ ...row.detail, foes: together(row.detail.foes, foes) }), row.id]);
    else row = { id: await write({ characterId, sessionId, openedIn: sessionId, source, kind: 'fight', title: `The fight with ${foesText(foes)}${at(placeName)}`, why: 'It was not finished.', detail: { foes, placeName }, state: 'open', place }) };
    if (row.id && LIVED[ending] && hard) {
      const [did, why] = LIVED[ending];
      await write({ characterId, sessionId, source: `lived:${row.id}`, kind: 'survival', title: `${did} ${foesText(foes)}${at(placeName)}`, why,
        difficulty: ['Hard', 'Deadly'].includes(hard) ? 'Medium' : 'Easy', detail: { ending }, place });
    }
    return row.id;
  }
  // Those who had fallen, yielded or run the first time, and everybody met this time.
  const all = together(unfinished.flatMap((r) => r.detail.foes.filter((f) => f.out !== 'standing')), foes);
  return finish({ characterId, sessionId, who, foes: all, unfinished, source, ending, placeName, place });
}
const together = (before, now) => [...before.filter((f) => !f.record || !now.some((x) => x.record === f.record)), ...now];

async function finish({ characterId, sessionId, who, foes, unfinished, source, ending, placeName, place, why = null, evidence = null }) {
  const difficulty = fightDifficulty(foes.map((f) => f.xp), [who.pc.level, ...who.companions.filter((c) => c.status === 'active').map((c) => c.level)]);
  // The last one running does not make it a rout: most of them down is a fight won.
  const did = ending === 'enemy_fled' && foes.filter((f) => f.out === 'dead').length * 2 >= foes.length ? FINISHED.won : FINISHED[ending];
  const title = `${did} ${foesText(foes)}${at(placeName)}`;
  const reason = why || (difficulty ? `${unfinished.length ? 'You went back and finished it. ' : ''}For the party as it stands it was ${STANDING[difficulty]} fight${difficulty === 'Deadly' ? ', and it could have killed you' : ''}.` : 'It was no real trial for the party as it stands, and taught nobody anything.');
  const detail = { foes, placeName, ending, ...(evidence ? { evidence } : {}) };
  const [first, ...rest] = unfinished;
  for (const r of rest) await dbRun('DELETE FROM session_accomplishments WHERE id = ?', [r.id]);
  if (!first) return write({ characterId, sessionId, source, kind: ending === 'settled' && evidence ? 'bypass' : 'fight', title, why: reason, difficulty, detail, place });
  await dbRun(`UPDATE session_accomplishments SET state = 'earned', session_id = ?, title = ?, why = ?, difficulty = ?, level = ?, value = ?, companions_json = ?, detail_json = ? WHERE id = ?`,
    [sessionId, title, reason, difficulty, who.pc.level, benchmark(who.pc.level, difficulty), JSON.stringify(sharesOf(who.companions, difficulty)), JSON.stringify({ ...detail, before: first.detail, was: first.title }), first.id]);
  return first.id;
}

// ── What else the engine sees for itself ───────────────────────────────────

/** A quest settled for good or lost for good. `finale`: the chapter was waiting on it. */
export async function logQuest({ characterId, id, source = `quest:${id}`, title, won, finale = false }) {
  const sessionId = await openSession(characterId);
  if (!won) return write({ characterId, sessionId, source, kind: 'quest', title, why: 'It was not brought to its end, so there is nothing for the finishing of it.', state: 'missed' });
  return write({ characterId, sessionId, source, kind: 'quest', title: `Finished: ${title}`, difficulty: finale ? 'Deadly' : 'Hard',
    why: finale ? 'You saw it through, and this part of the story turned on it.' : 'You took it on and saw it through to the end.' });
}
/** Something kept hidden has come out. The player was told what in the same breath. */
export async function logSecret({ characterId, id, about, holder, tier, how }) {
  const got = { told: `You got ${holder} to say it.`, confessed: `${holder} trusted you with it.`, deathbed: `${holder} told you at the last.`, evidence: 'You found the proof of it yourself.' }[how] || 'It has come out.';
  return write({ characterId, sessionId: await openSession(characterId), source: `secret:${id}`, kind: 'discovery', title: `Learned the truth about ${String(about || holder).replace(/[.?!]+$/, '')}`, why: got, difficulty: tier === 'significant' ? 'Medium' : 'Easy' });
}
/** A trap made safe. Lethal is one whose worst would take half the player character's hit points or more. */
export async function logTrap({ characterId, sessionId = null, sourceId, name, dice }) {
  const pc = await dbGet('SELECT max_hp FROM characters WHERE id = ?', [characterId]);
  const [n, s] = String(dice || '').split('d').map(Number);
  const lethal = n * s >= (Number(pc?.max_hp) || 1) / 2;
  return write({ characterId, sessionId, source: `trap:${sourceId}`, kind: 'trap', title: `Made the trap on ${name} safe`, why: lethal ? 'It could have done somebody great harm.' : 'It was found and undone before it hurt anybody.', difficulty: lethal ? 'Medium' : 'Easy' });
}
/** An adventure told between sessions. It waits for the next session's end like everything else. */
export async function logAdventure({ characterId, id, title, risk }) {
  return write({ characterId, source: `adventure:${id}`, kind: 'adventure', title, why: 'You did this between one session and the next, and came back.', difficulty: { low: 'Easy', high: 'Hard' }[risk] || 'Medium', place: null });
}

// ── What the DM proposes ───────────────────────────────────────────────────

/** How high each kind may be called (EQ1, EQ5). The first is what it is when the DM does not say. */
const BANDS = { social: ['Medium', 'Hard'], exploration: ['Easy', 'Medium'], discovery: ['Easy', 'Medium'], survival: ['Easy', 'Medium'], quiet: ['Easy', 'Medium'] };
const clamp = (kind, difficulty) => {
  const [lo, hi] = BANDS[kind].map((d) => DIFFICULTIES.indexOf(d));
  const i = DIFFICULTIES.indexOf(difficulty);
  return DIFFICULTIES[i < 0 ? lo : Math.max(lo, Math.min(hi, i))];
};

const COMMON = new Set('the and for with from that this they their them have has had was were you your into out over off get got gets getting make made find found hidden party player about after before where when who whom somebody someone something'.split(' '));
const meaning = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !COMMON.has(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, '').slice(0, 6)));
/** Two tellings of one thing: at least two words that matter in common, and half of the shorter telling. */
export function sameDeed(a, b) {
  const x = meaning(a); const y = meaning(b);
  const both = [...x].filter((w) => y.has(w)).length;
  return both >= 2 && both / Math.min(x.size, y.size) >= 0.5;
}

/** Checks the party has passed this session that no entry rests on yet, newest first. */
async function passedChecks(sessionId, characterId, log) {
  if (!sessionId) return [];
  const used = new Set(log.map((r) => r.detail.evidence?.roll).filter(Boolean));
  return (await dbAll(`SELECT id, check_kind, check_name, actor_name FROM roll_log WHERE session_id = ? AND character_id = ? AND outcome LIKE '%success'
    AND check_kind NOT IN ('initiative', 'death_save', 'attack') AND check_name NOT LIKE '%death sav%' ORDER BY id DESC`, [sessionId, characterId])).filter((r) => !used.has(r.id));
}
const PEOPLE = /persua|decep|intimid|insight|perform|charisma/i;
const names = (who) => String(who || '').toLowerCase().split(/\||,| and /).map((s) => key(s.trim())).filter(Boolean);
const overlap = (a, b) => a.some((x) => b.some((y) => ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `)));
/** Somebody was brought round this session, on record. */
async function broughtRound(sessionId, characterId, who) {
  const rows = await dbAll("SELECT who FROM reaction_rolls WHERE session_id = ? AND character_id = ? AND why IN ('persuaded', 'helped')", [sessionId, characterId]);
  return rows.some((r) => !who.length || overlap(names(r.who), who));
}
const paidOff = async (sessionId, characterId, who) => (await dbAll("SELECT provider, label FROM service_records WHERE session_id = ? AND character_id = ? AND status IN ('paid', 'owed')", [sessionId, characterId]))
  .some((r) => overlap(names(r.provider), who) || /brib|toll|passage/i.test(r.label || ''));

/** "3 Bandits, Bandit Captain" as creatures the book knows; null for a name it does not. */
async function foesFrom(text) {
  const out = [];
  for (const part of String(text || '').split(/,|;| and /).map((s) => s.trim()).filter(Boolean)) {
    const [, n, name] = part.match(/^(?:(\d{1,2})\s*x?\s+)?(.+?)$/i);
    const singular = [name, name.replace(/ies$/i, 'y'), name.replace(/ves$/i, 'f'), name.replace(/es$/i, ''), name.replace(/s$/i, '')];
    let entry = null;
    for (const s of singular) { entry = await lookupBestiaryFull(s).catch(() => null); if (entry) break; }
    if (!entry?.xp) return { unknown: name };
    for (let i = 0; i < Math.max(1, Math.min(20, Number(n) || 1)); i++) out.push({ name: entry.name, record: null, xp: Number(entry.xp), out: 'bypassed' });
  }
  return { foes: out };
}

const one = new WeakSet();
const no = (reason) => ({ type: 'accomplished', success: false, reason, note: `Not written in the session's record: ${reason}. The story stands as told; say nothing of it to the player.` });

/** [ACCOMPLISHED: What= Kind= Difficulty= Why= Who= Foes=]: the DM's proposal, judged against the record. */
export async function propose(parsed, context) {
  const { characterId } = context || {};
  const sessionId = context?.sessionId ? Number(context.sessionId) : null;
  if (!characterId || !sessionId) return null;
  const title = clean(parsed.What, 120);
  const kindSaid = String(parsed.Kind || '').toLowerCase();
  if (meaning(title).size < 2) return no('say in a few plain words what they did');
  if (/\b(?:XP|experience points?|DC ?\d+|hit points?|initiative|marker|engine)\b/i.test(`${title} ${parsed.Why || ''}`)) return no('the player will read this: write it as something that happened');
  if (one.has(context)) return no('one thing at a time: only the first of this reply was written');
  one.add(context);
  if (await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ?', [sessionId])) return no('the fight is still going on, and the engine writes down how it ends');
  const log = await entries(characterId);
  const place = await placeNow(characterId);
  const who = await roster(characterId);
  const mine = log.filter((r) => r.session_id === sessionId);
  const same = log.find((r) => r.state !== 'folded' && r.state !== 'open' && sameDeed(`${r.title} ${r.kind === 'quiet' ? r.why : ''}`, title));
  if (same) return no(`it is there already ("${same.title}")`);
  // A save is proof of having lived through something, and of nothing else.
  const checks = (await passedChecks(sessionId, characterId, log)).filter((c) => c.check_kind !== 'save' || kindSaid === 'survival');
  const people = names(parsed.Who);

  if (kindSaid === 'bypass') {
    const got = await foesFrom(parsed.Foes);
    if (got.unknown) return no(`nobody in the bestiary is called ${got.unknown}; name in Foes= who was got past, as the bestiary has them`);
    if (!got.foes.length) return no('name in Foes= who was got past, and how many');
    const kinds = got.foes.map((f) => key(f.name));
    const count = (r, k) => (r.detail.foes || []).filter((f) => key(f.name) === k).length;
    if (mine.some((r) => ['earned', 'paid'].includes(r.state) && r.place === place && [...new Set(kinds)].every((k) => count(r, k) >= kinds.filter((x) => x === k).length))) return no('they have been dealt with once already this session, and that is written down');
    const unfinished = log.filter((r) => r.state === 'open' && r.place === place && r.detail.foes.some((f) => f.out === 'standing' && kinds.includes(key(f.name))));
    const evidence = checks[0] ? { roll: checks[0].id, check: checks[0].check_name } : await broughtRound(sessionId, characterId, [...people, ...kinds]) ? { feeling: true } : await paidOff(sessionId, characterId, [...people, ...kinds]) ? { coin: true } : null;
    if (!evidence) return no('nothing on record says how they got past: no check passed, nobody won over, no coin paid. Next time ask for the roll when it happens');
    // Of an unfinished fight's foes, those left standing are the ones got past now.
    const left = unfinished.flatMap((r) => r.detail.foes.map((f) => (f.out === 'standing' ? { ...f, out: 'bypassed' } : f)));
    const foes = left.length ? left : got.foes;
    const difficulty = fightDifficulty(foes.map((f) => f.xp), [who.pc.level, ...who.companions.filter((c) => c.status === 'active').map((c) => c.level)]);
    if (!difficulty) return no('they were no trial for the party as it stands');
    const why = clean(parsed.Why, 200) || `You got past ${foesText(foes)} without a fight, and that is worth what beating them would have been.`;
    const id = unfinished.length
      ? await finish({ characterId, sessionId, who, foes, unfinished, ending: 'settled', placeName: unfinished[0].detail.placeName, place, why, evidence }).then(async (x) => { await dbRun('UPDATE session_accomplishments SET title = ? WHERE id = ?', [title, x]); return x; })
      : await write({ characterId, sessionId, source: `bypass:${sessionId}:${log.length}`, kind: 'bypass', title, why, difficulty, detail: { foes, evidence }, place });
    return written(id, title);
  }

  let kind = BANDS[kindSaid] ? kindSaid : 'quiet';
  let asked = parsed.Difficulty;
  let evidence = null;
  if (kind === 'social') {
    if (people.length && mine.some((r) => r.kind === 'social' && overlap(r.detail.who || [], people))) return no('what was won from them this session is written down already');
    const talk = checks.find((c) => PEOPLE.test(c.check_name));
    if (talk) evidence = { roll: talk.id, check: talk.check_name };
    else if (await broughtRound(sessionId, characterId, people)) evidence = { feeling: true };
    // Good company with nothing at stake is what a quiet session is made of (EQ5).
    else { kind = 'quiet'; asked = 'Easy'; }
  }
  if (kind === 'quiet') {
    if (!clean(parsed.Why, 200)) return no('say in Why= what it changed: an ally made, a plan laid, something learned');
    if (mine.some((r) => r.kind === 'quiet')) return no('a quiet session has the one entry, and it is written');
    if (!checks.length || (await lastWasQuiet(characterId, sessionId))) asked = 'Easy';
  } else if (kind !== 'social') {
    if (mine.some((r) => r.kind === 'survival' && kind === 'survival' && r.place === place)) return no('living through this is written down already');
    if (checks[0]) evidence = { roll: checks[0].id, check: checks[0].check_name };
    else {
      if (mine.some((r) => ['exploration', 'discovery', 'survival'].includes(r.kind) && r.place === place && !r.detail.evidence)) return no('without a check passed, a place gives one such entry, and it has given it');
      asked = 'Easy';
    }
  }
  const id = await write({ characterId, sessionId, source: `told:${sessionId}:${log.length}`, kind, title, why: clean(parsed.Why, 200) || 'It took some doing, and it is behind you now.', difficulty: clamp(kind, asked), detail: { who: people, ...(evidence ? { evidence } : {}) }, place });
  return written(id, title);
}
const written = (id, title) => (id ? { type: 'accomplished', success: true, id, note: `Written in the session's record: "${title}". It is told at the session's end and not before: say nothing of it.` } : no('it is there already'));
registerHandler('ACCOMPLISHED', propose);

// ── The quiet session ──────────────────────────────────────────────────────

/** Was the last session before this one paid for nothing but good company? Then this one's is Easy at most. */
async function lastWasQuiet(characterId, sessionId) {
  const last = await dbGet('SELECT MAX(paid_session_id) AS id FROM session_accomplishments WHERE character_id = ? AND paid_session_id IS NOT NULL AND paid_session_id <> ?', [characterId, sessionId]);
  if (!last?.id) return false;
  const rows = await dbAll("SELECT kind FROM session_accomplishments WHERE paid_session_id = ? AND character_id = ? AND state = 'paid' AND value > 0", [last.id, characterId]);
  return rows.length > 0 && rows.every((r) => r.kind === 'quiet');
}
/** Turns a player takes before a session with nothing on record to name still counts as played. A default awaiting Zach. */
const PLAYED = 3;
/**
 * Before a session with nothing earned is paid: one Easy entry for what the record says moved, by
 * name (EQ5). A session really played with nothing on record to name still has its entry, for the
 * company kept or the place, but not twice running: that is the guard against farming it.
 */
export async function quietFloor(characterId, sessionId) {
  const log = await entries(characterId, "state = 'earned' AND (session_id = ? OR session_id IS NULL)", [sessionId]);
  if (log.some((r) => r.value > 0)) return null;
  const s = await dbGet('SELECT start_time, messages FROM dm_sessions WHERE id = ?', [sessionId]);
  if (!s) return null;
  const pc = await dbGet('SELECT name, campaign_id FROM characters WHERE id = ?', [characterId]);
  const promise = await dbGet("SELECT npc_name, promise FROM spoken_promises WHERE character_id = ? AND created_at >= ? AND state <> 'denied' ORDER BY id DESC LIMIT 1", [characterId, s.start_time]);
  const job = pc?.campaign_id ? await dbGet("SELECT subject_name FROM campaign_events WHERE campaign_id = ? AND type = 'quest_accepted' AND created_at >= ? ORDER BY id DESC LIMIT 1", [pc.campaign_id, s.start_time]) : null;
  const won = await dbGet("SELECT who FROM reaction_rolls WHERE session_id = ? AND character_id = ? AND why IN ('persuaded', 'helped') ORDER BY id DESC LIMIT 1", [sessionId, characterId]);
  const check = (await passedChecks(sessionId, characterId, [])).find((c) => c.check_kind !== 'save');
  const met = await dbGet('SELECT who FROM reaction_rolls WHERE session_id = ? AND character_id = ? ORDER BY id DESC LIMIT 1', [sessionId, characterId]);
  const brave = await dbGet('SELECT earned_by, reason FROM inspiration_awards WHERE session_id = ? AND character_id = ? ORDER BY id DESC LIMIT 1', [sessionId, characterId]);
  const why = brave ? `What stays with people is how ${brave.earned_by === pc?.name ? 'you' : brave.earned_by} ${brave.reason.replace(/[.]+$/, '')}.`
    : promise ? `An understanding was reached with ${promise.npc_name}, and the next step rests on it.`
    : job?.subject_name ? `You took on ${job.subject_name}, and know where you are going next.`
      : won ? `${cap(listed(String(won.who).split('|')))} came round to you.`
        : met ? `You met ${listed(String(met.who).split('|'))}, and they know you now.`
          : check ? `You put your ${String(check.check_name).toLowerCase()} to good use, and know more than you did.` : await timeSpent(characterId, sessionId, s);
  if (!why) return null;
  return write({ characterId, sessionId, source: `quiet:${sessionId}`, kind: 'quiet', title: 'A quiet stretch, well spent', why, difficulty: 'Easy', detail: { byEngine: true } });
}

/** Whose company the session was spent in, or where, when it was really played and the one before was not the same. */
async function timeSpent(characterId, sessionId, session) {
  const turns = (safeParse(session.messages, []) || []).filter((m, i) => m.role === 'user' && i > 1).length;
  if (turns < PLAYED || await lastWasQuiet(characterId, sessionId)) return null;
  const company = (await roster(characterId))?.companions.filter((c) => c.status === 'active').map((c) => c.name) || [];
  if (company.length) return `You gave the time to ${listed(company)}, and the company is the better for it.`;
  const here = (await dbGet('SELECT current_location AS at FROM characters WHERE id = ?', [characterId]))?.at;
  return here ? `You gave the time to ${here}, and know the place better for it.` : null;
}

// ── Who is with the party ──────────────────────────────────────────────────

/** [COMPANION_PRESENCE: Name= State="absent|back" Why=]: somebody stays behind, or is with them again. */
registerHandler('COMPANION_PRESENCE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const said = key(parsed.Name);
  const rows = await dbAll("SELECT c.id, c.status, n.name, n.nickname FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status IN ('active', 'away', 'absent')", [context.characterId]);
  const c = rows.find((r) => [r.name, r.nickname].filter(Boolean).some((n) => overlap([key(n)], [said])));
  const refuse = (reason) => ({ type: 'companion_presence', success: false, reason, note: `COMPANION_PRESENCE was not applied: ${reason}.` });
  if (!c) return refuse(`nobody in the party is called ${parsed.Name}`);
  if (context.sessionId && await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ?', [context.sessionId])) return refuse('there is a fight going on, and they are in it or they are not');
  if (c.status === 'away') return refuse(`${c.name} is away on a task, and comes back from it`);
  const absent = String(parsed.State).toLowerCase() === 'absent';
  if (absent === (c.status === 'absent')) return refuse(`${c.name} ${absent ? 'is not with the party already' : 'is with the party'}`);
  const why = absent ? clean(parsed.Why, 120).replace(/[.]+$/, '') || 'stayed behind' : null;
  await dbRun('UPDATE companions SET status = ?, absent_why = ? WHERE id = ?', [absent ? 'absent' : 'active', why, c.id]);
  return { type: 'companion_presence', success: true, name: c.name, note: absent ? `${c.name} is not with the party now (${why}): they do not act, speak or fight here until they are back.` : `${c.name} is with the party again.` };
});

/** For the DM, every turn: who is not here, and what is written down already so it is not written twice. */
export async function experienceLines(characterId, sessionId) {
  const who = await roster(characterId);
  const out = (who?.companions || []).filter((c) => c.status === 'absent').map((c) => `NOT WITH THE PARTY: ${c.name} (${c.why}).`);
  if (!sessionId) return out;
  const told = (await entries(characterId, "session_id = ? AND state IN ('earned', 'open') AND kind <> 'quest'", [sessionId])).slice(-8);
  if (told.length) out.push(`WRITTEN DOWN THIS SESSION, yours only, so that nothing is written twice (never read it out): ${told.map((r) => (r.state === 'open' ? `${r.title} (not finished)` : r.title)).join('; ')}.`);
  return out;
}

/** An aborted session never happened: what it earned goes, and a fight it finished is unfinished again. */
export async function forgetSession(tx, sessionId) {
  const rows = (await tx.execute({ sql: "SELECT id, title, detail_json FROM session_accomplishments WHERE session_id = ? AND state IN ('earned', 'folded') AND opened_session_id IS NOT NULL AND opened_session_id <> ?", args: [sessionId, sessionId] })).rows;
  for (const r of rows) {
    const d = safeParse(r.detail_json, {});
    await tx.execute({ sql: "UPDATE session_accomplishments SET state = 'open', session_id = opened_session_id, title = ?, why = 'It was not finished.', difficulty = NULL, value = 0, companions_json = '[]', detail_json = ? WHERE id = ?", args: [d.was || r.title, JSON.stringify(d.before || d), r.id] });
  }
  await tx.execute({ sql: "DELETE FROM session_accomplishments WHERE session_id = ? AND state <> 'paid'", args: [sessionId] });
  await tx.execute({ sql: 'DELETE FROM inspiration_awards WHERE session_id = ?', args: [sessionId] });
}

export default { logFight, logQuest, logSecret, logTrap, logAdventure, propose, quietFloor, experienceLines, forgetSession, roster, entries };
