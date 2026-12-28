/**
 * What the player can answer a blow with (Q29, Q11/Q12/Q30; combat-systems-
 * review, 2026-12-23). A reaction with a choice or a roll in it stops the fight
 * and asks. Two moments are asked about here:
 *
 *   HIT   an attack roll has hit and its damage has not been rolled: armor class,
 *         halving, reducing, a second die for the attacker.
 *   HARM  the damage has landed: a rebuke, a blow back.
 *
 * Every answer the player could give at that moment is offered in one question.
 * Dice that belong to the player are asked for, never rolled. Numbers are the
 * book's (or the homebrew feat's own text); a use is counted only where the text
 * counts one. reactionOfferService holds the question and calls `useAnswer`.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { hasSubclassFeature, gloriousDefenseBonus, psiWarriorDice } from './subclassService.js';
import { proficiencyBonusForLevel, hasFeat, getClassResources, spendResource } from './classFeatureService.js';

const mod = (row, a) => Math.floor((Number((safeParse(row.ability_scores, {}) || {})[a] ?? 10) - 10) / 2);
const PHYSICAL = /bludgeoning|piercing|slashing/i;
const ELEMENTAL = /acid|cold|fire|lightning|thunder/i;

/** Levels in one base class, multiclass rows included. */
function levelIn(row, cls) {
  const levels = safeParse(row.class_levels, null);
  if (Array.isArray(levels) && levels.length) return Number(levels.find((l) => String(l.class || l.className || '').toLowerCase() === cls)?.level) || 0;
  if (levels && typeof levels === 'object' && Object.keys(levels).length) return Number(Object.entries(levels).find(([k]) => k.toLowerCase() === cls)?.[1]) || 0;
  return String(row.class || '').toLowerCase() === cls ? Number(row.level) || 1 : 0;
}

/** Everything the table below asks about, read once. */
async function gather(sessionId, encounterSeq, characterId, held = {}) {
  const row = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!row) return null;
  const { playerSpellReady } = await import('./reactionOfferService.js');
  const feats = await dbAll('SELECT af.feat_name FROM character_ancestry_feats caf JOIN ancestry_feats af ON af.id = caf.feat_id WHERE caf.character_id = ?', [characterId]).catch(() => []);
  const got = await getClassResources('player', characterId);
  const used = got?.resources?.used || {};
  const actor = { className: row.class, subclassName: row.subclass, level: row.level, classLevels: row.class_levels };
  const hand = safeParse(row.equipment, {})?.mainHand || null;
  return {
    row, sessionId, encounterSeq, characterId, held, used, actor, hand,
    level: Number(row.level) || 1, pb: proficiencyBonusForLevel(row.level),
    ranged: !!held.judged?.ranged, type: held.judged?.damageType || held.type || '', crit: !!held.judged?.isCrit,
    sub: (key) => hasSubclassFeature(actor, key), feat: (name) => hasFeat(row.feats, name),
    ancestry: (name) => feats.some((f) => f.feat_name.toLowerCase() === name.toLowerCase()),
    left: (key, max) => Math.max(0, max - (Number(used[key]) || 0)),
    spell: (name, lvl) => playerSpellReady(characterId, name, lvl),
  };
}

/** Count one use. `sr_` keys come back on a short rest, the others on a long one (classFeatureService). */
async function countUse(characterId, key) {
  const { resources } = await getClassResources('player', characterId);
  resources.used[key] = (Number(resources.used[key]) || 0) + 1;
  await dbRun('UPDATE characters SET class_resources_json = ? WHERE id = ?', [JSON.stringify(resources), characterId]);
}

// ready(x): null, or { say, ...what it does }:
//   ac: +N armor class to this attack   halve   reduce: N   again: the attacker's second die
//   miss   dice: 'XdY' the player rolls, `then` reads the total into one of the above
const price = (s) => (s.free ? 'no slot' : `a level ${s.level} slot`);
const HIT = [
  { key: 'shield', name: 'Shield', async ready(x) { const s = await x.spell('Shield', 1); return s.ok ? { slot: s.level, spell: 'Shield', free: s.free, say: `Shield, for ${price(s)}`, shield: true, ac: 5 } : null; } },
  // arcana-spells-feats: the d20 that hit becomes a 1; and a familiar in the way, for its own reaction.
  { key: 'moment_of_prescience', name: 'Moment of Prescience', async ready(x) { const s = await x.spell('Moment of Prescience', 8); return s.ok ? { slot: s.level, spell: 'Moment of Prescience', free: s.free, miss: true, say: `Moment of Prescience, for ${price(s)}, and the blow never lands` } : null; } },
  { key: 'intercept_attack', name: 'Intercept Attack', async ready(x) { const { interceptReady } = await import('./magicFeatService.js'); const i = await interceptReady(x.sessionId, x.encounterSeq, x.characterId, { kind: 'player', id: x.characterId }); return i ? { ac: i.ac, reactor: i.familiar, say: `Intercept Attack: ${i.familiar} throws itself in the way with its own reaction, not yours` } : null; } },
  // arcana-subclasses: the attacker saves; if it fails, the blow is somebody else's.
  { key: 'instinctive_charm', name: 'Instinctive Charm', async ready(x) { if (!x.sub('instinctive_charm')) return null; const { charmReady } = await import('./arcanaSubclassService.js'); const c = await charmReady(x.sessionId, x.encounterSeq, x.characterId, x.held); return c ? { charm: c, say: `Instinctive Charm, to turn the blow${c.others.length ? ` on somebody else (${c.others.slice(0, 4).map((o) => o.name).join(', ')}): "instinctive charm" and the name` : ' aside'}` } : null; } },
  { key: 'defensive_duelist', name: 'Defensive Duelist', ready: (x) => (x.feat('Defensive Duelist') && !x.ranged && /finesse/i.test(JSON.stringify(x.hand || '')) ? { ac: x.pb, say: 'Defensive Duelist, to turn it with your blade' } : null) },
  { key: 'uncanny_dodge', name: 'Uncanny Dodge', ready: (x) => (levelIn(x.row, 'rogue') >= 5 || x.sub('uncanny_dodge') ? { halve: true, say: 'Uncanny Dodge, to take half' } : null) },
  { key: 'deflect_attacks', name: 'Deflect Attacks', ready: (x) => { const l = levelIn(x.row, 'monk'); return l >= 3 && (l >= 13 || !x.type || PHYSICAL.test(x.type)) ? { dice: '1d10', reduceBy: mod(x.row, 'dex') + l, say: 'Deflect Attacks, to take the force out of it' } : null; } },
  { key: 'protective_field', name: 'Protective Field', async ready(x) { if (!x.sub('protective_field')) return null; const d = psiWarriorDice(x.level); return x.left('psionic', d.count) ? { dice: `1d${String(d.die).replace(/^d/, '')}`, reduceBy: mod(x.row, 'int'), pool: 'psionic', say: 'Protective Field, for a Psionic Energy die' } : null; } },
  { key: 'warding_maneuver', name: 'Warding Maneuver', ready: (x) => (x.sub('warding_maneuver') && x.left('warding_maneuver', Math.max(1, mod(x.row, 'con'))) ? { dice: '1d8', acDice: true, elseHalve: true, use: 'warding_maneuver', say: 'Warding Maneuver' } : null) },
  { key: 'illusory_self', name: 'Illusory Self', ready: (x) => (x.sub('illusory_self') && x.left('sr_illusory_self', 1) ? { miss: true, use: 'sr_illusory_self', say: 'Illusory Self, and it strikes your double' } : null) },
  { key: 'glorious_defense', name: 'Glorious Defense', ready: (x) => { const b = gloriousDefenseBonus(mod(x.row, 'cha')); return x.sub('glorious_defense') && x.left('glorious_defense', Math.max(1, mod(x.row, 'cha'))) ? { ac: b, use: 'glorious_defense', say: 'Glorious Defense' } : null; } },
  { key: 'warding_flare', name: 'Warding Flare', ready: (x) => (x.sub('warding_flare') && x.left('wardingFlare', Math.max(1, mod(x.row, 'wis'))) ? { again: true, pool: 'wardingFlare', say: 'Warding Flare, to blind the blow' } : null) },
  { key: 'shadowy_dodge', name: 'Shadowy Dodge', ready: (x) => (x.sub('shadowy_dodge') ? { again: true, say: 'Shadowy Dodge' } : null) },
  { key: 'superior_hunters_defense', name: "Superior Hunter's Defense", ready: (x) => (x.sub('superior_hunters_defense') ? { halve: true, say: "Superior Hunter's Defense, to take half" } : null) },
  { key: 'spectral_defense', name: 'Spectral Defense', ready: (x) => (x.sub('spectral_defense') ? { halve: true, say: 'Spectral Defense, to take half' } : null) },
  { key: 'diamond_defense', name: 'Diamond Defense', ready: (x) => (x.sub('diamond_defense') ? { tempHp: Math.floor(levelIn(x.row, 'ranger') / 2) + mod(x.row, 'con'), say: 'Diamond Defense, for temporary hit points first' } : null) },
  // HOMEBREW ancestry feats and a theme feature, each by its own text.
  { key: 'illusionists_misdirection', name: "Illusionist's Misdirection", ready: (x) => (x.ancestry("Illusionist's Misdirection") && x.left('sr_misdirection', 1) ? { again: true, use: 'sr_misdirection', say: "Illusionist's Misdirection" } : null) },
  { key: 'thick_skin', name: 'Thick Skin', ready: (x) => (x.ancestry('Thick Skin') && /bludgeoning/i.test(x.type) && x.left('sr_thick_skin', 1) ? { halve: true, use: 'sr_thick_skin', say: 'Thick Skin, to take half' } : null) },
  { key: 'heavy_plating', name: 'Heavy Plating', ready: (x) => (x.ancestry('Heavy Plating') && PHYSICAL.test(x.type) && x.left('heavy_plating', x.pb) ? { dice: '1d6', reduceBy: mod(x.row, 'con'), use: 'heavy_plating', say: 'Heavy Plating' } : null) },
];

const ravenite = (x) => /ravenite/i.test(`${x.row.race} ${x.row.subrace}`);
const back = (x) => `[OPPORTUNITY_ATTACK: Attacker="Player" Target="${x.held.enemyName}"]`;
const cast = (name, level, x) => `[SPELL_CAST: Spell="${name}" Level=${level.level} Target="${x.held.enemyName}"${level.free ? ' Free="true"' : ''} Reaction="true"]`;
const HARM = [
  { key: 'hellish_rebuke', name: 'Hellish Rebuke', async ready(x) { const s = await x.spell('Hellish Rebuke', 1); return s.ok ? { marker: cast('Hellish Rebuke', s, x), say: `Hellish Rebuke, for ${price(s)}` } : null; } },
  { key: 'absorb_elements', name: 'Absorb Elements', async ready(x) { if (!ELEMENTAL.test(x.type)) return null; const s = await x.spell('Absorb Elements', 1); return s.ok ? { marker: cast('Absorb Elements', s, x), say: `Absorb Elements, for ${price(s)}` } : null; } },
  { key: 'backlash', name: 'Backlash', async ready(x) { const s = await x.spell('Backlash', 4); return s.ok ? { marker: cast('Backlash', s, x), say: `Backlash, for ${price(s)}` } : null; } },
  { key: 'harvest_undead', name: 'Harvest Undead', async ready(x) { if (!x.sub('harvest_undead')) return null; const { harvestReady, holder } = await import('./arcanaSubclassService.js'); const h = await harvestReady(x.sessionId, await holder('player', x.characterId), x.held); return h ? { harvest: h, say: `Harvest Undead: ${h.name} falls and you regain ${h.hp} hit points` } : null; } },
  { key: 'retaliation', name: 'Retaliation', ready: (x) => (x.sub('retaliation') && !x.ranged ? { marker: back(x), say: 'Retaliation, a blow of your own' } : null) },
  { key: 'vengeful_assault', name: 'Vengeful Assault', ready: (x) => (ravenite(x) && x.left('sr_vengeful_assault', 1) && (!x.ranged || x.hand?.range) ? { marker: back(x), use: 'sr_vengeful_assault', say: 'Vengeful Assault, a blow of your own' } : null) },
];

const plain = (s) => String(s || '').toLowerCase().replace(/[^a-z ]/g, '').trim();

async function optionsFrom(table, x) {
  const out = [];
  for (const o of table) {
    const r = await o.ready(x);
    if (r) out.push({ key: o.key, name: o.name, word: plain(o.name), ...r });
  }
  return out;
}

/** Everything the player could answer this hit with. */
export async function answersToHit(sessionId, encounterSeq, characterId, held) {
  const x = await gather(sessionId, encounterSeq, characterId, held);
  if (!x) return [];
  const all = await optionsFrom(HIT, x);
  // Armor class turns nothing on a critical hit, and a Shield already up is up.
  const { shieldBonusFor } = await import('./enemySpellService.js');
  const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
  const up = await shieldBonusFor(sessionId, encounterSeq, await ledgerKeyForPlayer(characterId)) > 0;
  return all.filter((o) => !(o.shield && up) && !(x.crit && o.ac && !o.shield));
}

/** Everything the player could answer the damage with, now it has landed. */
export async function answersToHarm(sessionId, encounterSeq, characterId, held) {
  const x = await gather(sessionId, encounterSeq, characterId, held);
  return x ? optionsFrom(HARM, x) : [];
}

async function spendSlot(characterId, o) {
  const { payReady } = await import('./magicFeatService.js');
  return { ok: await payReady(characterId, o.spell, { level: o.slot, free: o.free }) };
}

/** Pay for a chosen answer. { ok, reason? } */
export async function payFor(characterId, o) {
  if (o.slot) { const s = await spendSlot(characterId, o); if (!s.ok) return { ok: false, reason: 'no spell slot left' }; }
  if (o.pool) { const s = await spendResource('player', characterId, o.pool); if (!s.success) return { ok: false, reason: `no use of ${o.name} left` }; }
  if (o.use) await countUse(characterId, o.use);
  return { ok: true };
}

/** What the chosen answer does to the held attack, the player's die in `rolled` when it asked for one. */
export function effectOf(o, rolled = null) {
  if (o.acDice) return { ac: rolled, elseHalve: o.elseHalve };
  if (o.dice) return { reduce: Math.max(0, rolled + (o.reduceBy || 0)) };
  return { ac: o.ac || 0, halve: !!o.halve, reduce: o.reduce || 0, again: !!o.again, miss: !!o.miss, tempHp: o.tempHp || 0 };
}

const list = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`);
const replies = (options) => `Reply ${list([...options.map((o) => `"${o.word}"`), '"pass"'])}.`;

/** The question at the hit: the attack's real total, and what could answer it. */
export function hitQuestion(held, options) {
  const j = held.judged;
  const ask = j.isCrit ? `${held.enemyName} finds a perfect opening: a critical hit.` : `${held.enemyName} strikes at you. Does a ${j.totalToHit} hit?`;
  return `${ask} You could use your reaction: ${options.map((o) => o.say).join('; ')}.${j.isCrit && options.some((o) => o.shield) ? ' A shield will not turn a critical hit.' : ''} ${replies(options)}`;
}
export function harmQuestion(held, options) {
  return `${held.enemyName} has hurt you. You could answer with your reaction: ${options.map((o) => o.say).join('; ')}. ${replies(options)}`;
}

/** Which answer the words name: an option, 'pass', or null. */
export function chosen(text, options) {
  const t = String(text || '').toLowerCase().replace(/[^a-z0-9' ]/g, '').replace(/'/g, '').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 8) return null;
  if (/\b(pass|no|nope|skip|decline|dont|hold off|let it)\b/.test(t)) return 'pass';
  const named = options.find((o) => t.includes(o.word) || o.word.split(' ').some((w) => w.length > 4 && t.split(' ').includes(w)));
  if (named) return named.charm ? { ...named, said: t } : named;
  return options.length === 1 && /\b(yes|yeah|yep|y|use it|do it|cast|take it|go)\b/.test(t) ? options[0] : null;
}

export const HIT_REACTIONS = HIT.map((o) => o.name);
export const HARM_REACTIONS = HARM.map((o) => o.name);
export default { answersToHit, answersToHarm, payFor, effectOf, hitQuestion, harmQuestion, chosen };
