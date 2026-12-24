/**
 * Manoeuvres in a fight (combat-systems-review, Zach 2026-12-23).
 *
 *   Q34  HOMEBREW HB-FLANKING. [FLANK]: circle behind an enemy an ally already has
 *        engaged, for +2 (not advantage) to both, melee only. No grid: the engine keeps
 *        who stands opposite whom, until one of them moves, falls or loses their wits.
 *   Q36  2024 book. [UNARMED_STRIKE]: a grapple or a shove takes the place of one attack;
 *        the target saves with the better of Strength and Dexterity. [DROP_PRONE] is
 *        free; [STAND] costs half of your speed.
 *
 * Everything works for both sides. The player rolls their own save.
 */
import FEATURE_FLAGS from '../config/featureFlags.js';
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler, registerRunsBefore } from './markerPipeline.js';
import { FLANKING_BONUS } from './combatHouseRules.js';
import { changeFacts, combatants, readFacts, statsOf } from './combatFactsService.js';
import { addCondition, getConditions, hasIncapacitatingCondition, pbForCr, pbForLevel, removeCondition } from './conditionService.js';

/** What going round behind somebody takes out of a turn's movement. The rule names no distance (the report). */
export const CIRCLE_FEET = 10;
const yes = (v) => /^(?:true|yes|1)$/i.test(String(v ?? '').trim());
const sideOf = (c) => (c.type === 'enemy' ? 'enemy' : 'party');
const no = (type, reason) => ({ type, success: false, reason, house: true });
const mod = (score) => Math.floor(((Number(score) || 10) - 10) / 2);

async function fightOf(context) {
  const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
  const seq = context?.sessionId ? await getCurrentEncounterSeq(context.sessionId) : null;
  return seq && await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [context.sessionId, seq]) ? seq : null;
}

/** Somebody in this fight by name; "Player" is the hero. With what `combatants` knows about them. */
export async function inFight(context, seq, name) {
  const { isPlayerRef } = await import('../utils/playerName.js');
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [context.characterId]);
  const want = String(name || 'Player').trim().toLowerCase();
  const mine = isPlayerRef(want, pc?.name) || isPlayerRef(want, pc?.nickname);
  const all = await combatants(context.sessionId, seq);
  return all.find((c) => (mine ? c.type === 'player' : String(c.name).toLowerCase() === want)) || null;
}
const kindOf = (c) => (c.type === 'ally' ? 'ally' : c.type);
const able = async (c) => c?.state === 'up' && (c.type === 'ally' || !(await hasIncapacitatingCondition(kindOf(c), c.id)));

/** May they act now? Party members on their own turn; enemies are the DM's. Null when they may. */
async function notTheirTurn(context, seq, c) {
  if (c.type === 'enemy') return null;
  const { checkTurnIdentity } = await import('./turnLedgerService.js');
  const id = await checkTurnIdentity(context.sessionId, seq, c.key);
  return id.allowed ? null : id.reason;
}

/** Take feet out of somebody's turn: null, or why they cannot. */
async function walk(context, seq, c, feet) {
  const { isSpeedZero, moveBudget, spendMove, speedFor } = await import('./movementService.js');
  if (await isSpeedZero(context.sessionId, kindOf(c), c.id)) return `${c.name} cannot move`;
  const budget = await moveBudget(context.sessionId, seq, c.key);
  if (!budget) return null;
  const left = (await speedFor(context.sessionId, kindOf(c), c.id)) * (budget.dashed ? 2 : 1) - budget.spent;
  if (feet > left) return `${c.name} has not enough movement left`;
  await spendMove(context.sessionId, seq, c.key, feet);
  return null;
}

/** An enemy whose reach is left, or who is brushed past, strikes. The engine runs it; the player's own is asked about. */
export async function takeOpportunities(context, guards, moverName, seq) {
  if (!guards.length) return [];
  const { dispatchParsedMarker } = await import('./markerPipeline.js');
  const { offerOpportunity } = await import('./reactionOfferService.js');
  const all = await combatants(context.sessionId, seq);
  const out = [];
  for (const { key, name: g } of guards) {
    const c = all.find((x) => x.key === key);
    if (!c || !(await able(c)) || c.type === 'ally') continue;
    if (c.type === 'player') { await offerOpportunity(context.sessionId, seq, c.id, moverName); continue; }
    const r = await dispatchParsedMarker('OPPORTUNITY_ATTACK', { Attacker: g, Target: moverName }, context);
    if (r?.result?.success) out.push({ schemaKey: 'OPPORTUNITY_ATTACK', ok: true, parsed: { Attacker: g, Target: moverName }, result: r.result });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Where somebody stands is settled before the blow written in the same reply: circling and
// getting up change its dice, and the attack kinds come first in the schema order.
const BLOWS = ['ENEMY_ATTACK', 'ATTACK'];
registerRunsBefore('FLANK', BLOWS, () => true);
registerRunsBefore('STAND', BLOWS, () => true);
registerRunsBefore('CONDITION_REMOVE', BLOWS, (parsed) => /^prone$/i.test(String(parsed?.Condition || '').trim()));

// HOMEBREW HB-FLANKING (Q34)
// ---------------------------------------------------------------------------
registerHandler('FLANK', async (parsed, context) => {
  if (!FEATURE_FLAGS.HOMEBREW_FLANKING) return null;
  const t = 'flank';
  const seq = await fightOf(context);
  if (!seq) return no(t, 'no fight is running');
  const [me, target, friend] = [await inFight(context, seq, parsed?.Attacker), await inFight(context, seq, parsed?.Target || ' '), await inFight(context, seq, parsed?.With || ' ')];
  if (!me || !target || !friend) return no(t, 'flanking needs Attacker=, Target= and With= (the ally already on the target), all in this fight');
  if (sideOf(me) === sideOf(target) || sideOf(friend) !== sideOf(me) || friend.key === me.key) return no(t, 'flanking takes two on one side against one on the other');
  if (!(await able(me)) || !(await able(friend))) return no(t, 'both must be up and able to act');
  if (target.state !== 'up') return no(t, `${target.name} is already out of the fight`);
  const turn = await notTheirTurn(context, seq, me);
  if (turn) return no(t, turn);
  const { distanceBetween } = await import('./movementService.js');
  const near = async (a) => { const d = await distanceBetween(context.sessionId, seq, a.key, target.key); return d.feet == null || d.feet <= 5; };
  if (!(await near(friend))) return no(t, `${friend.name} is not in melee with ${target.name}`);
  const facts = await readFacts(context.sessionId, seq);
  if (facts.narrow === true || (Array.isArray(facts.narrow) && facts.narrow.includes(target.place))) return no(t, 'there is no room to circle here');
  if (await inFormation(context.sessionId, seq, target.key)) return no(t, `${target.name} and the others cover each other's backs`);
  if ((facts.flanks || []).some((f) => f.target === target.key && f.by.includes(me.key) && f.by.includes(friend.key))) return { type: t, success: true, house: true, fact: `${me.name} and ${friend.name} already have ${target.name} between them.` };
  if (!(await near(me))) {
    const { closeIn } = await import('./battlefieldService.js');
    const why = await closeIn(context, seq, { key: me.key, kind: kindOf(me), id: me.id, name: me.name }, target.key, `${me.name} has to reach ${target.name} first`);
    if (why) return no(t, why);
  }
  const stuck = await walk(context, seq, me, CIRCLE_FEET);
  if (stuck) return no(t, stuck);
  await changeFacts(context.sessionId, seq, (f) => { f.flanks = [...(f.flanks || []).filter((x) => !(x.target === target.key && x.by.includes(me.key))), { target: target.key, by: [me.key, friend.key] }]; });
  // Brushing past another guard on the way round gives that one a free blow, unless they Disengaged.
  const { getEntry } = await import('./actionStateService.js');
  const slipped = !!(await getEntry(context.sessionId, seq, me.key)).disengage;
  const past = slipped ? [] : (await Promise.all(String(parsed?.Past || '').split(',').map((n) => n.trim()).filter(Boolean).map((n) => inFight(context, seq, n)))).filter((c) => c && sideOf(c) !== sideOf(me) && c.key !== target.key && c.state === 'up');
  const opportunities = await takeOpportunities(context, past, me.type === 'player' ? 'Player' : me.name, seq);
  return { type: t, success: true, house: true, opportunities, attacker: me.name, target: target.name, with: friend.name,
    line: `${me.type === 'player' ? 'You have' : `${me.name} has`} ${target.type === 'player' ? 'you' : target.name} between ${me.type === 'player' ? 'yourself' : me.name} and ${friend.type === 'player' ? 'you' : friend.name}: +${FLANKING_BONUS} to hit in melee for both, for as long as it holds.` };
});

/** Shoulder to shoulder: nobody gets behind them while two of them still stand. */
async function inFormation(sessionId, seq, key) {
  const f = (await readFacts(sessionId, seq)).formation || [];
  if (!f.includes(key)) return false;
  return (await combatants(sessionId, seq)).filter((c) => f.includes(c.key) && c.state === 'up').length >= 2;
}
registerHandler('FORMATION', async (parsed, context) => {
  const seq = await fightOf(context);
  if (!seq) return no('formation', 'no fight is running');
  const who = [];
  for (const n of String(parsed?.Members || '').split(',').map((s) => s.trim()).filter(Boolean)) { const c = await inFight(context, seq, n); if (c) who.push(c); }
  if (!yes(parsed?.Broken) && who.length < 2) return no('formation', 'it takes two or more, named, to stand back to back');
  const keys = who.map((c) => c.key);
  await changeFacts(context.sessionId, seq, (f) => {
    const kept = (f.formation || []).filter((k) => !keys.includes(k));
    f.formation = yes(parsed?.Broken) ? (keys.length ? kept : []) : [...kept, ...keys];
    if (!yes(parsed?.Broken)) f.flanks = (f.flanks || []).filter((x) => !keys.includes(x.target));
  });
  return { type: 'formation', success: true, house: true, fact: yes(parsed?.Broken) ? 'The formation is broken: they can be flanked.' : `${who.map((c) => c.name).join(', ')} cover each other's backs: none of them can be flanked.` };
});

/** +2 when this attacker and an ally stand opposite this target, both able and all still there. Melee only. */
export async function flankBonus(sessionId, seq, attackerKey, targetKey, { ranged = false } = {}) {
  if (!FEATURE_FLAGS.HOMEBREW_FLANKING || ranged) return 0;
  const hit = ((await readFacts(sessionId, seq)).flanks || []).find((f) => f.target === targetKey && f.by.includes(attackerKey));
  if (!hit) return 0;
  const all = await combatants(sessionId, seq);
  for (const k of hit.by) if (!(await able(all.find((c) => c.key === k)))) return 0;
  return FLANKING_BONUS;
}

/** Somebody moved off, or was thrown back: whatever they were part of is over. */
export async function breakPositions(sessionId, seq, key) {
  const f = await readFacts(sessionId, seq);
  if (!(f.flanks || []).some((x) => x.target === key || x.by.includes(key)) && !(f.formation || []).includes(key)) return;
  await changeFacts(sessionId, seq, (g) => {
    g.flanks = (g.flanks || []).filter((x) => x.target !== key && !x.by.includes(key));
    g.formation = (g.formation || []).filter((k) => k !== key);
  });
}

// ---------------------------------------------------------------------------
// 2024: Unarmed Strike — grapple or shove (Q36)
// ---------------------------------------------------------------------------
const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
const sizeAt = (s) => { const at = SIZES.findIndex((x) => String(s || 'medium').toLowerCase().includes(x)); return at < 0 ? 2 : at; };

/** { dc, size, handFree } for whoever strikes, or what the target is made of. */
async function bodyOf(c) {
  if (c.type === 'enemy') {
    const s = statsOf(c.row) || {};
    return { dc: 8 + mod(s.abilities?.str) + pbForCr(s.cr), size: sizeAt(s.size), handFree: true };
  }
  if (c.type === 'ally') return { dc: 10, size: 2, handFree: true };
  const row = c.type === 'player' ? await dbGet('SELECT ability_scores AS a, level AS l, size, equipment FROM characters WHERE id = ?', [c.id])
    : await dbGet("SELECT companion_ability_scores AS a, companion_level AS l, NULL AS size, equipment FROM companions WHERE id = ?", [c.id]);
  const a = safeParse(row?.a, {}) || {};
  const eq = safeParse(row?.equipment, {}) || {};
  const two = (eq.mainHand?.properties || []).some((p) => /two.?handed/i.test(p));
  return { dc: 8 + mod(a.str ?? a.strength) + pbForLevel(row?.l), size: sizeAt(row?.size), handFree: !(eq.offHand?.name || eq.offhand?.name) || !eq.mainHand?.name || two };
}

const DONE = {
  grapple: (a, t) => `${a} ${a === 'You' ? 'have' : 'has'} hold of ${t}`,
  prone: (a, t) => `${a} ${a === 'You' ? 'knock' : 'knocks'} ${t} off ${t === 'you' ? 'your' : 'their'} feet`,
  push: (a, t) => `${a} ${a === 'You' ? 'drive' : 'drives'} ${t} back a pace`,
};

/** The strike went home: the condition, or the step back. */
async function strikeLands(sessionId, seq, me, target, choice) {
  const [a, t] = [me.type === 'player' ? 'You' : me.name, target.type === 'player' ? 'you' : target.name];
  if (choice === 'push') await breakPositions(sessionId, seq, target.key);
  else {
    const r = await addCondition(target.type, target.id, choice === 'prone' ? 'prone' : 'grappled', choice === 'grapple' ? { grappler: { kind: me.type, id: me.id, name: me.name } } : null);
    if (r?.success === false) return { landed: false, line: `${target.type === 'player' ? 'You' : target.name} ${choice === 'prone' ? 'cannot be knocked down' : 'cannot be held'}.` };
  }
  return { landed: true, line: `${DONE[choice](a, t)}.` };
}

registerHandler('UNARMED_STRIKE', async (parsed, context) => {
  const t = 'unarmed_strike';
  const seq = await fightOf(context);
  if (!seq) return no(t, 'no fight is running');
  const raw = String(parsed?.Choice || '').toLowerCase();
  const choice = /grap/.test(raw) ? 'grapple' : /prone|trip|down/.test(raw) ? 'prone' : /push|shove|back/.test(raw) ? 'push' : null;
  if (!choice) return no(t, 'Choice= is grapple, prone or push; a plain blow is an ATTACK');
  const me = await inFight(context, seq, parsed?.Attacker);
  const target = await inFight(context, seq, parsed?.Target || ' ');
  if (!me || !target || sideOf(me) === sideOf(target)) return no(t, 'it needs an attacker and somebody on the other side, both in this fight');
  if (!(await able(me))) return no(t, `${me.name} is in no state to act`);
  if (target.state !== 'up') return no(t, `${target.name} is already out of the fight`);
  const turn = await notTheirTurn(context, seq, me);
  if (turn) return no(t, turn);
  const { distanceBetween } = await import('./movementService.js');
  const d = await distanceBetween(context.sessionId, seq, me.key, target.key);
  if (d.feet != null && d.feet > 5) return no(t, `${target.name} is out of arm's reach`);
  const [mine, theirs] = [await bodyOf(me), await bodyOf(target)];
  if (theirs.size > mine.size + 1) return no(t, `${target.name} is far too big for that`);
  if (choice === 'grapple' && !mine.handFree) return no(t, `${me.type === 'player' ? 'you have' : `${me.name} has`} no hand free to grab with`);
  const conds = await getConditions(target.type, target.id);
  if (choice === 'prone' && conds.includes('prone')) return no(t, `${target.name} is already down`);

  // It takes the place of one attack of the Attack action.
  if (me.type === 'enemy') {
    const { checkEnemyAction } = await import('./enemyEconomyService.js');
    const gate = await checkEnemyAction(context.sessionId, seq, me.key, me.name, me.id, { multiattack: yes(parsed?.Multiattack) });
    if (gate?.error) return no(t, gate.error);
  } else {
    const { attackBudgetDecision, getBudget, recordAttack } = await import('./turnLedgerService.js');
    const { extraAttackCount } = await import('./classFeatureService.js');
    const row = me.type === 'player' ? await dbGet('SELECT class, level FROM characters WHERE id = ?', [me.id]) : await dbGet('SELECT companion_class AS class, companion_level AS level FROM companions WHERE id = ?', [me.id]);
    const extraAttacks = row ? extraAttackCount(row.class, row.level) : 0;
    const budget = await getBudget(context.sessionId, seq, me.key);
    if (budget) {
      const go = attackBudgetDecision(budget, { extraAttacks });
      if (!go.allowed) return no(t, go.reason);
      await recordAttack(context.sessionId, seq, me.key, { extraAttacks });
    }
  }

  const label = choice === 'grapple' ? 'a grapple' : 'a shove';
  const who = { attacker: me.name, target: target.name, choice };
  if (target.type === 'player') {
    const a = safeParse((await dbGet('SELECT ability_scores FROM characters WHERE id = ?', [target.id]))?.ability_scores, {}) || {};
    const { getPcCheckModifier } = await import('./rollRequestService.js');
    const bonus = async (ab, s) => (await getPcCheckModifier(target.id, 'save', ab).catch(() => null))?.modifier ?? mod(s);
    const use = await bonus('Strength', a.str) >= await bonus('Dexterity', a.dex) ? 'Strength' : 'Dexterity';
    const { postPendingSave } = await import('./enemySpellService.js');
    const posted = await postPendingSave(context.sessionId, target.id, use, mine.dc, 'pendingManoeuvre', { spell: null, seq, choice, me: { key: me.key, type: me.type, id: me.id, name: me.name }, target: { key: target.key, type: 'player', id: target.id, name: target.name } });
    if (!posted) return no(t, 'that save could not be asked for');
    return { type: t, success: true, house: true, pending: true, ...who, line: `${me.name} ${choice === 'grapple' ? 'grabs for you' : 'throws their weight at you'}.`, fact: `${me.name} tries ${label} on the player, who is rolling to resist it. Do not say how it ends.` };
  }
  let save;
  if (target.type === 'enemy') {
    const { rollEnemySave } = await import('./enemySpellService.js');
    const { enemySaveModifier } = await import('./spellCastService.js');
    const ab = await enemySaveModifier(target.row, 'str') >= await enemySaveModifier(target.row, 'dex') ? 'str' : 'dex';
    save = await rollEnemySave(context.sessionId, seq, target.row, ab, mine.dc, label, { condition: choice === 'prone' ? 'prone' : 'grappled' });
  } else {
    const { rollCompanionSave } = await import('./enemySpellService.js');
    const a = safeParse((await dbGet('SELECT companion_ability_scores AS a FROM companions WHERE id = ?', [target.id]))?.a, {}) || {};
    save = await rollCompanionSave(context.sessionId, context.characterId, target.name, mod(a.str) >= mod(a.dex) ? 'str' : 'dex', mine.dc, label);
  }
  if (save.success) return { type: t, success: true, house: true, landed: false, ...who, line: `${target.name} ${choice === 'grapple' ? 'twists out of the grip' : 'keeps their feet'}.` };
  const done = await strikeLands(context.sessionId, seq, me, target, choice);
  return { type: t, success: true, house: true, ...who, ...done };
});

/** The player's save against a grapple or a shove is in: { line, fact } or null when the roll was for something else. */
export async function applyPendingManoeuvre(sessionId, effectKey, rollOutcome) {
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  const e = cfg.pendingManoeuvre;
  if (!e || e.key !== effectKey) return null;
  delete cfg.pendingManoeuvre;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  const { rolledSaveMade } = await import('./combatHouseRules.js');
  const r = rolledSaveMade(rollOutcome) ? { landed: false, line: e.choice === 'grapple' ? `You wrench free before ${e.me.name} gets a grip.` : `You brace, and ${e.me.name} cannot shift you.` }
    : await strikeLands(sessionId, e.seq, e.me, e.target, e.choice);
  return { ...r, fact: `[ENGINE FACT, binding: ${r.line}]` };
}

// ---------------------------------------------------------------------------
// Prone by choice, and getting up (Q36)
// ---------------------------------------------------------------------------
async function onTheGround(parsed, context, type) {
  const seq = await fightOf(context);
  if (!seq) return { bad: no(type, 'no fight is running') };
  const c = await inFight(context, seq, parsed?.Target);
  if (!c || c.type === 'ally') return { bad: no(type, `nobody in this fight is called ${parsed?.Target}`) };
  if (!(await able(c))) return { bad: no(type, `${c.name} is in no state to act`) };
  const turn = await notTheirTurn(context, seq, c);
  if (turn) return { bad: no(type, turn) };
  return { seq, c, prone: (await getConditions(c.type, c.id)).includes('prone') };
}
registerHandler('DROP_PRONE', async (parsed, context) => {
  const { bad, c, prone } = await onTheGround(parsed, context, 'drop_prone');
  if (bad) return bad;
  if (prone) return no('drop_prone', `${c.name} is already prone`);
  const r = await addCondition(c.type, c.id, 'prone');
  if (r?.success === false) return no('drop_prone', r.reason);
  return { type: 'drop_prone', success: true, house: true, target: c.name, line: `${c.type === 'player' ? 'You drop' : `${c.name} drops`} flat: harder to hit from afar, easier up close.` };
});

const standLine = (c) => `${c.type === 'player' ? 'You get' : `${c.name} gets`} back up, and it costs half the movement of the turn.`;
/** Getting up: half of their speed, or why not. Shared with CONDITION_REMOVE prone in a fight. */
export async function standUp(context, seq, c) {
  const { speedFor } = await import('./movementService.js');
  const half = Math.floor((Number(await speedFor(context.sessionId, c.type, c.id)) || 30) / 2);
  const stuck = await walk(context, seq, c, half);
  if (stuck) return { success: false, reason: `${stuck}: standing up takes half of a turn's movement` };
  await removeCondition(c.type, c.id, 'prone');
  return { success: true, feet: half };
}
registerHandler('STAND', async (parsed, context) => {
  const { bad, seq, c, prone } = await onTheGround(parsed, context, 'stand');
  if (bad) return bad;
  if (!prone) return no('stand', `${c.name} is already standing`);
  const r = await standUp(context, seq, c);
  if (!r.success) return no('stand', r.reason);
  return { type: 'stand', success: true, house: true, target: c.name, feet: r.feet, line: standLine(c) };
});

/** CONDITION_REMOVE prone for whoever's turn it is: that is getting up, and costs what it costs. Null: not our case. */
export async function getUp(name, context) {
  const seq = await fightOf(context);
  const c = seq ? await inFight(context, seq, name) : null;
  if (!c || c.type === 'ally' || !(await getConditions(c.type, c.id)).includes('prone')) return null;
  const { getTurnState } = await import('./combatTurnService.js');
  if ((await getTurnState(context.sessionId, seq))?.currentTurn?.key !== c.key) return null;
  const r = await standUp(context, seq, c);
  return { type: 'stand', house: true, target: c.name, ...r, ...(r.success ? { line: standLine(c) } : {}) };
}

export default { CIRCLE_FEET, flankBonus, breakPositions, takeOpportunities, applyPendingManoeuvre, getUp, inFight };
