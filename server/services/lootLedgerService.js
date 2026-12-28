/**
 * The one record of loot (loot-systems-review, 2026-12-24).
 *
 * Everything found, dealt or carried by an enemy has a row in loot_items: what it is, what it
 * looks like, where it is. The pack holds only what the character can see: until a thing is
 * identified its name there is its look, and the row (by loot_id) knows the rest. No name nobody has
 * learned is in the pack, the prompt or the browser, because it is not there to leak.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { pick, roll } from '../utils/rng.js';
import { lookupItemByName } from '../data/merchantLootTables.js';
import { baseOf, inWords, isArmorBase, lookOf, plusOf } from '../data/lootLooks.js';
import { CURSES, effectOf, isGeneric, isMagicName, magicCatalogue, needsAttunement } from '../data/magicItemFacts.js';
import { SPELL_CATALOG } from '../data/spellCatalog.js';
import { BAG, CURSED, FIREARM, FIREARM_WEIGHT, RARITY_FROM, RARITY_WEIGHT, worthCp } from '../data/lootRules.js';

export const chance = (p, reason) => roll(1000, 1, { reason }).total <= p * 1000;
/** "4d6x100" rolled. */
export function rollSpec(spec, reason = 'treasure') {
  const m = /^(\d+)d(\d+)(?:x(\d+))?$/.exec(spec);
  return roll(Number(m[2]), Number(m[1]), { reason }).total * (Number(m[3]) || 1);
}
export const COIN_CP = { cp: 1, sp: 10, gp: 100, pp: 1000 };
export const norm = (s) => String(s || '').trim().toLowerCase();

// ── Who and where ──────────────────────────────────────────────────────────
/** The character, their campaign and the day: what every find is written against. */
export async function sceneOf(characterId) {
  const pc = await dbGet('SELECT id, name, nickname, level, campaign_id, current_location FROM characters WHERE id = ?', [characterId]);
  if (!pc) return null;
  const { clockFor, absoluteHour } = await import('./healersKitService.js');
  const chapter = pc.campaign_id == null ? null : await dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status != 'advanced' ORDER BY number DESC LIMIT 1", [pc.campaign_id]);
  const place = chapter?.current_place_id != null ? await dbGet('SELECT * FROM chapter_places WHERE id = ?', [chapter.current_place_id]) : null;
  const clock = await clockFor(characterId);
  return { pc, campaignId: pc.campaign_id ?? null, level: Number(pc.level) || 1, chapter, place, placeName: place?.name || pc.current_location || null, year: clock?.year ?? null, day: Math.floor(absoluteHour(clock) / 24) };
}
export const companionsOf = (characterId) => dbAll("SELECT c.*, n.name AS name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.id", [characterId]);

// ── Dealing ────────────────────────────────────────────────────────────────
/** True once ever: a named item is claimed by the first campaign it is dealt in. */
export async function claimUnique(name, campaignId, how) {
  const r = await dbRun('INSERT OR IGNORE INTO loot_uniques (name_key, name, campaign_id, how) VALUES (?, ?, ?, ?)', [norm(name), name, campaignId ?? null, how]);
  return Number(r.changes) > 0;
}
const claimed = async () => new Set((await dbAll('SELECT name_key FROM loot_uniques')).map((r) => r.name_key));
const weighted = (list, weightOf, reason) => {
  const w = list.map(weightOf); let at = roll(100000, 1, { reason }).total / 100000 * w.reduce((a, b) => a + b, 0);
  return list.find((_, i) => (at -= w[i]) <= 0) ?? list[list.length - 1];
};
const COMMON_ARMS = ['Longsword', 'Shortsword', 'Greatsword', 'Rapier', 'Battleaxe', 'Greataxe', 'Warhammer', 'Mace', 'Spear', 'Dagger', 'Longbow', 'Shortbow', 'Quarterstaff', 'Scimitar'];
const COMMON_ARMOR = ['Leather Armor', 'Studded Leather', 'Chain Shirt', 'Scale Mail', 'Breastplate', 'Chain Mail', 'Half Plate'];
/** "+1 Weapon (any)" is some weapon by the time anybody finds it. */
const settled = (item) => {
  if (!/\(any\)/.test(item.name)) return item;
  const base = pick(/weapon/i.test(item.name) ? COMMON_ARMS : COMMON_ARMOR, 'what kind of arm');
  return { ...item, name: `+${plusOf(item.name)} ${base}` };
};
/**
 * One magic item of a tier, dealt without looking at who is in the party (LQ17). `fits` narrows it to what
 * the place could hold: a weapon for a captain. A named item is claimed as it is dealt.
 */
export async function dealMagic({ tier, level = 1, campaignId = null, rarity = null, fits = () => true, cursed = true, how = 'found' }) {
  const taken = await claimed();
  const pool = magicCatalogue().filter((i) => !i.cursed && fits(i) && (i.name !== BAG.name || level >= BAG.levels[0]) && (isGeneric(i) || !taken.has(norm(i.name))) && level >= RARITY_FROM[i.rarity]);
  const weights = rarity ? { [rarity]: 1 } : RARITY_WEIGHT[tier];
  const rarities = Object.keys(weights).filter((r) => pool.some((i) => i.rarity === r));
  if (!rarities.length) return null;
  const r = weighted(rarities, (x) => weights[x], 'how rare the find is');
  const item = weighted(pool.filter((i) => i.rarity === r), (i) => (FIREARM.test(i.name) ? FIREARM_WEIGHT : 1), 'which magic item');
  // Rarely, what looks like one thing is another, and nobody can tell (LQ4).
  if (cursed && chance(CURSED, 'is it cursed')) {
    const bad = magicCatalogue().filter((i) => CURSES[i.name] && fits(i) && (isGeneric(i) || !taken.has(norm(i.name))) && Object.keys(weights).includes(i.rarity) && level >= RARITY_FROM[i.rarity]);
    const it = bad.length && pick(bad, 'which curse');
    if (it && (isGeneric(it) || await claimUnique(it.name, campaignId, how))) return it;
  }
  if (!isGeneric(item) && !(await claimUnique(item.name, campaignId, how))) return dealMagic({ tier, level, campaignId, rarity, fits, cursed: false, how });
  return settled(item);
}

const titled = (s) => String(s).replace(/(^|[\s/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (Of|The|And|From|To|With|Without|Into|Or) /g, (w) => w.toLowerCase());

const LEVEL_SCROLL = /^Spell Scroll \((?:(Cantrip)|(?:Level )?(\d))/i;
/** A scroll named by its level alone: nobody has said, or settled, which spell it holds. */
export const blankScroll = (item) => LEVEL_SCROLL.test(item?.name || '') && !item.spell;
/**
 * What a thing is, settled before anybody is told of it: a scroll holds some one spell of its level, and
 * armor that may be of several kinds is one of them. Whoever offers a thing knows it, so the DM has to.
 */
export function settleKind(item) {
  const lvl = blankScroll(item) && LEVEL_SCROLL.exec(item.name);
  if (lvl) return { ...item, spell: titled(pick(Object.keys(SPELL_CATALOG).filter((k) => SPELL_CATALOG[k].level === (lvl[1] ? 0 : Number(lvl[2]))).sort(), 'which spell the scroll holds')) };
  return item.bases && !item.base ? { ...item, base: pick(item.bases, 'which armor it is') } : item;
}
/** What it is called once that is settled. */
export const calledBy = (item) => (item.spell && LEVEL_SCROLL.test(item.name) ? `Scroll of ${item.spell}` : item.name);
/** The scroll that holds a spell, or null when there is no such spell. */
export function scrollOf(spell) {
  const s = SPELL_CATALOG[norm(spell)];
  const base = s && lookupItemByName(s.level ? `Spell Scroll (${s.level}${['st', 'nd', 'rd'][s.level - 1] || 'th'} Level)` : 'Spell Scroll (Cantrip)');
  return base ? { ...base, spell: titled(norm(spell)) } : null;
}
/** A catalogue row by its name, "Scroll of Shield" included. */
export const itemNamed = (said) => lookupItemByName(said) || scrollOf(/scroll of (.+)/i.exec(said || '')?.[1]);

// ── Rows ───────────────────────────────────────────────────────────────────
export async function addSource({ campaignId, characterId, place = null, kind, name, carrier = null, planned = false, tier = 1, detail = {}, day = null }) {
  const r = await dbRun('INSERT INTO loot_sources (campaign_id, character_id, place, place_id, kind, name, carrier, planned, tier, detail_json, made_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [campaignId ?? null, characterId ?? null, place?.name ?? null, place?.id ?? null, kind, name, carrier, planned ? 1 : 0, tier, JSON.stringify(detail), day]);
  return Number(r.lastInsertRowid);
}
/** item: a catalogue row or { name, value_cp }. A magic item is written with its look; anything else is seen for what it is. */
export async function addItem({ campaignId, characterId, sourceId = null, kind, item, quantity = 1, hidden = false, state = 'placed', data = {}, taken = [] }) {
  const magic = kind === 'magic';
  // A scroll holds some one spell, and armor is of some one kind, from the moment it exists.
  const is = settleKind({ ...item, spell: data.spell || item.spell, base: data.base || item.base });
  if (LEVEL_SCROLL.test(item.name)) data = { ...data, spell: is.spell };
  if (item.bases) data = { ...data, base: is.base };
  // The common red healing draught is sold in every town, and known on sight.
  const known = !magic || norm(item.name) === 'potion of healing';
  const look = known ? item.name : lookOf(data.base ? { ...item, base: data.base } : item, taken);
  const r = await dbRun('INSERT INTO loot_items (campaign_id, character_id, source_id, kind, name, look, quantity, value_cp, hidden, state, known, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [campaignId ?? null, characterId ?? null, sourceId, kind, item.name, look, quantity, item.value_cp ?? worthCp(item), hidden ? 1 : 0, state, known ? 1 : 0, JSON.stringify({ ...(item.rarity ? { rarity: item.rarity } : {}), ...(item.cursed ? { cursed: true, passes: item.appears_as } : {}), ...data })]);
  return Number(r.lastInsertRowid);
}
export const lootRow = async (id) => { const r = id == null ? null : await dbGet('SELECT * FROM loot_items WHERE id = ?', [id]); return r && { ...r, data: safeParse(r.data_json, {}) || {} }; };
export const saveData = (row) => dbRun('UPDATE loot_items SET data_json = ? WHERE id = ?', [JSON.stringify(row.data), row.id]);

// ── The pack ───────────────────────────────────────────────────────────────
export const packOf = async (characterId) => { const p = safeParse((await dbGet('SELECT inventory FROM characters WHERE id = ?', [characterId]))?.inventory, []); return (Array.isArray(p) ? p : []).map((i) => (typeof i === 'string' ? { name: i, quantity: 1 } : i)).filter((i) => i?.name); };
/** The pack, and what companions have on them that is not in it. */
export async function carriedBy(characterId) {
  const pack = await packOf(characterId);
  const worn = (await companionsOf(characterId)).flatMap((c) => { const eq = safeParse(c.equipment, {}) || {}; return Array.isArray(eq) ? [] : Object.values(eq).filter((i) => i?.name && !pack.some((p) => p.loot_id && p.loot_id === i.loot_id)).map((i) => ({ ...i, quantity: 1, wornBy: c.name })); });
  return [...pack, ...worn];
}
export const savePack = (characterId, pack) => dbRun('UPDATE characters SET inventory = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [JSON.stringify(pack), characterId]);
const words = (s) => norm(s).replace(/['’]s\b/g, '').split(/[^a-z0-9+]+/).filter((w) => w && !['a', 'an', 'the', 'of', 'that', 'is', 'it', 'and', 'my', 'his', 'her', 'their', 'your'].includes(w)).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
/** The one thing in a list that these words mean: its exact name, else the only one all of them are in; an unknown one first. */
export function meant(list, said) {
  const exact = list.find((i) => norm(i.name) === norm(said));
  if (exact) return exact;
  const want = words(said);
  if (!want.length) return null;
  const all = list.filter((i) => { const w = words(i.name); return want.every((x) => w.includes(x)) || (w.length && w.every((x) => want.includes(x))); });
  return all.find((i) => i.identified === false) || all[0] || null;
}

/** What the pack says of a row: its look and nothing more, or once known its name and what the engine needs of it. */
export function packEntry(row, quantity = row.quantity) {
  const d = row.data || safeParse(row.data_json, {}) || {};
  const shownAs = d.cursed && !d.curseKnown ? d.passes || row.name : d.spell ? `Scroll of ${d.spell}` : row.name;
  const base = d.base || baseOf(shownAs);
  if (!row.known) return { name: row.look, quantity, identified: false, loot_id: row.id, ...(base ? { base } : {}) };
  if (row.kind !== 'magic') return { name: row.name, quantity, ...(row.kind === 'harvest' || row.kind === 'gem' || row.kind === 'art' || row.kind === 'hook' ? { loot_id: row.id } : {}), ...(d.battered ? { battered: true, ...(base ? { base } : {}) } : {}), ...(d.meat ? { meat: d.meat } : {}) };
  const { plus, hit } = effectOf(shownAs);
  return { name: shownAs, quantity, identified: true, magic: true, loot_id: row.id, ...(base ? { base } : {}), ...(d.plus ?? plus ? { plus: d.plus ?? plus } : {}), ...(hit ? { hit } : {}), ...(needsAttunement(shownAs) || d.attune ? { attunement: true } : {}), ...(d.perks?.length ? { perks: d.perks } : {}), ...(d.story ? { story: d.story } : {}) };
}

/** Rows into the pack, once each: only what was not already held goes in. Returns the pack entries. */
export async function takeRows(characterId, ids, { owner = null } = {}) {
  const got = [];
  for (const id of ids) {
    const r = await dbRun("UPDATE loot_items SET state = 'held', character_id = ? WHERE id = ? AND state IN ('placed', 'floating', 'left')", [characterId, id]);
    if (!Number(r.changes)) continue;
    const row = await lootRow(id);
    if (row.kind === 'coin') { got.push({ coin: row.value_cp * row.quantity, name: row.name }); continue; }
    const pack = await packOf(characterId);
    let entry = packEntry(row);
    if (owner) entry.owner = owner;
    const same = pack.find((i) => norm(i.name) === norm(entry.name) && (i.owner || null) === owner);
    if (same) {
      const other = same.loot_id ? await lootRow(same.loot_id) : null;
      if (entry.identified === false && norm(other?.name) !== norm(row.name)) {
        // Two different unknowns that look alike are told apart.
        await dbRun('UPDATE loot_items SET look = ? WHERE id = ?', [lookOf({ name: row.data.passes || row.name }, pack.map((i) => i.name)), id]);
        entry = { ...packEntry(await lootRow(id)), ...(owner ? { owner } : {}) };
        pack.push(entry);
      } else if (!same.notches && !same.battered === !entry.battered && !(entry.plus || entry.hit)) same.quantity = (Number(same.quantity) || 1) + entry.quantity;
      else pack.push(entry);
    } else pack.push(entry);
    await savePack(characterId, pack);
    got.push(entry);
  }
  return got;
}
/** One or more of a thing out of the pack, and off the body when it was the last. Null when it is not there. */
export async function removeFromPack(characterId, said, count = 1, state = 'used') {
  const pack = await packOf(characterId);
  const it = meant(pack, said);
  if (!it) return null;
  const n = Math.min(count, Number(it.quantity) || 1);
  const left = (Number(it.quantity) || 1) - n;
  if (left > 0) it.quantity = left; else pack.splice(pack.indexOf(it), 1);
  await savePack(characterId, pack);
  if (left <= 0) {
    await offBody(characterId, it.name);
    if (it.loot_id) await dbRun('UPDATE loot_items SET state = ? WHERE id = ?', [state, it.loot_id]);
  }
  return { ...it, quantity: n };
}
/** Whoever wears or wields it no longer does. */
export async function offBody(characterId, name) {
  for (const [table, rows] of [['characters', [await dbGet('SELECT id, equipment FROM characters WHERE id = ?', [characterId])]], ['companions', await companionsOf(characterId)]]) {
    for (const r of rows) {
      const eq = safeParse(r?.equipment, {}) || {};
      const slots = Array.isArray(eq) ? [] : Object.keys(eq).filter((s) => norm(eq[s]?.name) === norm(name));
      if (!slots.length) continue;
      slots.forEach((s) => { eq[s] = null; });
      await dbRun(`UPDATE ${table} SET equipment = ? WHERE id = ?`, [JSON.stringify(eq), r.id]);
    }
  }
}
/**
 * The same thing wherever it is written, the pack and the slot it is worn in, changed together.
 * `who`: a companion's own thing is the one they have on. `marked`: the one with a notch in it.
 */
export async function changeGear(characterId, name, change, { who = null, marked = false } = {}) {
  const pack = await packOf(characterId);
  const own = (i) => norm(i.name) === norm(name);
  const it = who && !who.player ? null : marked ? pack.find((i) => own(i) && Number(i.notches) > 0) : pack.find((i) => own(i) && Number(i.notches) > 0) || pack.find(own);
  let out = null;
  if (it) {
    // One of several is marked, not all of them.
    let one = it;
    if ((Number(it.quantity) || 1) > 1) { it.quantity -= 1; one = { ...it, quantity: 1 }; pack.push(one); }
    change(one); out = one;
    await savePack(characterId, pack);
  }
  const mates = await companionsOf(characterId);
  for (const [table, rows] of [['characters', who && !who.player ? [] : [await dbGet('SELECT id, equipment FROM characters WHERE id = ?', [characterId])]], ['companions', who ? (who.player ? [] : mates.filter((c) => c.id === who.id)) : mates]]) {
    for (const r of rows) {
      const eq = safeParse(r?.equipment, {}) || {};
      const slot = Array.isArray(eq) ? null : Object.keys(eq).find((s) => norm(eq[s]?.name) === norm(name) && (table === 'characters' || !out) && (!marked || out || Number(eq[s].notches) > 0));
      if (!slot) continue;
      if (out) { const { notches, ...rest } = eq[slot]; eq[slot] = { ...rest, ...out, quantity: undefined }; } else { change(eq[slot]); out = eq[slot]; }
      await dbRun(`UPDATE ${table} SET equipment = ? WHERE id = ?`, [JSON.stringify(eq), r.id]);
      return out;
    }
  }
  return out;
}

/** Whether anybody in the party is attuned to it. */
export async function attunedTo(characterId, name) {
  const rows = [await dbGet('SELECT class_resources_json FROM characters WHERE id = ?', [characterId]), ...await companionsOf(characterId)];
  return rows.some((r) => (safeParse(r?.class_resources_json, {})?.attunement?.items || []).some((n) => norm(n) === norm(name)));
}

// ── Coin ───────────────────────────────────────────────────────────────────
const PURSE = 'CAST(COALESCE(gold_gp, 0) * 100 + COALESCE(gold_sp, 0) * 10 + COALESCE(gold_cp, 0) AS INTEGER)';
/** Add to a purse, or take from it (all or nothing). */
export async function moveCoin(table, id, cp) {
  if (!cp) return true;
  const n = `(${PURSE} + CAST(? AS INTEGER))`;
  const r = await dbRun(`UPDATE ${table === 'companions' ? 'companions' : 'characters'} SET gold_gp = ${n} / 100, gold_sp = (${n} % 100) / 10, gold_cp = ${n} % 10 WHERE id = ? AND ${n} >= 0`, [cp, cp, cp, id, cp]);
  return Number(r.changes) > 0;
}
export const purse = async (characterId) => Number((await dbGet(`SELECT ${PURSE} AS cp FROM characters WHERE id = ?`, [characterId]))?.cp) || 0;

/** The terms the party goes by, while everybody in it was there to agree to them. */
export async function agreementOf(characterId) {
  const row = await dbGet('SELECT * FROM party_agreements WHERE character_id = ? AND active = 1 ORDER BY id DESC LIMIT 1', [characterId]);
  if (!row) return null;
  const members = safeParse(row.members_json, []);
  const now = (await companionsOf(characterId)).map((c) => c.name);
  return { ...row, shares: safeParse(row.shares_json, {}), members, missing: now.filter((n) => !members.some((m) => norm(m) === norm(n))) };
}
/**
 * Coin found (LQ9). Alone, it is the player's. With companions it goes by what was agreed; with nothing agreed,
 * or somebody new who never agreed, it is the party's and nobody's until they talk.
 */
export async function receiveCoin(characterId, cp) {
  if (cp <= 0) return { cp: 0, to: [] };
  const mates = await companionsOf(characterId);
  if (!mates.length) { await moveCoin('characters', characterId, cp); return { cp, to: [{ name: 'player', cp }] }; }
  const deal = await agreementOf(characterId);
  if (!deal || deal.missing.length) {
    await dbRun('UPDATE characters SET party_cp = COALESCE(party_cp, 0) + ? WHERE id = ?', [cp, characterId]);
    return { cp, held: true, why: deal ? `${deal.missing.join(' and ')} joined after the last agreement` : 'nothing has been agreed', to: [] };
  }
  return { cp, ...(await shareOut(characterId, cp, deal.shares, mates)) };
}
/** shares: { mode: 'common' } one purse the player keeps, { mode: 'even' }, or { mode: 'shares', shares: { name: percent } }: the rest is the player's. */
export async function shareOut(characterId, cp, shares, mates) {
  const to = [];
  let left = cp;
  for (const m of shares.mode === 'common' ? [] : mates) {
    const said = Object.entries(shares.shares || {}).find(([n]) => norm(n) === norm(m.name) || norm(m.name).startsWith(`${norm(n)} `));
    const part = shares.mode === 'even' ? Math.floor(cp / (mates.length + 1)) : Math.floor(cp * (Number(said?.[1]) || 0) / 100);
    if (part <= 0) continue;
    await moveCoin('companions', m.id, part);
    to.push({ name: m.name, cp: part }); left -= part;
  }
  await moveCoin('characters', characterId, left);
  to.unshift({ name: 'player', cp: left });
  return { to, common: shares.mode === 'common' };
}

/** What a thing in the pack is worth, and what it is, for the engine alone. */
export async function truthOf(entry) {
  const row = await lootRow(entry?.loot_id);
  const name = row ? row.name : entry?.name;
  const cat = lookupItemByName(row?.data?.passes && !row.data.curseKnown ? row.data.passes : name);
  const magic = row ? row.kind === 'magic' : !!cat?.magic || isMagicName(name);
  const rarity = row?.data?.rarity || cat?.rarity || (plusOf(name) ? { 1: 'uncommon', 2: 'rare', 3: 'very_rare' }[plusOf(name)] : 'common');
  return { row, name, cat, magic, rarity, value_cp: row?.value_cp || worthCp(cat) || (magic ? worthCp({ magic: true, rarity }) : 0), base: entry?.base || baseOf(name) };
}
export const saidOf = (entry) => (entry.identified === false ? inWords(entry.name) : `${entry.quantity > 1 ? `${entry.quantity} × ` : ''}${entry.name}`);
export { isArmorBase };

export default { sceneOf, companionsOf, dealMagic, claimUnique, addSource, addItem, lootRow, packOf, savePack, meant, packEntry, takeRows, removeFromPack, changeGear, receiveCoin, shareOut, agreementOf, truthOf };
