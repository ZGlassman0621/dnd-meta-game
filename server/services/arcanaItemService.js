/**
 * What the Arcana Unleashed items do (arcana-items-creatures, 2026-12-27). The items
 * themselves are data/arcanaItems.js; each power there says whether it is run here.
 *
 *   usePower        [GEAR: Do="power" Item="..." Use="..."]: may they, is there a charge, is the action free
 *   refresh         dawn: charges come back; the player's dice are asked for, never rolled
 *   settleItemDie   those dice, and the d20 on the last charge, have come in
 *   declareItemDice what the player may say with a d20: a lucky foot, focus, anchor, dream wisdom
 *   checkHelp, keepsFocus, trapShield, bandSpares, castWaiver, runeType   what an item does by being worn
 *   noteHit, itemTurnBoundary, itemRunEnds   the fight and the clock
 *
 * An item's state is on its own row, loot_items.data_json.arc: { left, dawn, used, owed, ... }.
 * What runs for a minute stands in the list of running spells (activeSpellService.startItem),
 * so one clock serves both.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { arcanaItem, powersOf } from '../data/arcanaItems.js';
import { lookupSpell, materialIsEnforced, spellMaterial } from '../data/spellCatalog.js';
import { proficiencyBonusForLevel } from './combatStatsService.js';
import { carriedBy, lootRow, meant, norm, packOf, removeFromPack, saveData, savePack } from './lootLedgerService.js';
import { no } from './lootRollService.js';
import { runItemCast } from './itemCastContext.js';

const active = () => import('./activeSpellService.js');
const spells = () => import('./enemySpellService.js');
const readCfg = async (id) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [id]))?.session_config, {}) || {};
const writeCfg = (id, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), id]);
const seqOf = async (sessionId) => (sessionId ? (await import('./enemyCombatService.js')).getCurrentEncounterSeq(sessionId).catch(() => null) : null);
const names = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const list = (s) => String(s || '').split(',').map((t) => t.trim()).filter(Boolean);
const TABLE = { player: 'characters', companion: 'companions' };
const same = (a, b) => a && b && a.kind === b.kind && Number(a.id) === Number(b.id);

// ── The clock ──────────────────────────────────────────────────────────────
export async function hourNow(characterId) {
  const { absoluteHour, clockFor } = await import('./healersKitService.js');
  return absoluteHour(await clockFor(characterId));
}
/** Dawn is six in the morning: the number of the last one. */
const dawnOf = (hour) => Math.floor((hour - 6) / 24);

// ── Who has what ───────────────────────────────────────────────────────────
async function attunedNames(kind, id) {
  const r = safeParse((await dbGet(`SELECT class_resources_json FROM ${TABLE[kind]} WHERE id = ?`, [id]))?.class_resources_json, {}) || {};
  return [...(r.attunement?.items || []), ...(r.artificer?.attunedExternal || [])].map(norm);
}
const ownerOf = async (kind, id) => (kind === 'player' ? id : (await dbGet('SELECT recruited_by_character_id AS c FROM companions WHERE id = ?', [id]))?.c);
/** The row of an item somebody has and may use: attuned when it asks for it, theirs when it does not. */
export async function holding(kind, id, name) {
  if (!TABLE[kind] || id == null) return null;
  const item = arcanaItem(name);
  if (item.attune && !(await attunedNames(kind, id)).includes(norm(name))) return null;
  const characterId = await ownerOf(kind, id);
  if (characterId == null) return null;
  const mine = (await carriedBy(characterId)).filter((i) => norm(i.name) === norm(name) && i.identified !== false);
  if (!mine.length) return null;
  let entry = mine[0];
  if (!item.attune) {
    const other = (i) => i.owner && norm(i.owner) !== 'player';
    if (kind === 'player') entry = mine.find((i) => !other(i));
    else {
      const c = await dbGet('SELECT n.name, c.equipment FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [id]);
      const worn = Object.values(safeParse(c?.equipment, {}) || {}).some((i) => norm(i?.name) === norm(name));
      entry = mine.find((i) => norm(i.owner) === norm(c?.name)) || (worn ? mine[0] : null);
    }
  }
  const row = await lootRow(entry?.loot_id);
  return row && { row, item, entry, arc: arcOf(row, item), characterId };
}
function arcOf(row, item) {
  row.data.arc = { used: {}, ...(item.charges ? { left: item.charges.max } : {}), ...(item.hp ? { hp: item.hp } : {}), ...(row.data.arc || {}) };
  return row.data.arc;
}

/** Why this one cannot attune to it (a class it asks for, or spellcasting), or null. */
export async function mayAttune({ kind, id, name }, itemName) {
  const want = arcanaItem(itemName)?.attune;
  if (!want || want === true) return null;
  const row = await dbGet(`SELECT * FROM ${TABLE[kind]} WHERE id = ?`, [id]);
  if (want === 'spellcaster') {
    const { partySpellProfile } = await spells();
    if (partySpellProfile(kind, row)) return null;
    const { characterTraining } = await import('./featEligibilityService.js');
    return kind === 'player' && (await characterTraining(row)).spellcasting ? null : `only a spellcaster can attune to the ${itemName}, and ${name} is none`;
  }
  const { levelFromClassLevels } = await import('./attunementService.js');
  const [levels, cls, level] = kind === 'player' ? [row.class_levels, row.class, row.level] : [row.companion_class_levels, row.companion_class, row.companion_level];
  return want.some((c) => levelFromClassLevels(levels, c, cls, level) != null) ? null : `only a ${want.join(', a ').replace(/, (a [^,]+)$/, ' or $1')} can attune to the ${itemName}`;
}
/** A Necklace of the Beastly Familiar has cast Find Familiar for them since dawn: it may be brought here. */
export async function familiarGiven(kind, id) {
  for (const stone of ['Azurite', 'Chrysoprase', 'Zircon', 'Topaz', 'Fire Opal']) if ((await holding(kind, id, `Necklace of the Beastly Familiar (${stone})`))?.arc.used['find familiar']) return true;
  return false;
}

// ── Dice: the player's asked for, a companion's rolled ─────────────────────
async function askOrRoll({ sessionId, characterId, player, row, item, what, dice, prompt, ...more }) {
  const data = { lootId: row.id, item: item.name, what, player, ...more };
  if (player && sessionId) {
    const { postReactionDie } = await import('./playerReactionDiceService.js');
    await postReactionDie(sessionId, { kind: 'item_die', characterId, label: item.name, dice, data, prompt });
    return null;
  }
  const [, n, s] = /^(\d+)d(\d+)$/.exec(dice).map(Number);
  return settleItemDie(sessionId, { characterId, label: item.name, dice, data }, roll(s, n, { reason: `${item.name}: ${what}` }).total);
}

/** The dice of an item have come in. { line, fact? } */
export async function settleItemDie(sessionId, ask, total) {
  const { data, characterId } = ask;
  const row = await lootRow(data.lootId);
  const item = arcanaItem(data.item);
  const math = `${data.item}: rolled ${total}`;
  if (!row || row.name !== data.item || row.state === 'used') return { line: `⚙ ${data.item} is no longer there.`, math };
  const arc = arcOf(row, item);
  if (data.what === 'dawn') {
    const before = arc.left;
    arc.left = Math.min(item.charges.max, arc.left + total + (data.flat || 0));
    delete arc.owed;
    await saveData(row);
    return { line: `⚙ ${data.item} takes the dawn in: ${arc.left - before} charge${arc.left - before === 1 ? '' : 's'} back, ${arc.left} of ${item.charges.max}.`, math };
  }
  if (data.what === 'last') {
    if (total !== 1) return { line: `⚙ ${data.item} holds, empty.`, math };
    await removeFromPack(characterId, data.item, 1, 'used');
    return { line: `⚙ ${data.item}: ${item.last.says}.`, math };
  }
  if (data.what === 'lost') {
    if (total !== 1) return { line: '⚙ Nothing answers the staff.', math };
    return { ...await minotaurs(sessionId, characterId, data.by), math };
  }
  if (data.what === 'canopy') {
    arc.until = await hourNow(characterId) + 1 + total; delete arc.owed;
    await saveData(row);
    return { line: `⚙ When the canopy falls, the stick will need ${total} hour${total === 1 ? '' : 's'} before it stands again.`, math };
  }
  if (data.what === 'dream') {
    arc.dream = total;
    await saveData(row);
    return { line: `⚙ The weave settles on ${total}. Once before your next long rest, say "dream wisdom" in place of a d20, and it counts as ${total}.`, math };
  }
  return { line: `⚙ ${data.item}: ${total}.`, math };
}

/** Staff of the Lost, a 1: they are here, within 30 feet, and attack at once. */
async function minotaurs(sessionId, characterId, by) {
  const n = roll(4, 1, { reason: 'Staff of the Lost: how many' }).total;
  const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
  const { bestiaryNumbers } = await import('./entityService.js');
  const b = bestiaryNumbers(await lookupBestiaryFull('Minotaur of Baphomet'));
  const sign = (x) => `${x >= 0 ? '+' : ''}${x}`;
  const one = (i) => `Minotaur of Baphomet${n > 1 ? ` ${i + 1}` : ''} (HP ${b.hp}, AC ${b.ac}, ATK ${sign(b.attackBonus)}, DMG ${b.damageDice}, DEX ${b.dexMod})`;
  if (sessionId) {
    const { processResponseMarkers } = await import('./markerPipeline.js');
    await processResponseMarkers(`[COMBAT_START: Enemies="${Array.from({ length: n }, (_, i) => one(i)).join(', ')}" NoRoll="the staff has called them, and they attack at once"]`, { characterId, sessionId, engineStart: true });
  }
  const line = `⚙ The staff has called somebody: ${n === 1 ? 'a Minotaur of Baphomet appears' : `${n} Minotaurs of Baphomet appear`} within 30 feet of ${by || 'its holder'}, and attack${n === 1 ? 's' : ''} at once.`;
  return { line, minotaurs: n };
}

// ── Dawn, and a long rest ──────────────────────────────────────────────────
/** Bring one item up to the present. Saves when something changed. */
export async function refresh({ sessionId, characterId, player = true }, row, item, now) {
  const arc = arcOf(row, item);
  const today = dawnOf(now);
  if (arc.dawn == null) { arc.dawn = today; await saveData(row); return arc; }
  const dawns = today - arc.dawn;
  if (dawns <= 0) return arc;
  arc.dawn = today;
  arc.used = {};
  const m = /^(\d+)d(\d+)(?:\+(\d+))?$/.exec(item.charges?.dawn || '');
  if (m && arc.left < item.charges.max && !arc.owed) {
    const [n, s, flat] = [Number(m[1]) * dawns, Number(m[2]), Number(m[3] || 0) * dawns];
    // The least the dice can show fills it: nothing hangs on them.
    if (arc.left + n + flat >= item.charges.max) arc.left = item.charges.max;
    else {
      if (player && sessionId) arc.owed = true;
      await saveData(row);
      await askOrRoll({ sessionId, characterId, player, row, item, what: 'dawn', dice: `${n}d${s}`, flat, prompt: `🎲 Dawn has come to your ${item.name}. Roll ${n}d${s} and send the total${flat ? `; I add ${flat} after` : ''}: that many charges come back.` });
      row.data = (await lootRow(row.id)).data;
      return row.data.arc;
    }
  }
  await saveData(row);
  return arc;
}
/** Everything carried, after a long rest: dawn if it came, and what may be chosen anew. */
export async function restItems(characterId, sessionId) {
  const now = await hourNow(characterId);
  for (const i of await carriedBy(characterId)) {
    const row = await lootRow(i.loot_id);
    const item = row && row.known ? arcanaItem(row.name) : null;
    if (!item) continue;
    const holder = await holderOf(characterId, i, item);
    const arc = await refresh({ sessionId, characterId, player: holder.kind === 'player' }, row, item, now);
    if (!powersOf(item).some((p) => p.long) && item.name !== "Arcanist's Bestiary") continue;
    arc.rested = true;
    delete arc.energy; delete arc.dream;
    await saveData(row);
  }
}
/** Whose hands it is in: whoever is attuned to it, else its owner in the pack, else the player. */
async function holderOf(characterId, entry, item) {
  const { companionsOf } = await import('./lootLedgerService.js');
  const mates = await companionsOf(characterId);
  if (item.attune) for (const c of mates) if ((await attunedNames('companion', c.id)).includes(norm(item.name))) return { kind: 'companion', id: c.id, name: c.name };
  const c = mates.find((x) => norm(x.name) === norm(entry.owner) || norm(x.name) === norm(entry.wornBy));
  return c ? { kind: 'companion', id: c.id, name: c.name } : { kind: 'player', id: characterId, name: null };
}

// ── Using a power ──────────────────────────────────────────────────────────
/** Charges gone, the day's use marked, and what an empty item does. Adds what must be said to n.also. */
async function spend(n, cost = n.cost) {
  const { arc, item, power, row, context, who } = n;
  const player = who.player;
  const base = { sessionId: context.sessionId, characterId: context.characterId, player, row, item };
  if (power.once) arc.used[power.use] = true;
  if (power.long) delete arc.rested;
  if (cost) arc.left -= cost;
  await saveData(row);
  if (!cost) { if (power.usesUp) await removeFromPack(context.characterId, n.entry.name, 1); return; }
  const say = (r) => { if (r?.line) n.more.push(r.line.replace(/^⚙ /, '')); };
  if (item.cursed) say(await askOrRoll({ ...base, what: 'lost', by: who.name, dice: '1d20', prompt: `🎲 The ${item.name} stirs as the charge goes. Roll 1d20 and send it.` }));
  if (arc.left > 0) return;
  if (item.last) say(await askOrRoll({ ...base, what: 'last', dice: '1d20', prompt: `🎲 That was the last charge of the ${item.name}. Roll 1d20 and send it: on a 1, it is gone for good.` }));
  if (item.endsEmpty === 'gone') { await removeFromPack(context.characterId, n.entry.name, 1, 'used'); n.more.push(`The last key is gone, and the ${item.name} with it`); }
  if (item.endsEmpty === 'plain') await goPlain(n);
}
/** The Staff of the Lost, spent: an ordinary Quarterstaff, and nobody is cursed by one of those. */
async function goPlain(n) {
  const { context, item, entry } = n;
  await removeFromPack(context.characterId, entry.name, 1, 'used');
  const pack = await packOf(context.characterId);
  pack.push({ name: item.base, quantity: 1, ...(entry.owner ? { owner: entry.owner } : {}) });
  await savePack(context.characterId, pack);
  const { loadAttunementState, saveAttunementState, unattuneItem } = await import('./attunementService.js');
  const { companionsOf } = await import('./lootLedgerService.js');
  for (const [kind, id] of [['player', context.characterId], ...(await companionsOf(context.characterId)).map((c) => ['companion', c.id])]) {
    const r = unattuneItem(await loadAttunementState(kind, id), item.name);
    if (r.success) await saveAttunementState(kind, id, r.state);
  }
  n.more.push(`The last charge is gone: the ${item.name} is an ordinary ${item.base} now, and its curse is over`);
}
/** The action it takes. Null when it is paid; else why not. */
async function act(n, cost = n.power.act, dry = false) {
  const { context, seq, caster, item } = n;
  if (cost !== 'reaction') return (await active()).pay(context.sessionId, seq, caster, cost, item.name, dry);
  const ess = await spells();
  const name = await ess.reactionNameFor(context.sessionId, seq, caster.key, caster.name);
  const r = await ess.checkReaction(context.sessionId, seq, name);
  if (!r.allowed) return r.reason;
  if (!dry) await ess.spendReaction(context.sessionId, seq, name);
  return null;
}
/** Everything checked: pay for it, action and charges both. */
async function pay(n) {
  const why = await act(n);
  if (why) return why;
  await spend(n);
  return null;
}
const runKey = (item, use) => `item:${norm(item.name)}:${use}`;
export async function itemRunning(sessionId, name, use, by = null) {
  if (!sessionId) return null;
  return (await (await active()).runningSpells(sessionId)).find((a) => a.spell === runKey({ name }, use) && (!by || same(a.caster, by))) || null;
}
const startRun = async (n, use, minutes, more = {}) => (await active()).startItem(n.context.sessionId, n.seq, { key: runKey(n.item, use), name: n.item.name, caster: n.caster, dc: more.dc, minutes, targets: more.targets, data: { lootId: n.row?.id ?? null, ...(more.data || {}) } });
const endRun = async (n, a) => (await active()).endSpell(n.context.sessionId, a);

/** Everybody named, or why not. */
async function people(n, { feet = null, atMost = null } = {}) {
  const said = [...new Set([...list(n.parsed.Target), ...list(n.parsed.Targets)])];
  if (!said.length) return { why: 'Target= or Targets= names who it falls on' };
  if (atMost && said.length > atMost) return { why: `it reaches ${atMost === 1 ? 'one creature' : `${atMost} creatures`}, not ${said.length}` };
  const { whoIs, feetBetween } = await active();
  const out = [];
  for (const s of said) {
    const w = await whoIs(n.context, n.seq, s);
    if (!w) return { why: `nobody called ${s} is here` };
    const d = feet == null || same(w, n.caster) ? null : await feetBetween(n.context.sessionId, n.seq, n.caster, w);
    if (d != null && d > feet) return { why: `${w.name} is ${d} feet away, and it reaches ${feet}` };
    out.push(w);
  }
  return { list: out };
}
/** A save, dice, a condition on whoever is named: the running-spell machinery with the item's name on it. */
async function strike(n, who, opts) {
  const { harm } = await active();
  return harm(n.context, n.seq, { id: null, name: n.item.name, dc: opts.dc, caster: n.caster }, who, opts);
}
const said = (n, line, fact = null) => ({ line, fact: fact || line });

/** The last hit of somebody this turn, when the power answers one. { hit } or { why }. */
async function lastHit(n) {
  const cfg = await readCfg(n.context.sessionId);
  const { power, caster, item, arc } = n;
  if (power.onHit === 'any') {
    const p = await people(n, { atMost: 1 });
    if (p.why) return p;
    const who = p.list[0];
    const rec = cfg.lastDamage?.[`${who.kind}:${who.id}`];
    const mine = rec && (rec.attackerKind == null ? n.who.player : rec.attackerKind === caster.kind && Number(rec.attackerId) === Number(caster.id));
    if (!mine) return { why: `${caster.name} has not just hurt ${who.name}` };
    if (arc.answered === rec.at || rec.source === item.name) return { why: 'that wound has been answered already' };
    arc.answered = rec.at;
    return { who };
  }
  const h = cfg.arcHit;
  const { currentSlotKey } = await import('./turnLedgerService.js');
  if (!h || !same(h.by, caster) || h.used?.includes(n.power.use) || (h.slot && h.slot !== await currentSlotKey(n.context.sessionId, n.seq))) return { why: `${caster.name} has not just hit anybody` };
  if (power.onHit === 'ranged' && !(h.ranged && h.damage > 0)) return { why: 'the last hit was not a piece of ammunition that hurt somebody' };
  if (power.onHit === 'spell' && !(h.spell && !h.ranged)) return { why: 'the last hit was not a melee spell attack' };
  if (power.onHit === 'weapon' && (h.spell || !norm(h.weapon).includes(norm(item.name)))) return { why: `the last hit was not with the ${item.name}` };
  const { whoIs } = await active();
  const who = await whoIs(n.context, n.seq, h.target.name);
  if (!who) return { why: `${h.target.name} is no longer standing` };
  h.used = [...(h.used || []), n.power.use];
  cfg.arcHit = h;
  n.keepHit = () => writeCfg(n.context.sessionId, cfg);
  return { who, hit: h };
}

/** The Prismatic Rune's change, on dice that are still to be rolled. The words when it is done, else null. */
async function changeWaitingDamage(sessionId, type) {
  const cfg = await readCfg(sessionId);
  const e = cfg.pendingSpellEffect;
  const d = cfg.pendingDamage?.pending?.spellAttack ? cfg.pendingDamage.pending : cfg.pendingAttack?.spellAttack ? cfg.pendingAttack : null;
  if (e?.kind === 'damage') { e.damageType = type; await writeCfg(sessionId, cfg); return e.spell; }
  if (d) { d.damageType = type; await writeCfg(sessionId, cfg); return d.weapon; }
  return null;
}
/** A companion's rune, or a player's named before the cast: the type this spell's damage is now. */
export async function runeType(sessionId, kind, id, type) {
  if (!sessionId) return type;
  const cfg = await readCfg(sessionId);
  if (!cfg.arcRune || !same(cfg.arcRune, { kind, id })) return type;
  return cfg.arcRune.type;
}
export async function runeSpent(sessionId, kind, id) {
  const cfg = await readCfg(sessionId);
  if (!cfg.arcRune || !same(cfg.arcRune, { kind, id })) return;
  delete cfg.arcRune; await writeCfg(sessionId, cfg);
}

const ENERGY = ['acid', 'cold', 'fire', 'lightning', 'thunder'];
const pickOf = (options, words) => options.find((o) => norm(words).includes(norm(o))) || null;
const minuteCond = { rounds: 10 };
/** Until the start of the target's next turn: the row is cleared there (itemTurnBoundary). */
const UNTIL_ITS_TURN = ['wand of teeth', 'goading ammunition', 'dissuader'];
const WRECK = { 15: { dc: 18, dice: '6d6', flat: 5 }, 30: { dc: 17, dice: '4d6', flat: 4 }, 50: { dc: 15, dice: '2d6', flat: 2 }, 100: { dc: 14, dice: '1d6', flat: 1 } };
const BREATH = { black: 'acid', blue: 'lightning', green: 'poison', red: 'fire', white: 'cold' };

/** What each power does once it may: each returns { line, fact } or a refusal (no). They pay when nothing is left to refuse. */
const DO = {
  "conjurer's canopy": {
    canopy: async (n) => {
      if (n.arc.owed || (n.arc.until && n.arc.until > n.now)) return no(`${n.item.name} cannot be used again yet`);
      const why = await pay(n); if (why) return no(why);
      await startRun(n, 'canopy', 60);
      n.arc.owed = n.who.player; await saveData(n.row);
      const r = await askOrRoll({ ...n.base, what: 'canopy', dice: '1d12', prompt: `🎲 Roll 1d12 for the ${n.item.name}: that many hours it will rest once the canopy falls.` });
      return said(n, `A clear canopy fills a 20-foot cube around the stick for an hour${r ? `. ${r.line.replace(/^⚙ /, '')}` : ''}`);
    },
  },
  'dictation quill': { dictate: async (n) => {
    const pack = await packOf(n.context.characterId);
    if (!pack.some((i) => /\b(?:paper|parchment)\b/i.test(i.name)) || !pack.some((i) => /\bink\b/i.test(i.name))) return no('it needs a sheet of Paper or Parchment and a bottle of Ink beside it, and the pack has not both');
    const why = await pay(n); if (why) return no(why);
    await startRun(n, 'dictate', 60);
    return said(n, 'The quill stands up and writes down what is said, for an hour or until it is told to stop');
  } },
  "elocutionist's lexicon": { word: (n) => simple(n, 'The book opens at the page of the word they had in mind') },
  'sweeping broom': { sweep: (n) => simple(n, 'The broom sets to on a 20-foot square, or stops if it was already sweeping') },
  'ensorcelled missive': { seal: async (n) => {
    const word = String(n.parsed.Choice || '').trim();
    if (!word) return no('Choice= is the word or phrase that will open it');
    const why = await pay(n); if (why) return no(why);
    n.arc.word = word; await saveData(n.row);
    return said(n, 'The missive is sealed', `The missive is sealed with the words "${word}". Opened without them, what is written looks like a script nobody knows`);
  } },
  'evergreen fertilizer': { sprinkle: (n) => simple(n, `${n.parsed.Target || 'The plant'} will stay healthy for 365 days. The powder is used up`) },
  'homeward compass': {
    orient: async (n) => {
      const here = (await dbGet('SELECT current_location AS at FROM characters WHERE id = ?', [n.context.characterId]))?.at || n.parsed.Choice;
      if (!here) return no('nobody has said where they are');
      const why = await pay(n); if (why) return no(why);
      n.arc.place = here; await saveData(n.row);
      return said(n, `The needle settles: from now on it points to ${here}`);
    },
    forget: async (n) => {
      if (!n.arc.place) return no('it holds no place');
      const why = await pay(n); if (why) return no(why);
      const was = n.arc.place; delete n.arc.place; await saveData(n.row);
      return said(n, `The compass lets ${was} go, and the needle spins`);
    },
  },
  'spell component ring': { store: async (n) => {
    const spell = String(n.parsed.Spell || n.parsed.Choice || '').trim();
    const info = lookupSpell(spell);
    if (!info?.components?.includes('M')) return no(`${spell || 'Spell='} has no Material component to store`);
    if (materialIsEnforced(spellMaterial(spell))) return no(`the component of ${spell} has a cost or is used up, and the ring cannot hold it`);
    const why = await pay(n); if (why) return no(why);
    n.arc.spell = spell; await saveData(n.row);
    return said(n, `The ring holds the component of ${spell}`);
  } },
  "boon companions' bands": {
    share: async (n) => {
      const p = await people(n, { atMost: 1 }); if (p.why) return no(p.why);
      if (!TABLE[p.list[0].kind] || same(p.list[0], n.caster)) return no('the other band goes to somebody else in the party');
      n.arc.pair = [n.caster, p.list[0]].map(({ kind, id, name }) => ({ kind, id, name })); await saveData(n.row);
      return said(n, `${n.caster.name} and ${p.list[0].name} each wear one of the bands`);
    },
    spare: async (n) => { await spend(n); return said(n, 'The bands have done what they do for today'); },
  },
  'dispelling ammunition': { strike: async (n) => {
    const h = await lastHit(n); if (h.why) return no(h.why);
    const rows = await dbAll('SELECT * FROM spell_effects WHERE session_id = ? AND encounter_seq = ? AND target_kind = ? AND target_id = ? ORDER BY id', [n.context.sessionId, n.seq, h.who.kind, h.who.id]);
    const row = rows.find((r) => (lookupSpell(r.spell)?.level ?? 99) <= 3 && lookupSpell(r.spell)?.level > 0);
    await n.keepHit(); await spend(n);
    if (row) await (await spells()).clearSpellRow(row);
    const spell = row && lookupSpell(row.spell) ? row.spell.replace(/\b\w/g, (c) => c.toUpperCase()) : null;
    return said(n, row ? `${spell} on ${h.who.name} is gone` : `${h.who.name} had no spell of level 3 or lower on record`, row ? `${spell} on ${h.who.name} has ended` : `the engine has no spell of level 3 or lower on record for ${h.who.name}: if you have told of one, it ends now. The shot is spent`);
  } },
  'goading ammunition': { strike: async (n) => {
    const h = await lastHit(n); if (h.why) return no(h.why);
    await n.keepHit(); await spend(n);
    const save = await (await active()).saveOf(n.context, n.seq, { id: null, name: n.item.name, dc: 13, caster: n.caster }, h.who, 'cha');
    if (!save.success && !save.pending) await (await spells()).createSpellEffect(n.context.sessionId, n.seq, h.who, n.item.name, n.caster, { rounds: 2 });
    return said(n, save.pending ? `${h.who.name} must save` : save.success ? `${h.who.name} keeps their temper` : `${h.who.name} sputters with rage and can take no Reactions until the start of their next turn`);
  } },
  "martialist's quarterstaff": {
    throw: async (n) => { await spend(n); await startRun(n, 'throw', 0.2); return said(n, 'Until the end of their next turn the staff can be thrown, 20 feet or 60 at long range, and flies back to the hand'); },
    trip: async (n) => {
      if (!n.seq) return no('there is nobody to trip outside a fight');
      const cfg = await readCfg(n.context.sessionId);
      const key = `${n.caster.kind}:${n.caster.id}`;
      if (cfg.arcTrip?.[key]) return no('the next attack with the staff is a trip already');
      await spend(n);
      const fresh = await readCfg(n.context.sessionId);
      fresh.arcTrip = { ...(fresh.arcTrip || {}), [key]: 'next' };
      await writeCfg(n.context.sessionId, fresh);
      return said(n, `The staff goes low: ${n.caster.name}'s next melee attack with it has Advantage, and a hit may put the target on the ground`);
    },
  },
  'orb of sorcery': { reservoir: async (n) => {
    const { getClassResources } = await import('./classFeatureService.js');
    const got = await getClassResources(n.caster.kind, n.caster.id);
    const used = Number(got?.resources?.used?.sorcery) || 0;
    if (!used) return no(`${n.caster.name} has spent no Sorcery Points`);
    const why = await pay(n); if (why) return no(why);
    const back = Math.min(2, used);
    got.resources.used.sorcery = used - back;
    await dbRun(`UPDATE ${TABLE[n.caster.kind]} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(got.resources), n.caster.id]);
    return said(n, `${n.caster.name} regains ${back} Sorcery Point${back === 1 ? '' : 's'}`);
  } },
  "potion of dragon's breath": {
    drink: async (n) => {
      const type = BREATH[pickOf(Object.keys(BREATH), `${n.parsed.Choice || ''} ${n.arc.color || ''}`)] || pickOf(Object.values(BREATH), n.parsed.Choice || '') || n.arc.type
        || Object.values(BREATH)[roll(5, 1, { reason: 'whose scale is in it' }).total - 1];
      const why = await pay(n); if (why) return no(why);
      await startRun(n, 'drink', 1, { dc: 13, data: { type } });
      return said(n, `The liquid burns going down: for a minute ${n.caster.name} can breathe ${type}`);
    },
    breathe: async (n) => {
      const p = await people(n, { feet: 15 }); if (p.why) return no(p.why);
      const why = await act(n); if (why) return no(why);
      const r = await strike(n, p.list, { dc: 13, dice: '3d6', type: n.run.data.type, ability: 'dex', onSave: 'half' });
      return struck(n, r);
    },
  },
  'potion of tirelessness': { drink: async (n) => {
    const why = await pay(n); if (why) return no(why);
    await startRun(n, 'drink', 1440);
    return said(n, `For 24 hours ${n.caster.name} needs no sleep, magic cannot put them to sleep, and four quiet hours are a long rest`);
  } },
  "spell-slinger's puppet": {
    hover: async (n) => {
      const why = await act(n); if (why) return no(why);
      if (await itemRunning(n.context.sessionId, n.item.name, 'hover', n.caster)) return said(n, 'The puppet floats up to 30 feet to another spot');
      await startRun(n, 'hover', 1);
      return said(n, 'The puppet floats out and hovers there for a minute: its holder can speak from its mouth');
    },
    recall: async (n) => {
      const a = await itemRunning(n.context.sessionId, n.item.name, 'hover', n.caster);
      if (!a) return no('the puppet is not out');
      const why = await act(n); if (why) return no(why);
      await endRun(n, a);
      return said(n, 'The puppet comes back to the hand');
    },
  },
  "thief's thimble": { trap: async (n) => {
    const dmg = Math.trunc(Number(n.parsed.Charges)) || 0;
    if (!(dmg > 0)) return no('Charges= is the damage of the trap');
    const r = await absorb({ ...n, characterId: n.context.characterId }, dmg);
    if (r.left > 0) { const { hurt } = await import('./lootRollService.js'); await hurt(n.who, r.left, 'a trap'); }
    return said(n, `${r.line}${r.left ? `, and ${n.caster.name} takes the ${r.left} left over` : ''}`);
  } },
  "arcanist's bestiary": {
    study: async (n) => {
      const skill = pickOf(['Arcana', 'History', 'Nature', 'Religion'], n.parsed.Choice || '');
      if (!skill) return no('Choice= is Arcana, History, Nature or Religion');
      if (n.arc.skill && !n.arc.rested) return no('the choice can be changed after a Long Rest');
      n.arc.skill = skill; delete n.arc.rested; await saveData(n.row);
      return said(n, `While attuned to the book ${n.caster.name} is proficient in ${skill}`);
    },
    primer: async (n) => {
      const p = await people(n, { atMost: 1 }); if (p.why) return no(p.why);
      const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
      const row = p.list[0].row;
      const b = safeParse(row?.stats_json, null) || await lookupBestiaryFull(p.list[0].name);
      const type = String(b?.type?.type || b?.type || '');
      if (!/aberration|construct|elemental|fey|monstrosity/i.test(type)) return no(`the book tells only of Aberrations, Constructs, Elementals, Fey and Monstrosities${type ? `, and this is ${type}` : ''}`);
      const has = [['Immune to', b.immunities], ['resists', b.resistances], ['Vulnerable to', b.vulnerabilities]].filter(([, l]) => l?.length).map(([w, l]) => `${w} ${l.join(', ')}`);
      return said(n, `The page on ${p.list[0].name}: ${has.join('; ') || 'no immunities, resistances or vulnerabilities'}`);
    },
  },
  'bellows of strangulation': {
    'first word': (n) => breathless(n, { feet: 60, atMost: 1 }),
    'second word': (n) => breathless(n, { feet: 30 }),
  },
  'blood amulet': { bleed: async (n) => {
    const h = await lastHit(n); if (h.why) return no(h.why);
    if (h.who.kind === 'player') return no('it does not answer a wound of their own');
    await spend(n);
    const save = await (await active()).saveOf(n.context, n.seq, { id: null, name: n.item.name, dc: 15, caster: n.caster }, h.who, 'con');
    let tired = '';
    if (!save.success && h.who.kind !== 'ally') {
      const { addCondition, exhaustionLevel, getConditions } = await import('./conditionService.js');
      const level = Math.min(6, exhaustionLevel(await getConditions(h.who.kind, h.who.id)) + 1);
      const got = await addCondition(h.who.kind, h.who.id, `exhaustion_${level}`);
      tired = got.success === false ? `, and cannot be tired` : `, and is Exhausted (level ${level})`;
    }
    const r = await strike(n, [h.who], { dc: 15, dice: '2d10', type: 'necrotic' });
    return struck(n, r, `${h.who.name} ${save.success ? 'makes' : 'fails'} the save${tired}`);
  } },
  dissuader: {
    aura: async (n) => {
      const p = n.parsed.Target || n.parsed.Targets ? await people(n, { feet: 30 }) : { list: [] }; if (p.why) return no(p.why);
      const why = await pay(n); if (why) return no(why);
      await startRun(n, 'aura', 1, { dc: 15 });
      const r = p.list.length ? await strike(n, p.list, { dc: 15, ability: 'wis', condition: 'frightened', rounds: 2 }) : null;
      return said(n, `Unrest spreads 30 feet around ${n.caster.name} for a minute${r?.line ? `. ${r.line}` : ''}`);
    },
    unrest: async (n) => {
      const p = await people(n, { feet: 30 }); if (p.why) return no(p.why);
      const r = await strike(n, p.list, { dc: 15, ability: 'wis', condition: 'frightened', rounds: 2 });
      return said(n, r.line);
    },
    repel: async (n) => {
      const p = await people(n, { feet: 50 }); if (p.why) return no(p.why);
      const why = await pay(n); if (why) return no(why);
      const r = await strike(n, p.list, { dc: 15, ability: 'str' });
      return said(n, r.line, `${r.line}. Whoever failed is pushed up to 50 feet straight away: say where they land, with ZONE when the ground is on record`);
    },
  },
  'dream weaver': { 'dream wisdom': async (n) => {
    if (n.arc.dream) return no('the weave has given its number already');
    await spend(n);
    const r = await askOrRoll({ ...n.base, what: 'dream', dice: '1d20', prompt: '🎲 The weave shows a dream you half remember. Roll 1d20 and send it: you may use that number once before your next long rest.' });
    return said(n, r ? r.line.replace(/^⚙ /, '') : 'The player is rolling a d20 to keep');
  } },
  "mage's manacle": {
    bind: async (n) => {
      const p = await people(n, { feet: 5, atMost: 1 }); if (p.why) return no(p.why);
      const w = p.list[0];
      if (!['enemy', 'companion', 'player'].includes(w.kind)) return no(`${w.name} cannot be bound`);
      const { getConditions, hasIncapacitatingCondition } = await import('./conditionService.js');
      if (!(await getConditions(w.kind, w.id)).includes('grappled') && !(await hasIncapacitatingCondition(w.kind, w.id))) return no(`${w.name} is neither Grappled nor Incapacitated`);
      if (/huge|gargantuan/i.test(String(safeParse(w.row?.stats_json, null)?.size || ''))) return no(`${w.name} is too big for it`);
      const why = await act(n); if (why) return no(why);
      const save = await (await active()).saveOf(n.context, n.seq, { id: null, name: n.item.name, dc: 15, caster: n.caster }, w, 'dex', { condition: 'restrained' });
      if (save.pending) return said(n, `${w.name} must save`);
      if (save.success) return said(n, `${w.name} slips the chain`);
      // It is spent only once it has bound somebody.
      await spend(n);
      const got = await (await spells()).applySpellCondition(n.context.sessionId, n.seq, w, n.item.name, n.caster, { condition: 'restrained', saveAbility: 'dex', saveDc: 15, rounds: 4800 });
      await startRun(n, 'bind', 480, { targets: [w], data: { row: got?.effectId ?? null } });
      return said(n, `A spectral chain binds ${w.name} to ${n.caster.name}: Restrained, and moving with them, for 8 hours or until released`);
    },
    release: async (n) => {
      const a = await itemRunning(n.context.sessionId, n.item.name, 'bind');
      if (!a) return no('it holds nobody');
      await endRun(n, a);
      return said(n, `The chain lets ${names(a.targets.map((t) => t.name)) || 'them'} go`);
    },
  },
  "namer's needle": {
    identify: async (n) => {
      const h = await lastHit(n); if (h.why) return no(h.why);
      const key = `${h.who.kind}:${h.who.id}`;
      if ((n.arc.immune?.[key] || 0) > n.now) return no(`${h.who.name} has held out against it, and is immune for a day`);
      await n.keepHit();
      const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
      const b = safeParse(h.who.row?.stats_json, null) || (h.who.kind === 'enemy' ? await lookupBestiaryFull(h.who.name) : null);
      const mute = b && (/^(?:—|-|none|)$/i.test(String(b.languages ?? '').trim()) || /can(?:'|no)t speak/i.test(String(b.languages)));
      if (mute) return said(n, `${h.who.name} has no speech to give a name with`);
      const save = await (await active()).saveOf(n.context, n.seq, { id: null, name: n.item.name, dc: 15, caster: n.caster }, h.who, 'wis');
      if (save.pending) return said(n, `${h.who.name} must save`);
      if (save.success) { n.arc.immune = { ...(n.arc.immune || {}), [key]: n.now + 24 }; await saveData(n.row); return said(n, `${h.who.name} keeps silent, and the needle cannot ask again for a day`); }
      return said(n, `${h.who.name} says clearly who they are`, `${h.who.name} must give their name, clearly and truly: say it, and keep to it from now on`);
    },
    named: async (n) => {
      if (!String(n.parsed.Choice || '').trim()) return no("Choice= is the target's name, as the player said it");
      const h = await lastHit(n); if (h.why) return no(h.why);
      if (h.hit.critical === 'hit') return no('that was a Critical Hit already');
      await n.keepHit(); await spend(n);
      const r = await strike(n, [h.who], { dc: 0, dice: [h.hit.dice || '1d4', h.hit.sneak].filter(Boolean).join('+'), type: h.hit.type || 'piercing' });
      return struck(n, r, `The name goes home: the hit on ${h.who.name} is a Critical Hit, and its dice are rolled again`);
    },
  },
  'prismatic rune': {
    imbue: async (n) => {
      const type = pickOf(ENERGY, n.parsed.Choice || '');
      if (!type) return no('Choice= is Acid, Cold, Fire, Lightning or Thunder');
      await spend(n); n.arc.energy = type; await saveData(n.row);
      return said(n, `The rune holds ${type} until the next long rest`);
    },
    change: async (n) => {
      if (!n.arc.energy) return no('it holds no energy: that is chosen after a Long Rest (Use="imbue")');
      const { sessionId } = n.context;
      const spell = n.who.player ? await changeWaitingDamage(sessionId, n.arc.energy) : null;
      if (!spell) { const cfg = await readCfg(sessionId); cfg.arcRune = { kind: n.caster.kind, id: n.caster.id, type: n.arc.energy }; await writeCfg(sessionId, cfg); }
      await spend(n);
      return said(n, `The rune flares: ${spell ? `${spell} deals` : `the next damaging spell of ${n.caster.name} deals`} ${n.arc.energy} damage`);
    },
  },
  "secret keeper's circlet": {
    trigger: async (n) => {
      const what = String(n.parsed.Choice || '').trim();
      if (!what) return no('Choice= is the trigger, such as "after I leave the temple"');
      const why = await pay(n); if (why) return no(why);
      await startRun(n, 'trigger', 1440, { data: { what } });
      return said(n, `If "${what}" comes to pass within a day, everything from this moment until then is gone from ${n.caster.name}'s mind`);
    },
    forget: async (n) => { const what = n.run.data.what; await endRun(n, n.run); return said(n, `It has come to pass ("${what}"), and ${n.caster.name} remembers nothing from the moment that was chosen until now. Only a Wish could bring it back`); },
  },
  'wand of teeth': { teeth: async (n) => {
    const p = await people(n, { feet: 30 }); if (p.why) return no(p.why);
    const why = await pay(n); if (why) return no(why);
    const r = await strike(n, p.list, { dc: 15, dice: `${n.cost}d8`, type: 'piercing', ability: 'dex', onSave: 'half', condition: 'poisoned', rounds: 2 });
    return struck(n, r);
  } },
  'tramontane armor': {
    tendrils: async (n) => { const why = await pay(n); if (why) return no(why); await startRun(n, 'tendrils', 1, { dc: 15 }); return said(n, 'The ribbons at the sleeves and hems wake, and reach'); },
    grasp: async (n) => {
      const p = await people(n, { feet: 20 }); if (p.why) return no(p.why);
      const why = await act(n); if (why) return no(why);
      const r = await strike(n, p.list, { dc: 15, ability: 'str', condition: 'grappled', rounds: 10 });
      return said(n, r.line, `${r.line}. Whoever failed is pulled up to 20 feet straight toward ${n.caster.name} and Grappled; to get free they beat DC 15 ([ESCAPE: ... Dc="15"])`);
    },
    still: async (n) => { const why = await act(n); if (why) return no(why); await endRun(n, n.run); return said(n, 'The tendrils fall still'); },
  },
  'workshop wrecker': {
    wreck: async (n) => {
      const size = Number(pickOf(['15', '30', '50', '100'].reverse(), n.parsed.Choice || ''));
      if (!size) return no('Choice= is the size of the shut space in feet: 15, 30, 50 or 100. In anything larger it does nothing worth rolling, and in the open it flies off');
      const p = await people(n); if (p.why) return no(p.why);
      const why = await pay(n); if (why) return no(why);
      await startRun(n, 'wreck', 1, { dc: WRECK[size].dc, data: { size } });
      return struck(n, await strike(n, p.list, { ...WRECK[size], type: 'bludgeoning', ability: 'dex', onSave: 'none' }));
    },
    bounce: async (n) => {
      const p = await people(n); if (p.why) return no(p.why);
      return struck(n, await strike(n, p.list, { ...WRECK[n.run.data.size], type: 'bludgeoning', ability: 'dex', onSave: 'none' }));
    },
    stop: async (n) => { await endRun(n, n.run); return said(n, 'The ball drops and lies still'); },
  },
  'diamond staff': {
    'dazzling light': async (n) => {
      const on = await itemRunning(n.context.sessionId, n.item.name, 'dazzling light', n.caster);
      if (on) { await endRun(n, on); return said(n, 'The globe goes dark'); }
      if (n.arc.left < n.power.cost) return no('it has no charge left');
      await spend(n); await startRun(n, 'dazzling light', 1);
      await (await import('./lightService.js')).setCarriedLight(n.context.characterId, 'diamond_staff', true);
      return said(n, 'The globe blazes: Bright Light for 40 feet and Dim Light for 40 more, for a minute');
    },
    'stunning hit': async (n) => {
      const h = await lastHit(n); if (h.why) return no(h.why);
      if (h.hit.ranged) return no('it answers a melee hit');
      await n.keepHit(); await spend(n);
      const ess = await spells();
      const save = await (await active()).saveOf(n.context, n.seq, { id: null, name: n.item.name, dc: 17, caster: n.caster }, h.who, 'con', { condition: 'stunned' });
      if (save.pending) return said(n, `${h.who.name} must save`);
      if (save.success) return said(n, `${h.who.name} shakes it off`);
      const got = await ess.applySpellCondition(n.context.sessionId, n.seq, h.who, n.item.name, n.caster, { condition: 'stunned', saveAbility: 'con', saveDc: 17, rounds: 10 });
      if (got?.addCondition?.success === false) return said(n, got.addCondition.reason);
      const cfg = await readCfg(n.context.sessionId);
      cfg.arcEnds = [...(cfg.arcEnds || []), { row: got.effectId, by: { kind: n.caster.kind, id: n.caster.id } }];
      await writeCfg(n.context.sessionId, cfg);
      return said(n, `${h.who.name} is Stunned until the end of ${n.caster.name}'s next turn`);
    },
  },
  "queen ehlissa's marvelous nightingale": {
    // The DM's own choice, written down: what it settled once stays before it.
    properties: async (n) => {
      const four = String(n.parsed.Choice || '').replace(/\s+/g, ' ').trim();
      if (!four) return no('Choice= is the four properties, in words');
      if (n.arc.properties) return no(`they are settled: ${n.arc.properties}`);
      n.arc.properties = four.slice(0, 600); await saveData(n.row);
      return { line: null, fact: `Settled, and kept from now on: ${n.arc.properties}` };
    },
    sing: async (n) => {
      if ((n.arc.quiet || 0) > n.now) return no('it is a machine again, and cannot come to life for an hour');
      if (await itemRunning(n.context.sessionId, n.item.name, 'sing')) return no('it is singing already');
      const why = await pay(n); if (why) return no(why);
      await startRun(n, 'sing', 10, { dc: 18 });
      return said(n, 'The bird shakes out its golden feathers and sings; it will for ten minutes, and it is heard 300 feet away');
    },
    rest: async (n) => { const why = await act(n); if (why) return no(why); await endRun(n, n.run); return said(n, 'The bird is a machine again, and will be for an hour at least'); },
    truth: async (n) => {
      const p = await people(n, { feet: 15 }); if (p.why) return no(p.why);
      const { saveOf } = await active();
      const got = [];
      for (const w of p.list) { const s = await saveOf(n.context, n.seq, { id: null, name: n.item.name, dc: 18, caster: n.caster }, w, 'cha'); got.push(`${w.name} ${s.pending ? 'must save' : s.success ? 'may still lie' : 'cannot speak a deliberate lie while in it'}`); }
      return said(n, `${names(got)}. ${n.caster.name} knows which`);
    },
  },
  'universal pantograph': {
    duplicate: async (n) => {
      if (shut(n)) return no(shut(n));
      const pack = await packOf(n.context.characterId);
      const it = meant(pack.filter((i) => i.name !== n.entry.name), n.parsed.Choice || n.parsed.Target);
      if (!it) return no('Choice= is a thing in the pack');
      const { truthOf } = await import('./lootLedgerService.js');
      if (it.identified === false || (await truthOf(it)).magic) return no(`the box copies nothing magical, and ${it.identified === false ? 'nobody knows yet what that is' : `the ${it.name} is`}`);
      it.quantity = (Number(it.quantity) || 1) + 1;
      await savePack(n.context.characterId, pack);
      n.arc.copies = [...(n.arc.copies || []), it.name].slice(-20); await saveData(n.row);
      return said(n, `A perfect duplicate stands beside the box: ${it.name}, ${it.quantity} of them now`);
    },
    grow: async (n) => {
      if (shut(n)) return no(shut(n));
      const why = await pay(n); if (why) return no(why);
      n.arc.big = !n.arc.big; await saveData(n.row);
      return said(n, n.arc.big ? 'The box grows until somebody of Medium size could crouch in it' : 'The box shrinks to its own size, and sets out unhurt whatever no longer fits');
    },
  },
};
const shut = (n) => (n.arc.lid > n.now ? `the lid cannot be opened for ${Math.ceil((n.arc.lid - n.now) / 24)} days yet: a duplicate is growing inside` : null);
async function simple(n, line) { const why = await pay(n); return why ? no(why) : said(n, line); }
async function breathless(n, reach) {
  const p = await people(n, reach); if (p.why) return no(p.why);
  const why = await pay(n); if (why) return no(why);
  const r = await strike(n, p.list, { dc: 15, ability: 'con', condition: 'incapacitated', ...minuteCond });
  return said(n, r.line, `${r.line}. Whoever failed has no breath and is Incapacitated for a minute, with a save at the end of each of their turns`);
}
function struck(n, r, first = '') {
  const line = [first, r.line].filter(Boolean).join('. ');
  return { line, fact: r.waiting ? `${line}${line ? '. ' : ''}The player is rolling the damage: do not state a number` : line };
}
for (const stone of ['Azurite', 'Chrysoprase', 'Topaz', 'Fire Opal']) DO[norm(`Necklace of the Beastly Familiar (${stone})`)] = { transform };
/** The familiar as a beast: the beast's block, its own hit points behind the beast's as temporary ones. */
async function transform(n) {
  const { listActiveFriendlyActors, bestiaryNumbers } = await import('./entityService.js');
  const fam = (await listActiveFriendlyActors(n.context.sessionId)).find((a) => a.kind === 'familiar' && a.ownerKind === n.caster.kind && Number(a.ownerId) === Number(n.caster.id) && !a.flags?.battle?.own);
  if (!fam) return no(`${n.caster.name} has no familiar here`);
  if (fam.flags?.battle?.was) return no(`${fam.name} is changed already`);
  const feet = await (await active()).feetBetween(n.context.sessionId, n.seq, n.caster, { kind: 'ally', id: fam.id });
  if (feet != null && feet > 60) return no(`${fam.name} is ${feet} feet away, and must be within 60`);
  const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
  const beast = await lookupBestiaryFull(n.item.beast);
  const b = bestiaryNumbers(beast);
  if (!b) return no(`there is no ${n.item.beast} on record`);
  const why = await pay(n); if (why) return no(why);
  const old = safeParse(fam.statsJson, null) || {};
  const was = { ac: fam.armorClass, attackBonus: fam.attackBonus, damageDice: fam.damageDice, dexMod: fam.dexMod, statsJson: safeParse(fam.statsJson, null), flags: fam.flags };
  const many = beast.actions?.find((x) => /multiattack/i.test(x.name || x.kind || ''))?.text || '';
  const attacks = { two: 2, three: 3, four: 4 }[/\b(two|three|four)\b/i.exec(many)?.[1]?.toLowerCase()] || 1;
  await dbRun('UPDATE combat_allies SET armor_class = ?, attack_bonus = ?, damage_dice = ?, dex_mod = ?, temp_hp = MAX(COALESCE(temp_hp, 0), ?), stats_json = ?, flags_json = ? WHERE id = ?',
    [b.ac, b.attackBonus, b.damageDice, b.dexMod, b.hp, JSON.stringify({ ...beast, ...(old.type ? { type: old.type } : {}) }), JSON.stringify({ ...was.flags, attacks, battle: { form: n.item.beast, minutes: 10, was } }), fam.id]);
  return said(n, `${fam.name} swells into a ${n.item.beast}: AC ${b.ac}, ${b.hp} temporary hit points before its own, for ten minutes`,
    `${fam.name} is a ${n.item.beast} for ten minutes and acts as one, ${attacks} attack${attacks === 1 ? '' : 's'} a turn; it keeps its own mind, nature and hit points, and when the ${b.hp} temporary hit points are gone it is itself again. What it wore and cannot wear now has fallen`);
}

/** The spell out of the item. A refusal or an unanswered warning spends nothing. */
async function castFrom(n) {
  const { power, item, who, parsed, context } = n;
  const info = lookupSpell(power.cast);
  let dust = null;
  if (power.dust) {
    if (shut(n)) return no(shut(n));
    if (!n.arc.big) return no('the box must be made big enough first (Use="grow")');
    if (!parsed.Target) return no('Target= is whoever crouches in the box');
    dust = await (await import('./spellMaterialService.js')).checkSpellMaterial(context.characterId, 'Greater Restoration');
    if (!dust.ok) return no('the lid must be strewn with diamond dust worth at least 100 gold pieces, and the pack has not so much');
  }
  let hit = null;
  if (power.onHit) { hit = await lastHit(n); if (hit.why) return no(hit.why); }
  const level = (await dbGet(`SELECT ${who.player ? 'level' : 'companion_level AS level'} FROM ${TABLE[n.caster.kind]} WHERE id = ?`, [who.id]))?.level;
  const human = async (name) => { const w = await (await active()).whoIs(context, n.seq, name); if (!w || w.kind !== 'enemy') return true; return /humanoid/i.test(String(safeParse(w.row.stats_json, null)?.type?.type || safeParse(w.row.stats_json, null)?.type || '')); };
  const cast = { item: item.name, spell: power.cast, dc: power.dc ?? null, mod: power.holds ?? null, pb: proficiencyBonusForLevel(level || 1), castTime: power.bonus ? 'bonus action' : null, free: !!power.partOf,
    disadvantage: power.cast === 'Charm Monster' ? async (name) => !(await human(name)) : null, counter: power.cast === 'Counterspell' ? { lootId: n.row.id, use: power.use } : null };
  const target = hit?.who.name || (power.self ? (who.player ? 'Player' : who.name) : parsed.Target);
  const marker = { Spell: power.cast, Level: info.level, ...(who.player ? {} : { Caster: who.name }), ...(target ? { Target: target } : {}), ...(parsed.Targets && !hit && !power.self ? { Targets: parsed.Targets } : {}), ...(parsed.Choice ? { Choice: parsed.Choice } : {}), ...(cast.counter ? { Reaction: 'true' } : {}) };
  const { dispatchParsedMarker } = await import('./markerPipeline.js');
  const out = await runItemCast(cast, () => dispatchParsedMarker('SPELL_CAST', marker, context));
  const res = out.result;
  const also = [{ ...out, parsed: marker }];
  if (!res?.success) return res?.blastWarning ? { type: 'loot', success: true, house: true, item: item.name, waiting: true, also } : no(res?.reason || `${power.cast} could not be cast`);
  if (res.counterArmed) return { also, line: `${who.name} holds the ${item.name}'s Counterspell ready`, fact: `${item.name}: Counterspell answers the next enemy spell in this same message; its use is marked when it does` };
  if (hit) await n.keepHit?.();
  await spend(n);
  if (dust) {
    await (await import('./spellMaterialService.js')).spendSpellMaterial(context.characterId, dust);
    n.arc.lid = n.now + 120 * 24; n.arc.clone = parsed.Target; n.arc.big = false; await saveData(n.row);
    n.more.push(`${parsed.Target} is set out unhurt, the diamond dust is spent, and the lid is shut for 120 days while the duplicate grows`);
  }
  if (power.cast === 'Find Familiar') n.more.push('The familiar comes with [SUMMON: Kind="familiar" Creature="..."]');
  const left = item.charges ? `; ${n.arc.left} of ${item.charges.max} charges left` : '';
  const line = `${item.name}: ${power.cast}${res.countered === true ? ' was countered' : ''}`;
  return { also, spell: power.cast, line, fact: `${who.name} casts ${power.cast} out of the ${item.name}: no spell slot is spent${left}` };
}

/**
 * [GEAR: Do="power" Item= Use= Target=/Targets= Choice= Charges= Spell=]. Null when the thing is none
 * of these items: then the caller's own powers answer.
 */
export async function useItem(context, who, parsed) {
  const { characterId, sessionId } = context;
  const entry = meant(await carriedBy(characterId), parsed.Item);
  const row = await lootRow(entry?.loot_id);
  const item = arcanaItem(row?.name || entry?.name || parsed.Item);
  if (!item) return null;
  if (entry?.identified === false) return no(`nobody knows yet what ${entry.name.toLowerCase()} is, or how it is used`);
  const powers = powersOf(item);
  const want = norm(parsed.Use || parsed.Spell || '');
  const power = powers.length === 1 ? powers[0] : powers.find((p) => norm(p.use) === want || (want && norm(p.cast) === want)) || (want ? powers.find((p) => want.includes(norm(p.use)) || norm(p.use).includes(want)) : null);
  if (!power) return no(powers.length ? `Use= is ${powers.map((p) => p.use).join(', ')}` : `the ${item.name} does what it does by being worn or carried`);
  const seq = await seqOf(sessionId);
  const { ledgerKeyForCompanion, ledgerKeyForPlayer } = await import('./turnLedgerService.js');
  const caster = { kind: who.player ? 'player' : 'companion', id: who.id, name: who.name, key: who.player ? await ledgerKeyForPlayer(who.id) : await ledgerKeyForCompanion({ id: who.id, npc_id: who.row?.npc_id }) };
  // What was drunk or let loose goes on though the thing itself is gone from the pack.
  const run = power.after ? await itemRunning(sessionId, item.name, power.after, power.after === 'drink' ? caster : null) : null;
  if (!entry && !run) return no(`the party is not carrying ${parsed.Item}`);
  if (power.after && !run) return no(`the ${item.name} is not doing that now: Use="${power.after}" comes first`);
  const { hasIncapacitatingCondition } = await import('./conditionService.js');
  if (await hasIncapacitatingCondition(caster.kind, caster.id)) return no(`${who.name} is incapacitated and cannot use it`);
  if (item.attune && !(await attunedNames(caster.kind, caster.id)).includes(norm(item.name))) return no(`${who.name} is not attuned to the ${item.name}`);
  const now = await hourNow(characterId);
  const arc = row ? await refresh({ sessionId, characterId, player: who.player }, row, item, now) : { used: {} };
  if (power.once && arc.used[power.use]) return no(`the ${item.name} has done that already and will not again until the next dawn`);
  if (power.long && !arc.rested) return no('that follows a Long Rest, and is done for this one');
  const cost = power.cost === 'upto3' ? Math.max(1, Math.min(3, Math.trunc(Number(parsed.Charges)) || 1)) : Number(power.cost) || 0;
  const n = { context, who, parsed, item, entry, row, power, caster, seq, now, arc, run, cost, more: [], base: { sessionId, characterId, player: who.player, row, item } };
  // Putting the light out costs nothing; that power counts its own charge.
  if (cost > (arc.left ?? 0) && power.use !== 'dazzling light') return no(`the ${item.name} has ${arc.left || 'no'} charge${arc.left === 1 ? '' : 's'} left, and that takes ${cost}${arc.owed ? '. The player still owes it the dice of its dawn' : ''}`);
  const does = power.cast ? castFrom : DO[norm(item.name)]?.[power.use];
  if (!does) return no(`that is yours to tell: ${power.gap}`);
  const r = await does(n);
  if (r?.success === false || r?.waiting) return r;
  const line = [r.line, ...n.more].filter(Boolean).join('. ').replace(/\.\./g, '.').replace(/\.$/, '');
  const fact = [r.fact || r.line, ...n.more, power.gap ? `(${power.gap})` : null].filter(Boolean).join('. ').replace(/\.$/, '');
  return { type: 'loot', success: true, house: true, item: item.name, use: power.use, ...(r.spell ? { spell: r.spell } : {}), ...(r.also ? { also: r.also } : {}), line: line ? `${line}.` : null, fact: `${fact}.` };
}
/** A Counterspell held in an item has answered a spell: its use is gone. */
export async function counterFired(counter) {
  const row = await lootRow(counter.lootId);
  if (!row) return;
  arcOf(row, arcanaItem(row.name)).used[counter.use] = true;
  await saveData(row);
}

// ── What an item does by being worn ────────────────────────────────────────
const INTELLECT = /^(?:int(?:elligence)?|arcana|history|investigation|nature|religion)$/i;
/** On an ability check: { advantage, bonus, floor, why[] }. An Intelligence check is what the Study action asks for. */
export async function checkHelp(kind, id, { check, name, proficient }) {
  const out = { advantage: null, bonus: 0, floor: 0, why: [] };
  if (!TABLE[kind] || check === 'save' || !INTELLECT.test(String(name || '').trim())) return out;
  if (/^arcana$/i.test(name) && await holding(kind, id, 'Diamond Staff')) out.advantage = 'Diamond Staff';
  if (await holding(kind, id, "Thespian's Playbill")) {
    const r = await dbGet(`SELECT ${kind === 'player' ? 'ability_scores' : 'companion_ability_scores AS ability_scores'} FROM ${TABLE[kind]} WHERE id = ?`, [id]);
    const a = safeParse(r?.ability_scores, {}) || {};
    out.bonus = Math.max(1, Math.floor(((Number(a.cha ?? a.charisma) || 10) - 10) / 2));
    out.why.push(`Thespian's Playbill +${out.bonus}`);
  }
  if (proficient && !/^int/i.test(name) && await holding(kind, id, "Scholar's Anchoring Bangle")) { out.floor = 10; out.why.push("Scholar's Anchoring Bangle: a 9 or lower counts as a 10"); }
  return out;
}
/** The Arcanist's Bestiary: proficient in the skill they chose. */
export async function bestiarySkill(kind, id, name) {
  if (!/^(?:arcana|history|nature|religion)$/i.test(String(name || '').trim())) return false;
  const h = await holding(kind, id, "Arcanist's Bestiary");
  return !!h && norm(h.arc.skill) === norm(name);
}
/** What a cast may leave out because of something worn. The shape of castExemption, or null. `slot`: a slot pays for it. */
export async function castWaiver(kind, id, spell, { slot = false, sessionId = null } = {}) {
  const ring = await holding(kind, id, 'Spell Component Ring');
  const material = !!ring && norm(ring.arc.spell) === norm(spell);
  const somatic = slot && !!(await holding(kind, id, "Spell Duelist's Trophy"));
  const verbal = !!(await holding(kind, id, "Spell-Slinger's Puppet")) && !!(await itemRunning(sessionId ?? await sessionOf(kind, id), "Spell-Slinger's Puppet", 'hover', { kind, id }));
  return material || somatic || verbal ? { material, somatic, verbal } : null;
}
async function sessionOf(kind, id) {
  const pc = await ownerOf(kind, id);
  return pc == null ? null : (await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [pc]))?.id ?? null;
}
/** Boon Companions' Bands: is this friend spared by that caster's area spell? Marks the day's use. */
export async function bandSpares(characterId, caster, friend) {
  for (const i of await carriedBy(characterId)) {
    if (norm(i.name) !== "boon companions' bands") continue;
    const row = await lootRow(i.loot_id);
    if (!row) continue;
    const item = arcanaItem(row.name);
    const arc = await refresh({ characterId, player: false }, row, item, await hourNow(characterId));
    if (!arc.pair || arc.used.spare || !arc.pair.some((p) => same(p, caster)) || !arc.pair.some((p) => same(p, friend)) || same(caster, friend)) continue;
    arc.used.spare = true; await saveData(row);
    return true;
  }
  return false;
}
async function absorb({ row, arc, characterId, entry, item }, amount) {
  const taken = Math.min(arc.hp, amount);
  arc.hp -= taken;
  await saveData(row);
  if (arc.hp <= 0) await removeFromPack(characterId, entry.name, 1, 'used');
  return { taken, left: amount - taken, line: `The ${item.name} takes ${taken} of it${arc.hp <= 0 ? ' and breaks' : `, with ${arc.hp} Hit Points left in it`}` };
}
/** A trap went off on somebody: what is left for them once a Thief's Thimble has had its share. */
export async function trapShield(kind, id, amount) {
  const h = amount > 0 ? await holding(kind, id, "Thief's Thimble") : null;
  return h ? absorb(h, amount) : { taken: 0, left: amount, line: null };
}
/** A companion failed to keep Concentration by `short`: { pass } or { add }, or null. */
export async function keepsFocus(companionId, short) {
  const ring = await holding('companion', companionId, 'Ring of Dedicated Focus');
  if (ring && short > 0) {
    const { unspentHitDice } = await import('./restTimeService.js');
    const left = (await unspentHitDice('companion', companionId)).slice(0, 2);
    if (left.length) {
      const add = left.reduce((t, d) => t + roll(Number(String(d).slice(1)), 1, { reason: 'Ring of Dedicated Focus' }).total, 0);
      await (await active()).spendDice({ kind: 'companion', id: companionId }, left.length);
      if (add >= short) return { add, source: ring.item.name };
    }
  }
  const bangle = await holding('companion', companionId, "Scholar's Anchoring Bangle");
  if (!bangle) return null;
  const sessionId = await sessionOf('companion', companionId);
  const seq = await seqOf(sessionId);
  await refresh({ sessionId, characterId: bangle.characterId, player: false }, bangle.row, bangle.item, await hourNow(bangle.characterId));
  const arc = bangle.row.data.arc;
  if (arc.used.anchor) return null;
  const ess = await spells();
  const name = (await dbGet('SELECT n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [companionId]))?.name;
  if (seq && !(await ess.checkReaction(sessionId, seq, name)).allowed) return null;
  if (seq) await ess.spendReaction(sessionId, seq, name);
  arc.used.anchor = true; await saveData(bangle.row);
  return { pass: true, source: bangle.item.name };
}

// ── The player's word beside a die ─────────────────────────────────────────
const nums = (s) => (String(s).match(/\d+/g) || []).map(Number);
/** The shape of diceSpendService.spendOnDice; null when nothing of these was said. */
export async function declareItemDice(sessionId, characterId, action, testWaiting) {
  const words = String(action || '');
  if (words.length > 80) return null;
  const foot = /\blucky\s+foot\b\D*(\d{1,2})?/i.exec(words);
  const focus = /\bfocus\b((?:\D*\d{1,2}){0,2})/i.exec(words);
  const anchor = /\banchor(?:ed|ing)?\b/i.exec(words);
  const dream = /\bdream\s+wisdom\b/i.exec(words);
  const m = foot || focus || anchor || dream;
  if (!m) return null;
  const before = nums(words.slice(0, m.index));
  const cfg = await readCfg(sessionId);
  const test = await testWaiting(cfg, before.length ? before : [10]);
  if (dream) {
    if (!test) return null;
    const h = await holding('player', characterId, 'Dream Weaver');
    if (!h?.arc.dream) return { hold: true, prompt: 'You have no dream number kept. Send the die you roll.' };
    if (before.length) return { hold: true, prompt: 'Dream wisdom takes the place of the die, so it is said before you roll. Send your roll alone.' };
    const n = h.arc.dream; delete h.arc.dream; await saveData(h.row);
    const p = cfg[test.slot];
    return { action: p?.advantage || p?.mode ? `${n} and ${n}` : String(n), line: `The dream gives you ${n}, and it stands in place of the die.` };
  }
  if (!before.length || !test) return null;
  const said_ = before.join(' and ');
  const conc = test.slot === 'pendingConcentration';
  if (foot) {
    const h = await holding('player', characterId, 'Lucky Foot');
    if (!h) return { hold: true, prompt: 'You carry no lucky foot. Send your roll alone.' };
    if (!conc && test.slot !== 'pendingRoll') return { hold: true, prompt: 'A lucky foot helps a saving throw or an ability check, not this. Send your roll alone.' };
    const again = Number(foot[1]);
    if (!(again >= 1 && again <= 20)) return { hold: true, prompt: 'Send what you rolled and the new die together, like "4, lucky foot 15".' };
    await removeFromPack(characterId, h.entry.name, 1);
    const dice = [...before]; dice[dice.indexOf(Math.min(...dice))] = again;
    return { action: dice.join(' and '), line: `The foot falls to dust: the ${Math.min(...before)} becomes ${again}, and it stands.` };
  }
  const ring = focus ? await holding('player', characterId, 'Ring of Dedicated Focus') : null;
  const bangle = anchor ? await holding('player', characterId, "Scholar's Anchoring Bangle") : null;
  if (!ring && !bangle) return null;
  if (!conc) return { hold: true, prompt: 'That answers a save to keep Concentration, not this. Send your roll alone.' };
  if (!test.fails) return { action: said_, line: `The ${test.die} is enough. Nothing is spent.` };
  if (ring) {
    const { checkHitDice } = await import('./magicFeatService.js');
    const r = await checkHitDice('player', characterId, nums(focus[1]));
    if (r.bad) return { hold: true, prompt: `${r.bad.replace('"hit dice 5 and 3"', '"6, focus 5 and 3"')} Your ${said_} still waits.` };
    await (await active()).spendDice({ kind: 'player', id: characterId }, r.dice.length);
    const fresh = await readCfg(sessionId);
    fresh.pendingConcentration.extra = (Number(fresh.pendingConcentration.extra) || 0) + r.total;
    await writeCfg(sessionId, fresh);
    return { action: said_, line: `The spike bites and your mind narrows: ${r.total} more on the save, for ${r.dice.length === 1 ? 'a Hit Point Die' : 'two Hit Point Dice'}.` };
  }
  await refresh({ sessionId, characterId, player: true }, bangle.row, bangle.item, await hourNow(characterId));
  const arc = bangle.row.data.arc;
  if (arc.used.anchor) return { action: said_, line: `The bangle has held you once since dawn already. The ${said_} stands.` };
  const { reactionBlock, takeReaction } = await import('./arcanaSubclassService.js');
  const block = await reactionBlock(sessionId, characterId);
  if (block) return { action: said_, line: `The bangle takes a reaction, and ${block}. The ${said_} stands.` };
  await takeReaction(sessionId, characterId);
  arc.used.anchor = true; await saveData(bangle.row);
  const fresh = await readCfg(sessionId);
  fresh.pendingConcentration.forcedPass = true;
  await writeCfg(sessionId, fresh);
  return { action: said_, line: 'The weight on your wrist holds you: the save succeeds, and your reaction is spent.' };
}
/** What the ask for a die adds. Never whether it is needed. */
export async function itemHints(sessionId, characterId) {
  const cfg = await readCfg(sessionId);
  const conc = !!cfg.pendingConcentration?.dcs?.length;
  const test = cfg.pendingRoll && cfg.pendingRoll.bank !== 'perception';
  if (!conc && !test && cfg.pendingAttack?.attackerKind !== 'player') return '';
  const out = [];
  if ((conc || test) && await holding('player', characterId, 'Lucky Foot')) out.push('Lucky foot: to roll again, send your roll, the words lucky foot, then the new die.');
  if (conc && await holding('player', characterId, 'Ring of Dedicated Focus')) out.push('Ring of Dedicated Focus: if it is not enough, add the word focus and one or two Hit Point Dice you roll.');
  if (conc) { const b = await holding('player', characterId, "Scholar's Anchoring Bangle"); if (b && !(b.arc.used.anchor && b.arc.dawn === dawnOf(await hourNow(characterId)))) out.push('Anchoring Bangle: if it is not enough, add the word anchor.'); }
  const d = await holding('player', characterId, 'Dream Weaver');
  if (d?.arc.dream) out.push(`Dream wisdom: say it in place of the die, and it counts as ${d.arc.dream}.`);
  return out.length ? ` ${out.join(' ')}` : '';
}

// ── The fight and the clock ────────────────────────────────────────────────
/** The Martialist's trip on the attack now being made: Advantage, and the hit will ask for the save. */
export async function tripNow(sessionId, kind, id, profile) {
  if (!sessionId || !TABLE[kind] || profile?.spellAttack || profile?.rangeType === 'ranged' || profile?.thrown || !/martialist/i.test(String(profile?.label || ''))) return false;
  const cfg = await readCfg(sessionId);
  const key = `${kind}:${id}`;
  if (cfg.arcTrip?.[key] !== 'next') return false;
  cfg.arcTrip[key] = 'live'; await writeCfg(sessionId, cfg);
  return true;
}
/** An attack by one of the party was settled. Remembers the hit for what may answer it; returns lines. */
export async function noteHit(sessionId, seq, { by, target, outcome, dice = null, characterId }) {
  const cfg = await readCfg(sessionId);
  const key = `${by.kind}:${by.id}`;
  const trip = cfg.arcTrip?.[key] === 'live';
  if (!outcome.hit && !trip) return [];
  if (trip) { delete cfg.arcTrip[key]; if (!Object.keys(cfg.arcTrip).length) delete cfg.arcTrip; }
  if (outcome.hit) {
    const { currentSlotKey } = await import('./turnLedgerService.js');
    cfg.arcHit = { by, target, weapon: outcome.weapon, ranged: !!(outcome.thrown || outcome.ammo || outcome.ranged), spell: !!outcome.spellAttack, damage: outcome.damage || 0, critical: outcome.critical || null, type: outcome.damageType || null, dice, sneak: outcome.sneakAttack?.applied !== false ? outcome.sneakAttack?.dice || null : null, slot: await currentSlotKey(sessionId, seq) };
  }
  await writeCfg(sessionId, cfg);
  if (!trip || !outcome.hit) return [];
  const { harm, whoIs } = await active();
  const context = { sessionId, characterId };
  const who = await whoIs(context, seq, target.name);
  if (!who) return [];
  const save = await (await active()).saveOf(context, seq, { id: null, name: "Martialist's Quarterstaff", dc: 13, caster: by }, who, 'str', { condition: 'prone' });
  if (save.success || save.pending || !harm) return [`${who.name} keeps their feet.`];
  const { addCondition } = await import('./conditionService.js');
  const got = await addCondition(who.kind, who.id, 'prone');
  return [got.success === false ? got.reason : `${who.name} goes down: Prone.`];
}
/** Turns: what an item lays "until the start of its next turn", or until the end of the user's own next turn. */
export async function itemTurnBoundary(sessionId, seq, from, to) {
  const { clearSpellRow, pushDmNotice } = await spells();
  if (to) {
    const rows = await dbAll(`SELECT * FROM spell_effects WHERE session_id = ? AND encounter_seq = ? AND target_kind = ? AND target_id = ? AND spell IN (${UNTIL_ITS_TURN.map(() => '?').join(', ')})`, [sessionId, seq, to.kind, to.id, ...UNTIL_ITS_TURN]);
    for (const r of rows) { await clearSpellRow(r); await pushDmNotice(sessionId, `${r.target_name} is ${r.condition_name ? `no longer ${r.condition_name}` : 'able to take Reactions again'}.`); }
  }
  const cfg = await readCfg(sessionId);
  if (!cfg.arcEnds?.length) return;
  const over = cfg.arcEnds.filter((e) => e.armed && from && same(from, e.by));
  cfg.arcEnds = cfg.arcEnds.filter((e) => !over.includes(e)).map((e) => (to && same(to, e.by) ? { ...e, armed: true } : e));
  if (!cfg.arcEnds.length) delete cfg.arcEnds;
  await writeCfg(sessionId, cfg);
  for (const e of over) {
    const r = await dbGet('SELECT * FROM spell_effects WHERE id = ?', [e.row]);
    if (r) { await clearSpellRow(r); await pushDmNotice(sessionId, `${r.target_name} is no longer ${r.condition_name}.`); }
  }
}
/** Something an item kept going is over: called for every entry of the running list that is an item's. */
export async function itemRunEnds(sessionId, a) {
  const use = a.spell.split(':').pop();
  const { character_id: characterId } = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]) || {};
  if (use === 'dazzling light') await (await import('./lightService.js')).setCarriedLight(characterId, 'diamond_staff', false);
  if (use === 'bind') {
    const r = a.data.row ? await dbGet('SELECT * FROM spell_effects WHERE id = ?', [a.data.row]) : null;
    if (r) await (await spells()).clearSpellRow(r);
    else { const { removeCondition } = await import('./conditionService.js'); for (const t of a.targets) await removeCondition(t.kind, t.id, 'restrained').catch(() => null); }
  }
  if (use === 'sing') {
    const row = await lootRow(a.data.lootId);
    if (row) { arcOf(row, arcanaItem(row.name)).quiet = await hourNow(characterId) + 1; await saveData(row); }
  }
}

// ── What the DM is told ────────────────────────────────────────────────────
/** One line for each of these items the party knows it has: how full, what it can do, what is not the engine's. */
export async function itemLines(characterId, { inFight = false } = {}) {
  const out = [];
  const now = await hourNow(characterId);
  for (const i of await carriedBy(characterId)) {
    const item = i.identified === false ? null : arcanaItem(i.name);
    if (!item) continue;
    const row = await lootRow(i.loot_id);
    const arc = row ? arcOf(row, item) : { used: {} };
    const fresh = arc.dawn != null && arc.dawn < dawnOf(now);
    const holder = await holderOf(characterId, i, item);
    const attuned = !item.attune || (await attunedNames(holder.kind, holder.id)).includes(norm(item.name));
    const uses = (item.powers || []).filter((p) => (p.act !== null || !inFight || p.onHit || p.cost || p.cast) && !(p.settles && arc[p.use]))
      .map((p) => `${p.use}${p.says ? ` (${p.says})` : ''}${p.cost ? `, ${p.cost === 'upto3' ? '1 to 3 charges' : `${p.cost} charge${p.cost > 1 ? 's' : ''}`}` : ''}${p.once && arc.used[p.use] && !fresh ? ', spent until dawn' : ''}`);
    const state = [holder.name ? `${holder.name}'s` : null, item.charges ? `${arc.left} of ${item.charges.max} ${item.charges.word || 'charge'}s` : null, item.hp ? `${arc.hp} Hit Points` : null, arc.place ? `points to ${arc.place}` : null, arc.spell ? `holds the component of ${arc.spell}` : null,
      arc.energy ? `holds ${arc.energy}` : null, arc.skill ? `proficiency in ${arc.skill}` : null, arc.properties ? `its four properties, as you settled them: ${arc.properties}` : null, arc.word && !inFight ? `opens to "${arc.word}"` : null, arc.pair ? `worn by ${names(arc.pair.map((p) => p.name))}` : null, arc.lid > now ? `shut for ${Math.ceil((arc.lid - now) / 24)} days, with a duplicate of ${arc.clone} growing in it` : null,
      arc.copies?.length && !inFight ? `has copied ${names([...new Set(arc.copies)])}: two of one thing get noticed` : null, attuned ? null : 'nobody is attuned to it, so it does nothing'].filter(Boolean);
    const always = inFight ? [] : (item.always || []).filter((a) => !(a.settled && arc.properties)).map((a) => `${a.says}${a.gap ? ` (${a.gap})` : ''}`);
    out.push(`${item.name}${state.length ? ` (${state.join('; ')})` : ''}${uses.length && attuned ? `: Use="${uses.join(' | ')}"` : ''}${always.length ? `. By itself: ${always.join('; ')}` : ''}.`);
  }
  return out.length ? [`Magic with powers of its own, by [GEAR: Do="power" Item="..." Use="..." Target="..." Choice="..."], each named exactly; the engine rolls, counts and answers. ${out.join(' ')}`] : [];
}

export default { useItem, refresh, restItems, settleItemDie, holding, checkHelp, bestiarySkill, castWaiver, bandSpares, trapShield, keepsFocus, declareItemDice, itemHints, tripNow, noteHit, itemTurnBoundary, itemRunEnds, itemRunning, itemLines, runeType, runeSpent, counterFired, hourNow };
