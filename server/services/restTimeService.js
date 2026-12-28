/**
 * Rest & Time Service — [REST] and [TIME_ADVANCE] (Phase 1, v1.0.188).
 *
 * Until now, time and rest were narrative: nothing advanced the world
 * clock during play (session end invented 1–3 days from XP-analysis
 * scores — calculateGameTimeAdvance, retired by this build), and rests
 * had no server mechanics at all (the client computed rest effects
 * itself; the server only wrote atmosphere prose around them).
 *
 * Now the DM emits markers and the system owns the facts:
 *
 *   [TIME_ADVANCE: Hours=6 Reason="the road north"]
 *     → world_clock advances via scheduleService; the session's own
 *       elapsedHours accumulates; the outcome surfaces next turn as a
 *       system fact (the ROLL RESULT pattern).
 *
 *   [REST: Type=long] / [REST: Type=short Dice=2 Actor="Lyra"]
 *     → per-actor recovery applied server-side (HP, spell slots, hit
 *       dice), then the clock advances by the rest's duration (8h / 1h).
 *       Short-rest hit dice (Zach's decision, 2026-10-21): Dice= when
 *       the fiction names a count; otherwise auto-spend until the actor
 *       reaches half max HP or runs out of dice.
 *
 * Flashback sessions (dated behind the world clock — the prologue
 * shape): markers accumulate elapsed time on the session but never move
 * the world clock. Detected once per session (the gap between the
 * session's start date and the clock at first marker) and recorded on
 * session_config.clockGapAtStart; the session-end route reads the same
 * facts via sessionEndDays().
 */
import { isPlayerRef } from '../utils/playerName.js';
import { dbGet, dbRun, dbAll } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler as registerMarkerHandler, registerRunsBefore } from './markerPipeline.js';
import { advanceHours, getClock } from './scheduleService.js';
import { daysBetween } from '../config/harptos.js';
import { HIT_DICE, getHitDiceBreakdown } from '../config/levelProgression.js';
import { resetResourcesForRest } from './classFeatureService.js'; // Item 2: rest resets class resources
import { loadArtificerState, saveArtificerState, onLongRest, onShortRest, attunedCount } from './artificerService.js'; // Artificer base class: rest state
import { defaultSpellshotState, onLongRest as spellshotOnLongRest, onShortRest as spellshotOnShortRest } from './spellshotService.js';
import { defaultWardenState, onLongRest as wardenOnLongRest, onShortRest as wardenOnShortRest } from './wardenService.js';
import { defaultMagusState, onLongRest as magusOnLongRest, onShortRest as magusOnShortRest, societyKeyForName, spellcastingAbilityForSociety } from './magusService.js';
import { defaultPugilistState, onLongRest as pugilistOnLongRest, onShortRest as pugilistOnShortRest } from './pugilistService.js';
import { defaultScholarState, onLongRest as scholarOnLongRest, onShortRest as scholarOnShortRest } from './scholarService.js';
import { defaultDuelistState, onLongRest as duelistOnLongRest, onShortRest as duelistOnShortRest } from './duelistService.js';
import { defaultBlackguardState, onLongRest as blackguardOnLongRest, onShortRest as blackguardOnShortRest } from './blackguardService.js';
import { defaultBloodHunterState, onLongRest as bloodHunterOnLongRest, onShortRest as bloodHunterOnShortRest } from './bloodHunterService.js';
import { defaultWarlordState, onLongRest as warlordOnLongRest, onShortRest as warlordOnShortRest } from './warlordService.js';
import { roll } from '../utils/rng.js';
import { easeOnLongRest, exhaustionLevel, getConditions, removeCondition } from './conditionService.js';
import { refillQuivers } from './usageDieService.js';
import { easeByHitDice, endOverheal, REST_DICE_FOR_A_LEVEL } from './lifeHouseRules.js';
import { resetMythicPower } from './mythicService.js'; // Rest consolidation 2026-11-07: long-rest mythic reset (was the deleted sheet route's)
import {
  parseSpellbookState, serializeSpellbookState, pendingMemorizeSwap,
  setPendingMemorizeSwap, alwaysPreparedSpells, applyMemorizeSwap,
  wizardLevelFromClassLevels, arcaneRecoveryBudget, pendingArcaneRecovery,
  setPendingArcaneRecovery, setArcaneRecoveryUsed, arcaneRecoveryMaxSlots,
  applyArcaneRecovery, warlockLevelFromClassLevels, resetPactSlots, resetPactSlotsTracked,
} from './spellbookService.js'; // Rest consolidation 2026-11-07: banked Memorize Swap consume; Arcane Recovery 2026-11-08: banked slot recovery consume + used-flag reset; spellbook follow-ups 2026-11-08: scoped pact-slot reset (D2)
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import { processExposureForSession, processExposure, getColdScene, recoverFrost, formatColdBlock, queuePlayerColdSaves } from './coldExposureService.js';
import { hasShelter } from './weatherService.js';
import { processStableRecoveries } from './healersKitService.js'; // healers-kit-stabilize: 1 HP after 1d4 hours

/** Cold hook guard: own switch, checked at call time (never cached). */
function coldOn() {
  try { return !!FEATURE_FLAGS.COLD_EXPOSURE; } catch { return false; }
}

export const LONG_REST_HOURS = 8;
export const SHORT_REST_HOURS = 1;
const DAY_HOURS = 24;

// ---------------------------------------------------------------------------
// session_config helpers (rollRequestService pattern)
// ---------------------------------------------------------------------------

async function readSessionConfig(sessionId) {
  const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return safeParse(s?.session_config, {});
}

async function writeSessionConfig(sessionId, cfg) {
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?',
    [JSON.stringify(cfg), sessionId]);
}

async function stashTimeEvent(sessionId, evt) {
  if (!sessionId) return;
  try {
    const cfg = await readSessionConfig(sessionId);
    const prior = Array.isArray(cfg.recentTimeEvents) ? cfg.recentTimeEvents : [];
    cfg.recentTimeEvents = [...prior, evt].slice(-5);
    await writeSessionConfig(sessionId, cfg);
  } catch { /* best-effort — the state changes already landed */ }
}

// ---------------------------------------------------------------------------
// Hit-dice pools — JSON breakdowns like {"d10": 4} (levelProgression shape)
// ---------------------------------------------------------------------------

export function parseDicePool(json) {
  const raw = safeParse(json, {});
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) {
    const n = Number(v) || 0;
    if (n > 0) out[k] = n;
  }
  return out;
}

export function totalDice(pool) {
  return Object.values(pool || {}).reduce((a, b) => a + b, 0);
}

function dieSides(dieKey) {
  return parseInt(String(dieKey).replace(/^d/i, ''), 10) || 8;
}

/** Expand a {die: count} map into a list of dice, largest first. */
function diceList(map) {
  const list = [];
  for (const [die, count] of Object.entries(map || {})) {
    for (let i = 0; i < count; i++) list.push(die);
  }
  return list.sort((a, b) => dieSides(b) - dieSides(a));
}

function availableDice(pool, used) {
  const out = {};
  for (const [die, count] of Object.entries(pool || {})) {
    const left = count - (used?.[die] || 0);
    if (left > 0) out[die] = left;
  }
  return out;
}

/**
 * Spend hit dice for one actor (rolls server-side). With diceCount, spend
 * exactly that many (bounded by availability and missing HP). Without,
 * auto-spend until the actor reaches half max HP or runs out of dice.
 * Each die heals roll + CON modifier, floored at 0 per die, capped at
 * max HP. Pure apart from the rng — exported for tests.
 */
export function spendHitDice({ pool, used, conMod, currentHp, maxHp, diceCount = null, atLeast = 0 }) {
  const avail = diceList(availableDice(pool, used));
  const half = Math.ceil(maxHp / 2);
  const spent = {};
  const rolls = [];
  let hp = currentHp;
  let healed = 0;
  const limit = diceCount != null
    ? Math.min(Math.max(0, Math.trunc(diceCount) || 0), avail.length)
    : avail.length;
  atLeast = Math.min(atLeast, limit);
  for (let i = 0; i < limit; i++) {
    // atLeast: dice spent to clear exhaustion go even when there is nothing left to heal.
    if (i >= atLeast && hp >= maxHp) break;
    if (i >= atLeast && diceCount == null && hp >= half) break;
    const die = avail[i];
    const r = roll(dieSides(die), 1, { reason: 'hit-die' }).total;
    const applied = Math.min(Math.max(0, r + conMod), maxHp - hp);
    hp += applied;
    healed += applied;
    spent[die] = (spent[die] || 0) + 1;
    rolls.push({ die, roll: r, healed: applied });
  }
  return { spent, rolls, healed, newHp: hp };
}

/**
 * Settle the player's reported Hit Dice (player-rolls-out-of-combat,
 * item 1). `numbers` are the faces the player rolled, in the order the
 * ask listed the dice (largest first); a single 0 spends none. The
 * engine adds the CON modifier after the roll: each die heals
 * max(0, roll + CON), capped at max HP, and spending stops at full HP
 * (later dice stay unspent). Reads the live pool, so a die spent
 * elsewhere since the ask is not spent twice. Returns { error } on a
 * bad report, leaving the ask in place for a re-report.
 */
export async function applyReportedHitDice(characterId, ask, numbers) {
  const pc = await dbGet('SELECT id, class, level, class_levels, current_hp, max_hp, hit_dice, hit_dice_used FROM characters WHERE id = ?', [characterId]);
  if (!pc) return { error: 'character not found' };
  const pool = pcHitDicePool(pc);
  const used = parseDicePool(pc.hit_dice_used);
  const avail = diceList(availableDice(pool, used));
  const conMod = Number.isFinite(ask?.conMod) ? ask.conMod : 0;
  const list = Array.isArray(numbers) ? numbers : [];
  if (list.length === 1 && list[0] === 0) {
    return { none: true, rolls: [], healed: 0, hpFrom: pc.current_hp, hpTo: pc.current_hp, maxHp: pc.max_hp, remaining: avail.length, conMod };
  }
  if (list.length === 0) return { error: 'no Hit Dice numbers reported' };
  if (list.length > avail.length) {
    return { error: `you have only ${avail.length} Hit ${avail.length === 1 ? 'Die' : 'Dice'} left (${avail.join(', ') || 'none'})` };
  }
  for (let i = 0; i < list.length; i++) {
    const sides = dieSides(avail[i]);
    if (!Number.isInteger(list[i]) || list[i] < 1 || list[i] > sides) {
      return { error: `a ${avail[i]} can't roll ${list[i]} — send numbers from 1 to ${sides}` };
    }
  }
  let hp = pc.current_hp;
  const spent = {};
  const rolls = [];
  let unspent = 0;
  const worn = exhaustionLevel(await getConditions('player', pc.id));
  for (let i = 0; i < list.length; i++) {
    // HB-EXHAUSTION-REST: two dice clear a level, even with nothing left to heal.
    if (hp >= pc.max_hp && !(worn && list.length >= REST_DICE_FOR_A_LEVEL && i < REST_DICE_FOR_A_LEVEL)) { unspent = list.length - i; break; }
    const die = avail[i];
    const applied = Math.min(Math.max(0, list[i] + conMod), pc.max_hp - hp);
    hp += applied;
    spent[die] = (spent[die] || 0) + 1;
    rolls.push({ die, roll: list[i], conMod, healed: applied });
  }
  const newUsed = mergeUsed(used, spent);
  await dbRun('UPDATE characters SET current_hp = ?, hit_dice_used = ? WHERE id = ?', [hp, JSON.stringify(newUsed), pc.id]);
  const exhaustion = await easeByHitDice('player', pc.id, rolls.length);
  return {
    ...(exhaustion != null ? { exhaustion } : {}),
    rolls, healed: hp - pc.current_hp, hpFrom: pc.current_hp, hpTo: hp, maxHp: pc.max_hp,
    remaining: totalDice(availableDice(pool, newUsed)), unspent, conMod,
  };
}

/** The ⚙ line for a settled Hit Dice report. */
export function formatHitDiceMath(r) {
  if (!r || r.error) return '';
  if (r.none) return `Hit Dice: none spent — ${r.hpTo}/${r.maxHp} HP, ${r.remaining} left`;
  const sign = (n) => `${n >= 0 ? '+' : '−'} ${Math.abs(n)}`;
  const parts = r.rolls.map((x) => `${x.die} ${x.roll} ${sign(x.conMod)} (CON) = ${x.healed}`);
  return `Hit Dice: ${parts.join(', ')} → +${r.healed} HP (${r.hpFrom} → ${r.hpTo}/${r.maxHp}); ${r.remaining} left` +
    (r.unspent ? `; ${r.unspent} not spent (full HP)` : '') +
    (r.exhaustion != null ? `; a level of exhaustion clears, ${r.exhaustion ? `${r.exhaustion} left` : 'none left'}` : '');
}

/**
 * Long-rest hit-dice regain (2024 PHB; H2, Zach's ruling 2026-11-12):
 * a long rest regains ALL spent Hit Dice. The 2014 rule (half your
 * total, minimum 1) is retired. Returns the new USED map, which is
 * empty: nothing stays spent, and the pool can never go above its
 * maximum because "used" only ever counts down to zero. A character
 * with no spent dice regains none. This is the one place every long
 * rest regains dice — the PC rest, the companion rest and the
 * downtime rest all call it.
 */
export function hitDiceRegain(pool, used) {
  void pool;
  void used;
  return {};
}

function mergeUsed(used, spent) {
  const out = { ...(used || {}) };
  for (const [die, n] of Object.entries(spent || {})) out[die] = (out[die] || 0) + n;
  return out;
}

/** The Hit Dice somebody has not spent, largest first: ['d10', 'd8']. */
export async function unspentHitDice(kind, id) {
  if (kind === 'companion') {
    const c = await dbGet('SELECT companion_class, companion_level, companion_hit_dice, companion_hit_dice_used FROM companions WHERE id = ?', [id]);
    return c ? diceList(availableDice(companionPool(c), parseDicePool(c.companion_hit_dice_used))) : [];
  }
  const pc = await dbGet('SELECT class, level, class_levels, hit_dice, hit_dice_used FROM characters WHERE id = ?', [id]);
  return pc ? diceList(availableDice(pcHitDicePool(pc), parseDicePool(pc.hit_dice_used))) : [];
}

/** Spend one of the player's Hit Dice (their largest), healing nothing. Returns the die ("d10"), or null when none is left. */
export async function spendOneHitDie(characterId) {
  const pc = await dbGet('SELECT id, class, level, class_levels, hit_dice, hit_dice_used FROM characters WHERE id = ?', [characterId]);
  if (!pc) return null;
  const used = parseDicePool(pc.hit_dice_used);
  const die = diceList(availableDice(pcHitDicePool(pc), used))[0];
  if (!die) return null;
  await dbRun('UPDATE characters SET hit_dice_used = ? WHERE id = ?', [JSON.stringify(mergeUsed(used, { [die]: 1 })), pc.id]);
  return die;
}

/** The same for a companion. */
export async function spendCompanionHitDie(companionId) {
  const c = await dbGet('SELECT id, companion_class, companion_level, companion_hit_dice, companion_hit_dice_used FROM companions WHERE id = ?', [companionId]);
  if (!c) return null;
  const used = parseDicePool(c.companion_hit_dice_used);
  const die = diceList(availableDice(companionPool(c), used))[0];
  if (!die) return null;
  await dbRun('UPDATE companions SET companion_hit_dice_used = ? WHERE id = ?', [JSON.stringify(mergeUsed(used, { [die]: 1 })), c.id]);
  return die;
}

/** Constitution modifier of the player or a companion. */
export async function conModifier(kind, id) {
  const row = kind === 'player' ? await dbGet('SELECT ability_scores AS s FROM characters WHERE id = ?', [id])
    : await dbGet('SELECT companion_ability_scores AS s FROM companions WHERE id = ?', [id]);
  return conModOf(row?.s);
}

function conModOf(scoresJson) {
  const s = safeParse(scoresJson, {});
  const con = Number(s?.con) || 10;
  return Math.floor((con - 10) / 2);
}

function isWarlockPrimary(classStr) {
  return /^\s*warlock\b/i.test(classStr || '');
}

// Warlock level for a pact-slot reset (2026-11-08 follow-ups, D2):
// the warlock entry in class_levels when present, else the row total
// when the primary class is warlock (same fallback shape as the
// wizard-level readers). Null when the character has no warlock
// levels. The reset fires whenever the level is present —
// regardless of primary (a wizard-primary warlock's pact slots
// return on a short rest too; the book never gated them on primary).
function pactWarlockLevel(classLevelsRaw, primaryClass, totalLevel) {
  return warlockLevelFromClassLevels(safeParse(classLevelsRaw, null))
    ?? (isWarlockPrimary(primaryClass) ? Number(totalLevel) || 1 : null);
}

// ---------------------------------------------------------------------------
// Clock advancement for a session (flashback-aware, elapsed-accumulating)
// ---------------------------------------------------------------------------

/**
 * Advance the world clock for a session and accumulate the session's own
 * elapsed hours. In a flashback session (start date behind the world
 * clock) the world clock is NOT moved — only the elapsed total grows.
 * Returns { clock, flashback, elapsedHours }.
 */
export async function advanceClockForSession({ sessionId = null, characterId = null, hours, reason = 'time_advance', spellMinutesSpent = 0 }) {
  const pc = characterId
    ? await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId])
    : null;
  const campaignId = pc?.campaign_id ?? null;
  // S1 clock invariant: a campaign-less character's time cost (a spellbook
  // copy, a downtime rest) moves only that character's own clock — never the
  // shared fallback row, never another character.
  const clockScope = campaignId == null && characterId ? { characterId } : {};
  const clockBefore = await getClock(campaignId, clockScope);

  let cfg = {};
  let session = null;
  if (sessionId) {
    cfg = await readSessionConfig(sessionId);
    session = await dbGet('SELECT game_start_day, game_start_year FROM dm_sessions WHERE id = ?', [sessionId]);
    if (cfg.clockGapAtStart === undefined && session?.game_start_day != null) {
      cfg.clockGapAtStart = Math.max(0, daysBetween(
        session.game_start_day, session.game_start_year ?? clockBefore.year,
        clockBefore.dayOfYear, clockBefore.year
      ));
    }
  }
  const flashback = (cfg.clockGapAtStart ?? 0) > 0;

  let clock = clockBefore;
  if (!flashback && hours > 0) {
    clock = await advanceHours(hours, { campaignId, reason, ...clockScope });
  }
  if (sessionId) {
    cfg.elapsedHours = (Number(cfg.elapsedHours) || 0) + hours;
    await writeSessionConfig(sessionId, cfg);
  }
  // healers-kit-stabilize (2024 PHB Healer's Kit): a stabilized creature
  // regains 1 HP after 1d4 hours — fired here, where session time moves.
  // A flashback does not move the world clock, so nothing fires.
  let stableRecoveries = [];
  if (!flashback && hours > 0 && characterId) {
    try { stableRecoveries = await processStableRecoveries(characterId, clock); }
    catch (e) { console.error('[restTimeService] stable recovery check failed:', e.message); }
  }
  if (sessionId && hours > 0) {
    try { await (await import('./activeSpellService.js')).passSpellTime(sessionId, characterId, hours * 60 - spellMinutesSpent); }
    catch (e) { console.error('[restTimeService] running spells failed:', e.message); }
  }
  return { clock, flashback, elapsedHours: sessionId ? cfg.elapsedHours : null, stableRecoveries };
}

/** [TIME_ADVANCE]: move the clock, stash the outcome for next turn. */
export async function advanceTimeForSession({ sessionId = null, characterId, hours, reason = null, spellMinutesSpent = 0 }) {
  const r = await advanceClockForSession({ sessionId, characterId, hours, reason: 'time_advance', spellMinutesSpent });
  // Cold exposure (FF_COLD_EXPOSURE): runs only when a cold scene is set
  // for the session; otherwise a no-op. Flashback hours still count as
  // scene hours (the scene's time passes even when the world clock does
  // not move). Best-effort — a cold failure must never break time.
  let cold = null;
  if (coldOn() && sessionId) {
    try {
      const res = await processExposureForSession({ sessionId, characterId, hours });
      if (res.processed) cold = res;
    } catch (e) { console.error('[restTimeService] cold exposure on TIME_ADVANCE failed:', e.message); }
  }
  const evt = {
    kind: 'time', hours, reason: reason || null, flashback: r.flashback,
    clock: { dayOfYear: r.clock.dayOfYear, year: r.clock.year, hour: r.clock.hour },
    ...(cold ? { cold } : {}),
    ...(r.stableRecoveries?.length ? { recovered: r.stableRecoveries.map((x) => x.name) } : {})
  };
  await stashTimeEvent(sessionId, evt);
  return evt;
}

/**
 * Minutes (LQ14, loot-systems-review): a search, a carcass, a ritual. They add up on the campaign's
 * clock (or the session's, with no campaign), and an hour of them passes as any hour does.
 * Returns { minutes, minute, hours, clock }.
 */
export async function advanceMinutesForSession({ sessionId = null, characterId, minutes, reason = null }) {
  const campaignId = (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]))?.campaign_id ?? null;
  const clock = await getClock(campaignId, campaignId == null ? { characterId } : {});
  let had = 0;
  if (campaignId != null) had = Number((await dbGet('SELECT current_minute FROM world_clock WHERE campaign_id = ?', [campaignId]))?.current_minute) || 0;
  else if (sessionId) had = Number((await readSessionConfig(sessionId)).clockMinute) || 0;
  const total = had + minutes;
  const minute = total % 60;
  if (campaignId != null) await dbRun('UPDATE world_clock SET current_minute = ? WHERE campaign_id = ?', [minute, campaignId]);
  else if (sessionId) await writeSessionConfig(sessionId, { ...await readSessionConfig(sessionId), clockMinute: minute });
  const hours = Math.floor(total / 60);
  // A running spell loses the minutes that went by, once: the hour that turned over is part of them.
  if (sessionId) {
    try { await (await import('./activeSpellService.js')).passSpellTime(sessionId, characterId, minutes); }
    catch (e) { console.error('[restTimeService] running spells failed:', e.message); }
  }
  const evt = hours > 0 ? await advanceTimeForSession({ sessionId, characterId, hours, reason, spellMinutesSpent: hours * 60 }) : null;
  return { minutes, minute, hours, clock: evt?.clock || clock };
}

/**
 * The session-end elapsed span (pure — the /end route's replacement for
 * calculateGameTimeAdvance). Normal sessions: whole days between the
 * session's start date and the clock as it stands. Flashbacks: the
 * session's own elapsed hours, minimum 1 (legacy floor).
 */
export function sessionEndDays({ startDay = 1, startYear = 1492, clockDayOfYear = 1, clockYear = 1492, elapsedHours = 0, flashback = false } = {}) {
  if (flashback) return Math.max(1, Math.ceil((Number(elapsedHours) || 0) / 24));
  return Math.max(0, daysBetween(startDay, startYear, clockDayOfYear, clockYear));
}

// ---------------------------------------------------------------------------
// Rest application
// ---------------------------------------------------------------------------

/** Artificer rest state (base-class build): Flash/Tinker uses,
 * drain/transmute flags, tinkered items. Never breaks the rest.
 * Runs after applyResourceRest, which now preserves .artificer. */
async function applyArtificerRest(kind, id, className, level, abilityScores, type) {
  try {
    if (String(className || '').toLowerCase().trim() !== 'artificer') return;
    const scores = typeof abilityScores === 'string' ? safeParse(abilityScores, {}) : (abilityScores || {});
    const intMod = Math.floor((Number(scores.int ?? scores.intelligence ?? 10) - 10) / 2);
    const state = await loadArtificerState(kind, id);
    const next = type === 'long'
      ? onLongRest(state, { level, intMod }).state
      : onShortRest(state, { level, intMod, attunedCount: attunedCount(state) }).state;
    await saveArtificerState(kind, id, next);
  } catch { /* artificer rest is best-effort, like resource reset */ }
}

// Overnight 7-class merge: one generic dispatcher for the new classes'
// rest state, mirroring applyArtificerRest (best-effort, never breaks
// the rest). Each service's onRest is pure (state, opts) -> { state };
// this dispatcher owns the blob IO so the per-service load/save shape
// differences (DB vs pure vs dbClient) do not leak into call sites.
// Runs AFTER applyResourceRest, like the artificer hook.
const NEW_CLASS_REST = {
  spellshot: { def: defaultSpellshotState, long: spellshotOnLongRest, short: spellshotOnShortRest },
  warden: { def: defaultWardenState, long: wardenOnLongRest, short: wardenOnShortRest },
  magus: { def: defaultMagusState, long: magusOnLongRest, short: magusOnShortRest },
  pugilist: { def: defaultPugilistState, long: pugilistOnLongRest, short: pugilistOnShortRest },
  scholar: { def: defaultScholarState, long: scholarOnLongRest, short: scholarOnShortRest },
  duelist: { def: defaultDuelistState, long: duelistOnLongRest, short: duelistOnShortRest },
  blackguard: { def: defaultBlackguardState, long: blackguardOnLongRest, short: blackguardOnShortRest },
  blood_hunter: { def: defaultBloodHunterState, long: bloodHunterOnLongRest, short: bloodHunterOnShortRest },
  warlord: { def: defaultWarlordState, long: warlordOnLongRest, short: warlordOnShortRest },
};
async function applyNewClassRest(table, id, className, subclass, level, abilityScores, type) {
  try {
    const cls = String(className || '').toLowerCase().trim();
    const entry = NEW_CLASS_REST[cls];
    if (!entry) return;
    const row = await dbGet(`SELECT class_resources_json FROM ${table} WHERE id = ?`, [id]);
    const blob = safeParse(row?.class_resources_json, {}) || {};
    const state = blob[cls] ? { ...entry.def(), ...blob[cls] } : entry.def();
    const scores = typeof abilityScores === 'string' ? safeParse(abilityScores, {}) : (abilityScores || {});
    const full = { int: 'intelligence', wis: 'wisdom', cha: 'charisma' };
    const mod = (a) => Math.floor((Number(scores[a] ?? scores[full[a]] ?? 10) - 10) / 2);
    const opts = {
      level,
      subclass: subclass || null,
      alternateSet: state.alternateSet ?? null,
      intMod: mod('int'),
      chaMod: mod('cha'),
    };
    if (cls === 'magus') {
      const key = societyKeyForName(subclass) || societyKeyForName(state.society);
      const ability = key ? spellcastingAbilityForSociety(key) : null;
      opts.spellMod = ability ? mod(ability) : undefined; // unresolvable society -> 0-use math, never NaN
    }
    const fn = type === 'long' ? entry.long : entry.short;
    const out = fn(state, opts);
    blob[cls] = (out && out.state) || out || state;
    await dbRun(`UPDATE ${table} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(blob), id]);
  } catch { /* new-class rest is best-effort, like artificer rest */ }
}

/** Item 2: class-resource reset for a rest. Never breaks the rest.
 * Mechanics hooks, Families 2+7: opts carries the actor's subclass,
 * class_levels, ability scores, and species through to
 * resetResourcesForRest, so subclass pools (and the Human Heroic
 * Inspiration grant) reset on the same rest. No new rest path — the
 * DM rest is the only rest. */
async function applyResourceRest(table, id, raw, className, level, type, opts = {}) {
  try {
    const next = resetResourcesForRest(raw, { className, level, type, ...opts });
    await dbRun(`UPDATE ${table} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(next), id]);
  } catch { /* resource reset is best-effort */ }
}

async function restPc(pc, type, diceCount) {
  const detail = await restBody(pc, type, diceCount);
  if (!detail.rested) return detail;
  // arcana-subclasses: what a rest opens or gives back (arcanaSubclassService), the vestige with it.
  try {
    const { subclassRest } = await import('./arcanaSubclassService.js');
    const said = await subclassRest(pc.id, type, { arcaneRecovery: !!detail.arcaneRecovery?.applied });
    if (said.length) detail.subclass = said;
  } catch (e) { console.error('[restTimeService] subclass rest failed:', e.message); }
  return detail;
}
async function restBody(pc, type, diceCount) {
  const name = pc.name || 'Player';
  if ((pc.current_hp ?? 0) <= 0) {
    return { kind: 'pc', name, rested: false, note: 'down — a rest grants no benefit at 0 HP' };
  }
  await endOverheal('player', pc.id);
  await refillQuivers('player', pc.id);
  const pool = pcHitDicePool(pc);
  const used = parseDicePool(pc.hit_dice_used);
  const detail = { kind: 'pc', name, rested: true, hpFrom: pc.current_hp, hpTo: pc.current_hp };

  if (type === 'long') {
    const newUsed = hitDiceRegain(pool, used);
    detail.hpTo = pc.max_hp;
    detail.slotsRestored = true;
    detail.diceRegained = totalDice(used) - totalDice(newUsed);
    detail.tempHpCleared = (pc.temp_hp || 0) > 0;
    await dbRun(
      'UPDATE characters SET current_hp = ?, spell_slots_used = ?, pact_slots_used = ?, hit_dice_used = ?, temp_hp = 0 WHERE id = ?',
      [pc.max_hp, '{}', '{}', JSON.stringify(newUsed), pc.id]
    );
    // Arcane Recovery (2026-11-08): a long rest clears the used-flag
    // — the recovery returns. It does NOT consume a banked recovery
    // (Arcane Recovery is a short-rest feature); the bank waits for
    // the next PC short rest. A second write, only when the flag is
    // actually set (the main UPDATE above is a fixed four-column
    // string, and rewriting spellbook_json on every long rest would
    // normalize the column for characters that never used the
    // feature). The bank is untouched by this write.
    try {
      const longBookState = parseSpellbookState(pc.spellbook_json);
      if (longBookState.arcaneRecoveryUsed === true) {
        await dbRun('UPDATE characters SET spellbook_json = ? WHERE id = ?',
          [serializeSpellbookState(setArcaneRecoveryUsed(longBookState, false)), pc.id]);
        detail.arcaneRecoveryReset = true;
      }
    } catch { /* flag clear is best-effort — the rest already landed */ }
    // Mythic power (rest consolidation 2026-11-07): the deleted sheet
    // route reset it on long rest; the DM path is the only rest now,
    // so the reset lives here. Best-effort, like the old route — no
    // mythic record is fine.
    try {
      await resetMythicPower(pc.id);
      detail.mythicPowerReset = true;
    } catch { /* no mythic record is fine */ }
    await applyResourceRest('characters', pc.id, pc.class_resources_json, pc.class, pc.level, 'long', {
      subclassName: pc.subclass ?? null, classLevels: pc.class_levels ?? null,
      abilityScores: pc.ability_scores, species: pc.race ?? null, subrace: pc.subrace ?? null,
      mixedAncestry: pc.mixed_ancestry_json ?? null,
    });
    try {
      const { endLightOnLongRest } = await import('./lightService.js');
      await endLightOnLongRest(pc.id);
    } catch (e) { console.error('[restTimeService] light reset failed:', e.message); }
    await applyArtificerRest('character', pc.id, pc.class, pc.level, pc.ability_scores, 'long');
    await applyNewClassRest('characters', pc.id, pc.class, pc.subclass, pc.level, pc.ability_scores, 'long');
    try {
      const { breakConcentration } = await import('./concentrationService.js');
      await breakConcentration(pc.id, 'long_rest');
    } catch { /* concentration is best-effort */ }
    // Exhaustion (v1.0.190): a long rest steps it down one level.
    try {
      Object.assign(detail, await easeOnLongRest('player', pc.id));
    } catch { /* best-effort */ }
  } else {
    // Memorize Spell (rest consolidation 2026-11-07): the player
    // banks the swap on the sheet; the DM short rest consumes it.
    // Same validation as the old rest route, in the same order
    // (wizard L5+ → book not lost → applyMemorizeSwap), re-run here
    // because the book may have changed between banking and the
    // rest — and ALL of it before any HP write, so a refused swap
    // leaves the rest untouched. The bank is cleared whether the
    // swap applies or is refused; the prepared-list + bank writes
    // ride the same UPDATE as the HP / hit-dice write. A bank is
    // never consumed by a long rest (Memorize is short-rest only)
    // or by a companion-only rest — it waits for the next PC short
    // rest. A PC at 0 HP never reaches this branch (early return
    // above), so a banked swap survives a rest that never happened.
    const banked = pendingMemorizeSwap(pc.spellbook_json);
    let memorizeSwapDetail = null;
    let newPreparedJson = null;
    let newSpellbookJson = null;
    if (banked) {
      const wizLevel = wizardLevelFromClassLevels(safeParse(pc.class_levels, null))
        ?? (String(pc.class || '').toLowerCase() === 'wizard' ? Number(pc.level) || 1 : null);
      const bookState = parseSpellbookState(pc.spellbook_json);
      let refusal = null;
      let applied = null;
      if (!wizLevel || wizLevel < 5) {
        refusal = 'Memorize Spell requires wizard level 5';
      } else if (bookState.status === 'lost') {
        refusal = 'the spellbook is lost — prepared spells cannot be changed until the spellbook is recovered or replaced';
      } else {
        const preparedRaw = safeParse(pc.prepared_spells, []);
        const bookRaw = safeParse(pc.known_spells, []);
        const swap = applyMemorizeSwap({
          preparedList: Array.isArray(preparedRaw) ? preparedRaw : [],
          bookList: Array.isArray(bookRaw) ? bookRaw : [],
          oldSpell: banked.oldSpell,
          newSpell: banked.newSpell,
          alwaysPreparedList: alwaysPreparedSpells(bookState, wizLevel),
        });
        if (swap.ok) applied = swap.prepared;
        else refusal = swap.error;
      }
      // Consume the bank either way — never a stale bank on a later rest.
      newSpellbookJson = serializeSpellbookState(setPendingMemorizeSwap(bookState, null));
      if (applied) {
        newPreparedJson = JSON.stringify(applied);
        memorizeSwapDetail = { applied: true, oldSpell: banked.oldSpell, newSpell: banked.newSpell };
      } else {
        memorizeSwapDetail = { applied: false, reason: refusal };
      }
    }
    // Arcane Recovery (2026-11-08): the player banks the slot
    // levels on the sheet; the DM short rest consumes the bank.
    // Same validation as the bank route, in the same order (wizard
    // level → flag unused → budget → no 6th+ → spent/max via
    // applyArcaneRecovery), re-run here because slots may have been
    // spent or restored between banking and the rest — and ALL of it
    // before any HP write, so a refused recovery leaves the rest
    // untouched. The bank is cleared whether the recovery applies or
    // is refused. On apply, the new spell_slots_used map rides the
    // SAME UPDATE as the HP / hit-dice write, and the cleared bank +
    // set flag ride it too, merged into the same staged
    // spellbook_json the Memorize block above may have staged — one
    // refused bank never blocks the other. A bank is never consumed
    // by a long rest (short-rest only) or by a companion-only rest.
    // A PC at 0 HP never reaches this branch (early return above),
    // so a banked recovery survives a rest that never happened.
    // Warlock ordering (2026-11-08 follow-ups, D2): the pact reset
    // is SCOPED to the pact slots only — the reset map below zeroes
    // just the pact count at the pact slot level, and the recovery
    // validates + applies against THAT post-reset map, so a
    // warlock-primary wizard gets the pact slots back AND the banked
    // wizard slots back in the same UPDATE, neither clobbering the
    // other. The old warlock refusal is gone: it existed because
    // the reset wrote '{}' (every slot back) and the recovery would
    // have written a stale map over it. A wizard-primary multiclass
    // with warlock levels gets the same scoped reset (pact slots
    // return on a short rest regardless of primary).
    const pactLevel = pactWarlockLevel(pc.class_levels, pc.class, pc.level);
    const hasPact = pactLevel != null;
    const usedRawForReset = safeParse(pc.spell_slots_used, {});
    // class-audit gap 7 (D3): subtract exactly the recorded pact spends
    // (pact_slots_used); a pre-116 row with no record keeps the old reset.
    const usedAfterPactReset = hasPact
      ? resetPactSlotsTracked(usedRawForReset && typeof usedRawForReset === 'object' ? usedRawForReset : {}, pactLevel, safeParse(pc.pact_slots_used, null)).used
      : (usedRawForReset && typeof usedRawForReset === 'object' ? usedRawForReset : {});
    const arcBanked = pendingArcaneRecovery(pc.spellbook_json);
    let arcaneRecoveryDetail = null;
    let newSlotsJson = null;
    if (arcBanked) {
      const wizLevel = wizardLevelFromClassLevels(safeParse(pc.class_levels, null))
        ?? (String(pc.class || '').toLowerCase() === 'wizard' ? Number(pc.level) || 1 : null);
      const arcBookState = parseSpellbookState(pc.spellbook_json);
      let refusal = null;
      let applied = null;
      if (!wizLevel) {
        refusal = 'Arcane Recovery requires wizard level 1';
      } else if (arcBookState.arcaneRecoveryUsed === true) {
        refusal = 'Arcane Recovery has already been used — it returns after your next long rest';
      } else {
        const recovery = applyArcaneRecovery({
          usedSlots: usedAfterPactReset,
          maxSlots: arcaneRecoveryMaxSlots(safeParse(pc.class_levels, null), wizLevel, pc.subclass),
          bankedLevels: arcBanked.slots,
          budget: arcaneRecoveryBudget(wizLevel),
        });
        if (recovery.ok) applied = recovery.usedSlots;
        else refusal = recovery.error;
      }
      // Consume the bank either way; set the flag only on apply.
      // Merge into the Memorize-staged spellbook_json when there is
      // one (both banks ride the same column and the same UPDATE),
      // otherwise stage from the row value.
      const mergedBook = parseSpellbookState(newSpellbookJson ?? pc.spellbook_json);
      const clearedBook = setPendingArcaneRecovery(mergedBook, null);
      newSpellbookJson = serializeSpellbookState(
        applied ? setArcaneRecoveryUsed(clearedBook, true) : clearedBook);
      if (applied) {
        newSlotsJson = JSON.stringify(applied);
        arcaneRecoveryDetail = { applied: true, recovered: [...arcBanked.slots] };
      } else {
        arcaneRecoveryDetail = { applied: false, reason: refusal };
      }
    }
    // The engine never rolls the player's Hit Dice (Zach, 2026-11-23:
    // "ALWAYS — as a rule, the DM never rolls for the player"). The
    // rest lands now with no dice spent; when there is HP to recover
    // and a die to spend, the PC's ask is returned as hitDiceAsk and
    // applyRest posts it as pendingHitDice. The player chooses how many
    // to spend and reports the numbers; applyReportedHitDice adds CON
    // after. Dice= on the marker still governs companions only.
    void diceCount;
    const spend = { spent: {}, rolls: [], healed: 0, newHp: pc.current_hp };
    const askDice = diceList(availableDice(pool, used));
    const worn = askDice.length >= REST_DICE_FOR_A_LEVEL && exhaustionLevel(await getConditions('player', pc.id)) > 0;
    if (askDice.length > 0 && (pc.current_hp < pc.max_hp || worn)) {
      detail.hitDiceAsk = { dice: askDice, conMod: conModOf(pc.ability_scores), hp: pc.current_hp, maxHp: pc.max_hp, ...(worn ? { exhausted: true } : {}) };
    }
    detail.hpTo = spend.newHp;
    detail.healed = spend.healed;
    detail.diceSpent = 0;
    detail.diceRolls = [];
    detail.diceRemaining = askDice.length;
    if (memorizeSwapDetail) detail.memorizeSwap = memorizeSwapDetail;
    if (arcaneRecoveryDetail) detail.arcaneRecovery = arcaneRecoveryDetail;
    detail.slotsRestored = hasPact;
    const sets = ['current_hp = ?', 'hit_dice_used = ?'];
    const params = [spend.newHp, JSON.stringify(mergeUsed(used, spend.spent))];
    // One spell_slots_used push, of the FINAL map: the pact-scoped
    // reset map when the recovery did not apply (or there was no
    // bank), the recovery's decremented map when it did — the two
    // can never both fire, because the recovery already applied
    // against the post-reset map. A character with no pact slots and
    // no applying recovery pushes nothing, as before.
    const finalSlotsJson = newSlotsJson ?? (hasPact ? JSON.stringify(usedAfterPactReset) : null);
    if (finalSlotsJson !== null) { sets.push('spell_slots_used = ?'); params.push(finalSlotsJson); }
    if (hasPact) { sets.push('pact_slots_used = ?'); params.push('{}'); } // the pact spends are back
    if (newPreparedJson !== null) { sets.push('prepared_spells = ?'); params.push(newPreparedJson); }
    if (newSpellbookJson !== null) { sets.push('spellbook_json = ?'); params.push(newSpellbookJson); }
    params.push(pc.id);
    await dbRun(`UPDATE characters SET ${sets.join(', ')} WHERE id = ?`, params);
    await applyResourceRest('characters', pc.id, pc.class_resources_json, pc.class, pc.level, 'short', {
      subclassName: pc.subclass ?? null, classLevels: pc.class_levels ?? null,
      abilityScores: pc.ability_scores, species: pc.race ?? null, subrace: pc.subrace ?? null,
      mixedAncestry: pc.mixed_ancestry_json ?? null,
    });
    await applyArtificerRest('character', pc.id, pc.class, pc.level, pc.ability_scores, 'short');
    await applyNewClassRest('characters', pc.id, pc.class, pc.subclass, pc.level, pc.ability_scores, 'short');
    const { resetFeatUses } = await import('./featMechanicsService.js');
    await resetFeatUses(pc.id, 'short');
  }
  return detail;
}

/**
 * The player character's Hit Dice. Creation did not write hit_dice until audit
 * fix B2, so a character made before it has none stored and no level-up yet to
 * fill them in: theirs are read from the levels they have taken.
 */
export function pcHitDicePool(pc) {
  const stored = parseDicePool(pc.hit_dice);
  if (totalDice(stored) > 0) return stored;
  const taken = safeParse(pc.class_levels, null);
  if (Array.isArray(taken) && taken.some((c) => c?.class && c.level > 0)) {
    return getHitDiceBreakdown(taken.filter((c) => c?.class && c.level > 0));
  }
  return getHitDiceBreakdown([{ class: pc.class || '', level: Math.max(1, pc.level || 1) }]);
}

function companionPool(comp) {
  const stored = parseDicePool(comp.companion_hit_dice);
  if (totalDice(stored) > 0) return stored;
  // companion_hit_dice was never populated by any writer (migration 029
  // added the column for this day) — compute the pool from class + level.
  const die = HIT_DICE[(comp.companion_class || '').toLowerCase()] || 8;
  return { [`d${die}`]: Math.max(1, comp.companion_level || 1) };
}

async function restCompanion(comp, type, diceCount) {
  const name = comp.name || 'Companion';
  const hp = comp.companion_current_hp ?? 0;
  if (hp <= 0) {
    return { kind: 'companion', name, rested: false, note: 'down — a rest grants no benefit at 0 HP' };
  }
  await endOverheal('companion', comp.id);
  await refillQuivers('companion', comp.id);
  const pool = companionPool(comp);
  const used = parseDicePool(comp.companion_hit_dice_used);
  const detail = { kind: 'companion', name, rested: true, hpFrom: hp, hpTo: hp };

  if (type === 'long') {
    await dbRun('UPDATE companions SET exhaustion_spent = 0 WHERE id = ?', [comp.id]);
    const newUsed = hitDiceRegain(pool, used);
    detail.hpTo = comp.companion_max_hp;
    detail.slotsRestored = true;
    detail.diceRegained = totalDice(used) - totalDice(newUsed);
    // Death saves reset (Job B, 2026-11-08): a long rest clears both
    // tallies — the port of the deleted companion rest route's C4.
    // Reported only when a tally was actually non-zero.
    if ((comp.death_save_successes || 0) > 0 || (comp.death_save_failures || 0) > 0) {
      detail.deathSavesReset = true;
    }
    await dbRun(
      "UPDATE companions SET companion_current_hp = ?, companion_spell_slots_used = ?, pact_slots_used = '{}', companion_hit_dice_used = ?, death_save_successes = 0, death_save_failures = 0 WHERE id = ?",
      [comp.companion_max_hp, '{}', JSON.stringify(newUsed), comp.id]
    );
    await applyResourceRest('companions', comp.id, comp.class_resources_json, comp.companion_class, comp.companion_level, 'long', {
      subclassName: comp.companion_subclass ?? null, classLevels: comp.companion_class_levels ?? null,
      abilityScores: comp.companion_ability_scores, species: comp.race ?? comp.npc_race ?? null, subrace: comp.subrace ?? null,
    });
    await applyArtificerRest('companion', comp.id, comp.companion_class, comp.companion_level, comp.companion_ability_scores, 'long');
    await applyNewClassRest('companions', comp.id, comp.companion_class, comp.companion_subclass ?? null, comp.companion_level, comp.companion_ability_scores, 'long');
    // Exhaustion (v1.0.190): a long rest steps it down one level.
    try {
      Object.assign(detail, await easeOnLongRest('companion', comp.id));
    } catch { /* best-effort */ }
    // Conditions (Job B, 2026-11-08): a long rest clears a
    // companion's conditions except petrified — the port of the
    // deleted companion rest route's C3, via removeCondition so the
    // condition_meta rows go with the condition (the old route
    // rewrote active_conditions only and left stale meta behind).
    // Exhaustion and the penalty for having been dead are NOT cleared here: easeOnLongRest above already
    // stepped it down once, and it must step exactly once.
    try {
      const before = await getConditions('companion', comp.id);
      const toClear = before.filter(c => c !== 'petrified' && c !== 'hands_bound' && !/^(exhaustion|ordeal)_/.test(c));
      for (const key of toClear) {
        await removeCondition('companion', comp.id, key);
      }
      if (toClear.length > 0) detail.conditionsCleared = toClear;
    } catch { /* best-effort */ }
  } else {
    const worn = exhaustionLevel(await getConditions('companion', comp.id)) > 0 && totalDice(availableDice(pool, used)) >= REST_DICE_FOR_A_LEVEL;
    const spend = spendHitDice({
      pool, used, conMod: conModOf(comp.companion_ability_scores),
      currentHp: hp, maxHp: comp.companion_max_hp, diceCount, atLeast: worn ? REST_DICE_FOR_A_LEVEL : 0
    });
    const eased = await easeByHitDice('companion', comp.id, totalDice(spend.spent));
    if (eased != null) detail.exhaustionAfter = eased;
    detail.hpTo = spend.newHp;
    detail.healed = spend.healed;
    detail.diceSpent = totalDice(spend.spent);
    detail.diceRolls = spend.rolls;
    detail.diceRemaining = totalDice(availableDice(pool, mergeUsed(used, spend.spent)));
    const pactLevel = pactWarlockLevel(comp.companion_class_levels, comp.companion_class, comp.companion_level);
    const hasPact = pactLevel != null;
    detail.slotsRestored = hasPact;
    // Scoped pact reset (2026-11-08 follow-ups, D2): only the pact
    // slots return, never the whole map — a multiclass companion's
    // spent wizard slots stay spent. Same helper as the PC path.
    const compUsedRaw = safeParse(comp.companion_spell_slots_used, {});
    const compFinalSlots = hasPact
      ? JSON.stringify(resetPactSlotsTracked(compUsedRaw && typeof compUsedRaw === 'object' ? compUsedRaw : {}, pactLevel, safeParse(comp.pact_slots_used, null)).used)
      : null;
    await dbRun(
      'UPDATE companions SET companion_current_hp = ?, companion_hit_dice_used = ?' +
      (hasPact ? ", companion_spell_slots_used = ?, pact_slots_used = '{}'" : '') + ' WHERE id = ?',
      hasPact
        ? [spend.newHp, JSON.stringify(mergeUsed(used, spend.spent)), compFinalSlots, comp.id]
        : [spend.newHp, JSON.stringify(mergeUsed(used, spend.spent)), comp.id]
    );
    await applyResourceRest('companions', comp.id, comp.class_resources_json, comp.companion_class, comp.companion_level, 'short', {
      subclassName: comp.companion_subclass ?? null, classLevels: comp.companion_class_levels ?? null,
      abilityScores: comp.companion_ability_scores, species: comp.race ?? comp.npc_race ?? null, subrace: comp.subrace ?? null,
    });
    await applyArtificerRest('companion', comp.id, comp.companion_class, comp.companion_level, comp.companion_ability_scores, 'short');
    await applyNewClassRest('companions', comp.id, comp.companion_class, comp.companion_subclass ?? null, comp.companion_level, comp.companion_ability_scores, 'short');
    const { resetFeatUses } = await import('./featMechanicsService.js');
    await resetFeatUses(comp.id, 'short', 'companion');
  }
  return detail;
}

/** 2024: after a long rest ends, this many hours pass before another can begin (one in any 24). */
export const BETWEEN_LONG_RESTS = DAY_HOURS - LONG_REST_HOURS;
/** Hours until a long rest would do this person good again; 0 when it would now. */
export const untilLongRest = (row, now) => (row?.last_long_rest_hour == null || now < Number(row.last_long_rest_hour) ? 0 : Math.max(0, Number(row.last_long_rest_hour) + BETWEEN_LONG_RESTS - now));
const hoursWords = (n) => `${n} hour${n === 1 ? '' : 's'}`;

const standStillFor = async (characterId, hours) => {
  const campaignId = (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]))?.campaign_id;
  if (campaignId == null) return;
  const { standStill } = await import('./journeyService.js');
  await standStill(campaignId, hours).catch((e) => console.error('[restTimeService] the halt was not counted:', e.message));
};

/** A night slept inside time that is counted already: a day on the road let pass, days agreed to be spent away. */
export const nightsRest = (characterId) => applyRest({ characterId, type: 'long', counted: true });

/**
 * Apply a rest. Scope: no Actor (or "party") → PC + active companions;
 * the PC's name / "Player" → PC only; a companion's name → that
 * companion only. The clock advances once, by the rest's duration;
 * with `counted`, not at all: its hours are inside time that has passed.
 */
export async function applyRest({ sessionId = null, characterId, type, actor = null, dice = null, counted = false }) {
  const pc = await dbGet(
    'SELECT id, last_long_rest_hour, name, nickname, class, level, class_levels, subclass, race, subrace, current_hp, max_hp, temp_hp, ability_scores, spell_slots_used, pact_slots_used, hit_dice, hit_dice_used, current_location, inventory, class_resources_json, prepared_spells, known_spells, spellbook_json, mixed_ancestry_json FROM characters WHERE id = ?',
    [characterId]
  );
  if (!pc) return { success: false, reason: 'character not found' };
  const companions = await dbAll(
    `SELECT c.*, n.name AS name, n.race AS npc_race FROM companions c
     LEFT JOIN npcs n ON n.id = c.npc_id
     WHERE c.recruited_by_character_id = ? AND c.status = 'active'`,
    [characterId]
  );

  const a = (actor || '').trim();
  let pcTarget = true;
  let compTargets = companions;
  if (a && !/^(party|all)$/i.test(a)) {
    if (isPlayerRef(a, pc.name, pc.nickname)) {
      compTargets = [];
    } else {
      const match = companions.find(c => (c.name || '').toLowerCase() === a.toLowerCase());
      if (!match) return { success: false, reason: `unknown rest actor: ${a}` };
      pcTarget = false;
      compTargets = [match];
    }
  }

  // gameplay-systems-review GQ7: one long rest in 24 hours, each person by their own count.
  const { absoluteHour, clockFor } = await import('./healersKitService.js');
  const startedAt = absoluteHour(await clockFor(characterId));
  const wait = (row) => (type === 'long' && !counted ? untilLongRest(row, startedAt) : 0);
  const tooSoon = pcTarget ? wait(pc) : compTargets.length ? wait(compTargets[0]) : 0;
  if (tooSoon) {
    const who = pcTarget ? 'the player character' : compTargets[0].name;
    return { success: false, tooSoon, reason: `${who} had a long rest only ${hoursWords(startedAt - Number((pcTarget ? pc : compTargets[0]).last_long_rest_hour))} ago, and sleep so soon gives nothing more; another does them good about ${hoursWords(tooSoon)} from now. They may sit quiet, or take a short rest, and no night has passed` };
  }

  const results = [];
  if (pcTarget) results.push(await restPc(pc, type, dice));
  for (const comp of compTargets) {
    const detail = wait(comp) ? { kind: 'companion', name: comp.name || 'Companion', rested: false, note: 'slept too lately for another long rest to do them good' } : await restCompanion(comp, type, dice);
    results.push(detail);
    if (!detail.rested) continue;
    try {
      const { resetSpeciesUses } = await import('./speciesMagicService.js');
      const { endSpeciesStates } = await import('./speciesTraitService.js');
      await resetSpeciesUses(comp.id, type, 'companion');
      await endSpeciesStates(sessionId, 'companion', comp.id);
    } catch (e) { console.error('[restTimeService] companion species reset failed:', e.message); }
    if (type === 'long') {
      const { resetFeatUses } = await import('./featMechanicsService.js');
      await resetFeatUses(comp.id, 'long', 'companion');
    }
  }
  // HOMEBREW feat-addition-14: long-rest feat counters (Sage Advice,
  // Trapper's free Hunter's Mark) refill on the PC's long rest.
  if (pcTarget && type === 'long') {
    try {
      const { resetFeatUses } = await import('./featMechanicsService.js');
      const reset = await resetFeatUses(pc.id, 'long');
      const pcDetail = results.find(r => r.kind === 'pc');
      if (pcDetail && reset.length) pcDetail.featUsesReset = reset;
    } catch (e) { console.error('[restTimeService] feat use reset failed:', e.message); }
  }

  // Species free casts come back on the rest they name; a long rest also
  // opens the High Elf cantrip swap.
  if (pcTarget) {
    try {
      const { resetSpeciesUses } = await import('./speciesMagicService.js');
      const { endSpeciesStates } = await import('./speciesTraitService.js');
      await resetSpeciesUses(pc.id, type);
      await endSpeciesStates(sessionId, 'player', pc.id);
    } catch (e) { console.error('[restTimeService] species use reset failed:', e.message); }
  }

  // The player's Hit Dice wait on their own dice (pendingHitDice). A
  // new short rest replaces an unanswered ask; a long rest clears it.
  if (sessionId) {
    try {
      const cfg = await readSessionConfig(sessionId);
      const pcDetail = results.find(r => r.kind === 'pc');
      if (pcDetail?.hitDiceAsk) {
        cfg.pendingHitDice = { characterId: pc.id, ...pcDetail.hitDiceAsk, postedAt: Date.now() };
      } else {
        delete cfg.pendingHitDice;
      }
      await writeSessionConfig(sessionId, cfg);
    } catch (e) { console.error('[restTimeService] posting the hit-dice ask failed:', e.message); }
  }

  if (pcTarget && results.find((r) => r.kind === 'pc')?.rested) {
    const { musicianSong } = await import('./rollRequestService.js');
    const heard = await musicianSong(pc.id).catch((e) => { console.error('[restTimeService] the song failed:', e.message); return []; });
    if (heard.length) results.find((r) => r.kind === 'pc').inspired = heard;
  }

  const hours = type === 'long' ? LONG_REST_HOURS : SHORT_REST_HOURS;
  const clk = counted ? { flashback: false, clock: await clockFor(characterId) } : await advanceClockForSession({
    sessionId, characterId, hours, reason: `rest_${type}`
  });
  if (type === 'long') {
    const at = absoluteHour(clk.clock);
    if (pcTarget && results.find((r) => r.kind === 'pc')?.rested) await dbRun('UPDATE characters SET last_long_rest_hour = ? WHERE id = ?', [at, pc.id]);
    for (const comp of compTargets) if (results.find((r) => r.kind === 'companion' && r.name === (comp.name || 'Companion'))?.rested) await dbRun('UPDATE companions SET last_long_rest_hour = ? WHERE id = ?', [at, comp.id]);
  }
  if (counted) return { success: true, event: { kind: 'rest', restType: type, hours, actor: a || 'party', results, counted: true } };

  // Situation clock: one step for the player's long rest. The day it may cross
  // is not counted again (scheduleService skips reason 'rest_long').
  if (type === 'long' && pcTarget && !clk.flashback) {
    try {
      const camp = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
      const { onTimePassed } = await import('./campaignChapterService.js');
      await onTimePassed(camp?.campaign_id, 1);
    } catch (e) { console.error('[restTimeService] situation clock failed:', e.message); }
  }

  // Cold (FF_COLD_EXPOSURE), best-effort — never breaks the rest.
  // Sheltered rest (building/cave) recovers frost 1/hour for the actors
  // who actually rested. An unsheltered rest with a cold scene runs
  // exposure for the rested actors only (resting +2, unless the scene's
  // insulated tent negates it); actors who did not rest are skipped.
  let cold = null;
  if (coldOn()) {
    try {
      const shelter = hasShelter(pc.current_location, pc.inventory);
      const suspended = shelter === 'building' || shelter === 'cave';
      const restedTargets = [];
      if (pcTarget) {
        const d = results.find(r => r.kind === 'pc');
        if (d?.rested) restedTargets.push({ kind: 'player', id: pc.id, name: pc.name || 'Player' });
      }
      for (const comp of compTargets) {
        const d = results.find(r => r.kind === 'companion' && r.name === comp.name);
        if (d?.rested) restedTargets.push({ kind: 'companion', id: comp.id, name: comp.name });
      }
      if (suspended) {
        const recovered = [];
        for (const t of restedTargets) {
          const rec = await recoverFrost(t.kind, t.id, hours, true);
          if (rec.changed) recovered.push({ ...t, ...rec });
        }
        if (recovered.length) cold = { recovered, suspended: true };
      } else if (sessionId && restedTargets.length) {
        const scene = await getColdScene(sessionId);
        if (scene) {
          const exposure = await processExposure({
            characterId, hours, scene, resting: true,
            actorFilter: new Set(restedTargets.map(t => `${t.kind}:${t.id}`))
          });
          await queuePlayerColdSaves(sessionId, characterId, exposure);
          if (exposure.processed) cold = { exposure, suspended: false };
        }
      }
    } catch (e) { console.error('[restTimeService] cold on REST failed:', e.message); }
  }

  // loot-systems-review LQ3: a short rest may be given to one thing, to learn it or to attune to it.
  if (type === 'short') {
    const { openRest } = await import('./magicItemDiscoveryService.js');
    await openRest(sessionId, results.filter((r) => r.rested).map((r) => r.name), absoluteHour(clk.clock));
  }
  if (type === 'long' && results.some((r) => r.rested)) {
    const { openCampWork } = await import('./durabilityService.js');
    await openCampWork(sessionId, absoluteHour(clk.clock));
  }
  const evt = {
    kind: 'rest', restType: type, hours, actor: a || 'party',
    results, flashback: clk.flashback,
    clock: { dayOfYear: clk.clock.dayOfYear, year: clk.clock.year, hour: clk.clock.hour },
    ...(cold ? { cold } : {}),
    ...(clk.stableRecoveries?.length ? { recovered: clk.stableRecoveries.map((x) => x.name) } : {})
  };
  await stashTimeEvent(sessionId, evt);
  return { success: true, event: evt };
}

/**
 * Downtime rest (Job B, 2026-11-08): the DM long/short-rest effect set
 * for a character resting OUTSIDE a DM session — invoked by
 * POST /api/downtime/complete/:id, which replaces the one-line
 * spell_slots_used = '{}' push applyBenefits used to do.
 *
 * Long: full slot reset + Arcane Recovery flag clear + hit-dice regain
 * + exhaustion -1 + temp-HP clear + concentration break + mythic reset
 * + resource/artificer/new-class hooks — the DM long-rest effect set,
 * MINUS HP (downtime keeps its own quality-scaled HP math in
 * calculateBenefits/applyBenefits) and MINUS clock/cold/stash (downtime
 * time already elapsed in real time; there is no session to stash into
 * and no DM prompt involvement).
 * Short: warlock pact-slot reset only, SCOPED to the pact slots
 * (2026-11-08 follow-ups, D2 — the same helper as the DM path, and
 * fired whenever the character has warlock levels, regardless of
 * primary). Downtime keeps its simulated average-dice heal; NO real
 * hit dice are spent here.
 * Never: no clock advance, no cold run, no stashed time event, and the
 * Memorize/Arcane BANKS are not consumed — only the Arcane *flag*
 * clears on a long rest (a downtime long rest is a long rest, so a
 * wizard's recovery must come back; the bank waits for the next DM
 * short rest, like a companion-only rest).
 * No 0-HP guard (deliberate, reversible): unlike a DM-session rest,
 * downtime completion also heals via applyBenefits' own HP math in the
 * same call, so refusing rest effects to a character at 0 HP would
 * leave HP back but slots gone with no fiction behind it. The old
 * downtime path likewise restored slots unconditionally.
 * Returns { success, slotsRestored, arcaneRecoveryReset, diceRegained?,
 *   exhaustionAfter?, mythicPowerReset? } (or { success: false, reason }).
 */
export async function applyDowntimeRest({ characterId, type }) {
  if (type !== 'short' && type !== 'long') {
    return { success: false, reason: 'type must be short or long' };
  }
  const pc = await dbGet(
    'SELECT id, class, level, class_levels, subclass, race, subrace, current_hp, max_hp, temp_hp, ability_scores, spell_slots_used, pact_slots_used, hit_dice, hit_dice_used, class_resources_json, spellbook_json, mixed_ancestry_json FROM characters WHERE id = ?',
    [characterId]
  );
  if (!pc) return { success: false, reason: 'character not found' };

  if (type === 'long') {
    const pool = pcHitDicePool(pc);
    const used = parseDicePool(pc.hit_dice_used);
    const newUsed = hitDiceRegain(pool, used);
    await dbRun(
      'UPDATE characters SET spell_slots_used = ?, pact_slots_used = ?, hit_dice_used = ?, temp_hp = 0 WHERE id = ?',
      ['{}', '{}', JSON.stringify(newUsed), pc.id]
    );
    // Arcane Recovery flag clear — the bug this fold fixes: a
    // downtime long rest used to restore slots while leaving
    // spellbook_json.arcaneRecoveryUsed set, so the next DM short
    // rest refused a banked recovery even though a long rest had
    // happened. The BANK is untouched (see header).
    let arcaneRecoveryReset = false;
    try {
      const bookState = parseSpellbookState(pc.spellbook_json);
      if (bookState.arcaneRecoveryUsed === true) {
        await dbRun('UPDATE characters SET spellbook_json = ? WHERE id = ?',
          [serializeSpellbookState(setArcaneRecoveryUsed(bookState, false)), pc.id]);
        arcaneRecoveryReset = true;
      }
    } catch { /* flag clear is best-effort — the rest already landed */ }
    let mythicPowerReset = false;
    try {
      await resetMythicPower(pc.id);
      mythicPowerReset = true;
    } catch { /* no mythic record is fine */ }
    // HOMEBREW feat-addition-14: same feat counter refill as a DM long rest.
    try {
      const { resetFeatUses } = await import('./featMechanicsService.js');
      await resetFeatUses(pc.id, 'long');
    } catch { /* best-effort — the rest already landed */ }
    try {
      const { resetSpeciesUses } = await import('./speciesMagicService.js');
      await resetSpeciesUses(pc.id, 'long');
    } catch (e) { console.error('[restTimeService] species use reset failed:', e.message); }
    await applyResourceRest('characters', pc.id, pc.class_resources_json, pc.class, pc.level, 'long', {
      subclassName: pc.subclass ?? null, classLevels: pc.class_levels ?? null,
      abilityScores: pc.ability_scores, species: pc.race ?? null, subrace: pc.subrace ?? null,
      mixedAncestry: pc.mixed_ancestry_json ?? null,
    });
    try {
      const { endLightOnLongRest } = await import('./lightService.js');
      await endLightOnLongRest(pc.id);
    } catch (e) { console.error('[restTimeService] light reset failed:', e.message); }
    await applyArtificerRest('character', pc.id, pc.class, pc.level, pc.ability_scores, 'long');
    await applyNewClassRest('characters', pc.id, pc.class, pc.subclass, pc.level, pc.ability_scores, 'long');
    try {
      const { breakConcentration } = await import('./concentrationService.js');
      await breakConcentration(pc.id, 'long_rest');
    } catch { /* concentration is best-effort */ }
    let eased = {};
    try { eased = await easeOnLongRest('player', pc.id); } catch { /* best-effort */ }
    return {
      success: true, slotsRestored: true, arcaneRecoveryReset,
      diceRegained: totalDice(used) - totalDice(newUsed), mythicPowerReset,
      ...eased,
    };
  }

  try {
    const { resetSpeciesUses } = await import('./speciesMagicService.js');
    await resetSpeciesUses(pc.id, 'short');
    const { resetFeatUses } = await import('./featMechanicsService.js');
    await resetFeatUses(pc.id, 'short');
  } catch (e) { console.error('[restTimeService] short-rest use reset failed:', e.message); }

  // Short: warlock pact slots only, scoped to the pact count at
  // the pact slot level (D2 — same helper as the DM path).
  const pactLevel = pactWarlockLevel(pc.class_levels, pc.class, pc.level);
  const hasPact = pactLevel != null;
  if (hasPact) {
    const usedRaw = safeParse(pc.spell_slots_used, {});
    await dbRun("UPDATE characters SET spell_slots_used = ?, pact_slots_used = '{}' WHERE id = ?",
      [JSON.stringify(resetPactSlotsTracked(usedRaw && typeof usedRaw === 'object' ? usedRaw : {}, pactLevel, safeParse(pc.pact_slots_used, null)).used), pc.id]);
  }
  return { success: true, slotsRestored: hasPact, arcaneRecoveryReset: false };
}

// ---------------------------------------------------------------------------
// Outcome text for the DM (injected as a system fact next turn)
// ---------------------------------------------------------------------------

function daypart(hour) {
  if (hour < 5) return 'the small hours';
  if (hour < 7) return 'dawn';
  if (hour < 12) return 'morning';
  if (hour < 14) return 'midday';
  if (hour < 18) return 'afternoon';
  if (hour < 20) return 'dusk';
  if (hour < 23) return 'evening';
  return 'late night';
}

function clockLine(evt) {
  if (evt.flashback) return 'Time passes within the scene; the wider world clock is elsewhere.';
  const c = evt.clock || {};
  return `It is now day ${c.dayOfYear} of ${c.year} DR, hour ${c.hour} (${daypart(c.hour ?? 8)}).`;
}

/** healers-kit-stabilize: who regained 1 HP as the time passed. */
function recoveredLine(evt) {
  if (!evt?.recovered?.length) return '';
  return `Recovered: ${evt.recovered.join(', ')} — stable at 0 HP until now, regains 1 HP and wakes.\n`;
}

export function formatTimeEventBlock(evt) {
  if (!evt) return '';
  if (evt.kind === 'time') {
    return `\n\n══════════════ TIME PASSED (system — this is fact) ══════════════\n` +
      `${evt.hours} hour${evt.hours === 1 ? '' : 's'} pass${evt.reason ? ` — ${evt.reason}` : ''}. ${clockLine(evt)}\n` +
      (evt.cold ? formatColdBlock(evt.cold) + '\n' : '') +
      recoveredLine(evt) +
      `══════════════════════════════════════════════════════════════════\n`;
  }
  if (evt.kind === 'rest') {
    const lines = (evt.results || []).map(r => {
      if (!r.rested) return `${r.name}: no benefit — ${r.note}.`;
      let s = `${r.name}: HP ${r.hpFrom} → ${r.hpTo}`;
      if (evt.restType === 'long') {
        s += ' (fully rested). Spell slots restored.';
        if (r.diceRegained > 0) s += ` Hit dice regained: ${r.diceRegained}.`;
        if (r.tempHpCleared) s += ' Temporary HP gone.';
        if (r.mythicPowerReset) s += ' Mythic power restored.';
        if (r.arcaneRecoveryReset) s += ' Arcane Recovery refreshed.';
        if (r.exhaustionAfter !== undefined) s += r.exhaustionAfter > 0
          ? ` Exhaustion reduced to level ${r.exhaustionAfter}.`
          : ' Exhaustion cleared.';
        if (r.ordealAfter !== undefined) s += r.ordealAfter > 0
          ? ` The penalty for having been dead eases to -${r.ordealAfter} on every d20 test.`
          : ' The penalty for having been dead is over.';
        if (r.conditionsCleared?.length) s += ` Conditions cleared: ${r.conditionsCleared.join(', ')}.`;
        if (r.deathSavesReset) s += ' Death saves reset.';
      } else {
        if (r.hitDiceAsk) {
          s += ` — the player is rolling their own Hit Dice (${r.hitDiceAsk.dice.length} available); the healing arrives as a system fact once they report. Do not narrate an HP amount.`;
        } else if (r.diceSpent > 0) {
          const rolls = (r.diceRolls || []).map(x => `${x.die.replace('d', '')}→${x.roll}`).join(', ');
          s += ` — spent ${r.diceSpent} hit dice (${rolls}), healed ${r.healed}. ${r.diceRemaining} dice left.`;
        } else {
          s += ' — no hit dice spent.';
        }
        if (r.slotsRestored) s += ' Pact slots restored.';
        if (r.memorizeSwap?.applied) s += ` Memorize Spell: swapped ${r.memorizeSwap.oldSpell} → ${r.memorizeSwap.newSpell}.`;
        else if (r.memorizeSwap) s += ` Memorize Spell: banked swap refused — ${r.memorizeSwap.reason}.`;
        if (r.arcaneRecovery?.applied) s += ` Arcane Recovery: restored slots of levels ${r.arcaneRecovery.recovered.join(', ')}.`;
        else if (r.arcaneRecovery) s += ` Arcane Recovery: banked recovery refused — ${r.arcaneRecovery.reason}.`;
      }
      if (r.subclass?.length) s += ` ${r.subclass.join(' ')}`;
      return s;
    });
    let coldText = '';
    if (evt.cold?.recovered) {
      coldText = `\nFrost recovered (sheltered rest): ${evt.cold.recovered.map(r => `${r.name}: frost ${r.before} → ${r.level}`).join(', ')}.`;
    } else if (evt.cold?.exposure) {
      coldText = formatColdBlock(evt.cold.exposure);
    }
    return `\n\n══════════════ ${evt.restType === 'long' ? 'LONG' : 'SHORT'} REST (system — this is fact) ══════════════\n` +
      lines.join('\n') + coldText + `\n${evt.hours} hour${evt.hours === 1 ? '' : 's'} pass. ${clockLine(evt)}\n` +
      recoveredLine(evt) +
      `══════════════════════════════════════════════════════════════════\n`;
  }
  return '';
}

// ---------------------------------------------------------------------------
// Marker handlers
// ---------------------------------------------------------------------------

registerMarkerHandler('TIME_ADVANCE', async (parsed, context) => {
  if (!context?.characterId) return null;
  try {
    const hours = (Number(parsed?.Days) || 0) * 24 + (Number(parsed?.Hours) || 0);
    if (!Number.isFinite(hours) || hours <= 0) {
      return { type: 'time_advance', success: false, reason: 'TIME_ADVANCE needs Hours= and/or Days= greater than zero' };
    }
    // engine-gaps: a healer's hour, and a road, are counted once.
    const { isHealersHour } = await import('./paidServiceService.js');
    if (isHealersHour(context, parsed?.Reason)) return { type: 'time_advance', success: true, counted: true, note: null };
    const { onRoadTime } = await import('./journeyService.js');
    const road = await onRoadTime(context, { hours, reason: parsed?.Reason || null });
    if (road && !(road.hours > 0)) return { type: 'time_advance', success: true, counted: true, note: road.note };
    const evt = await advanceTimeForSession({
      sessionId: context.sessionId ?? null, characterId: context.characterId,
      hours: road ? road.hours : hours, reason: parsed?.Reason || null
    });
    if (!road && !evt.flashback) await standStillFor(context.characterId, hours);
    return { type: 'time_advance', success: true, ...evt, ...(road?.note ? { note: road.note } : {}) };
  } catch (e) {
    console.error('[restTimeService] TIME_ADVANCE handler failed:', e.message);
    return null;
  }
});

// What was found or bought in the same reply is in the pack before the rest fills the quiver.
registerRunsBefore('LOOT_DROP', ['REST']);
registerMarkerHandler('REST', async (parsed, context) => {
  if (!context?.characterId) return null;
  try {
    const type = String(parsed?.Type || '').toLowerCase();
    if (type !== 'short' && type !== 'long') {
      return { type: 'rest', success: false, reason: 'REST needs Type=short or Type=long' };
    }
    // A7: no hour of quiet in the middle of a fight. Everything else about whether they rest is the DM's.
    if (context.sessionId) {
      const { runningFight } = await import('./defeatOutcomeService.js');
      if (await runningFight(context.sessionId)) return { type: 'rest', success: false, reason: 'a fight is on; nobody rests until it is over' };
    }
    const dice = parsed?.Dice != null ? Math.max(0, Math.trunc(Number(parsed.Dice)) || 0) : null;
    // A night on the road closes a day of it: the day is walked first.
    if (type === 'long' && !(parsed?.Actor && !/^(party|all)$/i.test(parsed.Actor.trim()))) {
      const { beforeCamp } = await import('./journeyService.js');
      const campaignId = (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]))?.campaign_id;
      if (campaignId != null) await beforeCamp(campaignId, { characterId: context.characterId, sessionId: context.sessionId ?? null });
    }
    const r = await applyRest({
      sessionId: context.sessionId ?? null, characterId: context.characterId,
      type, actor: parsed?.Actor || null, dice
    });
    if (!r || r.success === false) {
      return { type: 'rest', success: false, tooSoon: !!r?.tooSoon, reason: r?.reason || 'rest failed' };
    }
    return { type: 'rest', success: true, ...r.event };
  } catch (e) {
    console.error('[restTimeService] REST handler failed:', e.message);
    return null;
  }
});

export default {
  advanceClockForSession, advanceTimeForSession, applyRest, applyDowntimeRest,
  formatTimeEventBlock, sessionEndDays, spendHitDice, hitDiceRegain,
  parseDicePool, totalDice, LONG_REST_HOURS, SHORT_REST_HOURS
};
