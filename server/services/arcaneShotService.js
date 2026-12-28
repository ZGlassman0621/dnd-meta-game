/**
 * The Arcane Archer's shots (arcana-subclasses, 2026-12-27), Arcana Unleashed 2026.
 *
 *   on a hit      the player says the shot with their damage: "9, banishing 4". Its dice are
 *                 theirs and are read here; the save is the target's and the engine's.
 *   no roll       Piercing and Seeking make no attack roll: [SUBCLASS_USE: Feature="Arcane Shot"
 *                 Option="piercing" Targets="…"], the saves are made, then the damage is asked for.
 *   on a miss     Curving Shot bends it at somebody else; Masterful Shots answers a miss on you.
 *
 * One shot a turn, from the arcaneShot pool; a shot refused spends nothing.
 */
import { dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { ARCANE_SHOT_EFFECTS, arcaneShotDie, arcaneShotSaveDc } from './subclassService.js';
import { ARCANE_SHOTS } from '../data/subclasses/arcanaUnleashed.js';
import { holder, readCfg, writeCfg, seqOf, low, askDie, usedOf, setUsed, reactionBlock, takeReaction, openNow, openWindow, closeWindow } from './arcanaSubclassService.js';

const active = () => import('./activeSpellService.js');
const spells = () => import('./enemySpellService.js');
const no = (reason) => ({ success: false, reason });
const names = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** The shots this archer has learned. */
export function shotsKnown(f) {
  const c = f?.choices?.arcane_shot_options;
  return (Array.isArray(c) ? c : c ? [c] : []).map((s) => ARCANE_SHOTS.find((n) => low(n) === low(s?.name || s))).filter(Boolean);
}
/** "banish", "Banishing Shot" → "Banishing Shot", if they know it. */
const shotNamed = (f, text) => shotsKnown(f).find((n) => low(text).includes(low(n).split(' ')[0].replace(/ing$/, '')));
const dcOf = (f) => arcaneShotSaveDc(f.pb, f.mods.int);
const isBow = (row, label) => {
  const worn = safeParse(row?.equipment, {}) || {};
  const all = [worn.mainHand, worn.offHand, ...(safeParse(row?.inventory, []) || [])].filter(Boolean);
  const item = all.find((i) => low(i.name) === low(label));
  return /ammunition/i.test(JSON.stringify(item?.properties || '')) || /\b(?:bow|longbow|shortbow|crossbow|sling|blowgun|musket|pistol)\b/i.test(String(label || ''));
};
const turnOf = async (sessionId, seq) => (seq ? (await import('./turnLedgerService.js')).currentSlotKey(sessionId, seq).catch(() => null) : null);

/** Why no shot can be loosed now, or null. */
async function shotBarred(sessionId, f, name) {
  if (!name) return `they know ${names(shotsKnown(f)) || 'no shot yet'}`;
  const cfg = await readCfg(sessionId);
  const stamp = await turnOf(sessionId, await seqOf(sessionId));
  if (stamp && cfg.arcaneShotTurn === stamp) return 'an Arcane Shot is loosed once a turn';
  const max = Math.max(1, f.mods.int);
  return await usedOf('player', f.id, 'arcaneShot') >= max ? `Arcane Shot is spent (${max} of ${max}) until a short or long rest` : null;
}
async function spendShot(sessionId, f) {
  const r = await (await import('./classFeatureService.js')).spendResource('player', f.id, 'arcaneShot');
  if (!r.success) return r;
  const stamp = await turnOf(sessionId, await seqOf(sessionId));
  const cfg = await readCfg(sessionId);
  if (stamp) cfg.arcaneShotTurn = stamp;
  await writeCfg(sessionId, cfg);
  return r;
}

const SHOT_WORDS = ARCANE_SHOTS.map((n) => n.split(' ')[0].toLowerCase());
const SAID = new RegExp(String.raw`\b(${SHOT_WORDS.join('|')})(?:\s+shot)?\b\s*[,;:-]?\s*(\d{1,2}(?:\s*(?:,|and|\+|\s)\s*\d{1,2})?)?`, 'i');

/**
 * "9, banishing 4" while the engine waits for weapon damage. null when it is not about a shot;
 * { hold, prompt } to ask again; { action, line } with the weapon's number left for the
 * damage to settle, and the shot written on it.
 */
export async function declareShot(sessionId, characterId, action) {
  const m = String(action || '').match(SAID);
  if (!m || String(action).length > 80) return null;
  const cfg = await readCfg(sessionId);
  const p = cfg.pendingDamage?.pending;
  if (!p || p.spellAttack) return null;
  const f = await holder('player', characterId);
  if (!f?.has('arcane_shot')) return null;
  const name = shotNamed(f, m[1]);
  const again = (why) => ({ hold: true, prompt: `${why} Send your weapon's damage again, with a shot or without.` });
  if (!name) return again(`You have not learned that shot: you know ${names(shotsKnown(f)) || 'none yet'}.`);
  const e = ARCANE_SHOT_EFFECTS[low(name)];
  if (e.noRoll) return again(`${name} makes no attack roll: name it before you loose, not after a hit.`);
  if (!(p.ammo || isBow(f.row, p.weapon)) || p.thrown) return again('An Arcane Shot rides an arrow or a bolt, not this weapon.');
  const barred = await shotBarred(sessionId, f, name);
  if (barred) return again(`${barred[0].toUpperCase()}${barred.slice(1)}.`);
  const die = arcaneShotDie(f.level);
  const dice = (m[2] || '').match(/\d+/g)?.map(Number) || [];
  const crit = !!cfg.pendingDamage.judged?.isCrit;
  const count = e.count * (crit ? 2 : 1);
  // One number for all the dice, or a number for each.
  const total = dice.reduce((a, b) => a + b, 0);
  if (!dice.length || total < count || total > count * die) return again(`${name} adds ${count}d${die}: say it with your damage, like "9, ${m[1].toLowerCase()} ${count * Math.ceil(die / 2)}".`);
  const rest = String(action).replace(m[0], ' ').replace(/\b(?:and|with|use|my|the|i|arcane)\b/gi, ' ').replace(/[,;.!+]+/g, ' ').trim();
  if (!/\d/.test(rest)) return again(`Your weapon's own damage is missing: say it with the shot, like "9, ${m[1].toLowerCase()} ${total}".`);
  p.arcaneShot = { name, total };
  await writeCfg(sessionId, cfg);
  return { action: rest, line: `${name}: ${total} ${e.type} more.` };
}

/** The weapon's damage has landed: now the shot does. Returns lines, or []. */
export async function landShot(sessionId, seq, characterId, shot, enemy) {
  const f = await holder('player', characterId);
  if (!f || !shot) return [];
  const paid = await spendShot(sessionId, f);
  if (!paid.success) return [`⚙ ${shot.name}: ${paid.reason}.`];
  const context = { sessionId, characterId };
  const e = ARCANE_SHOT_EFFECTS[low(shot.name)];
  const { hurt, whoIs, feetBetween } = await active();
  const caster = { kind: 'player', id: f.id, name: f.name, key: await (await import('./turnLedgerService.js')).ledgerKeyForPlayer(f.id) };
  const ask = { spell: shot.name, caster, seq, characterId, type: e.type };
  const first = await whoIs(context, seq, enemy.name);
  const hit = first ? [first] : [];
  if (e.burst) {
    const { dbAll } = await import('../database.js');
    for (const o of await dbAll("SELECT id, name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active'", [sessionId, seq])) {
      if (Number(o.id) === Number(enemy.id)) continue;
      const at = { kind: 'enemy', id: o.id, name: o.name };
      const d = await feetBetween(sessionId, seq, { kind: 'enemy', id: enemy.id }, at);
      if (d != null && d <= 10) hit.push(at);
    }
  }
  const said = [];
  for (const t of hit) {
    const got = await hurt(sessionId, ask, t, shot.total);
    said.push(`${t.name} takes ${got.applied} ${e.type}${got.killed ? ' and dies' : ''}`);
    t.dead = got.killed;
  }
  const out = [`⚙ ${shot.name}: ${said.join('; ') || 'nothing is left to strike'}.`];
  if (!e.save || !first || first.dead) return out;
  const made = await saveAgainst(context, seq, f, shot.name, first, e.save, caster);
  out.push(made.line);
  return out;
}

async function saveAgainst(context, seq, f, name, who, ability, caster) {
  const { sessionId } = context;
  const { saveOf } = await active();
  const s = await saveOf(context, seq, { id: null, name, dc: dcOf(f), caster, data: {} }, who, ability);
  if (s.success) return { line: `⚙ ${who.name} shakes it off.` };
  const ess = await spells();
  const lay = (condition, rounds) => ess.applySpellCondition(sessionId, seq, who, name, caster, { condition, saveAbility: ability, saveDc: dcOf(f), rounds });
  // "Until the start (or the end) of your next turn" is the archer's turn, not the target's: shotTurnBoundary ends those.
  const until = async (r, end) => {
    if (!r?.effectId) return;
    const cfg = await readCfg(sessionId);
    cfg.shotEnds = [...(cfg.shotEnds || []), { row: r.effectId, by: f.id, end }];
    await writeCfg(sessionId, cfg);
  };
  switch (low(name)) {
    case 'banishing shot': { await lay('banished', await ess.roundsToNextTurnEnd(sessionId, seq, who)); return { line: `⚙ ${who.name} is gone: a harmless elsewhere holds it until the end of its next turn.` }; }
    case 'beguiling shot': await until(await lay('charmed'), 'start'); return { line: `⚙ ${who.name} is Charmed until your next turn begins, or until you hurt it.` };
    case 'enfeebling shot': await until(await lay('poisoned'), 'end'); return { line: `⚙ ${who.name} is Poisoned until the end of your next turn, and its blows are weaker by a d${arcaneShotDie(f.level)}.` };
    case 'grasping shot': {
      await dropGrasp(sessionId, seq, f, name);
      await lay('restrained', 10);
      return { line: `⚙ Vines hold ${who.name}: Restrained for a minute, or until you loose this shot again.` };
    }
    case 'shadow shot': await until(await lay('blinded'), 'end'); return { line: `⚙ ${who.name} is Blinded until the end of your next turn.` };
    default: return { line: '' };
  }
}
/** A turn ends, a turn begins: a shot that lasts until the archer's next turn is over when that turn is. */
export async function shotTurnBoundary(sessionId, from, to) {
  const cfg = await readCfg(sessionId);
  if (!cfg.shotEnds?.length) return;
  const is = (who, e) => who?.kind === 'player' && Number(who.id) === Number(e.by);
  const over = cfg.shotEnds.filter((e) => (e.end === 'end' ? e.armed && is(from, e) : is(to, e)));
  cfg.shotEnds = cfg.shotEnds.filter((e) => !over.includes(e)).map((e) => (is(to, e) ? { ...e, armed: true } : e));
  if (!cfg.shotEnds.length) delete cfg.shotEnds;
  await writeCfg(sessionId, cfg);
  const { clearSpellRow, pushDmNotice } = await spells();
  for (const e of over) {
    const row = await dbGet('SELECT * FROM spell_effects WHERE id = ?', [e.row]);
    if (row) { await clearSpellRow(row); await pushDmNotice(sessionId, `${row.spell} on ${row.target_name} has worn off.`); }
  }
}
/** The vines of the last Grasping Shot let go. */
async function dropGrasp(sessionId, seq, f, spell) {
  const { dbAll } = await import('../database.js');
  const { clearSpellRow } = await spells();
  for (const r of await dbAll("SELECT * FROM spell_effects WHERE session_id = ? AND encounter_seq = ? AND LOWER(spell) = LOWER(?) AND caster_kind = 'player'", [sessionId, seq, spell])) await clearSpellRow(r);
}

/** Enfeebling Shot: what comes off the damage when an enemy it holds hits. The die is the archer's rider on an enemy's roll, thrown with it. */
export async function enfeebledBy(sessionId, seq, enemyId) {
  const row = await dbGet("SELECT id FROM spell_effects WHERE session_id = ? AND encounter_seq = ? AND target_kind = 'enemy' AND target_id = ? AND LOWER(spell) = 'enfeebling shot'", [sessionId, seq, enemyId]);
  if (!row) return 0;
  const s = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  const f = await holder('player', s?.character_id);
  const { roll } = await import('../utils/rng.js');
  return f ? roll(arcaneShotDie(f.level), 1, { reason: 'Enfeebling Shot' }).total : 0;
}

// ---------------------------------------------------------------------------
// [SUBCLASS_USE]
// ---------------------------------------------------------------------------

/** The bow in hand, for the shots that make no attack roll. */
function bowOf(row) {
  const worn = safeParse(row?.equipment, {}) || {};
  return [worn.mainHand, worn.offHand].find((i) => i && isBow(row, i.name)) || null;
}

/** Piercing and Seeking: an action's attack, no roll, a save, then the archer's dice. */
async function looseAtNobody(context, f, name, parsed) {
  const { sessionId } = context;
  const seq = await seqOf(sessionId);
  if (!seq) return no('there is no fight for it');
  const bow = bowOf(f.row);
  if (!bow) return no('they hold no bow, crossbow or other weapon that takes ammunition');
  const barred = await shotBarred(sessionId, f, name);
  if (barred) return no(barred);
  const { whoIs, feetBetween } = await active();
  const wanted = String(parsed.Targets || parsed.Target || '').split(',').map((s) => s.trim()).filter(Boolean);
  const who = [];
  for (const n of wanted) { const w = await whoIs(context, seq, n); if (w && w.kind === 'enemy') who.push(w); else return no(`${n} is not an enemy in this fight`); }
  if (!who.length) return no('it needs Target=, or Targets= for everybody in the line of a Piercing Shot');
  const piercing = low(name) === 'piercing shot';
  if (!piercing && who.length > 1) return no('a Seeking Shot hunts one creature');
  const range = (String(bow.range || '').match(/\d+/g) || []).map(Number);
  const long = range[1] || range[0] || null;
  for (const w of who) {
    const d = await feetBetween(sessionId, seq, { kind: 'player', id: f.id }, w);
    const reach = piercing ? 30 : long;
    if (d != null && reach && d > reach) return no(`${w.name} is ${d} feet away and ${piercing ? 'the line is 30 feet long' : `the weapon carries ${reach}`}`);
  }
  const { ledgerKeyForPlayer, checkTurnIdentity, getBudget, attackBudgetDecision, recordAttack } = await import('./turnLedgerService.js');
  const key = await ledgerKeyForPlayer(f.id);
  const turn = await checkTurnIdentity(sessionId, seq, key);
  if (!turn.allowed) return no(turn.reason);
  const { extraAttackCount } = await import('./classFeatureService.js');
  const extraAttacks = extraAttackCount(f.row.class, f.row.level);
  const budget = await getBudget(sessionId, seq, key);
  if (budget) { const go = attackBudgetDecision(budget, { extraAttacks }); if (!go.allowed) return no(go.reason); }
  const { spendAmmo } = await import('./partyAttackService.js');
  const ammo = await spendAmmo('player', f.id, { label: bow.name, properties: bow.properties || ['ammunition'] });
  if (!ammo.ok) return no(ammo.reason || 'they have no ammunition left');
  if (budget) await recordAttack(sessionId, seq, key, { extraAttacks });
  const paid = await spendShot(sessionId, f);
  if (!paid.success) return no(paid.reason);
  const e = ARCANE_SHOT_EFFECTS[low(name)];
  const caster = { kind: 'player', id: f.id, name: f.name, key };
  const saves = [];
  const { saveOf } = await active();
  for (const w of who) saves.push({ kind: w.kind, id: w.id, name: w.name, success: !!(await saveOf(context, seq, { id: null, name, dc: dcOf(f), caster, data: {} }, w, 'dex')).success });
  const { weaponDamageFor } = await weaponDice(f, bow);
  const dice = `${weaponDamageFor.dice}+${e.count}d${arcaneShotDie(f.level)}`;
  const data = { what: 'shot', name, targets: saves, seq, flat: weaponDamageFor.flat, weaponMax: weaponDamageFor.max, type: weaponDamageFor.type, extraType: e.type, sides: arcaneShotDie(f.level), count: e.count };
  await askDie(sessionId, f, { label: name, dice, data, prompt: `🎲 ${name}: roll ${weaponDamageFor.dice} for the ${bow.name} and ${e.count}d${arcaneShotDie(f.level)} for the shot, and send the total${weaponDamageFor.flat ? `. I add ${weaponDamageFor.flat} after` : ''}.` });
  const said = saves.map((s) => `${s.name} ${s.success ? 'twists aside' : 'is caught'}`).join('; ');
  return { success: true, line: `⚙ ${name}: ${said}.`, fact: `${name} was loosed with no attack roll: ${said}. The engine is asking ${f.name} for the damage: half for those who twisted aside. State no number${piercing ? '' : `. Whoever is caught gives away where it stands`}` };
}
/** The weapon's own dice, and what is added to them. */
async function weaponDice(f, bow) {
  const { parseDamageDice } = await import('./enemyCombatService.js');
  const spec = parseDamageDice(String(bow.damage || '1d8').match(/\d+d\d+(?:\s*\+\s*\d+)?/)?.[0]?.replace(/\s/g, '') || '1d8') || { count: 1, sides: 8, modifier: 0 };
  const magic = Number(bow.bonus || bow.magicBonus || String(bow.name).match(/\+(\d)/)?.[1]) || 0;
  return { weaponDamageFor: { dice: `${spec.count}d${spec.sides}`, max: spec.count * spec.sides, flat: (spec.modifier || 0) + f.mods.dex + magic, type: low(bow.damageType || String(bow.damage || '').match(/(piercing|slashing|bludgeoning)/i)?.[1] || 'piercing') } };
}
/** The dice of a shot without an attack roll are on the table. */
export async function settleShot(sessionId, ask, total) {
  const { data: d, characterId } = ask;
  const { hurt } = await active();
  const f = await holder('player', characterId);
  const caster = { kind: 'player', id: characterId, name: f?.name || 'The archer' };
  const said = [];
  for (const t of d.targets) {
    // Piercing and Seeking add their dice to the weapon's: one number came, and it is dealt as the weapon's type.
    const all = total + (Number(d.flat) || 0);
    const got = await hurt(sessionId, { spell: d.name, caster, seq: d.seq, characterId, type: d.type }, t, t.success ? Math.floor(all / 2) : all);
    said.push(`${t.name} takes ${got.applied}${got.killed ? ' and dies' : ''}`);
  }
  return { line: `⚙ ${d.name}: ${said.join('; ')}.`, math: `${d.name}: rolled ${total}${d.flat ? ` + ${d.flat}` : ''}` };
}

/** A ranged attack of the player's has missed: with Curving Shot it is not over. */
export async function noteMiss(sessionId, characterId, pending, enemyName) {
  const f = await holder('player', characterId);
  if (!f?.has('curving_shot') || !pending || pending.spellAttack || !isBow(f.row, pending.weapon)) return null;
  await openWindow(sessionId, 'curving_shot', { from: enemyName, weapon: pending.weapon });
  return { line: 'The shot could still bend: Curving Shot, as a Bonus Action, at another creature within 60 feet of the first.' };
}
/** An enemy has missed the player: Masterful Shots answers it. */
export async function noteMissedMe(sessionId, characterId, enemyName) {
  const f = await holder('player', characterId);
  if (!f?.has('masterful_shots') || await reactionBlock(sessionId, characterId)) return null;
  const bow = bowOf(f.row);
  if (!bow) return null;
  await openWindow(sessionId, 'masterful_shots', { enemy: enemyName, weapon: bow.name });
  return { line: `${enemyName} has missed you. You could move up to half your Speed and shoot back: Masterful Shots, for your Reaction.` };
}

const PROPERTIES = { darken: 'Darkening: magical shadow fills a 15-foot Emanation from it for 1 minute, puts out every nonmagical flame there, and gives everybody inside -5 to Perception, passive too', unlock: 'Unlocking: a burst in a 15-foot Emanation, a knock heard 300 feet away, and one thing held shut by a nonmagical lock, or stuck, or barred, stands open', vine: 'Vine: a 120-foot vine hangs from it, fit to climb, and withers after 10 minutes' };

/** What an archer does on purpose. null when the feature is not an archer's. */
export async function useArcher(context, f, key, parsed) {
  const { sessionId } = context;
  const seq = await seqOf(sessionId);
  const cfg = await readCfg(sessionId);
  const { pay } = await active();
  const me = { kind: 'player', id: f.id, name: f.name };
  const { findActiveEnemy } = await import('./enemyCombatService.js');
  const { createPcPendingAttack } = await import('./partyAttackService.js');
  if (key === 'arcane_shot') {
    const name = shotNamed(f, parsed.Option || '');
    if (!name) return no(`Option= must be a shot they know: ${names(shotsKnown(f)) || 'none yet'}`);
    if (ARCANE_SHOT_EFFECTS[low(name)].noRoll) return looseAtNobody(context, f, name, parsed);
    return no(`${name} is chosen after a hit: the player says it with their damage, like "9, ${low(name).split(' ')[0]} 4". Emit the ATTACK as usual`);
  }
  if (key === 'curving_shot' || key === 'masterful_shots') {
    const w = openNow(cfg, key);
    if (!w) return no(key === 'curving_shot' ? 'it answers a ranged attack of theirs that has just missed' : 'it answers an attack that has just missed them');
    const target = key === 'curving_shot' ? parsed.Target : w.enemy;
    const enemy = seq && target ? await findActiveEnemy(sessionId, seq, target) : null;
    if (!enemy) return no('Target= must be another creature in the fight');
    if (key === 'curving_shot') {
      if (low(enemy.name) === low(w.from)) return no('the shot bends to a new target, not the one it missed');
      const first = await findActiveEnemy(sessionId, seq, w.from);
      const { feetBetween } = await active();
      const d = first ? await feetBetween(sessionId, seq, { kind: 'enemy', id: first.id }, { kind: 'enemy', id: enemy.id }) : null;
      if (d != null && d > 60) return no(`${enemy.name} is ${d} feet from ${w.from}, and the shot bends 60`);
      const cost = await pay(sessionId, seq, me, 'bonus', 'Curving Shot', true);
      if (cost) return no(cost);
    }
    const row = await dbGet('SELECT * FROM characters WHERE id = ?', [f.id]);
    const made = await createPcPendingAttack(sessionId, f.id, row, enemy, key === 'curving_shot' ? { ricochet: true } : { reaction: true });
    if (made?.error) return no(made.error);
    if (key === 'curving_shot') await pay(sessionId, seq, me, 'bonus', 'Curving Shot'); else await takeReaction(sessionId, f.id);
    await closeWindow(sessionId, key);
    return { success: true, line: key === 'curving_shot' ? `⚙ Curving Shot: it bends toward ${enemy.name}. Roll to hit.` : `⚙ Masterful Shots: you slip aside and draw on ${enemy.name}. Roll to hit.`,
      fact: key === 'curving_shot' ? `the shot curves to ${enemy.name}; the player rolls a new attack` : `${f.name} may move up to half their Speed without opportunity attacks, and shoots back at ${enemy.name}; the player rolls` };
  }
  if (key === 'magical_ammunition') {
    const what = Object.keys(PROPERTIES).find((k) => low(parsed.Option).includes(k));
    if (!what) return no('Option= must be darkening, unlocking or vine');
    const spent = await usedOf('player', f.id, 'sr_au_magic_ammo') > 0;
    const cost = await pay(sessionId, seq, me, 'action', 'Magical Ammunition', true);
    if (cost) return no(cost);
    if (spent) {
      const wind = await (await import('./classFeatureService.js')).spendResource('player', f.id, 'secondWind');
      if (!wind.success) return no('it is spent until a short or long rest, and no Second Wind is left to bring it back');
    } else await setUsed('player', f.id, 'sr_au_magic_ammo', 1);
    await pay(sessionId, seq, me, 'action', 'Magical Ammunition');
    return { success: true, line: `⚙ Magical Ammunition: ${PROPERTIES[what].split(':')[0]}${spent ? ', for a use of Second Wind' : ''}.`, fact: `${PROPERTIES[what]}. The ammunition is fixed where it struck${parsed.Target ? ` (${parsed.Target})` : ''}; a Magic action takes it out and ends it early, and it is destroyed when the effect ends` };
  }
  return null;
}
