/**
 * HOMEBREW "Notched & Dented" (house rule LQ22, Zach 2026-12-24), and what is in hand.
 *
 * A natural 1 notches the weapon; a critical hit taken, or a blow of acid, fire or rust, notches the
 * armor or the shield. A player with both chooses which, and until they do the shield takes it.
 * Two notches: 1 less. Three: broken until a smith reforges it. A magic thing takes five and is
 * dulled, never destroyed. [GEAR] draws, wears, stows and mends.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import { registerHandler } from './markerPipeline.js';
import { isMagicGear, KINDS_WORN, kindUnder, wearOf, withMarks } from '../data/gearMarks.js';
import { CORRODERS, CORROSIVE, NOTCHES } from '../data/lootRules.js';
import { changeGear, companionsOf, meant, moveCoin, norm, packOf, savePack, sceneOf, truthOf } from './lootLedgerService.js';
import { doer, fighting, no } from './lootRollService.js';

const readCfg = async (id) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [id]))?.session_config, {}) || {};
const writeCfg = (id, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), id]);
const SAID = {
  worn: (n) => `${n} has taken its first notch. It serves as well as ever, for now.`,
  damaged: (n) => `${n} is damaged now, and does its work a little worse.`,
  broken: (n) => `${n} is broken, and no use until a smith reforges it.`,
  dulled: (n) => `The magic of ${n} has gone dull, and it will stay so until it is mended.`,
};

/** Everything somebody has on: { mainHand, offHand, armor }, with the marks of the pack. */
export async function wornBy(kind, id) {
  const r = kind === 'companion' ? await dbGet('SELECT equipment, recruited_by_character_id AS owner FROM companions WHERE id = ?', [id]) : await dbGet('SELECT equipment, id AS owner, inventory FROM characters WHERE id = ?', [id]);
  const eq = safeParse(r?.equipment, {}) || {};
  const pack = safeParse(r?.inventory, []);
  return { owner: r?.owner ?? null, eq: Object.fromEntries(['mainHand', 'offHand', 'armor'].map((s) => [s, Array.isArray(eq) ? null : withMarks(eq[s], pack)])) };
}

/** One more notch in a thing somebody has. Returns { item, word, line } or null when it is past marking. */
export async function notch(ownerId, item, who) {
  if (!FEATURE_FLAGS.HOMEBREW_DURABILITY) return null;
  const before = wearOf(item);
  if (before.notches >= before.limit) return null;
  const now = await changeGear(ownerId, item.name, (i) => { i.notches = (Number(i.notches) || 0) + 1; }, { who });
  if (!now) return null;
  const wear = wearOf(now);
  const whose = `${who.player ? 'Your' : `${who.name}'s`} ${now.name.toLowerCase()}`;
  return { item: now.name, notches: wear.notches, of: wear.limit, word: wear.word, line: SAID[wear.word](whose) };
}
async function tellTable(sessionId, seq, n) {
  if (!n || !sessionId || !seq) return n;
  const { queueAnnouncement } = await import('./combatFactsService.js');
  await queueAnnouncement(sessionId, seq, { key: `notch:${norm(n.item)}:${n.notches}`, say: n.line });
  return n;
}

/** A natural 1 with a weapon in the hand. */
export async function notchWeapon({ sessionId, encounterSeq, kind, id, name, label }) {
  const { owner, eq } = await wornBy(kind, id);
  let item = [eq.mainHand, eq.offHand].find((i) => norm(i?.name) === norm(label));
  // Drawn for this blow from the pack.
  if (!item && kind === 'player') item = (await packOf(id)).find((i) => norm(i.name) === norm(label));
  if (!item || !kindUnder(item) && !(await import('./combatStatsService.js')).lookupWeaponData(item.name)) return null;
  return tellTable(sessionId, encounterSeq, await notch(owner, item, { player: kind === 'player', name, id }));
}

/** A blow that marks what turns it: a critical hit, or acid, fire and rust. */
export const marksArmor = ({ isCrit, hit, damageType, enemyName }) => !!hit && (!!isCrit || CORROSIVE.test(damageType || '') || CORRODERS.test(enemyName || ''));
export async function notchArmor({ sessionId, encounterSeq, kind, id, name }) {
  const { owner, eq } = await wornBy(kind, id);
  const can = [eq.offHand, eq.armor].filter((i) => i?.name && ['shield', 'armor'].includes(KINDS_WORN(i)) && wearOf(i).notches < wearOf(i).limit);
  if (!can.length) return null;
  const who = { player: kind === 'player', name, id };
  if (can.length === 1) return tellTable(sessionId, encounterSeq, await notch(owner, can[0], who));
  // A companion takes it on whichever is in the better state.
  if (kind !== 'player') return tellTable(sessionId, encounterSeq, await notch(owner, can.sort((a, b) => wearOf(a).notches / wearOf(a).limit - wearOf(b).notches / wearOf(b).limit)[0], who));
  await settleChoice(sessionId, id, null);
  const cfg = await readCfg(sessionId);
  cfg.pendingNotch = { shield: can.find((i) => KINDS_WORN(i) === 'shield').name, armor: can.find((i) => KINDS_WORN(i) === 'armor').name, seq: encounterSeq };
  await writeCfg(sessionId, cfg);
  const { queueAnnouncement } = await import('./combatFactsService.js');
  await queueAnnouncement(sessionId, encounterSeq, { key: 'notch:choose', say: `That blow leaves its mark. Does your ${cfg.pendingNotch.shield.toLowerCase()} take it, or your ${cfg.pendingNotch.armor.toLowerCase()}?` });
  return { choice: true, ...cfg.pendingNotch };
}
/** The player said which, or the time for saying is past and the shield took it. Returns the notch, or null. */
export async function settleChoice(sessionId, characterId, said) {
  if (!sessionId) return null;
  const cfg = await readCfg(sessionId);
  const p = cfg.pendingNotch;
  if (!p) return null;
  delete cfg.pendingNotch;
  await writeCfg(sessionId, cfg);
  const { owner, eq } = await wornBy('player', characterId);
  const want = said === 'armor' ? p.armor : p.shield;
  const item = [eq.offHand, eq.armor].find((i) => norm(i?.name) === norm(want));
  return item ? notch(owner, item, { player: true, id: characterId }) : null;
}
/** The answer in the player's own words. */
export function choiceIn(action, pending) {
  if (!pending) return null;
  const t = norm(action);
  const s = /\bshield\b|\bbuckler\b/.test(t) || t.includes(norm(pending.shield)); const a = /\barmou?r\b|\bmail\b|\bleather\b|\bbreastplate\b/.test(t) || t.includes(norm(pending.armor));
  return s === a ? null : s ? 'shield' : 'armor';
}

// ── Draw, wear, stow, mend ─────────────────────────────────────────────────
const KIT = /whetstone|maintenance kit|smith['’]s tools|leatherworker['’]s tools|tinker['’]s tools|woodcarver['’]s tools/i;
const WILD = new Set(['dungeon', 'ruins', 'cave', 'fortress', 'wilderness', 'road', 'forest']);
/** A wizard's spellbook in the off hand (a Necromancer's features need it there). It weighs on no attack and stops no blow. */
async function holdBook(context, who, { worn, pack, table, back, save }) {
  const row = await dbGet(`SELECT * FROM ${table} WHERE id = ?`, [who.id]);
  const book = (safeParse(row?.spellbook_json, {}) || {}).status || 'intact';
  if (!/wizard/i.test(`${row?.class || ''} ${row?.companion_class || ''} ${row?.class_levels || ''}`)) return no(`${who.name} has no spellbook of their own`);
  if (book !== 'intact') return no(`${who.name}'s spellbook is ${book}`);
  const { lookupWeaponData } = await import('./combatStatsService.js');
  if (worn.mainHand?.name && (lookupWeaponData(worn.mainHand.name)?.properties || []).includes('two-handed')) return no(`the ${worn.mainHand.name} takes both hands`);
  const was = worn.offHand; back(was);
  worn.offHand = { name: 'Spellbook' };
  await save(); await savePack(context.characterId, pack);
  return { type: 'loot', success: true, house: true, item: 'Spellbook', was: was?.name || null, fact: `${who.name} has their spellbook in hand now${was?.name && !/spell ?book/i.test(was.name) ? `, and the ${was.name} put away` : ''}.` };
}
async function changeWorn(context, who, item, does) {
  const table = who.player ? 'characters' : 'companions';
  const eq = safeParse((await dbGet(`SELECT equipment FROM ${table} WHERE id = ?`, [who.id]))?.equipment, {}) || {};
  const worn = Array.isArray(eq) ? {} : eq;
  const pack = await packOf(context.characterId);
  const save = async () => { await dbRun(`UPDATE ${table} SET equipment = ? WHERE id = ?`, [JSON.stringify(worn), who.id]); };
  // A companion's gear leaves the pack when it is put on, and comes back to it; the player's is in both.
  const back = (it) => { if (it?.name && !who.player && !pack.some((i) => i.loot_id && i.loot_id === it.loot_id)) pack.push({ ...it, quantity: 1 }); };
  if (does === 'stow') {
    const slot = Object.keys(worn).find((s) => worn[s]?.name && meant([worn[s]], item));
    if (!slot) return no(`${who.name} has no ${item} in hand or on`);
    const it = worn[slot]; back(it); worn[slot] = null;
    await save(); await savePack(context.characterId, pack);
    return { type: 'loot', success: true, house: true, item: it.name, fact: `${who.name} puts the ${it.name} away.` };
  }
  if (/\bspell ?book\b/i.test(item)) return holdBook(context, who, { worn, pack, table, back, save });
  const it = meant(pack, item);
  if (!it) return no(`the party is not carrying ${item}`);
  if (it.owner && norm(it.owner) !== norm(who.name) && !(who.player && norm(it.owner) === 'player')) return no(`the ${it.name} is ${it.owner}'s, and has to be given or lent first (LOOT_GIVE)`);
  if (wearOf(it).broken) return no(`the ${it.name} is broken and no use until a smith reforges it`);
  const kind = KINDS_WORN(it);
  if (does === 'wear' && kind === 'weapon') return changeWorn(context, who, item, 'draw');
  const { lookupWeaponData } = await import('./combatStatsService.js');
  const w = lookupWeaponData(it.name) || lookupWeaponData(it.base);
  if (kind === 'weapon' && !w) return no(`the ${it.name} is not a weapon`);
  if (kind === 'armor' && await fighting(context)) return no('there is no time to change armor in the middle of a fight');
  const slot = kind === 'armor' ? 'armor' : kind === 'shield' ? 'offHand' : 'mainHand';
  if (kind === 'weapon' && w.properties?.includes('two-handed') && worn.offHand?.name) { back(worn.offHand); worn.offHand = null; }
  if (kind === 'shield' && worn.mainHand?.name && (lookupWeaponData(worn.mainHand.name)?.properties || []).includes('two-handed')) return no(`the ${worn.mainHand.name} takes both hands`);
  const was = worn[slot]; back(was);
  worn[slot] = { ...it, quantity: undefined };
  if (!who.player) { if ((Number(it.quantity) || 1) > 1) it.quantity -= 1; else pack.splice(pack.indexOf(it), 1); }
  await save(); await savePack(context.characterId, pack);
  return { type: 'loot', success: true, house: true, item: it.name, was: was?.name || null, fact: `${who.name} has the ${it.name} ${kind === 'armor' ? 'on' : 'in hand'} now${was?.name && norm(was.name) !== norm(it.name) ? `, and the ${was.name} put away` : ''}.` };
}

/** All that is marked and carried or worn by the party: the pack, and what companions have on. */
export async function gearOf(characterId) {
  const pack = await packOf(characterId);
  const worn = (await companionsOf(characterId)).flatMap((c) => Object.values(safeParse(c.equipment, {}) || {}).filter((i) => i?.name).map((i) => ({ ...i, wornBy: c.name })));
  const own = Object.values((await wornBy('player', characterId)).eq).filter((i) => i?.name && !pack.some((p) => norm(p.name) === norm(i.name)));
  return [...pack, ...worn, ...own];
}

async function repair(context, parsed) {
  const it = meant((await gearOf(context.characterId)).filter((i) => Number(i.notches) > 0), parsed.Item);
  if (!it) return no(`${parsed.Item} has no notch in it to mend`);
  const wear = wearOf(it);
  const how = parsed.How || 'camp';
  const less = async (n) => changeGear(context.characterId, it.name, (i) => { i.notches = Math.max(0, (Number(i.notches) || 0) - n); if (!i.notches) delete i.notches; }, { marked: true });
  if (how === 'smith') {
    const scene = await sceneOf(context.characterId);
    if (WILD.has(scene?.place?.type)) return no('there is no smith and no forge here');
    const t = await truthOf(it);
    const cp = Math.max(1, Math.round(t.value_cp * NOTCHES.repairShare));
    const { coinWords } = await import('./campaignBuilder/serviceRules.js');
    if (!(await moveCoin('characters', context.characterId, -cp))) return no(`the smith asks ${coinWords(cp)}, and the player does not have it`);
    await less(wear.notches);
    return { type: 'loot', success: true, house: true, item: it.name, paidCp: cp, fact: `The smith takes ${coinWords(cp)}, paid already, and gives back the ${it.name} as good as new.` };
  }
  if (await fighting(context)) return no('a fight is running');
  if (wear.broken) return no(`the ${it.name} is broken: that is for a smith and a forge, not for a camp or a cantrip`);
  if (how === 'mending') {
    if (isMagicGear(it)) return no('Mending closes a notch in a mundane thing, not in a magic one');
    const who = await doer(context, parsed.Who);
    if (!who || !(await knowsMending(context.characterId, who))) return no(`${who?.name || parsed.Who} does not know Mending`);
    await less(1);
    return { type: 'loot', success: true, house: true, item: it.name, fact: `${who.name} casts Mending, and a notch in the ${it.name} closes.` };
  }
  const { absoluteHour, clockFor } = await import('./healersKitService.js');
  const cfg = context.sessionId ? await readCfg(context.sessionId) : {};
  const now = absoluteHour(await clockFor(context.characterId));
  if (!cfg.campWork || now - cfg.campWork.hour > 12) return no('that is an hour of a long rest in camp, and none has just been taken');
  if (!(cfg.campWork.left > 0)) return no('two things have been seen to already on this rest');
  if (!(await packOf(context.characterId)).some((i) => KIT.test(i.name))) return no('nobody has a whetstone, a maintenance kit or the tools for it');
  cfg.campWork.left -= 1; await writeCfg(context.sessionId, cfg);
  await less(1);
  return { type: 'loot', success: true, house: true, item: it.name, fact: `By the fire the ${it.name} is seen to, and there is one notch less in it.` };
}
async function knowsMending(characterId, who) {
  if (!who.player) { const { knowsSpell } = await import('./revivalService.js'); return knowsSpell(who.row, 'Mending'); }
  const pc = await dbGet('SELECT known_cantrips, known_spells, prepared_spells FROM characters WHERE id = ?', [characterId]);
  return /\bmending\b/i.test(`${pc.known_cantrips} ${pc.known_spells} ${pc.prepared_spells}`);
}
/** A long rest is over: an hour of it could go to the gear, two things at most. */
export async function openCampWork(sessionId, hour) {
  if (!sessionId) return;
  const cfg = await readCfg(sessionId);
  cfg.campWork = { hour, left: 2 };
  await writeCfg(sessionId, cfg);
  const { character_id: characterId } = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  if (characterId) await (await import('./lootTradeService.js')).restPowers(characterId);
}

registerHandler('GEAR', async (parsed, context) => {
  if (!context?.characterId) return null;
  if (parsed.Do === 'repair') return repair(context, parsed);
  if (parsed.Do === 'notch') {
    const n = await settleChoice(context.sessionId, context.characterId, /armou?r|mail|leather|plate/i.test(parsed.Item) && !/shield/i.test(parsed.Item) ? 'armor' : 'shield');
    return n ? { type: 'loot', success: true, house: true, ...n, fact: n.line } : no('no blow is waiting for that answer');
  }
  const who = await doer(context, parsed.Who);
  if (!who) return no(`${parsed.Who} is not with the party`);
  if (parsed.Do === 'power') return (await import('./lootTradeService.js')).usePower(context, who, parsed.Item, parsed.Spell);
  return changeWorn(context, who, parsed.Item, parsed.Do);
});

export default { notch, notchWeapon, notchArmor, marksArmor, settleChoice, choiceIn, wornBy, gearOf, openCampWork };
