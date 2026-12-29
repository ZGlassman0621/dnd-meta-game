/**
 * Roll Request Service — non-combat check mechanics for EVERY actor.
 *
 * Design: roll-request-design.md (decided with Zach, 2026-10-20).
 *
 * The problem this solves: skill modifiers and passive scores were computed
 * for the DM prompt and then never used — non-combat outcomes were pure
 * narration. Now the DM emits [ROLL_REQUEST], and:
 *
 *   - the PC rolls REAL dice and reports the number(s); the system applies
 *     the true sheet modifier, judges against the hidden DC, and records
 *     the outcome (pending state lives on dm_sessions.session_config);
 *   - companions, NPCs, and enemies roll SERVER-SIDE (they are DM-run);
 *   - nat 1 NEVER succeeds (complete failure + a consequence the DM must
 *     attach); nat 20 always succeeds (often miraculously — a bonus beyond
 *     the ask the DM must narrate). Crits judge the TAKEN die under
 *     advantage/disadvantage;
 *   - every resolution lands in roll_log (migration 080), permanently.
 *
 * Modifier math here is CANONICAL for checks. dmPromptBuilder.js carries
 * display copies of the same formulas (SKILL_ABILITY_MAP,
 * computeSkillModifiers) — the formulas are identical by construction
 * (verified 2026-10-20); if you change one, change both.
 */
import { isPlayerRef } from '../utils/playerName.js';
import { perceptionLight, reliesOnSight, DIM_PASSIVE_PENALTY } from './lightService.js';
import { isResourceful } from './classFeatureService.js';
import { dbGet, dbRun, dbAll } from '../database.js';
import { costly, neededFor, neededVerdict } from './neededCheckService.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { rollD20, roll } from '../utils/rng.js';
import { companionPush } from './lifeHouseRules.js';
import { alteredFace, conversationalistBonus, stoneSave } from './arcanaSubclassService.js';
import { partySaveCover } from './battlefieldService.js';
import { lookupBestiary } from './bestiaryService.js';
import { ensureCompanionSheet, isFlatSheet } from './companionSheetService.js';
import { findProfessionByKey, professionCompetence } from '../data/professions.js';
import { getConditions, findCompanionIdByName, conditionRollEffects, mergeAdvantageState, normalizeConditionKey, subclassSaveEffectsForActor, banePenalty, isBaned } from './conditionService.js';
import { getEntry, setField, clearField } from './actionStateService.js'; // Help for ability checks (audit item 2)
import { ledgerKeyForPlayer, ledgerKeyForCompanion } from './turnLedgerService.js';
import { erodeScores } from './coldExposureService.js'; // Frost Exhaustion erodes scores at this one math site

// ---------------------------------------------------------------------------
// Sheet math
// ---------------------------------------------------------------------------

export const SKILL_ABILITY_MAP = {
  'Acrobatics': 'dex', 'Animal Handling': 'wis', 'Arcana': 'int',
  'Athletics': 'str', 'Deception': 'cha', 'History': 'int',
  'Insight': 'wis', 'Intimidation': 'cha', 'Investigation': 'int',
  'Medicine': 'wis', 'Nature': 'int', 'Perception': 'wis',
  'Performance': 'cha', 'Persuasion': 'cha', 'Religion': 'int',
  'Sleight of Hand': 'dex', 'Stealth': 'dex', 'Survival': 'wis'
};

const ABILITY_KEYS = {
  strength: 'str', str: 'str', dexterity: 'dex', dex: 'dex',
  constitution: 'con', con: 'con', intelligence: 'int', int: 'int',
  wisdom: 'wis', wis: 'wis', charisma: 'cha', cha: 'cha'
};

// Canonical 5e class saving-throw proficiencies. Characters store no save
// proficiencies anywhere (verified 2026-10-20), so class defaults rule.
const CLASS_SAVE_PROFICIENCIES = {
  artificer: ['con', 'int'], barbarian: ['str', 'con'], bard: ['dex', 'cha'],
  cleric: ['wis', 'cha'], druid: ['int', 'wis'], fighter: ['str', 'con'],
  monk: ['str', 'dex'], paladin: ['wis', 'cha'], ranger: ['str', 'dex'],
  rogue: ['dex', 'int'], sorcerer: ['con', 'cha'], warlock: ['wis', 'cha'],
  wizard: ['int', 'wis']
};

export function proficiencyBonus(level) {
  return Math.floor(((level || 1) - 1) / 4) + 2;
}

/** Save proficiencies for a class (exported for concentrationService's
 *  companion concentration checks, combat-real B4). */
export function classSaveProficiencies(className) {
  return CLASS_SAVE_PROFICIENCIES[String(className || '').toLowerCase().trim()] || [];
}

export function abilityModifier(score) {
  return Math.floor((((score ?? 10)) - 10) / 2);
}

function abilityKeyFromName(name) {
  if (!name) return null;
  return ABILITY_KEYS[String(name).trim().toLowerCase()] || null;
}

function canonicalSkill(name) {
  if (!name) return null;
  const lower = String(name).trim().toLowerCase();
  return Object.keys(SKILL_ABILITY_MAP).find(s => s.toLowerCase() === lower) || null;
}

/**
 * The PC's modifier for a check, from the real sheet.
 * kind: 'skill' | 'ability' | 'save'. Returns null for an unknown check.
 */
export function computePcModifier(character, kind, name) {
  // Frost Exhaustion (coldExposureService): erode scores before any
  // modifier math, so checks/saves erode exactly like combat does.
  const abilities = erodeScores(safeParse(character.ability_scores, {}), character.frost_exhaustion ?? character.frostExhaustion ?? 0);
  const level = character.level || 1;
  const pb = proficiencyBonus(level);

  if (kind === 'skill') {
    const skill = canonicalSkill(name);
    if (!skill) return null;
    const ability = SKILL_ABILITY_MAP[skill];
    const skills = safeParse(character.skills, []);
    const proficient = Array.isArray(skills) &&
      skills.some(s => String(s).toLowerCase() === skill.toLowerCase());
    return { modifier: abilityModifier(abilities[ability]) + (proficient ? pb : 0) + conversationalistBonus(character, skill), ability, proficient };
  }

  const key = abilityKeyFromName(name);
  if (!key) return null;
  if (kind === 'save') {
    const saves = CLASS_SAVE_PROFICIENCIES[(character.class || '').toLowerCase()] || [];
    const proficient = saves.includes(key);
    return { modifier: abilityModifier(abilities[key]) + (proficient ? pb : 0), ability: key, proficient };
  }
  return { modifier: abilityModifier(abilities[key]), ability: key, proficient: false };
}

export async function getPcCheckModifier(characterId, kind, name) {
  const character = await dbGet(
    'SELECT ability_scores, skills, level, class, subclass, class_levels, subclass_choices_json, frost_exhaustion FROM characters WHERE id = ?', [characterId]
  );
  if (!character) return null;
  return steadied(computePcModifier(character, kind, name), 'player', characterId, kind, character.level, name);
}
/** A Transmuter's Stone in hand makes its carrier proficient in Constitution saves. */
async function steadied(mod, who, id, kind, level, name = null) {
  if (mod && kind !== 'save' && !mod.proficient && await (await import('./arcanaItemService.js')).bestiarySkill(who, id, name)) return { ...mod, modifier: mod.modifier + proficiencyBonus(level || 1), proficient: true };
  if (!mod || kind !== 'save' || mod.ability !== 'con' || mod.proficient || !(await stoneSave(who, id, 'con')).proficient) return mod;
  return { ...mod, modifier: mod.modifier + proficiencyBonus(level || 1), proficient: true };
}
/** What an Arcana Unleashed subclass gives Advantage on: Mighty Build's Strength saves, a changed face's Deception. Its name, or null. */
const subclassLift = async (who, id, kind, name) => (kind === 'save' ? (/^str/i.test(String(name)) ? (await stoneSave(who, id, 'str')).advantage : null) : alteredFace(who, id, name));

/** Passive score for a check (10 + modifier) — the silent floor. */
export async function getPcPassive(characterId, skillName) {
  const mod = await getPcCheckModifier(characterId, 'skill', skillName);
  if (!mod) return null;
  return 10 + mod.modifier;
}

// ---------------------------------------------------------------------------
// Non-PC actor modifiers
// ---------------------------------------------------------------------------

/** Generic-competence default scaled by challenge rating. */
export function crScaledModifier(cr) {
  const v = typeof cr === 'string' && cr.includes('/')
    ? (parseFloat(cr.split('/')[0]) / parseFloat(cr.split('/')[1]))
    : parseFloat(cr);
  if (!Number.isFinite(v) || v <= 1) return 2;
  if (v <= 4) return 3;
  if (v <= 8) return 4;
  if (v <= 12) return 5;
  return 6;
}

/**
 * Modifier for a companion / NPC / enemy. Class-based companions use
 * their real sheet (the same math as the PC); npc_stats companions use
 * their stat block's CR; bestiary actors use their real DEX modifier for
 * DEX-governed checks; everything else falls back to a CR-scaled generic
 * competence. Returns { modifier, actorType }.
 */
export async function getNpcCheckModifier(actorName, kind, name, characterId = null) {
  let actorType = 'npc';
  let entry = null;
  try { entry = await lookupBestiary(actorName); } catch { entry = null; }
  if (entry) actorType = 'enemy';

  // Is this actor one of the PC's active companions? Class-based companions
  // roll from their REAL sheet — the same math as the PC (computePcModifier).
  if (characterId) {
    try {
      const comp = await dbGet(
        `SELECT c.id, c.progression_type, c.companion_ability_scores, c.skill_proficiencies,
                c.companion_level, c.companion_class, c.original_stats_snapshot, c.frost_exhaustion, n.cr AS npc_cr
         FROM companions c JOIN npcs n ON c.npc_id = n.id
         WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?)`,
        [characterId, actorName]
      );
      if (comp) {
        if (comp.progression_type === 'class_based') {
          // Lazy backfill: a flat/absent sheet generates on first roll —
          // the same next-appearance pattern as NPC complexity tiers.
          let scoresJson = comp.companion_ability_scores;
          let skillsJson = comp.skill_proficiencies;
          const scoresObj = safeParse(scoresJson, null);
          const skillsArr = safeParse(skillsJson, []) || [];
          if (!scoresObj || (isFlatSheet(scoresObj) && skillsArr.length === 0)) {
            const ensured = await ensureCompanionSheet(comp.id);
            if (ensured) {
              scoresJson = JSON.stringify(ensured.abilityScores);
              skillsJson = JSON.stringify(ensured.skills);
            }
          }
          const mod = await steadied(computePcModifier(
            { ability_scores: scoresJson, skills: skillsJson, level: comp.companion_level || 1, class: comp.companion_class, frost_exhaustion: comp.frost_exhaustion }, 
            kind, name
          ), 'companion', comp.id, kind, comp.companion_level, name);
          if (mod) return { modifier: mod.modifier, actorType: 'companion', proficient: mod.proficient };
        }
        // npc_stats companions keep their stat block: CR-scaled competence.
        const snap = safeParse(comp.original_stats_snapshot, null);
        return { modifier: crScaledModifier(snap?.cr ?? comp.npc_cr), actorType: 'companion' };
      }
    } catch { /* companion detection is best-effort */ }
  }

  let ability = null;
  if (kind === 'skill') {
    const skill = canonicalSkill(name);
    ability = skill ? SKILL_ABILITY_MAP[skill] : null;
  } else {
    ability = abilityKeyFromName(name);
  }

  // Profession competence (DM System, 2026-10-21): a named NPC with a
  // trade rolls trade-covered checks from their profession + mastery —
  // the master blacksmith's Athletics is expertise, not a CR default.
  // Trades never cover saving throws. Falls through when the trade
  // doesn't cover the check. Name-matched like the bestiary lookup;
  // when several NPCs share a name, the earliest-created wins.
  try {
    const npcRow = await dbGet(
      'SELECT profession_key, mastery_tier FROM npcs WHERE LOWER(name) = LOWER(?) ORDER BY id LIMIT 1',
      [actorName]
    );
    if (npcRow?.profession_key) {
      const entry = findProfessionByKey(npcRow.profession_key);
      const checkName = kind === 'skill' ? canonicalSkill(name) : ability;
      const profMod = professionCompetence(entry, npcRow.mastery_tier, kind, checkName, SKILL_ABILITY_MAP);
      if (profMod != null) return { modifier: profMod, actorType: 'npc' };
    }
  } catch { /* profession lookup is best-effort */ }

  if (entry && ability === 'dex' && Number.isFinite(entry.dex_mod)) {
    return { modifier: entry.dex_mod, actorType };
  }
  return { modifier: crScaledModifier(entry?.challenge_rating), actorType };
}

// ---------------------------------------------------------------------------
// Resolution — pure, so the rules are testable without a database
// ---------------------------------------------------------------------------

/**
 * Judge a set of d20s. Crits judge the TAKEN die: nat 1 never succeeds,
 * nat 20 always succeeds, regardless of modifier or DC (Zach, 2026-10-20).
 */
export function resolveDice({ dice, modifier, dc, advantage = null, floor = 0 }) {
  const taken = advantage === 'advantage'
    ? Math.max(...dice)
    : advantage === 'disadvantage'
      ? Math.min(...dice)
      : dice[0];
  // floor: a die that counts as at least this much (Zone of Amicability).
  const total = Math.max(taken, floor) + modifier;
  let outcome;
  if (taken === 1 && !(floor > 1)) outcome = 'critical_failure';
  else if (taken === 20) outcome = 'critical_success';
  else outcome = total >= dc ? 'success' : 'failure';
  return { takenDie: taken, total, outcome };
}

// ---------------------------------------------------------------------------
// Family 6 / D4 — Heroic Inspiration (2024 PHB). One instance at a time
// (max 1): gained on finishing a Long Rest (Human Resourceful only; the
// pools family owns the rest grant — this file owns the SPEND), spent
// to reroll a d20 Test, once per roll, and the new roll stands even
// if it is lower ("must use the new roll").
//
// Storage: class_resources_json.used.heroicInspiration (0 = held,
// 1 = spent), the same used-count shape as Rage / Bardic. The read /
// write here is RAW-preserving on purpose: classFeatureService.
// parseClassResources strips every top-level key except used / raging
// / bardicHeld, so routing this spend through spendResource would
// wipe .artificer state (see resetResourcesForRest's own raw parse
// for the same reason). When the pools family registers the
// heroicInspiration maxima it must preserve top-level keys the same
// way; until then this direct write is the spend path.
// ---------------------------------------------------------------------------

export const HEROIC_INSPIRATION_MAX = 1;
export const HEROIC_INSPIRATION_KEY = 'heroicInspiration';

async function readHeroicUsed(kind, id) {
  const table = kind === 'player' ? 'characters' : kind === 'companion' ? 'companions' : null;
  if (!table || !id) return null;
  const row = await dbGet(`SELECT * FROM ${table} WHERE id = ?`, [id]);
  if (!row) return null;
  const raw = safeParse(row.class_resources_json, {}) || {};
  const used = (raw.used && typeof raw.used === 'object') ? raw.used : {};
  // Nothing recorded yet: the Resourceful start out holding it; anyone else
  // has to earn it in play.
  if (used[HEROIC_INSPIRATION_KEY] == null) {
    const npc = kind === 'companion' ? await dbGet('SELECT race FROM npcs WHERE id = ?', [row.npc_id]) : null;
    const held = isResourceful(npc?.race ?? row.race, row.subrace, row.mixed_ancestry_json);
    return { raw, used: held ? 0 : HEROIC_INSPIRATION_MAX };
  }
  return { raw, used: Number(used[HEROIC_INSPIRATION_KEY]) };
}

async function writeHeroicUsed(kind, id, raw, usedCount) {
  const table = kind === 'player' ? 'characters' : 'companions';
  const next = { ...raw, used: { ...(raw.used || {}), [HEROIC_INSPIRATION_KEY]: usedCount } };
  await dbRun(`UPDATE ${table} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(next), id]);
  return next;
}

/** Does this actor currently hold Heroic Inspiration? */
export async function hasHeroicInspiration(kind, id) {
  try {
    const got = await readHeroicUsed(kind, id);
    if (!got) return { held: false, reason: 'unknown actor' };
    return { held: got.used < HEROIC_INSPIRATION_MAX, used: got.used, max: HEROIC_INSPIRATION_MAX };
  } catch { return { held: false, reason: 'lookup failed' }; }
}

/** Spend the held Heroic Inspiration (fail-closed when none is held). */
export async function spendHeroicInspiration(kind, id) {
  try {
    const got = await readHeroicUsed(kind, id);
    if (!got) return { success: false, reason: 'unknown actor' };
    if (got.used >= HEROIC_INSPIRATION_MAX) {
      return { success: false, reason: 'no Heroic Inspiration held', used: got.used, max: HEROIC_INSPIRATION_MAX };
    }
    await writeHeroicUsed(kind, id, got.raw, got.used + 1);
    return { success: true, used: got.used + 1, max: HEROIC_INSPIRATION_MAX };
  } catch (e) {
    return { success: false, reason: `spend failed: ${e.message}` };
  }
}

/**
 * Grant Heroic Inspiration (Heroic Warrior turn-start grant, Musician
 * feat, DM grant). Max 1: granting while one is already held is a
 * no-op success — the second instance is never stored. With `pass` (an award or a
 * song, 2024 book) a second goes to somebody in the party who holds none.
 */
export async function grantHeroicInspiration(kind, id, { pass = false } = {}) {
  try {
    const got = await readHeroicUsed(kind, id);
    if (!got) return { success: false, reason: 'unknown actor' };
    if (got.used < HEROIC_INSPIRATION_MAX && pass) {
      const to = await passInspiration(kind, id);
      if (to) return { success: true, alreadyHeld: true, passedTo: to, used: got.used, max: HEROIC_INSPIRATION_MAX };
    }
    if (got.used < HEROIC_INSPIRATION_MAX) return { success: true, alreadyHeld: true, used: got.used, max: HEROIC_INSPIRATION_MAX };
    await writeHeroicUsed(kind, id, got.raw, 0);
    return { success: true, used: 0, max: HEROIC_INSPIRATION_MAX };
  } catch (e) {
    return { success: false, reason: `grant failed: ${e.message}` };
  }
}

/** Give a second Heroic Inspiration to somebody in the party without one: their name, or null. */
async function passInspiration(kind, id) {
  const pcId = kind === 'player' ? id : (await dbGet('SELECT recruited_by_character_id AS pc FROM companions WHERE id = ?', [id]))?.pc;
  if (!pcId) return null;
  const pc = await dbGet('SELECT id, name FROM characters WHERE id = ?', [pcId]);
  const comps = await dbAll("SELECT c.id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.id", [pcId]);
  for (const one of [{ kind: 'player', ...pc }, ...comps.map((c) => ({ kind: 'companion', ...c }))]) {
    if (one.kind === kind && Number(one.id) === Number(id)) continue;
    if ((await hasHeroicInspiration(one.kind, one.id)).held) continue;
    if ((await grantHeroicInspiration(one.kind, one.id)).success) return one.name;
  }
  return null;
}

/** Musician (2024 origin feat): the song after a rest inspires as many allies as the proficiency bonus. Returns their names. */
export async function musicianSong(characterId) {
  const pc = await dbGet('SELECT level FROM characters WHERE id = ?', [characterId]);
  // Any slot: Musician is an Origin feat, and the origin slots are a table of their own.
  const { characterHasFeat } = await import('./featMechanicsService.js');
  if (!(await characterHasFeat(characterId, 'musician'))) return [];
  const comps = await dbAll("SELECT c.id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.id LIMIT ?", [characterId, 2 + Math.floor((Number(pc.level || 1) - 1) / 4)]);
  const heard = [];
  for (const c of comps) { const g = await grantHeroicInspiration('companion', c.id); if (g.success && !g.alreadyHeld) heard.push(c.name); }
  return heard;
}

/**
 * The DM rewards play on the spot: [INSPIRATION_AWARD: Target= For=] (EQ7, Zach 2026-12-24). Every
 * award is on record with what it was for, and one thing earns it once.
 */
registerMarkerHandler('INSPIRATION_AWARD', async (parsed, context) => {
  if (!context?.characterId) return null;
  const pc = await dbGet('SELECT id, name, nickname FROM characters WHERE id = ?', [context.characterId]);
  const raw = String(parsed?.Target || 'Player').trim();
  const mine = isPlayerRef(raw, pc?.name, pc?.nickname);
  const compId = mine ? null : await findCompanionIdByName(context.characterId, raw);
  const no = (reason) => ({ type: 'inspiration_award', success: false, house: true, reason });
  if (!mine && !compId) return no(`nobody in the party is called ${raw}`);
  const reason = String(parsed?.For || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (reason.length < 4) return no('For= has to say what they did to earn it');
  const who = mine ? pc.name : (await dbGet('SELECT n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [compId]))?.name || raw;
  const { sameDeed } = await import('./experienceLogService.js');
  const before = await dbAll('SELECT reason FROM inspiration_awards WHERE character_id = ? AND session_id IS ? AND earned_by = ?', [context.characterId, context.sessionId ?? null, who]);
  if (before.some((b) => b.reason.toLowerCase() === reason.toLowerCase() || sameDeed(b.reason, reason))) return no(`${who} has been given it for that already`);
  const got = await grantHeroicInspiration(mine ? 'player' : 'companion', mine ? pc.id : compId, { pass: true });
  if (!got.success) return no(got.reason);
  const held = got.passedTo || (got.alreadyHeld ? null : who);
  await dbRun('INSERT INTO inspiration_awards (character_id, session_id, earned_by, held_by, reason) VALUES (?, ?, ?, ?, ?)', [context.characterId, context.sessionId ?? null, who, held, reason]);
  if (!held) return { type: 'inspiration_award', success: true, house: true, line: null, fact: `${mine ? 'The player' : who} holds Heroic Inspiration already and so does everybody else in the party, so nothing more could be given. Say nothing of it.`, ...got };
  const use = 'Once, after a roll of the dice, you may roll one of them again and keep the new one.';
  const line = got.passedTo
    ? `${mine ? 'You hold' : `${who} holds`} Heroic Inspiration already, so this goes to ${got.passedTo === pc.name ? `you. ${use}` : `${got.passedTo}.`}`
    : mine ? `For that, you have Heroic Inspiration. ${use}` : `For that, ${who} has Heroic Inspiration.`;
  return { type: 'inspiration_award', success: true, house: true, line, ...got };
});

/**
 * Reroll the session's pending PC roll with Heroic Inspiration: spends
 * the pool, then re-issues the SAME pending roll (same check, DC,
 * modifier, advantage state) marked as a reroll. The player rolls
 * again; resolveReportedRoll resolves it and the new roll stands even
 * if lower. One reroll per roll: a pending already marked as a reroll
 * is refused. The previous outcome (if the caller has it) rides on
 * pending.rerollFrom for the record.
 */
export async function requestHeroicReroll(sessionId, previousOutcome = null, target = null) {
  const session0 = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  // class-audit gap 8: a companion's reroll (Target="<companion>") re-runs
  // that companion's last server roll after spending its Heroic Inspiration.
  if (target && session0?.character_id) {
    const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session0.character_id]);
    if (!isPlayerRef(String(target), pc?.name, pc?.nickname)) {
      const compId = await findCompanionIdByName(session0.character_id, String(target));
      if (!compId) return { success: false, reason: `unknown reroll target: ${target}` };
      const cfg0 = await readSessionConfig(sessionId);
      const last = (cfg0.lastCompanionRolls || {})[String(target).toLowerCase()];
      if (!last) return { success: false, reason: `${target} has no recent roll to reroll` };
      if (last.rerolled) return { success: false, reason: 'that roll was already rerolled — one Heroic Inspiration reroll per roll' };
      const spentC = await spendHeroicInspiration('companion', compId);
      if (!spentC.success) return { success: false, reason: spentC.reason };
      const r = await rollForNpc({ sessionId, characterId: session0.character_id, ...last.args,
        context: [last.args.context, 'Heroic Inspiration reroll — the new roll stands'].filter(Boolean).join('; ') });
      if (r && last.needed) r.needed = last.needed;
      const cfg1 = await readSessionConfig(sessionId);
      cfg1.lastCompanionRolls = { ...(cfg1.lastCompanionRolls || {}), [String(target).toLowerCase()]: { ...last, rerolled: true } };
      cfg1.recentRolls = [...(Array.isArray(cfg1.recentRolls) ? cfg1.recentRolls : []), { ...r, rerolled: true }].slice(-5);
      await writeSessionConfig(sessionId, cfg1);
      return { success: true, companion: target, outcome: r };
    }
  }
  let pending = await getPendingRoll(sessionId);
  if (!pending) {
    // class-audit gap 8: the roll already resolved — re-issue it from the copy.
    const cfgL = await readSessionConfig(sessionId);
    const last = cfgL.lastResolvedPcRoll;
    if (!last) return { success: false, reason: 'no roll to reroll' };
    const { resolvedTotal, resolvedOutcome, resolvedDice, resolvedAt, ...rest } = last;
    pending = rest;
    previousOutcome = previousOutcome || { total: resolvedTotal, outcome: resolvedOutcome, dice: resolvedDice };
  }
  if (pending.reroll) return { success: false, reason: 'this roll was already rerolled — one Heroic Inspiration reroll per roll' };
  const session = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  const spent = await spendHeroicInspiration('player', session?.character_id);
  if (!spent.success) return { success: false, reason: spent.reason };
  const cfg = await readSessionConfig(sessionId);
  cfg.pendingRoll = {
    ...pending,
    reroll: HEROIC_INSPIRATION_KEY,
    rerollFrom: previousOutcome || null,
    advantageReason: [pending.advantageReason, 'Heroic Inspiration reroll — roll again; the new roll stands even if lower'].filter(Boolean).join('; '),
  };
  await writeSessionConfig(sessionId, cfg);
  return { success: true, pending: cfg.pendingRoll };
}

/**
 * class-audit gap 8 (Bend Luck, Wild Magic sorcerer 6): apply the d4 (as a
 * signed amount) to the d20 Test it answers. A pending player roll carries
 * it to resolution; otherwise the latest server roll the DM has not seen
 * yet is changed; otherwise the player's just-resolved roll is re-judged.
 * Returns { appliedTo, total, outcome } or { appliedTo: null }.
 */
/** The server roll a Bend Luck die is waiting to answer (null for any other
 *  case): kept so the die still reaches it after the player's turn to roll. */
export async function bendLuckTarget(sessionId) {
  const cfg = await readSessionConfig(sessionId);
  if (cfg.pendingRoll) return null;
  const recent = Array.isArray(cfg.recentRolls) ? cfg.recentRolls : [];
  const last = recent[recent.length - 1];
  return last && last.total != null ? last : null;
}

export async function applyBendLuck(sessionId, signed, answers = null, { own = false } = {}) {
  const cfg = await readSessionConfig(sessionId);
  // The roll the die answers may have reached the DM while the player was
  // rolling: put it back, so the DM is told its corrected total.
  if (answers && !cfg.pendingRoll) {
    const kept = Array.isArray(cfg.recentRolls) ? cfg.recentRolls : [];
    cfg.recentRolls = [...kept.filter((r) => r.rollId !== answers.rollId), kept.find((r) => r.rollId === answers.rollId) || answers];
  }
  const judge = (total, dc) => (dc == null ? null : (total >= Number(dc) ? 'success' : 'failure'));
  if (cfg.pendingRoll) {
    cfg.pendingRoll.bendLuck = (Number(cfg.pendingRoll.bendLuck) || 0) + signed;
    await writeSessionConfig(sessionId, cfg);
    return { appliedTo: 'pending', check: cfg.pendingRoll.name, actor: 'Player' };
  }
  const recent = Array.isArray(cfg.recentRolls) ? cfg.recentRolls : [];
  const last = own ? null : recent[recent.length - 1]; // own: a die for the player's roll, never somebody else's
  if (last && last.total != null) {
    last.total = Number(last.total) + signed;
    if (last.dc != null) last.outcome = judge(last.total, last.dc);
    last.bendLuck = (Number(last.bendLuck) || 0) + signed;
    await writeSessionConfig(sessionId, cfg);
    return { appliedTo: 'server', check: last.check, actor: last.actor, total: last.total, outcome: last.outcome };
  }
  const pc = cfg.lastResolvedPcRoll;
  if (pc && pc.resolvedTotal != null) {
    pc.resolvedTotal = Number(pc.resolvedTotal) + signed;
    pc.resolvedOutcome = judge(pc.resolvedTotal, pc.dc) ?? pc.resolvedOutcome;
    await writeSessionConfig(sessionId, cfg);
    return { appliedTo: 'resolved', check: pc.name, actor: 'Player', total: pc.resolvedTotal, outcome: pc.resolvedOutcome };
  }
  return { appliedTo: null };
}

export async function logRoll(row) {
  const r = await dbRun(
    `INSERT INTO roll_log
       (session_id, campaign_id, character_id, actor_type, actor_name,
        check_kind, check_name, dc, modifier, dice_json, taken_die, total,
        outcome, source, context)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [row.sessionId ?? null, row.campaignId ?? null, row.characterId ?? null,
     row.actorType, row.actorName ?? null, row.checkKind, row.checkName,
     row.dc ?? null, row.modifier, row.dice ? JSON.stringify(row.dice) : null,
     row.takenDie ?? null, row.total ?? null, row.outcome, row.source,
     row.context ?? null]
  );
  return Number(r.lastInsertRowid);
}

// ---------------------------------------------------------------------------
// Pending PC rolls (session_config)
// ---------------------------------------------------------------------------

async function readSessionConfig(sessionId) {
  const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return safeParse(s?.session_config, {});
}

async function writeSessionConfig(sessionId, cfg) {
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?',
    [JSON.stringify(cfg), sessionId]);
}

/** The campaign's hour, or null: what a check was asked at. */
async function gameHour(sessionId) {
  const c = await dbGet('SELECT c.campaign_id FROM dm_sessions s JOIN characters c ON c.id = s.character_id WHERE s.id = ?', [sessionId]);
  if (!c?.campaign_id) return null;
  const { absoluteHour } = await import('./healersKitService.js');
  const { getClock } = await import('./scheduleService.js');
  return absoluteHour(await getClock(c.campaign_id));
}
/** A check nobody answered before the night was slept or the day walked is about a moment that has gone: it is not asked again. */
export async function lapseOldRoll(sessionId) {
  const pending = await getPendingRoll(sessionId);
  if (!pending || pending.bank || pending.effectKey || pending.askedHour == null) return false;
  const now = await gameHour(sessionId);
  if (now == null || now - pending.askedHour < 8) return false;
  const cfg = await readSessionConfig(sessionId);
  delete cfg.pendingRoll;
  await writeSessionConfig(sessionId, cfg);
  return true;
}

export async function getPendingRoll(sessionId) {
  const cfg = await readSessionConfig(sessionId);
  return cfg.pendingRoll || null;
}

/** Why this actor's species gives advantage on this roll ([] when it does not). */
async function speciesAdvantage(sessionId, kind, id, rollKind, name, against) {
  const { loadSpeciesActor, speciesSaveEffects, speciesCheckEffects, consumeForcefulPresence } = await import('./speciesTraitService.js');
  const actor = await loadSpeciesActor(kind, id);
  if (!actor) return [];
  const found = rollKind === 'save' ? speciesSaveEffects(actor, { name, vs: against }) : speciesCheckEffects(actor, { kind: rollKind, name });
  const reasons = [...found.reasons];
  if (rollKind === 'skill' && await consumeForcefulPresence(sessionId, kind, id, name)) reasons.push('Forceful Presence');
  return reasons;
}

/** Create the pending roll for a PC [ROLL_REQUEST]. One at a time — a new
 *  request replaces an unresolved one (the DM re-asked; the fiction moved). */
export async function requestPcRoll({ sessionId, characterId, kind, name, dc, looks, advantage = null, advantageReason = null, featBonus = 0, against = null, social = null, insight = null, needed = null }) {
  const mod = await getPcCheckModifier(characterId, kind, name);
  if (!mod) return { success: false, reason: `unknown ${kind}: ${name}` };
  // Conditions: poisoned / frightened impose disadvantage (merged with
  // any marker-declared state under 5e algebra); 2024 exhaustion
  // imposes a -2/level penalty, stored on the pending and folded into
  // the total at resolution.
  let effAdvantage = advantage;
  let effReason = advantageReason;
  let penalty = 0;
  if (kind === 'save' && /^dex/i.test(String(name))) {
    const me = await dbGet('SELECT name FROM characters WHERE id = ?', [characterId]);
    featBonus += await partySaveCover(sessionId, me?.name);
  }
  try {
    const fx = conditionRollEffects(await getConditions('player', characterId), kind, name);
    if (fx.disadvantage) {
      effAdvantage = mergeAdvantageState(advantage, 'disadvantage');
    }
    if (fx.disadvantage || fx.penalty) {
      effReason = [advantageReason, `condition: ${fx.reasons.join(', ')}`].filter(Boolean).join('; ');
    }
    penalty = fx.penalty || 0;
    const { clumsyAt, lostAt } = await import('./magicItemDiscoveryService.js');
    if (await lostAt('player', characterId, name, looks)) {
      effAdvantage = mergeAdvantageState(effAdvantage, 'disadvantage');
      effReason = [effReason, 'they never know which way is north'].filter(Boolean).join('; ');
    }
    if (await clumsyAt('player', characterId, name)) {
      effAdvantage = mergeAdvantageState(effAdvantage, 'disadvantage');
      effReason = [effReason, 'a clumsy curse'].filter(Boolean).join('; ');
    }
  } catch { /* conditions are best-effort; the roll itself must not fail */ }
  // class-audit gap 8 (Tides of Chaos): a pending Tides advantage is spent
  // on the player's next d20 Test.
  try {
    const { consumeTidesAdvantage } = await import('./subclassMarkerService.js');
    if (await consumeTidesAdvantage('player', characterId)) {
      effAdvantage = mergeAdvantageState(effAdvantage, 'advantage');
      effReason = [effReason, 'Tides of Chaos'].filter(Boolean).join('; ');
    }
  } catch { /* best-effort */ }
  // Family 6: subclass save modifiers join as an additional input beside
  // conditions (same call sites, same algebra). Advantage merges with
  // the condition/marker state; a flat bonus is stored on the pending
  // and folded into the total at resolution like the exhaustion
  // penalty; bonus dice (Supernatural Defense 1d6) are the player's to
  // roll: asked for before the d20 (postDieWithRoll). isSpellSave is false here: a ROLL_REQUEST save does not
  // say what caused it, so Spell Resistance correctly does not fire.
  // Species advantage (Gnomish Cunning, Brave, Fey Ancestry, the poison
  // resiliences, Incisive Sense, Forceful Presence).
  try {
    const sp = await speciesAdvantage(sessionId, 'player', characterId, kind, name, against);
    if (sp.length) {
      effAdvantage = mergeAdvantageState(effAdvantage, 'advantage');
      effReason = [effReason, `species: ${sp.join(', ')}`].filter(Boolean).join('; ');
    }
  } catch (e) { console.error('[rolls] species advantage failed:', e.message); }
  // arcana-spells-feats: an Aura of Evasion, a floor under words that win people over, a stored omen.
  let dieFloor = 0;
  try {
    const { auraOfEvasion, influenceFloor } = await import('./activeSpellService.js');
    if (kind === 'save' && /^dex/i.test(String(name)) && await auraOfEvasion('player', characterId, sessionId)) {
      effAdvantage = mergeAdvantageState(effAdvantage, 'advantage');
      effReason = [effReason, 'Aura of Evasion'].filter(Boolean).join('; ');
    }
    if (kind !== 'save') dieFloor = await influenceFloor(sessionId, 'player', characterId, name);
    const { featRollEffects } = await import('./magicFeatService.js');
    const mf = await featRollEffects(sessionId, 'player', characterId, { kind, name, against });
    for (const m of mf.modes) effAdvantage = mergeAdvantageState(effAdvantage, m.mode);
    if (mf.modes.length) effReason = [effReason, ...mf.modes.map((m) => m.reason)].filter(Boolean).join('; ');
    const worn = await (await import('./arcanaItemService.js')).checkHelp('player', characterId, { check: kind, name, proficient: mod.proficient });
    if (worn.advantage) { effAdvantage = mergeAdvantageState(effAdvantage, 'advantage'); effReason = [effReason, worn.advantage].filter(Boolean).join('; '); }
    featBonus += worn.bonus; dieFloor = Math.max(dieFloor, worn.floor);
    const lifted = await subclassLift('player', characterId, kind, name);
    if (lifted) { effAdvantage = mergeAdvantageState(effAdvantage, 'advantage'); effReason = [effReason, lifted].filter(Boolean).join('; '); }
  } catch (e) { console.error('[rolls] running spells and feats failed:', e.message); }
  let subclassBonus = 0;
  let subclassBonusDice = null;
  if (kind === 'save') {
    try {
      const charRow = await dbGet('SELECT level FROM characters WHERE id = ?', [characterId]);
      const sub = await subclassSaveEffectsForActor('player', characterId, {
        kind, name, isSpellSave: false, saveVsCondition: against,
        saveProficient: mod.proficient, level: Number(charRow?.level || 1),
      });
      if (sub.advantage) {
        effAdvantage = mergeAdvantageState(effAdvantage, 'advantage');
      }
      subclassBonus = sub.bonus || 0;
      if (sub.advantage || subclassBonus) {
        effReason = [effReason, `subclass: ${sub.reasons.join(', ')}`].filter(Boolean).join('; ');
      }
      if (sub.bonusDice) {
        subclassBonusDice = sub.bonusDice;
      }
    } catch { /* subclass effects are best-effort; the roll itself must not fail */ }
  }
  const pending = {
    kind, name, dc, looks: looks || null,
    advantage: effAdvantage, advantageReason: effReason,
    modifier: mod.modifier, proficient: mod.proficient,
    penalty, subclassBonus, subclassBonusDice,
    // feat-addition-14: a flat feat rider (Hound +5 tracking), folded
    // into the total at resolution like the subclass bonus.
    ...(featBonus ? { featBonus } : {}),
    ...(dieFloor ? { dieFloor } : {}),
    // roleplaying-systems-review: who this is asked of, and what of them (socialCheckService).
    ...(social ? { social } : {}),
    ...(insight ? { insight } : {}),
    ...(needed ? { needed } : {}),
    requestedAt: new Date().toISOString(),
    askedHour: await gameHour(sessionId)
  };
  const cfg = await readSessionConfig(sessionId);
  cfg.pendingRoll = pending;
  // Item 6: a new roll request supersedes any pending spell effect
  // waiting on an older roll (one pending save at a time). The
  // superseded effect's slot is cleared here; postPendingSave writes
  // its own slot after this returns, so ordering is safe.
  delete cfg.pendingEnemySpellEffect;
  delete cfg.pendingRetaliation;
  delete cfg.pendingCounteredCast;
  delete cfg.pendingBacklashReduction;
  // Combat item 7: a pending trap save is a fifth single-slot effect.
  delete cfg.pendingTrapSave;
  // Combat item 8 / display casting: pending escapes and display
  // placements are further single-slot effects, cleared the same way.
  delete cfg.pendingEscape;
  delete cfg.pendingDisplay;
  delete cfg.pendingSearch;
  delete cfg.pendingHide;
  await writeSessionConfig(sessionId, cfg);
  // The player's own dice that go with this d20 (gameplay-fixes, 2026-12-26).
  if (kind === 'save') {
    const { postDieWithRoll } = await import('./playerReactionDiceService.js');
    const own = { characterId, slot: 'pendingRoll', rollName: `${name} saving throw` };
    if (subclassBonusDice) await postDieWithRoll(sessionId, { ...own, label: subclassBonusDice.source, dice: `${subclassBonusDice.count}d${subclassBonusDice.sides}` });
    if (isBaned(await getConditions('player', characterId).catch(() => []))) await postDieWithRoll(sessionId, { ...own, label: 'Bane', dice: '1d4', sign: -1 });
  }
  try {
    const { featCheckDie } = await import('./magicFeatService.js');
    const die = await featCheckDie('player', characterId, { kind, name });
    if (die) {
      const { postDieWithRoll } = await import('./playerReactionDiceService.js');
      await postDieWithRoll(sessionId, { characterId, slot: 'pendingRoll', rollName: `${name} check`, label: die.label, dice: die.dice });
    }
  } catch (e) { console.error('[rolls] a feat die was not asked for:', e.message); }
  return { success: true, pending };
}

/** Resolve a PC roll from the player's reported dice. Returns null when
 *  no roll is pending. */
export async function resolveReportedRoll(sessionId, dice) {
  const pending = await getPendingRoll(sessionId);
  if (!pending) return null;
  const session = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  const character = session?.character_id
    ? await dbGet('SELECT name, campaign_id FROM characters WHERE id = ?', [session.character_id])
    : null;

  // 2024 exhaustion: the stored penalty folds into the total; the log
  // records the effective modifier so total = takenDie + modifier holds.
  // Family 6: the stored subclass bonus folds in the same way.
  const penalty = pending.penalty || 0;
  // feat-addition-14: the feat rider's flat bonus joins the subclass bonus.
  // class-audit gap 8 (Bend Luck): a Bend Luck d4 waiting on this roll joins too.
  const subclassBonus = (pending.subclassBonus || 0) + (pending.featBonus || 0) + (pending.bendLuck || 0);
  const res = resolveDice({ dice, modifier: pending.modifier + penalty + subclassBonus, dc: pending.dc, advantage: pending.advantage, floor: pending.dieFloor || 0 });
  if (pending.forcedPass) Object.assign(res, { outcome: 'success', forcedPass: true }); // HB-EXHAUSTION-COIN
  const rollId = await logRoll({
    sessionId, campaignId: character?.campaign_id ?? null,
    characterId: session?.character_id ?? null,
    actorType: 'pc', actorName: character?.name ?? 'Player',
    checkKind: pending.kind, checkName: pending.name, dc: pending.dc,
    modifier: pending.modifier + penalty + subclassBonus, dice, takenDie: res.takenDie,
    total: res.total, outcome: res.outcome, source: 'reported',
    context: pending.advantageReason || pending.looks || null
  });

  const cfg = await readSessionConfig(sessionId);
  // class-audit gap 8 (Heroic Reroll): the pending roll is gone once
  // resolved, so keep a copy — a [HEROIC_REROLL] after the result re-issues
  // it (one reroll per roll: a roll that was already a reroll stays one).
  cfg.lastResolvedPcRoll = { ...pending, resolvedTotal: res.total, resolvedOutcome: res.outcome, resolvedDice: dice, resolvedAt: Date.now() };
  delete cfg.pendingRoll;
  await writeSessionConfig(sessionId, cfg);

  // D4: tell the caller whether a Heroic Inspiration reroll is
  // available for this roll (spending it is requestHeroicReroll's job).
  let heroicInspiration = { available: false };
  try {
    const held = await hasHeroicInspiration('player', session?.character_id);
    heroicInspiration = { available: !!held.held && !pending.reroll };
  } catch { /* best-effort — the resolved roll stands either way */ }

  // feat-addition-14 (Silver Tongue): a contested roll settles here — the
  // NPC's Insight total was rolled at request time; the charm is applied
  // on a win.
  let contestResult = null;
  if (pending.contest) {
    try {
      const { settleContest } = await import('./featMechanicsService.js');
      contestResult = await settleContest(sessionId, pending.contest, res);
    } catch (e) { console.warn('[rollRequestService] contest settle failed (non-fatal):', e.message); }
  }

  return { rollId, check: pending.name, kind: pending.kind, dc: pending.dc,
           modifier: pending.modifier, penalty, subclassBonus, dice, ...res,
           ...(pending.reroll ? { rerolledFrom: pending.rerollFrom || null, reroll: pending.reroll } : {}),
           ...(contestResult ? { contest: contestResult } : {}),
           ...(pending.social ? { social: pending.social } : {}), ...(pending.insight ? { insight: pending.insight } : {}),
           ...(pending.needed ? { needed: pending.needed } : {}),
           heroicInspiration };
}

// ---------------------------------------------------------------------------
// Server-side rolls (companions / NPCs / enemies)
// ---------------------------------------------------------------------------

/** A failed save a feat or a spell may still answer (magicFeatService). */
async function noteFailure(sessionId, r) {
  try { await (await import('./magicFeatService.js')).noteFailedSave(sessionId, r); } catch { /* the roll stands either way */ }
}

async function enemyCalled(sessionId, name) {
  if (!sessionId) return null;
  const { getCurrentEncounterSeq, findActiveEnemy } = await import('./enemyCombatService.js');
  const seq = await getCurrentEncounterSeq(sessionId);
  const enemy = seq ? await findActiveEnemy(sessionId, seq, name) : null;
  return enemy ? { kind: 'enemy', id: enemy.id } : null;
}

/** light-and-components: is this a Perception check the eyes do? */
const isSightPerception = (kind, name, how) => kind === 'skill' && /^perception$/i.test(String(name || '').trim()) && reliesOnSight(how);

export async function rollForNpc({ sessionId = null, characterId = null, actorName, kind, name, dc, advantage = null, context = null, hearing = false, rerollWithHeroic = false, featBonus = 0, featReason = null, against = null, sense = null, distance = null, looks = null }) {
  // The last door: whatever sent the player's name here, their dice are never rolled for them.
  if (characterId) {
    const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [characterId]);
    if (isPlayerRef(actorName, pc?.name, pc?.nickname) && !(await findCompanionIdByName(characterId, actorName).catch(() => null))) {
      throw new Error(`${actorName} is the player: they roll their own dice`);
    }
  }
  const modInfo = await getNpcCheckModifier(actorName, kind, name, characterId);
  // feat-addition-14 (Sage Advice): an advised ally who is not proficient
  // adds the advisor's PB once; spent on this roll.
  if (kind === 'skill' && sessionId) {
    try {
      const { consumeSageAdvice } = await import('./featMechanicsService.js');
      const sa = await consumeSageAdvice(sessionId, actorName, kind, name, modInfo.proficient);
      if (sa) { featBonus += sa.bonus; featReason = [featReason, sa.reason].filter(Boolean).join('; '); }
    } catch { /* best-effort */ }
  }
  // Conditions (v1.0.190): companions carry durable conditions like the
  // PC. Auto-fail saves short-circuit — no roll is possible — and
  // condition disadvantage merges with any marker-declared state.
  let effAdvantage = advantage;
  let penalty = 0;
  // Family 6: subclass save bonus / bonus dice for class-based
  // companions (server-rolled, so the dice are real math here).
  let subBonus = 0;
  let subBonusDiceTotal = 0;
  let subReasons = [];
  const rollSubBonusDice = (bonusDice) => {
    if (!bonusDice) return 0;
    try { return roll(bonusDice.sides, bonusDice.count, { reason: bonusDice.source }).total; } catch { return 0; }
  };
  let subBonusDice = null;
  let speciesActor = null; // a companion's species: save advantage and Halfling Luck
  if (modInfo.actorType === 'companion' && characterId) {
    try {
      const compId = await findCompanionIdByName(characterId, actorName);
      if (compId) {
        try {
          const { loadSpeciesActor } = await import('./speciesTraitService.js');
          speciesActor = await loadSpeciesActor('companion', compId);
          const sp = await speciesAdvantage(sessionId, 'companion', compId, kind, name, against);
          if (sp.length) {
            effAdvantage = mergeAdvantageState(effAdvantage, 'advantage');
            context = [context, `species: ${sp.join(', ')}`].filter(Boolean).join('; ');
          }
        } catch (e) { console.error('[rolls] species advantage failed:', e.message); }
        // class-audit gap 8 (Tides of Chaos): a companion's pending Tides advantage.
        try {
          const { consumeTidesAdvantage } = await import('./subclassMarkerService.js');
          if (await consumeTidesAdvantage('companion', compId)) {
            effAdvantage = mergeAdvantageState(effAdvantage, 'advantage');
            context = [context, 'Tides of Chaos'].filter(Boolean).join('; ');
          }
        } catch { /* best-effort */ }
        const compConds = await getConditions('companion', compId);
        // Combat item 8: a deafened companion auto-fails hearing
        // checks, like the PC branch of the ROLL_REQUEST handler.
        if (hearing && compConds.map((c) => normalizeConditionKey(c)).includes('deafened')) {
          const charRow = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
          const rollId = await logRoll({
            sessionId, campaignId: charRow?.campaign_id ?? null, characterId,
            actorType: modInfo.actorType, actorName,
            checkKind: kind, checkName: name, dc, modifier: modInfo.modifier,
            dice: null, takenDie: null, total: null, outcome: 'failure',
            source: 'auto', context: 'auto-fail: deafened (hearing check)'
          });
          return { rollId, actor: actorName, actorType: modInfo.actorType, check: name,
                   kind, dc, modifier: modInfo.modifier, dice: null, takenDie: null,
                   total: null, outcome: 'failure', autoFail: true, conditions: ['deafened'] };
        }
        const fx = conditionRollEffects(compConds, kind, name);
        if (fx.autoFail) {
          const charRow = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
          const rollId = await logRoll({
            sessionId, campaignId: charRow?.campaign_id ?? null, characterId,
            actorType: modInfo.actorType, actorName,
            checkKind: kind, checkName: name, dc, modifier: modInfo.modifier,
            dice: null, takenDie: null, total: null, outcome: 'failure',
            source: 'auto', context: `auto-fail: ${fx.reasons.join(', ')}`
          });
          return { rollId, actor: actorName, actorType: modInfo.actorType, check: name,
                   kind, dc, modifier: modInfo.modifier, dice: null, takenDie: null,
                   total: null, outcome: 'failure', autoFail: true, conditions: fx.reasons };
        }
        const { clumsyAt, lostAt } = await import('./magicItemDiscoveryService.js');
        if (fx.disadvantage || await clumsyAt('companion', compId, name) || await lostAt('companion', compId, name, looks)) effAdvantage = mergeAdvantageState(effAdvantage, 'disadvantage');
        penalty = (fx.penalty || 0) + (kind === 'save' ? banePenalty(compConds) : 0);
        // light-and-components: the companion's own eyes in this room's light.
        if (isSightPerception(kind, name, { hearing, sense })) {
          const lit = await perceptionLight({ characterId, sessionId, kind: 'companion', id: compId, distance });
          if (lit.effect === 'unseen') {
            const charRow = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
            const rollId = await logRoll({
              sessionId, campaignId: charRow?.campaign_id ?? null, characterId,
              actorType: modInfo.actorType, actorName,
              checkKind: kind, checkName: name, dc, modifier: modInfo.modifier,
              dice: null, takenDie: null, total: null, outcome: 'failure',
              source: 'auto', context: `auto-fail: ${lit.reason}`
            });
            return { rollId, actor: actorName, actorType: modInfo.actorType, check: name,
                     kind, dc, modifier: modInfo.modifier, dice: null, takenDie: null,
                     total: null, outcome: 'failure', autoFail: true, conditions: [lit.reason] };
          }
          if (lit.effect === 'disadvantage') {
            effAdvantage = mergeAdvantageState(effAdvantage, 'disadvantage');
            context = [context, lit.reason].filter(Boolean).join('; ');
          }
        }
        // Family 6: subclass save modifiers for the companion, beside
        // the condition effects above (same algebra). Auto-fail already
        // returned above, so these can never resurrect an impossible roll.
        if (kind === 'save') {
          try {
            const compRow = await dbGet('SELECT companion_class, companion_level FROM companions WHERE id = ?', [compId]);
            const abilityKey = abilityKeyFromName(name);
            const saves = CLASS_SAVE_PROFICIENCIES[(compRow?.companion_class || '').toLowerCase()] || [];
            const sub = await subclassSaveEffectsForActor('companion', compId, {
              kind, name, isSpellSave: false, saveVsCondition: against,
              saveProficient: abilityKey ? saves.includes(abilityKey) : false,
              level: Number(compRow?.companion_level || 1),
            });
            if (sub.advantage) effAdvantage = mergeAdvantageState(effAdvantage, 'advantage');
            subBonus = sub.bonus || 0;
            subBonusDice = sub.bonusDice || null;
            subReasons = sub.reasons || [];
            if (subBonusDice) subBonusDiceTotal = rollSubBonusDice(subBonusDice);
          } catch { /* subclass effects are best-effort */ }
        }
      }
    } catch { /* conditions are best-effort */ }
  }
  // Combat item 8: a deafened enemy auto-fails hearing checks too.
  // Resolve from the LIVE encounter, not from the bestiary-derived
  // actorType: combat mooks carry DM-given names (GobA, ...) that
  // never match a bestiary key, so gating on actorType === 'enemy'
  // silently skipped every such enemy (item-8 gate run 2).
  // Best-effort: an unresolvable enemy falls through to a normal roll.
  if (hearing && sessionId) {
    try {
      const { getCurrentEncounterSeq, findActiveEnemy } = await import('./enemyCombatService.js');
      const seq = await getCurrentEncounterSeq(sessionId);
      const enemy = seq ? await findActiveEnemy(sessionId, seq, actorName) : null;
      if (enemy) {
        const enemyConds = await getConditions('enemy', enemy.id);
        if (enemyConds.map((c) => normalizeConditionKey(c)).includes('deafened')) {
          const charRow = characterId ? await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]) : null;
          const rollId = await logRoll({
            sessionId, campaignId: charRow?.campaign_id ?? null, characterId,
            actorType: modInfo.actorType, actorName,
            checkKind: kind, checkName: name, dc, modifier: modInfo.modifier,
            dice: null, takenDie: null, total: null, outcome: 'failure',
            source: 'auto', context: 'auto-fail: deafened (hearing check)'
          });
          return { rollId, actor: actorName, actorType: modInfo.actorType, check: name,
                   kind, dc, modifier: modInfo.modifier, dice: null, takenDie: null,
                   total: null, outcome: 'failure', autoFail: true, conditions: ['deafened'] };
        }
      }
    } catch { /* best-effort; fall through to the normal roll */ }
  }
  // feat-addition-14: a flat feat bonus (Sage Advice) rides the subclass
  // bonus slot, so the log's total = takenDie + modifier still holds.
  // Cover helps a Dexterity save as it helps armour class.
  if (kind === 'save' && /^dex/i.test(String(name))) {
    const behind = await partySaveCover(sessionId, actorName);
    if (behind) { featBonus += behind; featReason = [featReason, `cover +${behind}`].filter(Boolean).join('; '); }
  }
  if (featBonus) {
    subBonus += featBonus;
    if (featReason) { subReasons = [...subReasons, featReason]; context = [context, featReason].filter(Boolean).join('; '); }
  }
  const lucky = async (rolled) => {
    if (!speciesActor) return rolled;
    const { luckyDie } = await import('./speciesTraitService.js');
    return rolled.map((d) => luckyDie(speciesActor, d));
  };
  // arcana-spells-feats: running spells and feats around whoever this is.
  let dieFloor = 0;
  try {
    const who = modInfo.actorType === 'companion' && characterId ? { kind: 'companion', id: await findCompanionIdByName(characterId, actorName) } : await enemyCalled(sessionId, actorName);
    if (who?.id) {
      const { auraOfEvasion, influenceFloor } = await import('./activeSpellService.js');
      if (kind === 'save' && /^dex/i.test(String(name)) && await auraOfEvasion(who.kind, who.id, sessionId)) { effAdvantage = mergeAdvantageState(effAdvantage, 'advantage'); context = [context, 'Aura of Evasion'].filter(Boolean).join('; '); }
      if (kind !== 'save') dieFloor = await influenceFloor(sessionId, who.kind, who.id, name);
      const { featRollEffects, featCheckDie } = await import('./magicFeatService.js');
      const mf = await featRollEffects(sessionId, who.kind, who.id, { kind, name, against });
      for (const m of mf.modes) { effAdvantage = mergeAdvantageState(effAdvantage, m.mode); context = [context, m.reason].filter(Boolean).join('; '); }
      const worn = who.kind === 'companion' ? await (await import('./arcanaItemService.js')).checkHelp('companion', who.id, { check: kind, name, proficient: modInfo.proficient }) : null;
      if (worn?.advantage) { effAdvantage = mergeAdvantageState(effAdvantage, 'advantage'); context = [context, worn.advantage].filter(Boolean).join('; '); }
      if (worn?.bonus) { subBonus += worn.bonus; subReasons = [...subReasons, ...worn.why]; }
      dieFloor = Math.max(dieFloor, worn?.floor || 0);
      const lifted = who.kind === 'companion' ? await subclassLift('companion', who.id, kind, name) : null;
      if (lifted) { effAdvantage = mergeAdvantageState(effAdvantage, 'advantage'); context = [context, lifted].filter(Boolean).join('; '); }
      const extra = who.kind === 'companion' ? await featCheckDie('companion', who.id, { kind, name }) : null;
      if (extra) { const n = roll(4, 1, { reason: extra.label }).total; subBonus += n; subReasons = [...subReasons, `${extra.label} +${n}`]; }
    }
  } catch (e) { console.error('[rolls] running spells and feats failed:', e.message); }
  let dice = effAdvantage ? [rollD20(`roll-request:${actorName}`), rollD20(`roll-request:${actorName}`)]
                          : [rollD20(`roll-request:${actorName}`)];
  dice = await lucky(dice);
  let res = resolveDice({ dice, modifier: modInfo.modifier + penalty + subBonus + subBonusDiceTotal, dc, advantage: effAdvantage, floor: dieFloor });
  const character = characterId
    ? await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId])
    : null;
  let rollId = await logRoll({
    sessionId, campaignId: character?.campaign_id ?? null, characterId,
    actorType: modInfo.actorType, actorName,
    checkKind: kind, checkName: name, dc, modifier: modInfo.modifier + penalty + subBonus + subBonusDiceTotal,
    dice, takenDie: res.takenDie, total: res.total, outcome: res.outcome,
    source: 'server', context
  });
  // D4: Heroic Inspiration reroll for a server-rolled companion. The
  // pool spends first (fail-closed: no pool, no reroll); the new roll
  // stands even if lower, and the first roll stays in roll_log as
  // history. One reroll per roll — the spend enforces it (max 1).
  let firstRoll = null;
  if (rerollWithHeroic && modInfo.actorType === 'companion' && characterId) {
    try {
      const compId = await findCompanionIdByName(characterId, actorName);
      if (compId) {
        const spent = await spendHeroicInspiration('companion', compId);
        if (spent.success) {
          const dice2 = await lucky(effAdvantage ? [rollD20(`roll-request:${actorName}`), rollD20(`roll-request:${actorName}`)]
                                                 : [rollD20(`roll-request:${actorName}`)]);
          const bonusDice2 = rollSubBonusDice(subBonusDice);
          const res2 = resolveDice({ dice: dice2, modifier: modInfo.modifier + penalty + subBonus + bonusDice2, dc, advantage: effAdvantage, floor: dieFloor });
          const rollId2 = await logRoll({
            sessionId, campaignId: character?.campaign_id ?? null, characterId,
            actorType: modInfo.actorType, actorName,
            checkKind: kind, checkName: name, dc, modifier: modInfo.modifier + penalty + subBonus + bonusDice2,
            dice: dice2, takenDie: res2.takenDie, total: res2.total, outcome: res2.outcome,
            source: 'server', context: [context, 'Heroic Inspiration reroll — the new roll stands'].filter(Boolean).join('; ')
          });
          firstRoll = { rollId, dice, takenDie: res.takenDie, total: res.total, outcome: res.outcome };
          dice = dice2; res = res2; rollId = rollId2; subBonusDiceTotal = bonusDice2;
        }
      }
    } catch { /* a failed reroll leaves the first roll standing */ }
  }
  // HB-EXHAUSTION-COIN: a companion who said they would push through pays only if the die calls for it.
  let forcedPass = false;
  if (dc != null && modInfo.actorType === 'companion' && characterId) {
    const compId = await findCompanionIdByName(characterId, actorName);
    const use = compId ? await companionPush(compId, { takenDie: res.takenDie, failed: ['failure', 'critical_failure'].includes(res.outcome) }) : null;
    if (use === 'pass') {
      forcedPass = true;
      res = { ...res, outcome: 'success' };
      await dbRun('UPDATE roll_log SET outcome = ? WHERE id = ?', ['success', rollId]);
    } else if (use === 'reroll') {
      const dice2 = await lucky(effAdvantage ? [rollD20(`roll-request:${actorName}`), rollD20(`roll-request:${actorName}`)]
                                             : [rollD20(`roll-request:${actorName}`)]);
      const res2 = resolveDice({ dice: dice2, modifier: modInfo.modifier + penalty + subBonus + subBonusDiceTotal, dc, advantage: effAdvantage, floor: dieFloor });
      firstRoll = { rollId, dice, takenDie: res.takenDie, total: res.total, outcome: res.outcome };
      rollId = await logRoll({
        sessionId, campaignId: character?.campaign_id ?? null, characterId,
        actorType: modInfo.actorType, actorName,
        checkKind: kind, checkName: name, dc, modifier: modInfo.modifier + penalty + subBonus + subBonusDiceTotal,
        dice: dice2, takenDie: res2.takenDie, total: res2.total, outcome: res2.outcome,
        source: 'server', context: [context, 'rolled again for a level of exhaustion'].filter(Boolean).join('; ')
      });
      dice = dice2; res = res2;
    }
  }
  if (kind === 'save' && !forcedPass && /failure/.test(res.outcome)) await noteFailure(sessionId, { actor: actorName, kind, modifier: res.total - res.takenDie, total: res.total, takenDie: res.takenDie, dc, against });
  return { rollId, actor: actorName, actorType: modInfo.actorType, check: name,
           kind, dc, modifier: modInfo.modifier, penalty, subclassBonus: subBonus,
           subclassBonusDice: subBonusDiceTotal || null, subclassReasons: subReasons,
           dice, ...res, ...(forcedPass ? { forcedPass: true } : {}), ...(firstRoll ? { rerolled: true, firstRoll } : {}) };
}

/** Silent passive check for the PC (sleeping, unaware): no dice, no crits —
 *  the passive score meets the DC or it doesn't. Logged either way. */
export async function checkPassive({ sessionId = null, characterId, skillName, dc, context = null }) {
  const mod = await getPcCheckModifier(characterId, 'skill', skillName);
  if (!mod) return null;
  let passive = 10 + mod.modifier;
  let unseen = false;
  if (isSightPerception('skill', skillName, {})) {
    const lit = await perceptionLight({ characterId, sessionId });
    if (lit.effect !== 'none') passive -= DIM_PASSIVE_PENALTY;
    unseen = lit.effect === 'unseen';
    if (lit.reason) context = [context, lit.reason].filter(Boolean).join('; ');
  }
  const outcome = !unseen && passive >= dc ? 'passive_success' : 'passive_failure';
  const character = await dbGet('SELECT name, campaign_id FROM characters WHERE id = ?', [characterId]);
  const rollId = await logRoll({
    sessionId, campaignId: character?.campaign_id ?? null, characterId,
    actorType: 'pc', actorName: character?.name ?? 'Player',
    checkKind: 'passive', checkName: skillName, dc, modifier: mod.modifier,
    dice: null, takenDie: null, total: passive, outcome, source: 'passive', context
  });
  return { rollId, passive, dc, outcome, check: skillName };
}

// ---------------------------------------------------------------------------
// Outcome text for the DM (injected as a system fact next turn)
// ---------------------------------------------------------------------------

export function formatRollOutcomeBlock(o) {
  if (!o) return '';
  if (o.autoFail) {
    return `\n\n══════════════ ROLL RESULT (system — this outcome is fact) ══════════════\n` +
      `${o.actor ? `${o.actor} — ` : ''}${o.check} ${o.kind}: AUTO-FAIL — ${(o.conditions || []).join(', ')} makes success impossible; no roll was made. FAILURE — narrate it not working; the fiction moves on with that fact.\n` +
      `═══════════════════════════════════════════════════════════════════════\n`;
  }
  const modStr = o.modifier >= 0 ? `+${o.modifier}` : `${o.modifier}`;
  const penStr = o.penalty ? ` ${o.penalty}` : '';
  const diceStr = Array.isArray(o.dice) ? o.dice.join(', ') : o.dice;
  // Asking something of somebody, or reading them, comes out by its own rules (socialCheckService).
  if (o.told) {
    return `\n\n══════════════ ROLL RESULT (system — this outcome is fact) ══════════════\n${o.told}\n` +
      `═══════════════════════════════════════════════════════════════════════\n`;
  }
  let verdict = neededVerdict(o);
  if (!verdict) switch (o.outcome) {
    case 'critical_success':
      verdict = 'CRITICAL SUCCESS (natural 20) — it works, and something beyond the ask goes right: narrate a miraculous bonus.';
      break;
    case 'critical_failure':
      verdict = 'CRITICAL FAILURE (natural 1) — it fails completely: attach a real consequence (often comical) and narrate it.';
      break;
    case 'success':
      verdict = 'SUCCESS — narrate it working.';
      break;
    default:
      verdict = 'FAILURE — narrate it not working; the fiction moves on with that fact.';
  }
  // Worked at a cost: the sum is left out, since a total under the number reads as a miss and gets told as one.
  const sum = costly(o) ? '' : ` rolled [${diceStr}] → ${o.takenDie} ${modStr}${penStr} = ${o.total} vs DC ${o.dc}.`;
  return `\n\n══════════════ ROLL RESULT (system — this outcome is fact) ══════════════\n` +
    `${o.actor ? `${o.actor} — ` : ''}${o.check} check:${sum}\n${verdict}\n` +
    (o.heroicInspiration?.available
      ? 'The player holds Heroic Inspiration and did not spend it on this roll: the result stands.\n'
      : '') +
    `═══════════════════════════════════════════════════════════════════════\n`;
}

// ---------------------------------------------------------------------------
// Marker handler
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Help for ability checks (Tier 3 follow-up, audit item 2): the
// working-together rule, mechanized. HELP_CHECK stores one pending
// help per ally (latest wins) under the ally's ledger key, in the
// same action-state home as combat Help (actionStateService — its
// session_config fallback covers checks outside combat, where no
// turn-state row exists). A stored help grants advantage on the
// ally's next MATCHING ability check and is spent on that roll,
// whether the final mode cancels to straight or not. It never
// applies to saving throws (the book's Help is for ability checks
// only), never matches a different check (an unrelated check
// neither uses nor spends it), and is never spent on an auto-fail
// (no roll happened). Helper and ally must both be party members
// (PC/companions); NPC allies are a later extension. HELP_CHECK is
// NOT turn-gated: working together is not the combat Help action.
// ---------------------------------------------------------------------------
/** What the main story waits on in this check, or null: an ordinary one. Never a save, and never talk. */
async function neededHere(context, parsed, kind) {
  if (!parsed?.Needed || kind === 'save') return null;
  const { isInsight, socialSkill } = await import('./socialCheckService.js');
  if (socialSkill(parsed.Skill) || isInsight(kind, parsed.Skill)) return null;
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]);
  const needed = await neededFor(pc?.campaign_id, parsed.Needed);
  if (needed) console.log(`[check] session ${context.sessionId}: the story waits on this one (${needed.quest}: ${needed.what})`);
  return needed;
}

async function currentCheckEncounter(sessionId) {
  try {
    const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
    return (await getCurrentEncounterSeq(sessionId)) || 0;
  } catch { return 0; }
}

export async function resolveCheckParty(context, rawName) {
  const wanted = String(rawName || '').trim();
  if (!wanted) return null;
  const character = context.characterId
    ? await dbGet('SELECT id, name, nickname FROM characters WHERE id = ?', [context.characterId])
    : null;
  if (character && isPlayerRef(wanted, character.name, character.nickname)) {
    return { kind: 'player', id: character.id, key: await ledgerKeyForPlayer(character.id), name: character.name };
  }
  const comp = await dbGet(
    `SELECT c.id, c.npc_id, n.name FROM companions c JOIN npcs n ON c.npc_id = n.id
     WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?) LIMIT 1`,
    [context.characterId, wanted]);
  if (comp) return { kind: 'companion', id: comp.id, key: await ledgerKeyForCompanion(comp), name: comp.name };
  return null;
}

/** Read-only: does the player hold a HELP_CHECK that would apply to this
 *  check? A companion helping the player look is a declared, active check
 *  — the Perception-bank guard lets it roll openly. */
async function pcHasCheckHelp(context, kind, name) {
  try {
    const enc = await currentCheckEncounter(context.sessionId);
    const entry = await getEntry(context.sessionId, enc, await ledgerKeyForPlayer(context.characterId));
    const stored = entry?.checkHelp;
    if (!stored) return false;
    return !stored.scope || (stored.scope.kind === kind && stored.scope.name === String(name).trim().toLowerCase());
  } catch { return false; }
}

async function consumeCheckHelp(context, actor, isPc, kind, name) {
  if (kind === 'save') return null;
  try {
    let allyKey = null;
    if (isPc) {
      allyKey = await ledgerKeyForPlayer(context.characterId);
    } else {
      const compId = await findCompanionIdByName(context.characterId, actor);
      if (!compId) return null;
      const row = await dbGet('SELECT npc_id FROM companions WHERE id = ?', [compId]);
      if (!row) return null;
      allyKey = await ledgerKeyForCompanion({ id: compId, npc_id: row.npc_id });
    }
    const enc = await currentCheckEncounter(context.sessionId);
    const entry = await getEntry(context.sessionId, enc, allyKey);
    const stored = entry.checkHelp;
    if (!stored) return null;
    if (stored.scope && (stored.scope.kind !== kind || stored.scope.name !== String(name).trim().toLowerCase())) return null;
    await clearField(context.sessionId, enc, allyKey, 'checkHelp');
    return { reason: `Help from ${stored.helperName || 'an ally'}` };
  } catch { return null; }
}

// Dodge + Dexterity saves (audit item 5): a dodging creature rolls
// DEX saves with advantage. Read-only — Dodge lasts until the
// dodger's next turn no matter how many saves they make, unlike
// Help/Hidden which are consumed. Combat-only: no live encounter,
// no dodge. Saves only: a Dexterity check is not a save.
async function dodgeAdvantage(context, actor, isPc, kind, name) {
  if (kind !== 'save') return null;
  if (!['dexterity', 'dex'].includes(String(name).trim().toLowerCase())) return null;
  try {
    const enc = await currentCheckEncounter(context.sessionId);
    if (!enc) return null;
    let key = null;
    if (isPc) {
      key = await ledgerKeyForPlayer(context.characterId);
    } else {
      const party = await resolveCheckParty(context, actor);
      if (party) key = party.key;
      else {
        const { findActiveEnemy } = await import('./enemyCombatService.js');
        const { combatFallbackId } = await import('./worldIdService.js');
        const enemy = await findActiveEnemy(context.sessionId, enc, actor);
        if (!enemy) return null;
        key = combatFallbackId(context.sessionId, enc, enemy.id);
      }
    }
    const entry = await getEntry(context.sessionId, enc, key);
    return entry.dodge ? { reason: 'Dodging' } : null;
  } catch { return null; }
}

/** The player's own declared search: these still roll Perception openly. */
const ACTIVE_SEARCH_RE = /\b(search(?:es|ing)?|look(?:s|ing)? (?:for|around|closely)|inspect(?:s|ing)?|examin(?:e|es|ing)|scan(?:s|ning)?|check(?:s|ing)? (?:for|the|around)|listen(?:s|ing)?|peer(?:s|ing)?|keep (?:an|my) eye)\b/i;

/** The auto-success result, or null when the check rolls as usual. */
async function aspectAutoSuccess(context, { kind, name, dc, actor, target }) {
  if (kind !== 'skill' || !/^intimidation$/i.test(String(name).trim()) || !target || !context.characterId) return null;
  const character = await dbGet('SELECT name, nickname, campaign_id FROM characters WHERE id = ?', [context.characterId]);
  const isPc = isPlayerRef(actor, character?.name, character?.nickname);
  const id = isPc ? context.characterId : await findCompanionIdByName(context.characterId, actor).catch(() => null);
  if (!id) return null;
  const { aspectIntimidationLimit } = await import('./speciesTraitService.js');
  const limit = await aspectIntimidationLimit(context.sessionId, isPc ? 'player' : 'companion', id);
  if (limit == null) return null;
  // Only a creature the engine has a Challenge Rating for.
  const { getCurrentEncounterSeq, findActiveEnemy } = await import('./enemyCombatService.js');
  const seq = await getCurrentEncounterSeq(context.sessionId);
  const enemy = seq ? await findActiveEnemy(context.sessionId, seq, target) : null;
  if (!enemy) return null;
  const { enemyCr } = await import('./enemySpellService.js');
  const raw = await enemyCr(enemy);
  const [top, bottom] = String(raw ?? '').split('/').map(Number);
  const cr = raw == null || raw === '' ? NaN : bottom ? top / bottom : top;
  if (!Number.isFinite(cr) || cr > limit) return null;
  const who = isPc ? character?.name ?? 'Player' : actor;
  await logRoll({
    sessionId: context.sessionId, campaignId: character?.campaign_id ?? null, characterId: context.characterId,
    actorType: isPc ? 'pc' : 'companion', actorName: who, checkKind: kind, checkName: name, dc,
    modifier: 0, dice: null, takenDie: null, total: null, outcome: 'success', source: 'auto',
    context: `auto-success: Dragon Aspect against ${enemy.name} (CR ${raw})`,
  });
  return {
    type: 'roll_request', success: true, autoSuccess: true, actor: who, check: name, outcome: 'success',
    line: `⚙ Dragon Aspect: ${who}'s Intimidation of ${enemy.name} succeeds — no roll needed.`,
    systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${who}'s Intimidation of ${enemy.name} SUCCEEDS automatically (Dragon Aspect). No roll was asked for. Narrate the success.`,
  };
}

registerMarkerHandler('ROLL_REQUEST', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const kind = parsed?.Skill ? 'skill' : parsed?.Save ? 'save' : parsed?.Ability ? 'ability' : null;
    const name = parsed?.Skill || parsed?.Save || parsed?.Ability || null;
    const dc = Number(parsed?.DC);
    if (!kind || !name || !Number.isFinite(dc)) {
      return { type: 'roll_request', success: false, reason: 'ROLL_REQUEST needs exactly one of Skill/Ability/Save and a numeric DC' };
    }
    const advantage = parsed?.Advantage ? 'advantage' : parsed?.Disadvantage ? 'disadvantage' : null;
    const advantageReason = parsed?.Advantage || parsed?.Disadvantage || null;
    const actor = (parsed?.Actor || 'Player').trim();

    // loot-systems-review: a roll at a chest that is on record is that chest's own.
    if (kind !== 'save') {
      const { lockFromRoll } = await import('./lootSearchService.js');
      const lock = await lockFromRoll({ name, dc, actor, looks: parsed?.Looks }, context);
      if (lock) return { ...lock, type: 'roll_request', actor, check: name };
    }

    // HOMEBREW ancestry feat Dragon Aspect: while it runs, Intimidation
    // succeeds outright against a creature of low enough Challenge Rating.
    const cowed = await aspectAutoSuccess(context, { kind, name, dc, actor, target: parsed?.Target });
    if (cowed) return cowed;

    // PC actors: the session character, addressed as Player/PC or by name.
    const character = context.characterId
      ? await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [context.characterId])
      : null;
    const isPc = isPlayerRef(actor, character?.name, character?.nickname);

    if (isPc) {
      // hide-player-roll: the Stealth die for a waiting Hide is already asked
      // for. A second ask would replace it and drop the attack waiting on it.
      if (kind === 'skill' && /^stealth$/i.test(String(name).trim())) {
        const cfg = await readSessionConfig(context.sessionId);
        if (cfg.pendingHide && cfg.pendingRoll?.effectKey === cfg.pendingHide.key) {
          return { type: 'roll_request', success: true, pending: true, alreadyAsked: true };
        }
      }
      // Perception bank guard (player-rolls-out-of-combat, item 4; live
      // probe 2026-11-23): while the player holds a banked Perception
      // number in the active dungeon, an open Perception request for
      // something hidden IS the tell the bank removes. Refused, with a
      // note telling the DM to read the bank. The player's own declared
      // search still rolls openly (the pre-roll design keeps active
      // searches on ROLL_REQUEST).
      // A hearing-tagged request (listening for the patrol) is not the
      // hidden layer, and a deafened roller auto-fails it below.
      // feat-addition-14: a Hound scent check is a declared sense, like a
      // hearing-tagged one — it rolls openly.
      if (isSightPerception(kind, name, { hearing: parsed?.Hearing, sense: parsed?.Sense, feat: parsed?.Feat })
          && !ACTIVE_SEARCH_RE.test(String(context.playerAction || ''))
          && !(await pcHasCheckHelp(context, kind, name))) {
        const { pcCoveredByBank, getActiveDungeon, bankAtDoor } = await import('./perceptionPreRollService.js');
        // No bank anywhere yet (PM decision, Muse 2026-11-23): the first
        // open Perception ask opens one — refused, and the player is asked
        // for their 3 numbers for this place instead; the DM reads the
        // bank once they are in.
        if (!(await getActiveDungeon(context.sessionId))) {
          const here = await dbGet('SELECT current_location FROM characters WHERE id = ?', [context.characterId]).catch(() => null);
          const place = String(here?.current_location || '').trim() || 'this place';
          const opened = await bankAtDoor({ sessionId: context.sessionId, characterId: context.characterId, dungeon: place });
          if (opened?.success) {
            try {
              const cfg = await readSessionConfig(context.sessionId);
              if (cfg.pendingRoll?.bank === 'perception') { cfg.pendingRoll.trigger = 'first_ask'; await writeSessionConfig(context.sessionId, cfg); }
            } catch { /* the bank ask stands either way */ }
            return {
              type: 'roll_request', success: false, refusedBankedPerception: true, openedBank: place,
              reason: 'no Perception bank yet — the engine asked the player for their banked numbers instead',
              systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Your Perception ROLL_REQUEST was NOT sent. The party had no banked Perception, so the engine is asking ${character?.name || 'the player'} for their three Perception numbers for ${place} instead. Once they are in, read the bank in secret for what you meant to check: [PERCEPTION_USE: Target="${character?.name || 'Player'}" Trigger="trap|secret_door|stealthed_enemy" DC=${dc}]. Never ask an open Perception roll for something hidden; do not mention any roll or number.`
            };
          }
        }
        if (await pcCoveredByBank(context.sessionId)) {
          return {
            type: 'roll_request', success: false, refusedBankedPerception: true,
            reason: 'the player holds a banked Perception number in this dungeon',
            systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Your Perception ROLL_REQUEST was NOT sent — ${character?.name || 'the player'} holds a banked Perception number in this dungeon, and asking for a roll tells them something is hidden. Read the bank in secret instead: [PERCEPTION_USE: Target="${character?.name || 'Player'}" Trigger="trap|secret_door|stealthed_enemy" DC=${dc}]. Do not mention any roll or number.`
          };
        }
      }
      // Conditions (v1.0.190): paralyzed / stunned / unconscious /
      // petrified auto-fail STR and DEX saves. No pending roll — there
      // are no dice for the player to report. The outcome is logged and
      // stashed like a server roll so the DM gets it as fact next turn.
      try {
        const pcFx = conditionRollEffects(await getConditions('player', context.characterId), kind, name);
        if (pcFx.autoFail) {
          const mod = await getPcCheckModifier(context.characterId, kind, name);
          if (!mod) return { type: 'roll_request', success: false, reason: `unknown ${kind}: ${name}` };
          const charRow = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]);
          const rollId = await logRoll({
            sessionId: context.sessionId, campaignId: charRow?.campaign_id ?? null,
            characterId: context.characterId,
            actorType: 'pc', actorName: character?.name ?? 'Player',
            checkKind: kind, checkName: name, dc,
            modifier: mod.modifier, dice: null, takenDie: null, total: null,
            outcome: 'failure', source: 'auto',
            context: `auto-fail: ${pcFx.reasons.join(', ')}`
          });
          const outcomeObj = { rollId, autoFail: true, actor: character?.name ?? 'Player',
            check: name, kind, dc, modifier: mod.modifier, conditions: pcFx.reasons, outcome: 'failure' };
          try {
            const cfg = await readSessionConfig(context.sessionId);
            const prior = Array.isArray(cfg.recentRolls) ? cfg.recentRolls : [];
            cfg.recentRolls = [...prior, outcomeObj].slice(-5);
            await writeSessionConfig(context.sessionId, cfg);
          } catch { /* best-effort — the roll is still in roll_log */ }
          return { type: 'roll_request', success: true, pending: false, ...outcomeObj };
        }
      } catch { /* condition lookup is best-effort; fall through to the normal pending roll */ }
      // Combat item 8: a deafened PC auto-fails hearing-tagged
      // checks — no pending roll, no dice to report. Placed after
      // the save auto-fail above (same never-spends-help rule).
      if (parsed?.Hearing === true || ['true', 'yes', '1'].includes(String(parsed?.Hearing || '').toLowerCase().trim())) {
        try {
          const pcConds = await getConditions('player', context.characterId);
          if (pcConds.map((c) => normalizeConditionKey(c)).includes('deafened')) {
            const mod = await getPcCheckModifier(context.characterId, kind, name);
            if (!mod) return { type: 'roll_request', success: false, reason: `unknown ${kind}: ${name}` };
            const charRow = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]);
            const rollId = await logRoll({
              sessionId: context.sessionId, campaignId: charRow?.campaign_id ?? null,
              characterId: context.characterId,
              actorType: 'pc', actorName: character?.name ?? 'Player',
              checkKind: kind, checkName: name, dc,
              modifier: mod.modifier, dice: null, takenDie: null, total: null,
              outcome: 'failure', source: 'auto',
              context: 'auto-fail: deafened (hearing check)'
            });
            const outcomeObj = { rollId, autoFail: true, actor: character?.name ?? 'Player',
              check: name, kind, dc, modifier: mod.modifier, conditions: ['deafened'], outcome: 'failure' };
            try {
              const cfg = await readSessionConfig(context.sessionId);
              const prior = Array.isArray(cfg.recentRolls) ? cfg.recentRolls : [];
              cfg.recentRolls = [...prior, outcomeObj].slice(-5);
              await writeSessionConfig(context.sessionId, cfg);
            } catch { /* best-effort — the roll is still in roll_log */ }
            return { type: 'roll_request', success: true, pending: false, ...outcomeObj };
          }
        } catch { /* condition lookup is best-effort; fall through */ }
      }
      // light-and-components: sight-based Perception in this room's light.
      // Nothing to see by: no roll. Dim to these eyes: Disadvantage.
      let pcLight = null;
      if (isSightPerception(kind, name, { hearing: parsed?.Hearing, sense: parsed?.Sense, feat: parsed?.Feat })) {
        pcLight = await perceptionLight({ characterId: context.characterId, sessionId: context.sessionId, distance: parsed?.Distance != null ? Number(parsed.Distance) : null });
        if (pcLight.effect === 'unseen') {
          const mod = await getPcCheckModifier(context.characterId, kind, name);
          const charRow = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]);
          const rollId = await logRoll({
            sessionId: context.sessionId, campaignId: charRow?.campaign_id ?? null,
            characterId: context.characterId, actorType: 'pc', actorName: character?.name ?? 'Player',
            checkKind: kind, checkName: name, dc, modifier: mod?.modifier ?? 0, dice: null, takenDie: null, total: null,
            outcome: 'failure', source: 'auto', context: `auto-fail: ${pcLight.reason}`
          });
          const outcomeObj = { rollId, autoFail: true, actor: character?.name ?? 'Player',
            check: name, kind, dc, modifier: mod?.modifier ?? 0, conditions: [pcLight.reason], outcome: 'failure' };
          try {
            const cfg = await readSessionConfig(context.sessionId);
            cfg.recentRolls = [...(Array.isArray(cfg.recentRolls) ? cfg.recentRolls : []), outcomeObj].slice(-5);
            await writeSessionConfig(context.sessionId, cfg);
          } catch { /* best-effort — the roll is still in roll_log */ }
          return { type: 'roll_request', success: true, pending: false, lightUnseen: true, ...outcomeObj,
            line: `⚙ It is too dark for you to see that: your sight-based Perception fails without a roll. A light would change this.` };
        }
      }
      // Pressing somebody about what they avoid is the engine's to judge
      // (campaign-secrets-knowledge): its number replaces the DM's.
      if (kind === 'skill') {
        const { pressFromCheck } = await import('./campaignRevealService.js');
        const press = await pressFromCheck({ sessionId: context.sessionId, characterId: context.characterId, skill: name, playerAction: context.playerAction, target: parsed?.Target });
        if (press) return { type: 'roll_request', success: press.success, pending: !!press.success, press: true, ...(press.success ? {} : { reason: press.lines[0], line: press.lines[0], systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${press.facts[0] || press.lines[0]}` }) };
      }
      // roleplaying-systems-review: what was argued moves the number, and what was asked already
      // is not rolled again. A fight is not a conversation: there a check is an ordinary one.
      let asked = null; let read = null;
      const inFight = !!(await currentCheckEncounter(context.sessionId));
      if (kind === 'skill' && !inFight) {
        const { isInsight, openAsk, openInsight, socialSkill } = await import('./socialCheckService.js');
        if (socialSkill(name)) {
          asked = await openAsk({ sessionId: context.sessionId, characterId: context.characterId, skill: socialSkill(name), parsed, action: context.playerAction || '' });
          if (asked?.refused) return { type: 'roll_request', success: false, socialRefused: true, reason: asked.note, line: asked.line, systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${asked.note}` };
        } else if (isInsight(kind, name)) {
          read = await openInsight({ sessionId: context.sessionId, characterId: context.characterId, parsed, action: context.playerAction || '' });
          if (read?.refused) return { type: 'roll_request', success: false, socialRefused: true, reason: read.note, line: read.line, systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${read.note}` };
        }
      }
      // Help for ability checks: a stored HELP_CHECK grants
      // advantage here and is spent on this roll — placed AFTER
      // the auto-fail branch above, so a roll that never happens
      // never spends the help.
      let pcAdvantage = mergeAdvantageState(advantage, asked?.advantage || null);
      let pcAdvantageReason = [advantageReason, asked?.advantageReason].filter(Boolean).join('; ') || null;
      if (kind !== 'save') {
        const help = await consumeCheckHelp(context, actor, true, kind, name);
        if (help) {
          pcAdvantage = mergeAdvantageState(pcAdvantage, 'advantage');
          pcAdvantageReason = [pcAdvantageReason, help.reason].filter(Boolean).join('; ');
        }
      }
      // Dodge + Dexterity saves: a dodging creature rolls DEX saves
      // with advantage — placed after auto-fail like Help, so a roll
      // that never happens never mentions dodging. Read-only: the
      // dodge flag is never consumed by a save.
      if (kind === 'save') {
        const dodge = await dodgeAdvantage(context, actor, true, kind, name);
        if (dodge) {
          pcAdvantage = mergeAdvantageState(pcAdvantage, 'advantage');
          pcAdvantageReason = [pcAdvantageReason, dodge.reason].filter(Boolean).join('; ');
        }
      }
      if (pcLight?.effect === 'disadvantage') {
        pcAdvantage = mergeAdvantageState(pcAdvantage, 'disadvantage');
        pcAdvantageReason = [pcAdvantageReason, pcLight.reason].filter(Boolean).join('; ');
      }
      // feat-addition-14: Elegant Maneuver's stored advantage is spent on
      // the next Acrobatics/Athletics check (this turn only — the field
      // lapses with the turn), and a Feat= situation applies its rider.
      let featBonus = 0;
      let featNote = null;
      if (kind !== 'save') {
        try {
          const fm = await import('./featMechanicsService.js');
          const em = await fm.consumeElegantManeuver(context.sessionId, context.characterId, kind, name);
          if (em) {
            pcAdvantage = mergeAdvantageState(pcAdvantage, 'advantage');
            pcAdvantageReason = [pcAdvantageReason, em.reason].filter(Boolean).join('; ');
          }
          if (parsed?.Feat) {
            const rider = await fm.judgeFeatRider(context.characterId, parsed.Feat, kind, name, true, context.sessionId);
            if (rider?.applies) {
              if (rider.effect === 'advantage') pcAdvantage = mergeAdvantageState(pcAdvantage, 'advantage');
              if (rider.effect === 'bonus') featBonus += rider.bonus;
              pcAdvantageReason = [pcAdvantageReason, rider.reason].filter(Boolean).join('; ');
            } else if (rider) {
              featNote = `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Feat="${parsed.Feat}" did not apply to this ${name} check — ${rider.reason}. The roll goes ahead without it.`;
            }
          }
        } catch { /* feat riders are best-effort; the roll itself must not fail */ }
      }
      const r = await requestPcRoll({
        sessionId: context.sessionId, characterId: context.characterId,
        kind, name, dc: asked?.dc ?? read?.dc ?? dc, looks: parsed?.Looks || null, advantage: pcAdvantage, advantageReason: pcAdvantageReason, featBonus,
        against: parsed?.Against || null, social: asked?.social || null, insight: read?.insight || null,
        needed: asked || read || inFight ? null : await neededHere(context, parsed, kind)
      });
      if (!r.success) return { type: 'roll_request', success: false, reason: r.reason };
      return { type: 'roll_request', success: true, pending: true, actor: 'Player',
               check: name, kind, modifier: r.pending.modifier, advantage: r.pending.advantage,
               ...(featBonus ? { featBonus } : {}), ...(featNote ? { systemNote: featNote } : {}) };
    }

    // Everyone else rolls server-side, immediately. The outcome is stashed
    // on session_config (recentRolls) so the route can surface it to the
    // DM as a system fact at the start of the next turn — the DM narrates
    // the attempt now and the result when the note arrives.
    // Help for ability checks, companion actors: the same
    // consume-on-the-roll rule (saves never match, so the auto-fail
    // path inside rollForNpc cannot spend a help).
    let npcAdvantage = advantage;
    let npcContext = advantageReason;
    if (kind !== 'save') {
      const help = await consumeCheckHelp(context, actor, false, kind, name);
      if (help) {
        npcAdvantage = mergeAdvantageState(advantage, 'advantage');
        npcContext = [advantageReason, help.reason].filter(Boolean).join('; ');
      }
    }
    // Dodge + Dexterity saves, companion/enemy actors: the same
    // rule through the server roll (rollForNpc merges condition
    // disadvantage with this advantage internally).
    if (kind === 'save') {
      const dodge = await dodgeAdvantage(context, actor, false, kind, name);
      if (dodge) {
        npcAdvantage = mergeAdvantageState(npcAdvantage, 'advantage');
        npcContext = [npcContext, dodge.reason].filter(Boolean).join('; ');
      }
    }
    // feat-addition-14 (Elusive): a creature tracking the player rolls
    // Perception/Survival with disadvantage when the player has Elusive.
    let npcFeatNote = null;
    if (parsed?.Feat && kind !== 'save') {
      try {
        const { judgeFeatRider } = await import('./featMechanicsService.js');
        const rider = await judgeFeatRider(context.characterId, parsed.Feat, kind, name, false);
        if (rider?.applies && rider.effect === 'disadvantage') {
          npcAdvantage = mergeAdvantageState(npcAdvantage, 'disadvantage');
          npcContext = [npcContext, rider.reason].filter(Boolean).join('; ');
        } else if (rider && !rider.applies) {
          npcFeatNote = `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Feat="${parsed.Feat}" did not apply to ${actor}'s ${name} check — ${rider.reason}.`;
        }
      } catch { /* best-effort */ }
    }
    const npcArgs = {
      actorName: actor, kind, name, dc, advantage: npcAdvantage, context: npcContext, against: parsed?.Against || null,
      hearing: parsed?.Hearing === true || ['true', 'yes', '1'].includes(String(parsed?.Hearing || '').toLowerCase().trim()),
      sense: parsed?.Sense || (/^\s*hound\b/i.test(String(parsed?.Feat || '')) ? 'smell' : null),
      distance: parsed?.Distance != null ? Number(parsed.Distance) : null, looks: parsed?.Looks || null
    };
    const r = await rollForNpc({ sessionId: context.sessionId, characterId: context.characterId, ...npcArgs });
    // class-audit gap 8 (Heroic Reroll): remember a companion's roll so a
    // [HEROIC_REROLL: Target="<companion>"] can re-run it.
    if (r?.actorType === 'companion') {
      const needed = await currentCheckEncounter(context.sessionId) ? null : await neededHere(context, parsed, kind);
      if (needed) r.needed = needed;
      try {
        const cfgC = await readSessionConfig(context.sessionId);
        cfgC.lastCompanionRolls = { ...(cfgC.lastCompanionRolls || {}), [actor.toLowerCase()]: { args: npcArgs, at: Date.now(), ...(r.needed ? { needed: r.needed, costly: costly(r) } : {}) } };
        await writeSessionConfig(context.sessionId, cfgC);
      } catch { /* best-effort */ }
    }
    try {
      const cfg = await readSessionConfig(context.sessionId);
      const prior = Array.isArray(cfg.recentRolls) ? cfg.recentRolls : [];
      cfg.recentRolls = [...prior, r].slice(-5);
      await writeSessionConfig(context.sessionId, cfg);
    } catch { /* best-effort — the roll is still in roll_log */ }
    return { type: 'roll_request', success: true, pending: false, ...r, ...(npcFeatNote ? { systemNote: npcFeatNote } : {}) };
  } catch (e) {
    console.error('[rollRequestService] ROLL_REQUEST handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('HELP_CHECK', async (parsed, context) => {
  if (!context?.sessionId || !context?.characterId) return null;
  try {
    const helperRaw = String(parsed?.Helper || '').trim();
    const allyRaw = String(parsed?.Ally || '').trim();
    if (!helperRaw || !allyRaw) return { type: 'help_check', success: false, reason: 'HELP_CHECK needs Helper= and Ally=' };
    const scopeKeys = ['Skill', 'Ability', 'Save'].filter((k) => parsed?.[k]);
    if (scopeKeys.length > 1) return { type: 'help_check', success: false, reason: 'HELP_CHECK takes at most one of Skill=/Ability=/Save=' };
    if (parsed?.Save) return { type: 'help_check', success: false, reason: 'Help applies to ability checks, not saving throws' };
    const helper = await resolveCheckParty(context, helperRaw);
    if (!helper) return { type: 'help_check', success: false, reason: 'HELP_CHECK helper must be a party member' };
    const ally = await resolveCheckParty(context, allyRaw);
    if (!ally) return { type: 'help_check', success: false, reason: 'HELP_CHECK ally must be a party member' };
    const scope = scopeKeys.length
      ? { kind: scopeKeys[0].toLowerCase(), name: String(parsed[scopeKeys[0]]).trim().toLowerCase() }
      : null;
    const enc = await currentCheckEncounter(context.sessionId);
    await setField(context.sessionId, enc, ally.key, 'checkHelp', { helperKey: helper.key, helperName: helper.name, scope });
    // Arcane Safeguard: whoever is helped is sheltered as well.
    const { shelterHelped } = await import('./magicFeatService.js');
    const sheltered = await shelterHelped(helper, ally).catch(() => 0);
    return { type: 'help_check', success: true, helper: helper.name, ally: ally.name, scope,
      ...(sheltered ? { house: true, line: `${helper.name}'s help shelters ${ally.name}: ${sheltered} temporary hit points.`, fact: `${helper.name} helps ${ally.name}, who has Advantage on the check and ${sheltered} temporary hit points` } : {}) };
  } catch (e) {
    console.error('[rollRequestService] HELP_CHECK handler failed:', e.message);
    return null;
  }
});


