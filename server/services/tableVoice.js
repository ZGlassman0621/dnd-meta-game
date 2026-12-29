/**
 * What the player reads in a fight, in the Dungeon Master's voice (Q21, Q7;
 * combat-systems-review, 2026-12-23). The engine's results, refusals and
 * announcements are said as somebody at the table would say them. Armor class,
 * totals and difficulty stay out: the sums go to the roll-math panel.
 *
 * Pure: no database, no model.
 */
import { spellEffectSpec } from '../data/spellCatalog.js';

const cap = (s) => String(s || '').replace(/^\s*[a-z]/, (c) => c.toUpperCase());
const stop = (s) => String(s || '').trim().replace(/[.\s]+$/, '');
/** A line that used to carry the gear mark, said plainly. */
export const spoken = (line) => String(line || '').replace(/^\s*⚙\s*/, '');

const hpText = (who, hp) => (hp?.currentHp == null ? '' : ` ${who === 'You' ? 'You have' : `${who} has`} ${hp.currentHp}${hp.maxHp ? ` of ${hp.maxHp}` : ''} hit points left.`);

/** An enemy's attack, landed or not. */
export function enemyAttackSaid(r, playerName) {
  if (!r || r.type !== 'enemy_attack' || r.attackRoll == null) return null;
  const pc = r.targetType === 'player';
  const them = pc ? 'you' : (r.targetName || playerName || 'their target');
  if (!r.hit) return `${cap(r.enemyName)} misses ${them}.`;
  const hp = r.hpResult || {};
  const bits = [`${cap(r.enemyName)} hits ${them}${r.isCrit ? ', a savage critical blow,' : ''} for ${r.damage} damage${r.resisted?.result ? ` (${r.resisted.result} to ${r.resisted.damageType})` : ''}.`];
  if (hp.relentlessEndurance) bits.push(pc ? 'You should have dropped, and you refuse to: you stay up at 1 hit point.' : `${them} should have dropped, and stays up at 1 hit point.`);
  else if (hp.showWentOn) bits.push(pc ? 'You should have dropped. The show goes on: you stay up at 1 hit point, and are gone from sight.' : `${them} should have dropped, stays up at 1 hit point, and is gone from sight.`);
  else if (hp.knockedOut) bits.push(`${pc ? 'You are' : `${cap(them)} is`} knocked out, not killed: ${stop(hp.reason)}.`);
  else if (!pc && hp.savedFromDeath) bits.push(`${them} should have died. ${cap(hp.savedFromDeath.savior.name)} pulls them back. ${hp.savedFromDeath.price}`);
  else if (hp.died || hp.dead) bits.push(pc ? (hp.deathSaveFailuresAdded ? 'You were already dying, and that ends it. You are dead.' : 'You are dead.') : `${them} is dead.`);
  else if (hp.deathSaveFailuresAdded) bits.push(`${pc ? 'You are' : `${cap(them)} is`} already down: that counts as ${hp.deathSaveFailuresAdded === 1 ? 'a failed death save' : `${hp.deathSaveFailuresAdded} failed death saves`}.`);
  else if (hp.currentHp === 0) bits.push(pc ? 'You go down.' : `${them} goes down.`);
  else bits.push(hpText(pc ? 'You' : them, hp).trim());
  if (hp.warpedFlesh) bits.push(`${pc ? 'Your' : `${cap(them)}'s`} changed flesh answers: ${hp.warpedFlesh} temporary hit points.`);
  return bits.filter(Boolean).join(' ');
}

const lostText = (o) => (o.killed ? ` ${cap(o.target)} falls dead.` : o.knockedOut ? ` ${cap(o.target)} drops, out cold but breathing.` : o.targetWound ? ` ${cap(o.target)} looks ${String(o.targetWound).replace(/\s*\([^)]*\)$/, '')}.` : '');

/** A party attack: the player's (`you`) or a companion's. */
export function partyAttackSaid(o, how) {
  const swing = attackSaid(o, how);
  // What the target, or somebody beside it, did about the blow (creatureTraitService).
  return swing && o.traitLines?.length ? `${swing} ${o.traitLines.map((l) => `${l}.`).join(' ')}` : swing;
}
function attackSaid(o, { isPlayer = o?.attackerKind === 'player' } = {}) {
  if (!o || o.type !== 'party_attack' || o.success === false) return null;
  const who = isPlayer ? 'You' : o.attacker;
  const s = isPlayer ? '' : 's';
  if (o.awaitingDamage) return `${o.critical === 'hit' ? 'A perfect strike, a critical hit: ' : ''}${who} hit${s} ${o.target}.`;
  if (!o.hit) return `${who} miss${isPlayer ? '' : 'es'} ${o.target}.${o.grazeDealt ? ` The blow still grazes for ${o.grazeDealt}.` : ''}${o.killed ? lostText(o) : ''}`;
  const dealt = o.damageDealt ?? o.damage;
  return `${who} hit${s} ${o.target}${o.critical === 'hit' ? ' with a critical strike' : ''} for ${dealt} damage.${lostText(o)}`;
}

/** An enemy's spell on the party, once the engine has settled it: one line for each of them. */
export function enemySpellSaid(r, isPlayer) {
  if (!r || r.type !== 'enemy_cast' || r.success === false) return [];
  return (r.targets || []).map((t) => {
    if (!t || t.skipped || t.pending || t.kind === 'enemy') return null;
    const pc = isPlayer(t.target);
    const who = pc ? 'you' : t.target;
    const from = r.enemy ? `${cap(r.enemy)}'s ${r.spell}` : r.spell;
    if (t.shielded) return `${from} breaks on ${pc ? 'your' : `${t.target}'s`} Shield and does nothing.`;
    if (t.hit === false) return `${from} misses ${who}.`;
    const resisted = t.save?.success === true;
    const state = t.condition?.condition ? ` ${pc ? 'You are' : `${t.target} is`} ${t.condition.condition}.` : '';
    if (!(t.applied > 0)) return resisted ? `${cap(who)} shake${pc ? '' : 's'} off ${from}.` : state ? `${from} takes hold.${state}` : null;
    const hp = t.hp || {};
    const after = !pc && hp.savedFromDeath ? ` ${t.target} should have died. ${cap(hp.savedFromDeath.savior.name)} pulls them back. ${hp.savedFromDeath.price}` : !pc && hp.dead ? ` ${t.target} is dead.` : hp.deathSaveFailuresAdded ? ` ${pc ? 'You are' : `${t.target} is`} already down: that counts as ${hp.deathSaveFailuresAdded === 1 ? 'a failed death save' : `${hp.deathSaveFailuresAdded} failed death saves`}.`
      : hp.currentHp === 0 ? (pc ? ' You go down.' : ` ${t.target} goes down.`) : hpText(pc ? 'You' : t.target, hp);
    return `${from} ${resisted ? `catches ${who} only in part` : `hits ${who}${t.isCrit ? ' with terrible force' : ''}`}: ${t.applied} damage.${after}${state}`;
  }).filter(Boolean);
}

/** What a party member's healing or spell did, when the engine has already settled it: the player's
 *  own dice are said where they are sent. `isPlayer(name)` says who "you" is. */
export function partyEffectsSaid(r, isPlayer) {
  if (!r || r.success === false || r.pending) return [];
  const heal = (name, n) => (n > 0 ? `${isPlayer(name) ? 'You get' : `${name} gets`} ${n} hit points back.` : null);
  if (r.type === 'second_wind') return [heal(r.target, r.heal)].filter(Boolean);
  if (r.type === 'lay_on_hands') return [heal(r.target, r.healed)].filter(Boolean);
  if (r.type !== 'spell_cast') return [];
  const effects = r.effects || (r.effect ? [r.effect] : []);
  // Who threw it off and who did not. A spell that harms says it with the harm.
  const saves = (r.spellSaves || (r.spellSave ? [r.spellSave] : [])).filter((s) => s?.enemy);
  const quiet = effects.some((o) => o && (o.kind === 'damage' || o.pending)) || spellEffectSpec(r.spell)?.kind === 'damage';
  const caught = saves.filter((s) => !s.success).map((s) => s.enemy);
  const free = saves.filter((s) => s.success).map((s) => s.enemy);
  const state = r.conditions?.[0]?.addCondition?.success ? r.conditions[0].condition : null;
  const judged = quiet ? [] : [
    caught.length ? `${r.spell} takes hold of ${list(caught)}${state ? `: ${state}` : ''}.` : null,
    free.length ? `${cap(list(free))} shake${free.length === 1 ? 's' : ''} off ${r.spell}.` : null];
  return [...judged, ...effectsSaid(effects, isPlayer)].filter(Boolean);
}

/** What a spell's dice came to, once they are in: who is hurt and how they look, who is mended and where that leaves them. */
export function effectsSaid(effects, isPlayer) {
  return (effects || []).map((o) => {
    if (!o || o.pending) return null;
    if (o.kind === 'healing') {
      const you = isPlayer(o.target);
      const stands = o.now?.max ? ` ${you ? 'You are' : `${o.target} is`} at ${o.now.hp} of ${o.now.max}${o.now.temp > 0 ? `, with ${o.now.temp} temporary hit point${o.now.temp === 1 ? '' : 's'} on top` : ''}.` : '';
      return o.applied > 0 ? `${you ? 'You get' : `${o.target} gets`} ${o.applied} hit point${o.applied === 1 ? '' : 's'} back.${stands}` : null;
    }
    if (o.kind !== 'damage' || o.target === 'no declared target') return null;
    const held = o.saveSuccess === true ? `${cap(o.target)} throws off the worst of ${o.spell}` : `${o.spell} catches ${o.target}`;
    return `${held}${o.applied > 0 ? `: ${o.applied} damage` : ' and takes nothing'}.${lostText({ target: o.target, killed: o.killed, targetWound: o.wound })}`;
  }).filter(Boolean);
}

// What the engine calls a thing, and what a Dungeon Master says instead.
const REFUSALS = [
  [/^no attacks left this turn/i, 'You have already made your attack this turn'],
  [/^no actions left this turn/i, 'You have already used your action this turn'],
  [/^bonus action already spent/i, 'You have already used your bonus action this turn'],
  [/^no_slots_available/i, 'You have no spell slot left that can carry it. Say you push past your limits and it can still be cast, at two levels of exhaustion'],
  [/^no_expended_slot/i, 'You have no spent spell slot to get back'],
  [/^not_a_caster/i, 'That is not magic you can work'],
  [/^unknown spell: (.+)$/i, (m) => `You know no spell called ${m[1]}`],
  [/^once_per_turn/i, 'You have already done that this turn'],
  [/^Out of turn: it is (.+?)'s turn/i, (m) => `It is ${m[1]}'s moment, not yours`],
  [/^no active enemy named "(.+?)"/i, (m) => `There is no ${m[1]} here to fight`],
  [/^reaction[ _]already[ _]used/i, 'You have already reacted since your last turn'],
  [/^out of (.+?) — (.+?) cannot be fired/i, (m) => `You have no ${m[1]}s left for the ${m[2]}`],
  [/has no free hand for the somatic component of (.+?) \(holding (.+?)\)/i, (m) => `Your hands are full with the ${m[2].replace(/ and /, ' and the ')}, and ${m[1]} needs one free. Put one of them away on your sheet, then cast`],
  [/^roll initiative first/i, 'Everybody finds their footing first'],
  [/^the target is \d+ ft away — beyond the (.+?)'s (reach|long range)/i, (m) => `Your target is too far away for the ${m[1]}`],
  [/^no path between/i, 'There is no way through to them from where you stand'],
  [/ft of movement left, but/i, 'That is further than you can still move this turn'],
  [/cannot move \(speed 0\)/i, 'You cannot move'],
  [/already dashed this turn/i, 'You are already running flat out'],
  [/incapacitated and cannot take actions/i, 'You are in no state to act'],
  [/charmed by (.+?) and cannot target/i, (m) => `You cannot bring yourself to hurt ${m[1]}`],
  [/casting time cannot complete/i, 'That takes far longer to cast than a fight allows'],
  [/a leveled action spell was already cast this turn/i, 'You have already poured a full spell into this turn; only a cantrip can follow'],
  [/a bonus-action spell was already cast this turn/i, 'After that quick spell, only a cantrip can follow this turn'],
];

/** The reason, as the player would hear it. */
export function plainReason(reason) {
  const r = String(reason || '').trim();
  for (const [re, say] of REFUSALS) {
    const m = r.match(re);
    if (m) return typeof say === 'function' ? say(m) : say;
  }
  if (/^no active (?:encounter|combat)/i.test(r)) return 'There is no fight going on';
  // A marker's own grammar means nothing to the player.
  if (/[A-Z]\w*=|_/.test(r) || !r) return 'That does not come off';
  return cap(stop(r.replace(/\s*\([^)]*\d+\/\d+[^)]*\)/g, '').replace(/\bthe engine\b/gi, 'the fight')));
}

/** Refused before anything was spent: say why, and hand the choice back (Q7). */
export const refusalSaid = (reason) => `${plainReason(reason)}. Nothing is spent. What do you do instead?`;

const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
export { list as nameList };

/** The turn order, told as a Dungeon Master would. */
export function initiativeSaid(res) {
  const order = (res?.state?.turnOrder || []).map((c) => c.name);
  if (!order.length) return 'The fight begins.';
  const first = res.state.currentTurn?.type === 'player';
  return `${res.entry.initiative} for your initiative. ${first ? 'You move first' : `${order[0]} moves first`}; the order is ${list(order)}.`;
}

/** How a fight ended, from its record. */
export function fightOverSaid(outcome, how = null) {
  const by = (st) => outcome.enemies.filter((e) => e.status === st).map((e) => e.name);
  const bits = [];
  const add = (names, one, many) => { if (names.length) bits.push(`${list(names)} ${names.length === 1 ? one : many}`); };
  add(by('dead'), 'is dead', 'are dead');
  add(by('fled'), 'got away', 'got away');
  add(by('surrendered'), 'gave up', 'gave up');
  add(by('settled'), 'stood down', 'stood down');
  add(by('active'), 'is still standing', 'are still standing');
  return `The fight is over${how ? `: ${stop(how)}` : ''}. ${bits.join('; ')}.`;
}

/** The morale announcement, in the shape Zach gave it (A6). */
export function moraleSaid({ fled = [], held = [], leader = null, bonus = 0 }) {
  const why = leader ? `With ${leader} down, the enemy's morale is broken.` : 'The enemy\'s morale is broken.';
  const run = fled.length ? ` ${list(fled)} turn${fled.length === 1 ? 's' : ''} to flee.` : '';
  const stay = fled.length && held.length ? ` ${list(held)} stand${held.length === 1 ? 's' : ''} and fight${held.length === 1 ? 's' : ''} on, shaken.` : '';
  const plus = bonus ? ` Your side gains a +${bonus} to attack rolls against the enemy now that their nerve has gone.` : '';
  return `${why}${run}${stay}${plus}`;
}

/**
 * Announcements the reply must carry. `need` lists what has to be in the text
 * for it to count as said; whatever is missing is said by the engine, whole.
 */
export function unsaid(announcements, text) {
  const t = String(text || '');
  return (announcements || []).filter((a) => !(a.need || []).length || !a.need.every((re) => new RegExp(re, 'i').test(t))).map((a) => a.say);
}

/** A death save, as the table hears it. */
export function deathSaveSaid(r) {
  if (r.died) return 'The last of it slips away. You have died.';
  if (r.savedFromDeath) return `You should have died. ${r.savedFromDeath.savior.name} saves you. ${r.savedFromDeath.price}`;
  if (r.outcome === 'revived') return 'A twenty: your eyes snap open. You are awake, with 1 hit point.';
  if (r.stabilised) return 'That is the third success. You are stable, and senseless.';
  const n = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;
  const how = r.outcome === 'critical_failure' ? 'A one: that counts twice.' : /success/.test(r.outcome) ? 'You hold on.' : 'You slip further.';
  const worn = r.penalty && r.roll >= 10 && /fail/.test(r.outcome) ? ` Worn down as you are, your ${r.roll} counts as ${r.roll + r.penalty}.` : '';
  return `${how}${worn} ${n(r.successes, 'success').replace('successs', 'successes')} and ${n(r.failures, 'failure')} so far; three of either decides it.`;
}

/** Concentration kept or lost. */
export const concentrationSaid = (r) => (r.broken ? `Your concentration breaks, and ${r.spell} ends.` : `You keep hold of ${r.spell}.`);

export default { spoken, enemyAttackSaid, partyAttackSaid, partyEffectsSaid, effectsSaid, enemySpellSaid, plainReason, refusalSaid, initiativeSaid, fightOverSaid, moraleSaid, unsaid, deathSaveSaid, concentrationSaid };
