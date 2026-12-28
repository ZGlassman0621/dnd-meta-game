/**
 * What the player may do with a die they have just rolled, before anything is made
 * of it (combat-systems-review, Zach 2026-12-23):
 *
 *   "4, inspiration 15"   Heroic Inspiration (2024 book): any die, after seeing it; the
 *                         new one stands even if worse; one die of a pair. (Q42)
 *   "4, omens 3" and its kin   what a feat or a reaction spell does to the roll: magicFeatService.
 *   "4, lucky foot 15", "6, focus 5 and 3", "6, anchor", "dream wisdom"   what a magic item does to it: arcanaItemService.
 *   "28, tenacious 4", "9, grasping 5"  what a subclass does to it: arcanaSubclassService, arcaneShotService.
 *   "4, exhaustion 15"    HOMEBREW HB-EXHAUSTION-COIN: a level for a new roll, when
 *                         the first one fails. (Q44)
 *   "1, exhaustion"       the same: a natural 1 on a d20 test becomes a pass.
 *   "exhaustion"          the same: bleeding out stops, at a death save.
 *
 * It all comes in the one message that reports the roll, so nothing is told on a die
 * that may still change. A typed die is final otherwise (Q39).
 */
import FEATURE_FLAGS from '../config/featureFlags.js';
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { hasHeroicInspiration, spendHeroicInspiration } from './rollRequestService.js';
import { buyStable, payExhaustion } from './lifeHouseRules.js';

const NUMS = String.raw`\d{1,3}(?:\s*(?:,|and|\+|\s)\s*\d{1,3})*`;
const SPEND = new RegExp(String.raw`^\s*(${NUMS})?\s*[,;:.-]?\s*(?:i\s+)?(?:use|spend|take)?\s*(?:my|a level of)?\s*(heroic inspiration|inspiration|exhaustion)\b\s*[,;:-]?\s*(\d{1,3})?\s*[.!]?\s*$`, 'i');

/** { numbers, how: 'inspiration'|'exhaustion', again } or null: this message spends nothing. */
export function parseSpend(action) {
  const m = String(action || '').match(SPEND);
  if (!m) return null;
  return { numbers: (m[1]?.match(/\d+/g) || []).map(Number), how: /exhaustion/i.test(m[2]) ? 'exhaustion' : 'inspiration', again: m[3] != null ? Number(m[3]) : null };
}

const ROLLS = ['pendingRoll', 'pendingInitiative', 'pendingAttack', 'pendingDamage', 'pendingConcentration', 'pendingDeathSave', 'pendingHeal', 'pendingSpellEffect',
  'pendingHitDice', 'pendingColdSaves', 'pendingReactionDice', 'pendingBacklashReduction', 'pendingRecharge'];
const readCfg = async (sid) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sid]))?.session_config, {}) || {};
const writeCfg = (sid, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sid]);

/** The d20 test now waiting, and whether these dice fail it. Null when no d20 test waits. */
async function testWaiting(cfg, dice) {
  const pick = (mode) => (dice.length < 2 || !mode ? dice[0] : mode === 'advantage' ? Math.max(...dice) : Math.min(...dice));
  if (cfg.pendingRoll && cfg.pendingRoll.bank !== 'perception') {
    const p = cfg.pendingRoll;
    const die = pick(p.advantage);
    const total = Math.max(die, Number(p.dieFloor) || 0) + ['modifier', 'penalty', 'subclassBonus', 'featBonus', 'bendLuck'].reduce((n, k) => n + (Number(p[k]) || 0), 0);
    return { slot: 'pendingRoll', die, fails: (die === 1 && !(p.dieFloor > 1)) || (die !== 20 && !(p.dc != null && total >= p.dc)) };
  }
  if (cfg.pendingConcentration?.dcs?.length) {
    const p = cfg.pendingConcentration;
    const die = pick(p.mode);
    const total = die + (Number(p.conMod) || 0) + (Number(p.penalty) || 0) + (Number(p.extra) || 0) + (Number(p.featBonus) || 0) + (Number(p.proficiency) || 0);
    return { slot: 'pendingConcentration', die, fails: die !== 20 && (die === 1 || total < p.dcs[0]) };
  }
  if (cfg.pendingDeathSave) return { slot: 'pendingDeathSave', die: dice[0], fails: dice[0] < 10 };
  if (cfg.pendingAttack?.attackerKind === 'player') {
    const p = cfg.pendingAttack;
    const die = pick(p.mode);
    return { slot: 'pendingAttack', die, fails: die === 1 || (die < (p.critThreshold ?? 20) && die + (Number(p.attackBonus) || 0) < p.targetAc) };
  }
  return null;
}

/**
 * Settle what the player spends on the roll they report. Null: they spend nothing.
 *   { action, line }        the numbers to go on with, and what to tell them
 *   { hold: true, prompt }  nothing settled: the ask stands
 *   { stable: true, line }  the bleeding stopped
 */
export async function spendOnDice(sessionId, characterId, action) {
  const { declareOnDice } = await import('./magicFeatService.js');
  const declared = await declareOnDice(sessionId, characterId, action, testWaiting);
  if (declared) return declared;
  const { declareItemDice } = await import('./arcanaItemService.js');
  const worn = await declareItemDice(sessionId, characterId, action, testWaiting);
  if (worn) return worn;
  const { declareSubclassDice } = await import('./arcanaSubclassService.js');
  const pressed = await declareSubclassDice(sessionId, characterId, action);
  if (pressed) return pressed;
  const ask = parseSpend(action);
  if (!ask) return null;
  const cfg = await readCfg(sessionId);
  if (!ROLLS.some((k) => (Array.isArray(cfg[k]) ? cfg[k].length : cfg[k]))) return null;
  const said = ask.numbers.join(' and ');

  if (ask.how === 'inspiration') {
    if (!ask.numbers.length || ask.again == null) return { hold: true, prompt: 'To reroll a die with Heroic Inspiration, send what you rolled and the new die together, like "4, inspiration 15".' };
    const held = await hasHeroicInspiration('player', characterId);
    if (!held.held) return { action: said, line: `You hold no Heroic Inspiration, so the ${said} stands.` };
    await spendHeroicInspiration('player', characterId);
    // One die of a pair: the lower, which is the one worth rolling again either way.
    const low = Math.min(...ask.numbers);
    const dice = [...ask.numbers];
    dice[dice.indexOf(low)] = ask.again;
    return { action: dice.join(' and '), line: `Your Heroic Inspiration is spent: the ${low} becomes ${ask.again}, and it stands.` };
  }

  // HOMEBREW HB-EXHAUSTION-COIN
  if (!FEATURE_FLAGS.HOMEBREW_EXHAUSTION_COIN) return null;
  if (!ask.numbers.length) {
    if (!cfg.pendingDeathSave) return { hold: true, prompt: 'To pay for a new roll with a level of exhaustion, send what you rolled and the new die together, like "4, exhaustion 15".' };
    const got = await buyStable(characterId, sessionId);
    return got.paid ? { stable: true, line: `You force the bleeding to stop. It costs you a level of exhaustion, now ${got.level}. You are stable, and still down.` }
      : { hold: true, prompt: `That will not work: ${got.reason}. Your death save still waits.` };
  }
  const test = await testWaiting(cfg, ask.numbers);
  if (!test) return { action: said, line: `A level of exhaustion only buys back a failed d20, so the ${said} stands and nothing is spent.` };
  if (!test.fails) return { action: said, line: `The ${test.die} is enough. No exhaustion is spent.` };
  if (ask.again == null && test.die !== 1) return { hold: true, prompt: `Only a natural 1 can be turned into a pass. For a new roll, send both dice, like "${said}, exhaustion 15".` };
  const paid = await payExhaustion('player', characterId);
  if (!paid.paid) return { action: said, line: `You cannot pay with exhaustion: ${paid.reason}. The ${said} stands.` };
  if (ask.again != null) {
    const dice = [...ask.numbers];
    dice[dice.indexOf(Math.min(...dice))] = ask.again;
    return { action: dice.join(' and '), line: `You push past your limits: a level of exhaustion, now ${paid.level}, for a new roll. The ${ask.again} stands.` };
  }
  const fresh = await readCfg(sessionId);
  if (test.slot === 'pendingDeathSave') return { action: '10', line: `You refuse to let that one count: a level of exhaustion, now ${paid.level}, and it passes.` };
  fresh[test.slot] = { ...fresh[test.slot], forcedPass: true };
  await writeCfg(sessionId, fresh);
  return { action: said, line: `You refuse to fail: a level of exhaustion, now ${paid.level}, and that 1 passes.` };
}

/** What the prompt for a die adds when the player has something to spend on it. */
export async function spendHint(sessionId) {
  const s = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  const held = s?.character_id ? await hasHeroicInspiration('player', s.character_id) : null;
  const { declareHints } = await import('./magicFeatService.js');
  const { itemHints } = await import('./arcanaItemService.js');
  return `${held?.held ? ' You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.' : ''}${s?.character_id ? `${await declareHints(sessionId, s.character_id).catch(() => '')}${await itemHints(sessionId, s.character_id).catch(() => '')}` : ''}`;
}

export default { parseSpend, spendOnDice, spendHint };
