/**
 * Finding out what a thing is (LQ3, LQ4, LQ5; loot-systems-review, 2026-12-24).
 *
 * In a hand, a magic thing is only out of the ordinary. What it is comes from the Identify spell
 * (a slot, or ten minutes as a ritual), or from a short rest given to that one thing. A blade
 * that bursts into flame when it is swung has told everybody already. Attuning takes a short rest
 * of its own (2024 rules). A curse is told by neither: it shows when it bites, and it does what
 * that thing's own text says, not one rule for all of them.
 */
import { playerSlotMax, companionSlotMax } from './spellSlotService.js';
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import { registerHandler } from './markerPipeline.js';
import { lookupItemByName } from '../data/merchantLootTables.js';
import { CURSES, needsAttunement } from '../data/magicItemFacts.js';
import { arcanaItem } from '../data/arcanaItems.js';
import { TELL } from '../data/lootLooks.js';
import { MINUTES, scrollDc } from '../data/lootRules.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { checkSpellMaterial } from './spellMaterialService.js';
import { carriedBy, companionsOf, lootRow, meant, norm, packEntry, packOf, removeFromPack, saveData, savePack } from './lootLedgerService.js';
import { check, doer, fighting, hurt, no, passMinutes, settles } from './lootRollService.js';

export const DISCOVERY_UNIDENTIFIED = 'unidentified';
export const DISCOVERY_IDENTIFIED = 'identified';
/** An item with no such mark was always known. */
export const discoveryStateOf = (item) => (item && typeof item === 'object' && item.identified === false ? DISCOVERY_UNIDENTIFIED : DISCOVERY_IDENTIFIED);

/** What everybody may be told a thing does: the catalogue's words for what it is, or passes for. */
export function propertiesOf(name) {
  const known = lookupItemByName(name) || arcanaItem(name);
  const plus = /^\+(\d)/.exec(name)?.[1];
  const says = known?.description || (plus ? `+${plus} to ${/armor|mail|shield|plate|leather|breastplate/i.test(name) ? 'Armor Class' : 'attack and damage rolls'}` : '');
  return `${says}${needsAttunement(name) ? `${says ? '. ' : ''}It must be attuned to` : `${says ? '. ' : ''}It needs no attunement`}`;
}

// ── The hour of a short rest, one use for each person ──────────────────────
const cfgOf = async (id) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [id]))?.session_config, {}) || {};
const writeCfg = (id, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), id]);
/** A short rest has just been taken: each who rested may give it to one thing. A new rest replaces the last. */
export async function openRest(sessionId, names, hour) {
  if (!sessionId) return;
  const cfg = await cfgOf(sessionId);
  cfg.restFocus = { hour, free: names.map(norm) };
  await writeCfg(sessionId, cfg);
}
export async function spendRest(context, who) {
  if (!context.sessionId) return 'there was no short rest to give to it';
  const { absoluteHour, clockFor } = await import('./healersKitService.js');
  const cfg = await cfgOf(context.sessionId);
  const now = absoluteHour(await clockFor(context.characterId));
  if (!cfg.restFocus || now - cfg.restFocus.hour > 1) return `it takes a short rest that ${who.name} gives to that one thing and nothing else, and none has just been taken (REST, and this marker with it)`;
  if (!cfg.restFocus.free.includes(norm(who.name))) return `${who.name} has given this short rest to something already; one rest is one thing, and learning what a thing is and attuning to it are two`;
  cfg.restFocus.free = cfg.restFocus.free.filter((n) => n !== norm(who.name));
  await writeCfg(context.sessionId, cfg);
  return null;
}

// ── Identifying ────────────────────────────────────────────────────────────
/** The row is known from here on, and the pack, the slot it is worn in and the attunement say its name. */
export async function makeKnown(characterId, entry) {
  const before = await lootRow(entry.loot_id);
  if (!before) return null;
  await dbRun("UPDATE loot_items SET known = 1, data_json = json_set(COALESCE(data_json, '{}'), '$.knownAt', datetime('now')) WHERE id = ?", [before.id]);
  const row = await lootRow(before.id);
  const pack = await packOf(characterId);
  const at = pack.findIndex((i) => i.loot_id === before.id);
  const now = { ...packEntry(row, pack[at]?.quantity ?? 1), ...(entry.owner ? { owner: entry.owner } : {}), ...(entry.notches ? { notches: entry.notches } : {}) };
  if (at >= 0) pack[at] = now;
  const same = pack.find((i, n) => n !== at && norm(i.name) === norm(now.name) && !i.notches && !now.notches && !now.plus && (i.owner || null) === (now.owner || null));
  if (same) { same.quantity = (Number(same.quantity) || 1) + (Number(now.quantity) || 1); pack.splice(at, 1); }
  await savePack(characterId, pack);
  await renameWorn(characterId, entry.name, now);
  return now;
}
async function renameWorn(characterId, was, now) {
  for (const [table, rows] of [['characters', [await dbGet('SELECT id, equipment, class_resources_json FROM characters WHERE id = ?', [characterId])]], ['companions', await companionsOf(characterId)]]) {
    for (const r of rows) {
      const eq = safeParse(r?.equipment, {}) || {};
      const slots = Array.isArray(eq) ? [] : Object.keys(eq).filter((s) => norm(eq[s]?.name) === norm(was));
      slots.forEach((s) => { eq[s] = { ...now, quantity: undefined }; });
      const res = safeParse(r?.class_resources_json, {}) || {};
      const list = res.attunement?.items;
      const attuned = Array.isArray(list) && list.some((n) => norm(n) === norm(was));
      if (attuned) res.attunement.items = list.map((n) => (norm(n) === norm(was) ? now.name : n));
      if (slots.length || attuned) await dbRun(`UPDATE ${table} SET equipment = ?, class_resources_json = ? WHERE id = ?`, [JSON.stringify(eq), attuned ? JSON.stringify(res) : r.class_resources_json ?? null, r.id]);
    }
  }
}
const told = (now, who, how) => {
  const f = `${how} It is ${now.name}: ${propertiesOf(now.name)}.`;
  return { type: 'loot', success: true, house: true, item: now.name, identified: true, fact: f, tell: { what: `${f} ${who} may be told all of this now, its name included.`, plain: `It is ${now.name}. ${propertiesOf(now.name)}.` } };
};

export async function identify(parsed, context) {
  if (!context?.characterId) return null;
  const who = await doer(context, parsed.Target);
  if (!who) return no(`${parsed.Target} is not with the party`);
  const pack = await carriedBy(context.characterId);
  const entry = meant(pack.filter((i) => i.identified === false), parsed.Item) || meant(pack, parsed.Item);
  if (!entry) return no(`the party is not carrying ${parsed.Item}`);
  if (entry.identified !== false) return no(`${entry.name} is known already`);
  if (await fighting(context)) return no('a fight is running, and there is no time to study anything');
  const how = parsed.How || 'rest';
  if (how === 'rest') {
    const lacks = await spendRest(context, who);
    if (lacks) return no(lacks);
    return told(await makeKnown(context.characterId, entry), who.name, `${who.name} gives the whole of a short rest to it, and knows what it is.`);
  }
  if (how === 'spell') {
    const { dispatchParsedMarker } = await import('./markerPipeline.js');
    const cast = (await dispatchParsedMarker('SPELL_CAST', { Spell: 'Identify', Level: 1, ...(who.player ? {} : { Caster: who.name }) }, context)).result;
    if (!cast?.success) return no(`Identify was not cast: ${cast?.reason || 'it could not be'}`);
    return told(await makeKnown(context.characterId, entry), who.name, `${who.name} casts Identify on it.`);
  }
  if (how === 'ritual') {
    if (!(await hasIdentify(context.characterId, who))) return no(`${who.name} does not have Identify to cast as a ritual`);
    const m = await checkSpellMaterial(context.characterId, 'Identify');
    if (!m.ok) return no(m.reason);
    await passMinutes(context, MINUTES.identify, 'Identify, cast as a ritual');
    return told(await makeKnown(context.characterId, entry), who.name, `${who.name} spends ten minutes casting Identify as a ritual over it.`);
  }
  return no('it is learned by a short rest given to it, or by the Identify spell');
}
async function hasIdentify(characterId, who) {
  if (!who.player) { const { knowsSpell } = await import('./revivalService.js'); return knowsSpell(who.row, 'Identify'); }
  const pc = await dbGet('SELECT known_spells, prepared_spells, spellbook_json FROM characters WHERE id = ?', [characterId]);
  return /\bidentify\b/i.test(`${pc.known_spells} ${pc.prepared_spells} ${pc.spellbook_json}`);
}
registerHandler('ITEM_IDENTIFY', identify);

/** Used in the open (LQ3): fire and light speak for themselves; a finer edge does not. */
registerHandler('ITEM_REVEAL_ONE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const entry = meant((await carriedBy(context.characterId)).filter((i) => i.identified === false), parsed.Item);
  if (!entry) return no(`nothing unknown like ${parsed.Item} is being carried`);
  const row = await lootRow(entry.loot_id);
  const seen = lookupItemByName(row?.data?.passes || row?.name);
  if (!row || row.data.cursed || !TELL.test(`${seen?.name || row.name} ${seen?.description || ''}`)) return no('it is used and shows nothing anybody could see: it did its work well, and that is all. What it is takes the Identify spell or a short rest given to it');
  return told(await makeKnown(context.characterId, entry), parsed.Target, 'Used in the open, it shows what it is for all to see.');
});

// ── Curses ─────────────────────────────────────────────────────────────────
/** The curse bites: from now on it is known for what it is, and does what its own text says. */
export async function bite(context, who, entry, on) {
  const row = await lootRow(entry.loot_id);
  const curse = row?.data?.cursed ? CURSES[row.name] : null;
  if (!curse || curse.on !== on || row.data.curseKnown) return null;
  row.data.curseKnown = true;
  row.data.holder = who.name;
  if (curse.vulnerable) row.data.vulnerable = ['slashing', 'piercing', 'bludgeoning'].filter((_, i) => i !== roll(3, 1, { reason: 'which two kinds of harm' }).total - 1);
  await saveData(row);
  const now = await makeKnown(context.characterId, entry);
  const text = lookupItemByName(row.name)?.curse_description || '';
  const f = `Now it shows its true nature: it is cursed. ${row.name}: ${text}${curse.keeps ? ' It cannot be put aside until Remove Curse is cast.' : ''}`;
  const out = { cursed: true, item: now?.name || row.name, fact: f, tell: { what: f, plain: `Something is badly wrong with it. ${text}` } };
  if (!curse.save) return out;
  const r = await check(context, who, { kind: 'save', name: curse.save[0], dc: curse.save[1], effect: { kind: 'curse', item: row.name, damage: curse.damage || null, dtype: curse.type || null, condition: curse.condition } });
  return r.pending ? { ...out, pending: true, fact: `${f} The player is rolling to resist it; do not say how that ends.` } : { ...out, ...r, fact: `${f} ${r.fact || ''}` };
}
settles('curse', async ({ context, effect, made }) => {
  const who = effect.player ? { player: true, id: effect.characterId, name: effect.by } : await doer(context, effect.by);
  let dmg = 0;
  if (effect.damage) {
    const [n, s] = effect.damage.split('d').map(Number);
    const full = roll(s, n, { reason: effect.item }).total;
    dmg = made ? Math.floor(full / 2) : full;
    await hurt(who, dmg, effect.item);
  }
  if (!made && effect.condition) { const { addCondition } = await import('./conditionService.js'); await addCondition(who.player ? 'player' : 'companion', who.id, effect.condition); }
  const f = `${effect.item}: ${effect.by} ${made ? 'fights it off' : `does not resist it${effect.condition ? ` and is ${effect.condition}` : ''}`}${dmg ? `, taking ${dmg} ${effect.dtype} damage, on record already` : ''}.`;
  return { damage: dmg, fact: f, tell: { what: f, plain: f } };
});
/** Whether something they are attuned to will not be let go. */
export async function heldFast(characterId, name) {
  const entry = meant(await carriedBy(characterId), name);
  const row = await lootRow(entry?.loot_id);
  return !!(row?.data?.cursed && row.data.curseKnown && !row.data.lifted && CURSES[row.name]?.keeps);
}
/** Remove Curse has landed: what clung lets go, and can be put aside. */
export async function liftCurses(characterId) {
  const lifted = [];
  for (const i of await carriedBy(characterId)) {
    const row = await lootRow(i.loot_id);
    if (!row?.data?.cursed || !row.data.curseKnown || row.data.lifted) continue;
    row.data.lifted = true; await saveData(row); lifted.push(row.name);
  }
  return lifted;
}
/** The curses at work on somebody: { vulnerable: [types], clumsy }. */
export async function cursesOn(kind, id) {
  const table = kind === 'companion' ? 'companions' : 'characters';
  const r = await dbGet(`SELECT class_resources_json, ${kind === 'companion' ? 'recruited_by_character_id' : 'id'} AS owner FROM ${table} WHERE id = ?`, [id]);
  const items = safeParse(r?.class_resources_json, {})?.attunement?.items || [];
  const out = { vulnerable: [], clumsy: false, lost: false };
  const mine = items.filter((n) => CURSES[Object.keys(CURSES).find((k) => norm(k) === norm(n))]);
  if (!mine.length) return out;
  const pack = await carriedBy(r.owner);
  for (const n of mine) {
    const row = await lootRow(pack.find((i) => norm(i.name) === norm(n))?.loot_id);
    if (!row?.data?.curseKnown || row.data.lifted) continue;
    const c = CURSES[row.name];
    if (c.vulnerable) out.vulnerable.push(...(row.data.vulnerable || []));
    if (c.clumsy) out.clumsy = true;
    if (c.lost) out.lost = true;
  }
  return out;
}

// ── Drinking and reading ───────────────────────────────────────────────────
/** A potion that is not a plain healing one, or that nobody has named: what it is shows as it goes down. Null: the caller's own potion. */
export async function drink(context, who, said) {
  const entry = meant(await packOf(context.characterId), said);
  const row = await lootRow(entry?.loot_id);
  if (!entry || (!row && /healing/i.test(entry.name))) return null;
  const name = row?.name || entry.name;
  if (!/potion|elixir|oil of|philter/i.test(name)) return null;
  if (row?.data?.cursed) {
    const r = await bite(context, who, entry, 'drink');
    await removeFromPack(context.characterId, r?.item || entry.name, 1);
    return { type: 'potion', success: true, house: true, ...r };
  }
  if (/potion of .*healing/i.test(name)) return { healing: name, entry };
  // One the engine knows the working of (arcanaItemService).
  if (arcanaItem(name)?.powers?.length) {
    if (entry.identified === false) await makeKnown(context.characterId, entry);
    const { useItem } = await import('./arcanaItemService.js');
    const r = await useItem(context, who, { Item: name, Use: 'drink' });
    return { ...r, type: 'potion' };
  }
  await removeFromPack(context.characterId, entry.name, 1);
  const f = `${who.name} drinks it: ${name}. ${lookupItemByName(name)?.description || 'It does what such a draught does'}. It is used up.`;
  return { type: 'potion', success: true, house: true, item: name, fact: f, tell: { what: f, plain: f } };
}

/** A scroll read aloud (2024 rules; anybody else by house rule LQ10b: Arcana, DC 10 + the spell's level). */
/** Disadvantage on Dexterity checks and saves while a clumsy curse is worn. */
const DEXTEROUS = /^(?:dex|acrobatics|sleight of hand|stealth)/i;
export const clumsyAt = async (kind, id, name) => DEXTEROUS.test(String(name || '').trim()) && (await cursesOn(kind, id)).clumsy;
/** The Staff of the Lost: Disadvantage on Wisdom (Survival) to find the way. `forWhat` is the roll's own words. */
export const lostAt = async (kind, id, name, forWhat) => /^survival$/i.test(String(name || '').trim()) && /\b(?:navigat\w*|the way|north|bearings?|direction|route|course|lost|path)\b/i.test(String(forWhat || '')) && (await cursesOn(kind, id)).lost;

registerHandler('SCROLL_READ', async (parsed, context) => {
  if (!context?.characterId) return null;
  const who = await doer(context, parsed.By);
  if (!who) return no(`${parsed.By} is not with the party`);
  const pack = (await packOf(context.characterId)).filter((i) => i.loot_id || /scroll/i.test(i.name));
  const entry = meant(pack, parsed.Scroll);
  const row = await lootRow(entry?.loot_id);
  const titled = /scroll of (.+?)(?: \(|$)/i.exec(entry?.name || '')?.[1];
  const spell = row?.data?.spell || (lookupSpell(titled || '') ? titled : null);
  if (!entry || !spell) return no(entry ? 'no spell is on record for that scroll' : `the party has no ${parsed.Scroll}`);
  const info = lookupSpell(spell);
  const level = Number(info?.level) || 0;
  const cls = who.player ? await dbGet('SELECT class, level, subclass, class_levels, spell_slots FROM characters WHERE id = ?', [who.id]) : { class: who.row.companion_class, level: who.row.companion_level };
  const slots = who.player ? playerSlotMax(cls) : companionSlotMax(who.row);
  const theirs = (info?.classes || []).some((c) => norm(c) === norm(cls.class)) && (level === 0 || Object.keys(slots).some((l) => Number(l) >= level && Number(slots[l]) > 0));
  const effect = { kind: 'scroll', scroll: entry.name, spell, level, target: parsed.Target || null };
  // Their own spell, of a level they can cast: the book asks no roll.
  if (theirs) return { type: 'loot', success: true, house: true, ...(await readIt({ context, effect: { ...effect, by: who.name, player: who.player }, made: true })) };
  // The book lets nobody else read it; the house rule lets anybody try (LQ10b).
  if (!FEATURE_FLAGS.HOMEBREW_SCROLL_CHECK) return no(`the ${entry.name} is unreadable to ${who.name}: its spell is not one of theirs`);
  return check(context, who, { name: 'Arcana', dc: scrollDc(level), effect });
});
async function readIt({ context, effect, made }) {
  await removeFromPack(context.characterId, effect.scroll, 1);
  if (!made) { const f = `${effect.by} stumbles over the words. The writing fades from the scroll, and nothing else happens. The scroll is gone.`; return { made: false, fact: f, tell: { what: f, plain: 'The words blur and fade, and nothing happens.' } }; }
  const { castSpell } = await import('./spellCastService.js');
  const cast = await castSpell(context.characterId, effect.spell, effect.level, { sessionId: context.sessionId, target: effect.target, skipSlotSpend: true, skipMaterials: true, ...(effect.player ? {} : { caster: effect.by }) });
  const f = cast?.success === false ? `${effect.by} reads the scroll of ${effect.spell} and it comes to nothing: ${cast.reason}. The scroll is gone.` : `${effect.by} reads the scroll and casts ${effect.spell} from it${effect.target ? ` at ${effect.target}` : ''}, with no slot spent. The scroll is gone. Its effect is the spell's own, as the engine has settled it.`;
  return { made: true, cast: cast?.success !== false, spell: effect.spell, fact: f, tell: { what: f, plain: `The scroll burns away as ${effect.spell} takes shape.` } };
}
settles('scroll', readIt);

// ── For the DM ─────────────────────────────────────────────────────────────
/** What is carried and not known: by its look, with what may be said of it. '' when there is nothing. */
export function discoveryPromptSection(inventory) {
  const lines = (Array.isArray(inventory) ? inventory : []).filter((i) => discoveryStateOf(i) !== DISCOVERY_IDENTIFIED).map((i) => `- ${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`);
  if (!lines.length) return '';
  return `CARRIED, AND NOBODY KNOWS WHAT IT IS (neither do you; the engine does):\n${lines.join('\n')}\nIn the hand each is out of the ordinary, and that is all anybody can tell. Never guess its name or what it does.`;
}
export default { discoveryStateOf, identify, makeKnown, bite, cursesOn, liftCurses, heldFast, drink, openRest, discoveryPromptSection, propertiesOf };
