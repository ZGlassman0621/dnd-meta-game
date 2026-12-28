/**
 * What the player rolls next, in plain words, and whose turn it is.
 *
 * Read from what the session already holds: a turn's reply ends with these,
 * and returning to the session shows them again (audit B1). Nothing here asks
 * for a new roll; the one thing that can, Elder's Breath, is the caller's.
 */
import FEATURE_FLAGS from '../config/featureFlags.js';
import { outOfCombatRollPrompts } from './playerRollService.js';
import { currentReactionDie, reactionDiePrompt } from './playerReactionDiceService.js';
import { luckPrompt } from './speciesTraitService.js';
import { getCurrentEncounterSeq } from './enemyCombatService.js';
import { getTurnState } from './combatTurnService.js';
import { markedTurnState } from './combatFactsService.js';
import { spendHint } from './diceSpendService.js';
import { knockoutHint } from './knockoutService.js';

export function signedNum(n) { const v = Number(n || 0); return `${v >= 0 ? '+' : '−'}${Math.abs(v)}`; }

/**
 * @param {number} sessionId
 * @param {object} cfg - the session's parsed session_config
 * @param {{ first?: string[], recharge?: () => Promise<string|null> }} [opts]
 *   first: prompts already waiting (a reaction question); recharge: Elder's Breath
 */
export async function pendingRollPrompts(sessionId, cfg, { first = [], recharge = null } = {}) {
  const prompts = [...first];
  if (cfg.pendingRoll?.bank === 'perception') {
    const pr = cfg.pendingRoll;
    const add = (Number(pr.modifier) || 0) + (Number(pr.penalty) || 0);
    const k = pr.count || 3;
    const where = pr.trigger === 'first_ask' ? `Perception for ${pr.dungeon}` : `At the door of ${pr.dungeon}`;
    prompts.push(`🎲 ${where}: roll ${k} d20s for Perception and send all ${k} numbers in one message (e.g. "14 8 17"). Your first number is banked now and the others are held in reserve; I add ${signedNum(add)} after.`);
  } else if (cfg.pendingRoll) {
    // A check the DM asked for (ROLL_REQUEST, a trap or hazard save):
    // the player is told what to roll and what I add after,
    // never the DC (player-rolls-out-of-combat; live probe found the
    // ask rested on the DM's narration alone).
    const pr = cfg.pendingRoll;
    const add = (Number(pr.modifier) || 0) + (Number(pr.penalty) || 0) + (Number(pr.subclassBonus) || 0) + (Number(pr.featBonus) || 0) + (Number(pr.bendLuck) || 0);
    const two = pr.advantage === 'advantage' || pr.advantage === 'disadvantage';
    const what = pr.kind === 'save' ? `${pr.name} saving throw` : `${pr.name} check`;
    const waits = cfg.pendingHide && pr.effectKey === cfg.pendingHide.key ? cfg.pendingHide.heldAttack?.Target : null;
    prompts.push(`🎲 Roll ${two ? `two d20s (${pr.advantage}${pr.advantageReason ? `: ${pr.advantageReason}` : ''}) and send both` : 'a d20'} for ${/^[aeiou]/i.test(what) ? 'an' : 'a'} ${what} — I add ${signedNum(add)} after.${waits ? ` Your attack on ${waits} comes next.` : ''}`);
  }
  if (cfg.pendingInitiative) {
    // feat-addition-14: Tactician adds the player's own d4; Alert's +PB
    // is in the modifier; either feat offers the swap.
    const pi = cfg.pendingInitiative;
    const modWhy = (pi.featReasons || []).length ? `(Dex${(pi.featReasons || []).map((r) => `, ${r.split(' ')[0]}`).join('')})` : '(Dex)';
    prompts.push(pi.surprised
      ? `🎲 You are caught off guard: roll two d20s for initiative${pi.extraDie ? ` and a ${pi.extraDie} (Tactician)` : ''} and send ${pi.extraDie ? 'all three, the d20s first' : 'both'}; the lower d20 counts. I add ${signedNum(pi.modifier)} ${modWhy} after.${pi.canSwap ? ' To swap with a willing ally, add "swap with <name>".' : ''}`
      : pi.extraDie
      ? `🎲 Roll a d20 and a ${pi.extraDie} (Tactician) for initiative — send both, d20 first (e.g. "14 3"); I add ${signedNum(pi.modifier)} ${modWhy} after.${pi.canSwap ? ' To swap with a willing ally, add "swap with <name>".' : ''}`
      : `🎲 Roll a d20 for initiative — I add ${signedNum(pi.modifier)} ${modWhy} after.${pi.canSwap ? ` ${(pi.swapSources || []).join('/')}: to swap with a willing ally, add "swap with <name>".` : ''}`);
  }
  if (cfg.pendingConcentration?.dcs?.length) {
    const pc = cfg.pendingConcentration;
    const extra = `${pc.proficiency ? ` and ${signedNum(pc.proficiency)} (proficiency)` : ''}${pc.penalty ? ` and ${signedNum(pc.penalty)} (exhaustion)` : ''}${pc.featBonus ? ` and ${signedNum(pc.featBonus)} (Conjuration Adept)` : ''}${pc.extra ? ` and ${signedNum(pc.extra)} (Bane)` : ''}`;
    prompts.push(`🎲 Roll ${pc.mode ? `two d20s (${pc.mode}) and send both for a` : 'a d20'} Constitution saving throw to keep concentration on ${pc.spell}; I add ${signedNum(pc.conMod)} (CON)${extra} after.`);
  }
  if (cfg.pendingSpellEffect?.species) {
    const ps = cfg.pendingSpellEffect;
    prompts.push(`🎲 Roll ${ps.spec} for your ${ps.spell}${ps.kind === 'healing' ? ` on ${ps.targets?.[0]?.kind === 'player' ? 'yourself' : ps.targets?.[0]?.name}` : ''} and send the total${ps.note ? ` — ${ps.note}` : ''}.`);
  }
  if (cfg.pendingSpellEffect && !cfg.pendingSpellEffect.species) {
    const ps = cfg.pendingSpellEffect;
    const on = [...new Set((ps.targets || []).map((t) => (t.kind === 'player' ? 'yourself' : t.name)).filter(Boolean))];
    prompts.push(`🎲 Roll ${ps.spec} for ${ps.spell}${on.length ? ` on ${on.join(', ')}` : ''} and send the total.`);
  }
  if (cfg.pendingHeal) {
    prompts.push(`🎲 Roll ${cfg.pendingHeal.dice} for ${cfg.pendingHeal.feature} — I add ${signedNum(cfg.pendingHeal.flat)} after.`);
  }
  if (cfg.pendingDeathSave) {
    const coin = FEATURE_FLAGS.HOMEBREW_EXHAUSTION_COIN ? ' Or send "exhaustion" to stop the bleeding for a level of exhaustion.' : '';
    prompts.push(`🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count.${coin}`);
  }
  if (cfg.pendingAttack && cfg.pendingAttack.attackerKind === 'player') {
    const pa = cfg.pendingAttack;
    const two = pa.mode === 'advantage' || pa.mode === 'disadvantage';
    const why = Array.isArray(pa.modeReasons) && pa.modeReasons.length ? `: ${pa.modeReasons.join(', ')}` : '';
    prompts.push(`🎲 Roll ${two ? `two d20s (${pa.mode}${why})` : 'a d20'} to attack ${pa.target} with your ${pa.weapon} — I add ${signedNum(pa.attackBonus)} and check it against ${pa.target}'s AC.`);
  }
  if (cfg.pendingDamage) {
    prompts.push(`🎲 Roll ${cfg.pendingDamage.diceText} for damage${cfg.pendingDamage.critTurn ? `, ${cfg.pendingDamage.critTurn}, and send the total` : ''} — I add ${signedNum(cfg.pendingDamage.flat)} after.${await knockoutHint(cfg.pendingDamage.pending)}`);
  }
  if (cfg.pendingBacklashReduction) {
    const pb = cfg.pendingBacklashReduction;
    prompts.push(`🎲 Roll 4d6 for Backlash's damage reduction, add ${signedNum(pb.mod || 0)}, and send the total.`);
  }
  // Out-of-combat asks (Hit Dice, cold saves) — only while no
  // in-combat roll is waiting, so the player has one ask at a time.
  if (prompts.length === 0) prompts.push(...await outOfCombatRollPrompts(sessionId));
  // Elder's Breath: at the start of the player's turn the recharge die is
  // asked for on its own.
  // A waiting reaction die is asked for on its own: the next number is its.
  const waitingDie = await currentReactionDie(sessionId);
  if (waitingDie) prompts.splice(0, prompts.length, reactionDiePrompt(waitingDie));
  const ask = waitingDie || !recharge ? null : await recharge();
  if (ask) prompts.splice(0, prompts.length, ask);
  // A reroll still owed (Halfling Luck) is the one thing asked for.
  if (cfg.pendingLuck) prompts.splice(0, prompts.length, luckPrompt(cfg.pendingLuck));
  else {
    // Q42: said with the ask, because it must be spent before anything is made of the roll.
    const at = prompts.findIndex((p) => p.startsWith('🎲'));
    if (at >= 0) prompts[at] += await spendHint(sessionId);
  }
  return prompts;
}

/** The fight tracker's state, or null outside a turn order. */
export async function liveTurnState(sessionId, cfg) {
  const seq = await getCurrentEncounterSeq(sessionId);
  const ts = seq ? await markedTurnState(sessionId, seq).catch((e) => { console.error('[turn state] marks failed:', e.message); return getTurnState(sessionId, seq); }) : null;
  if (!ts) return null;
  return {
    encounterSeq: seq,
    turnOrder: ts.turnOrder,
    currentTurn: ts.turnOrder.findIndex((c) => c.key === ts.currentTurn?.key),
    round: ts.round,
    awaitingInitiative: cfg.pendingInitiative ? cfg.pendingInitiative.name : null,
  };
}
