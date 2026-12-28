/**
 * The feats of magic (arcana-spells-feats, 2026-12-27): what the 29 feats in
 * server/data/arcanaFeats.js do in play. The data says what a feat grants; this says
 * when it answers.
 *
 *   what they hold     heldMagicFeats, featSpells, featSpellProfile, featUsesLeft
 *   at the cast        castExemption, featFreeCast, castTimeFor, afterFeatCast
 *   at a roll          featRollEffects, featCheckDie, concentrationFeats
 *   said with a die    declareOnDice ("4, omens 3", "18, surge", "1, 5, 2, eruption")
 *   [FEAT_USE]         useMagicFeat
 *
 * Counters live in class_resources_json.used under mf_<feat> (a long rest clears them;
 * sr_mf_ ones come back on a short rest too). The player's dice are asked for or
 * reported and never rolled; an ally's, a companion's and an enemy's are the engine's.
 */
import { playerSlotMax, companionSlotMax } from './spellSlotService.js';
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { ARCANA_FEATS } from '../data/arcanaFeats.js';
import { heldThemeAbilities, themeAfterFight, themeFamiliarHp } from './themeAbilityService.js';
import { normalizeFeatName } from '../data/featRegistry.js';
import { currentItemCast, itemProfile } from './itemCastContext.js';
import { SPELL_DATA_ENTRIES } from '../data/spellCatalogData.js';
import { lookupSpell, spellMaterial, materialIsEnforced } from '../data/spellCatalog.js';

const BY_NAME = new Map(ARCANA_FEATS.map((f) => [normalizeFeatName(f.name), f]));
const MAGIC_INITIATE = { key: 'magic_initiate', name: 'Magic Initiate', category: 'origin', magic: {} };
BY_NAME.set(normalizeFeatName('Magic Initiate'), MAGIC_INITIATE);

const low = (s) => String(s || '').trim().toLowerCase();
const same = (a, b) => low(a) === low(b);
const modOf = (n) => Math.floor(((Number(n) || 10) - 10) / 2);
const pbOf = (level) => Math.floor((Math.max(1, Number(level) || 1) - 1) / 4) + 2;
const ABILITY = { int: 'int', intelligence: 'int', wis: 'wis', wisdom: 'wis', cha: 'cha', charisma: 'cha' };
const list = (raw) => { const v = typeof raw === 'string' ? safeParse(raw, []) : raw; return Array.isArray(v) ? v : []; };
const names = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const readCfg = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
const writeCfg = (sessionId, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
const tell = async (sessionId, text) => (await import('./enemySpellService.js')).pushDmNotice(sessionId, text);
const seqOf = async (sessionId) => (sessionId ? (await import('./enemyCombatService.js')).getCurrentEncounterSeq(sessionId).catch(() => null) : null);
const slotNow = async (sessionId, seq) => (seq ? (await import('./turnLedgerService.js')).currentSlotKey(sessionId, seq).catch(() => null) : null);
/** The catalog's own spelling of a spell name. */
export const spellTitle = (n) => String(n || '').trim();

// ---------------------------------------------------------------------------
// What they hold
// ---------------------------------------------------------------------------

/** { kind, id, row, name, level, pb, scores, className, feats:[{key,name,def,choices,ability}] }, or null when they hold none of these. */
export async function heldMagicFeats(kind, id) {
  if (!id || !['player', 'companion'].includes(kind)) return null;
  const row = kind === 'player' ? await dbGet('SELECT * FROM characters WHERE id = ?', [id])
    : await dbGet('SELECT c.*, n.name AS npc_name FROM companions c LEFT JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [id]);
  if (!row) return null;
  const held = list(kind === 'player' ? row.feats : row.companion_feats).map((f) => (typeof f === 'string' ? { name: f } : { key: f?.key, name: f?.name || f?.key, choices: f?.choices, ability: f?.abilityChoice }));
  if (kind === 'player') {
    const { originFeatRows } = await import('./featMechanicsService.js');
    held.push(...(await originFeatRows(id)).map((o) => ({ key: o.key, name: o.key, choices: o.choices })));
  }
  const feats = held.map((h) => ({ h, def: BY_NAME.get(normalizeFeatName(h.name)) || BY_NAME.get(normalizeFeatName(h.key)) })).filter((x) => x.def)
    .map(({ h, def }) => ({ key: def.key, name: def.name, def, choices: safeParse(h.choices, h.choices) || {}, ability: ABILITY[low(h.ability)] || low(h.ability) || null }));
  // A theme ability that casts is held here too, so a free cast of one is counted, waived
  // and refused exactly as a feat's is (themeAbilityService.js).
  for (const a of await heldThemeAbilities(kind, id)) {
    if (!a.rule.spells) continue;
    const key = `theme_${a.themeId}_${a.tier}`;
    feats.push({ key, name: a.name, theme: true, def: { key, name: a.name, magic: a.rule.spells }, choices: { spellcasting_ability: a.rule.spellAbility }, ability: a.rule.spellAbility });
  }
  if (!feats.length) return null;
  const level = Number(kind === 'player' ? row.level : row.companion_level) || 1;
  return {
    kind, id, row, name: kind === 'player' ? row.name : row.npc_name || 'The companion', level, pb: pbOf(level),
    scores: safeParse(kind === 'player' ? row.ability_scores : row.companion_ability_scores, {}) || {},
    className: kind === 'player' ? row.class : row.companion_class, subclass: kind === 'player' ? row.subclass : row.companion_subclass, feats,
  };
}
const feat = (f, key) => f?.feats.find((x) => x.key === key) || null;
export async function holdsMagicFeat(kind, id, key) { return !!feat(await heldMagicFeats(kind, id), key); }

const slotMax = (f) => (f.kind === 'player' ? playerSlotMax(f.row) : companionSlotMax(f.row));
/** The highest spell level they have slots of. Slots, never character level, so a multiclass caster counts as the slot table does. */
export function topSlotLevel(f) {
  const max = slotMax(f);
  return Math.max(0, ...Object.keys(max).filter((k) => Number(max[k]) > 0).map(Number).filter(Number.isFinite));
}

const abilityIn = (c) => ABILITY[low(c?.spellcasting_ability ?? c?.spellcastingAbility ?? c?.ability)] || null;
const pickOf = (c, ...keys) => { for (const k of keys) if (typeof c?.[k] === 'string' && c[k].trim()) return c[k].trim(); return null; };

/**
 * Every spell these feats give: { name, level, feat, key, ability, max, bare, atWill }.
 * `max` is the casts of its own a long rest gives back; `bare` needs no components on such a cast.
 */
export function featSpells(f) {
  if (!f) return [];
  const out = [];
  const push = (s) => { if (s.name && !out.some((o) => same(o.name, s.name) && o.key === s.key)) out.push(s); };
  const top = topSlotLevel(f);
  const initiate = feat(f, 'magic_initiate');
  for (const x of f.feats) {
    const m = x.def.magic || {};
    const ability = abilityIn(x.choices);
    const mine = { feat: x.name, key: `mf_${x.key}`, ability, ...(x.theme ? { theme: true } : {}) };
    if (m.atWill) push({ ...mine, name: m.atWill.spell, level: m.atWill.level, atWill: true });
    for (const c of grantedCantrips(x.key, x.choices)) push({ ...mine, name: c, level: 0 });
    if (m.prepared) for (const [lvl, name] of Object.entries(m.prepared)) if (Number(lvl) <= top) push({ ...mine, name, level: Number(lvl), ability: null });
    if (x.key === 'warlike_familiar') mine.ability = abilityIn(feat(f, 'familiar_friend')?.choices);
    if (m.free) push({ ...mine, name: m.free.spell, level: m.free.level, max: 1, bare: !!m.free.noMaterial });
    if (x.key === 'magic_initiate') push({ ...mine, name: pickOf(x.choices, 'level1_spell', 'level1Spell', 'spell'), level: 1, max: 1, key: 'mf_magic_initiate' });
    if (x.key === 'magic_connoisseur') {
      for (const l of [1, 2]) push({ ...mine, name: pickOf(x.choices, `level${l}_spell`), level: l, max: 1, ability: abilityIn(initiate?.choices), key: `mf_connoisseur_${l}` });
    }
    if (x.key === 'boon_of_magic_school_mastery') {
      const school = low(x.choices.school);
      push({ ...mine, name: pickOf(x.choices, 'level1_spell'), level: 1, atWill: true, bare: true, key: `mf_rote_${school}` });
      const sig = pickOf(x.choices, 'signature_spell');
      push({ ...mine, name: sig, level: Number(lookupSpell(sig)?.level) || 1, max: 1, key: `mf_signature_${school}` });
    }
  }
  return out;
}
/** Is this spell theirs by a feat? */
export async function featKnowsSpell(kind, id, spell) { return featSpells(await heldMagicFeats(kind, id)).some((s) => same(s.name, spell)); }

/** The cantrips a feat puts on the sheet, from its fixed list and its picks. */
export function grantedCantrips(key, choices) {
  const def = BY_NAME.get(normalizeFeatName(key));
  if (!def) return [];
  const c = safeParse(choices, choices) || {};
  return [...(def.magic?.cantrips || []), ...[].concat(c.cantrips || []), ...[].concat(c.cantrip || [])].filter((n) => typeof n === 'string' && n.trim()).map((n) => n.trim());
}

/**
 * The attack bonus and save DC of a spell a feat gives, by the ability chosen with the
 * feat; the class's own numbers when they are better or the feat names no ability.
 * `base` is spellProfileFor's answer (null for somebody whose class casts nothing).
 */
export async function featSpellProfile(kind, id, spell, base) {
  // A magic item casts by its own numbers, whatever the feat says.
  if (currentItemCast()) return itemProfile(base);
  const f = await heldMagicFeats(kind, id);
  const s = featSpells(f).find((x) => same(x.name, spell) && x.ability);
  if (!s) return base;
  const modifier = modOf(f.scores[s.ability]);
  if (base && base.modifier >= modifier) return base;
  return { ...(base || {}), ability: s.ability, modifier, attackBonus: modifier + f.pb, saveDc: 8 + modifier + f.pb };
}

// ---------------------------------------------------------------------------
// Counters
// ---------------------------------------------------------------------------

async function usedOf(kind, id, key) {
  const { getClassResources } = await import('./classFeatureService.js');
  return Number((await getClassResources(kind, id))?.resources?.used?.[key]) || 0;
}
async function setUse(kind, id, key, n) {
  const { getClassResources } = await import('./classFeatureService.js');
  const got = await getClassResources(kind, id);
  if (!got) return;
  const { resources } = got;
  if (n > 0) resources.used[key] = n; else delete resources.used[key];
  await dbRun(`UPDATE ${kind === 'companion' ? 'companions' : 'characters'} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(resources), id]);
}
export async function countFeatUse(kind, id, key) { await setUse(kind, id, key, (await usedOf(kind, id, key)) + 1); }

const useKey = (x) => (x.key === 'boon_of_erupting_spellpower' ? 'sr_mf_eruption' : x.key === 'familiar_friend' ? 'mf_helpful_friend' : `mf_use_${x.key}`);
function maxUses(f, x) {
  const u = x.def.magic?.uses;
  return u === 'pb' ? f.pb : u === 'ability' ? Math.max(0, modOf(f.scores[x.ability])) : Number(u) || 0;
}
/** { left, max } of a feat's own counted benefit. */
export async function featUsesLeft(f, x) {
  const max = maxUses(f, x);
  return { max, left: Math.max(0, max - await usedOf(f.kind, f.id, useKey(x))) };
}
const spent = (x, max) => `${x.name} is spent (${max} of ${max}) until a long rest`;

/** The reaction it takes. Null when it is there to spend, else why not. */
async function reactionBlock(sessionId, f) {
  const seq = await seqOf(sessionId);
  const { getTurnState } = await import('./combatTurnService.js');
  if (!seq || !(await getTurnState(sessionId, seq).catch(() => null))) return null;
  const { playerReactionState } = await import('./reactionOfferService.js');
  const r = await playerReactionState(sessionId, seq, f.id);
  return r.ok ? null : r.reason;
}
async function takeReaction(sessionId, f) {
  const seq = await seqOf(sessionId);
  const { playerReactionState } = await import('./reactionOfferService.js');
  const r = seq ? await playerReactionState(sessionId, seq, f.id) : { ok: false };
  if (r.ok) await (await import('./reactionService.js')).useReaction(sessionId, seq, r.name);
}

// ---------------------------------------------------------------------------
// The familiar
// ---------------------------------------------------------------------------

export async function familiarOf(sessionId, kind, id) {
  if (!sessionId) return null;
  const { listActiveFriendlyActors } = await import('./entityService.js');
  const mine = (await listActiveFriendlyActors(sessionId)).filter((a) => a.kind === 'familiar' && a.ownerKind === kind && Number(a.ownerId) === Number(id));
  return mine.find((a) => a.flags?.bonds) || mine[0] || null;
}
/** Feet between two of { kind, id }; null when nobody has said where they stand, which reads as near. */
async function near(sessionId, a, b, feet) {
  const { feetBetween } = await import('./activeSpellService.js');
  const seq = await seqOf(sessionId);
  const d = seq ? await feetBetween(sessionId, seq, a, b) : null;
  return d == null || d <= feet;
}
const asWho = (ally) => ({ kind: 'ally', id: ally.id, name: ally.name });
const BONDS = ['elemental_familiar', 'otherworldly_familiar'];

/** What the feats make of a familiar as it arrives: { extraHp, bonds: { feat key: type } }. */
export async function familiarGifts(kind, id) {
  const f = await heldMagicFeats(kind, id);
  const past = await themeFamiliarHp(kind, id);
  if (!f) return { extraHp: past, bonds: {} };
  const { getClassResources } = await import('./classFeatureService.js');
  const bonds = (await getClassResources(kind, id))?.resources?.familiarBonds || {};
  return { extraHp: past + (feat(f, 'familiar_friend') ? 2 * f.level : 0), bonds: Object.fromEntries(BONDS.filter((k) => feat(f, k) && bonds[k]).map((k) => [k, bonds[k]])) };
}
async function chooseBonds(sessionId, f, words) {
  const said = low(words).split(/[^a-z]+/);
  const { getClassResources } = await import('./classFeatureService.js');
  const { resources } = await getClassResources(f.kind, f.id);
  const bonds = { ...(resources.familiarBonds || {}) };
  const got = {};
  for (const k of BONDS) {
    const x = feat(f, k);
    const type = x && x.def.magic.familiarTypes.find((t) => said.includes(t) && !Object.values(got).includes(t)) || (x && x.def.magic.familiarTypes.find((t) => said.includes(t)));
    if (type) { bonds[k] = type; got[k] = type; }
  }
  await dbRun(`UPDATE ${f.kind === 'companion' ? 'companions' : 'characters'} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify({ ...resources, familiarBonds: bonds }), f.id]);
  const fam = await familiarOf(sessionId, f.kind, f.id);
  if (fam && !fam.flags?.battle?.own) await dbRun('UPDATE combat_allies SET flags_json = ? WHERE id = ?', [JSON.stringify({ ...fam.flags, bonds }), fam.id]);
  return got;
}
/** The damage types a familiar resists by its owner's feats. */
export const familiarResists = (ally, type) => ally?.kind === 'familiar' && Object.values(ally.flags?.bonds || {}).some((t) => same(t, type));

/** Soothing Familiar: is this one by the beacon, so a 1 or a 2 on a healing die is a 3? */
export async function healingBeacon(sessionId, who) {
  if (!sessionId || !who || !['player', 'companion', 'ally'].includes(who.kind)) return false;
  const { listActiveFriendlyActors } = await import('./entityService.js');
  for (const a of (await listActiveFriendlyActors(sessionId)).filter((x) => x.kind === 'familiar')) {
    if (!(await holdsMagicFeat(a.ownerKind, a.ownerId, 'soothing_familiar'))) continue;
    if (await near(sessionId, asWho(a), { kind: a.ownerKind, id: a.ownerId }, 120) && await near(sessionId, asWho(a), who, 5)) return true;
  }
  return false;
}
/** Warlike Familiar: { ac, familiar } when a familiar can throw itself in the way of a hit on this one. */
export async function interceptReady(sessionId, seq, characterId, who) {
  const f = await heldMagicFeats('player', characterId);
  if (!feat(f, 'warlike_familiar')) return null;
  const fam = await familiarOf(sessionId, 'player', characterId);
  if (!fam || !(await near(sessionId, asWho(fam), who, 5))) return null;
  const { hasReactionAvailable } = await import('./reactionService.js');
  return await hasReactionAvailable(sessionId, seq, fam.name) ? { ac: f.pb, familiar: fam.name } : null;
}

// ---------------------------------------------------------------------------
// At the cast
// ---------------------------------------------------------------------------

/** Slots of one level they still have. */
function slotsAt(f, level) {
  const used = safeParse(f.kind === 'player' ? f.row.spell_slots_used : f.row.companion_spell_slots_used, {}) || {};
  return Math.max(0, (Number(slotMax(f)[level]) || 0) - (Number(used[level]) || 0));
}
const schoolOf = (spell) => lookupSpell(spell)?.school || null;

/**
 * What this cast may leave out: null, or { ordinary: true } (voice, hands and a common
 * material) or { all: true } (a costly material too), and `unseen` when nothing of the
 * casting is left to see or hear.
 */
export async function castExemption(kind, id, spell, level, { free = false } = {}) {
  const item = currentItemCast();
  if (item) return { all: true, source: item.item };
  const f = await heldMagicFeats(kind, id);
  if (!f) return null;
  const slotsLeft = slotsAt(f, Number(level));
  const own = featSpells(f).find((s) => same(s.name, spell) && (s.atWill || s.max));
  const base = Number(lookupSpell(spell)?.level) || 0;
  // "Without components": a theme's such cast waives the voice and hands as well.
  if (own?.theme && own.bare && Number(level) <= base) {
    return (free || slotsLeft <= 0) && await usedOf(kind, id, own.key) < own.max ? { all: true, source: own.feat } : null;
  }
  if (own?.bare && Number(level) <= base) {
    if (own.atWill) return { all: true, unseen: true, source: own.feat };
    if ((free || slotsLeft <= 0) && await usedOf(kind, id, own.key) < own.max) return { material: true, source: own.feat };
  }
  const subtle = f.feats.find((x) => x.def.magic.subtle && same(x.def.magic.school, schoolOf(spell)));
  if (!subtle || !(Number(level) > 0) || slotsLeft <= 0 || (free && own)) return null;
  return { ordinary: true, unseen: !materialIsEnforced(spellMaterial(spell)), source: subtle.name };
}

/** The cast a feat pays for. The shape of speciesFreeCast: { free, refused, reason, source, left, max }. */
export async function featFreeCast(kind, id, spell, level, { free = false, slotsLeft = 0, peek = false } = {}) {
  const f = await heldMagicFeats(kind, id);
  const s = featSpells(f).filter((x) => same(x.name, spell) && (x.atWill || x.max));
  if (!s.length) return { free: false };
  const base = s[0].level;
  if (Number(level) > base) return free ? { refused: true, reason: `${s[0].feat} casts ${s[0].name} at level ${base}; a higher level needs a slot` } : { free: false };
  const will = s.find((x) => x.atWill);
  if (will) return { free: true, source: will.feat, left: null, max: null };
  if (!free && slotsLeft > 0) return { free: false };
  for (const x of s) {
    const used = await usedOf(kind, id, x.key);
    if (used >= x.max) continue;
    if (!peek) await setUse(kind, id, x.key, used + 1);
    return { free: true, source: x.feat, left: x.max - used - 1, max: x.max };
  }
  return free ? { refused: true, reason: `the free ${s[0].name} is spent until a long rest` } : { free: false };
}

/** Arcane Safeguard: Resistance as a Bonus Action. Null when this cast is not one; else { castTime, reason?, pay() }. */
export async function castTimeFor(kind, id, spell, bonusAsked) {
  if (!bonusAsked || !same(spell, 'Resistance')) return null;
  const f = await heldMagicFeats(kind, id);
  const x = feat(f, 'arcane_safeguard');
  if (!x) return null;
  const { left, max } = await featUsesLeft(f, x);
  return left > 0 ? { castTime: 'bonus action', pay: () => countFeatUse(kind, id, useKey(x)) } : { reason: spent(x, max) };
}

/** Benefits a cast opens, waiting for the player's word. The next cast or the second message after it closes them. */
async function openWindow(sessionId, key, data) {
  const cfg = await readCfg(sessionId);
  cfg.featOpen = { ...(cfg.featOpen || {}), [key]: { ...data, at: Number(cfg.playerActionSeq) || 0 } };
  await writeCfg(sessionId, cfg);
}
const openNow = (cfg, key) => { const w = cfg.featOpen?.[key]; return w && (Number(cfg.playerActionSeq) || 0) <= w.at + 1 ? w : null; };
async function closeWindow(sessionId, key) {
  const cfg = await readCfg(sessionId);
  if (!cfg.featOpen?.[key]) return;
  delete cfg.featOpen[key];
  await writeCfg(sessionId, cfg);
}
async function partyOf(characterId) {
  const { dbAll } = await import('../database.js');
  const pc = await dbGet('SELECT id, name FROM characters WHERE id = ?', [characterId]);
  const comps = await dbAll("SELECT c.id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.id", [characterId]);
  return [{ kind: 'player', id: pc.id, name: pc.name }, ...comps.map((c) => ({ kind: 'companion', id: c.id, name: c.name }))];
}

/** After a cast that happened. `res.slotConsumed` says a slot paid for it. Returns [{ line, fact }]. */
export async function afterFeatCast(context, { spell, level, caster, res, choice = null }) {
  const out = [];
  const { sessionId } = context;
  const pc = caster.kind === 'player';
  if (sessionId && pc) {
    const cfg = await readCfg(sessionId);
    delete cfg.featOpen;
    cfg.lastPlayerCast = { spell: String(spell), level: Number(level) || 0, slot: !!res?.slotConsumed };
    if (cfg.pendingSpellEffect && same(cfg.pendingSpellEffect.spell, spell)) cfg.pendingSpellEffect.slotCast = !!res?.slotConsumed;
    await writeCfg(sessionId, cfg);
  }
  const f = ['player', 'companion'].includes(caster.kind) ? await heldMagicFeats(caster.kind, caster.id) : null;
  if (!f || !sessionId || res?.countered) return out;
  const school = schoolOf(spell);
  const slot = !!res?.slotConsumed;
  const L = Number(level) || 0;
  const party = await partyOf(context.characterId);
  const others = party.filter((p) => !(p.kind === caster.kind && Number(p.id) === Number(caster.id)));

  const artist = feat(f, 'arcane_artist');
  if (artist && school === 'Illusion' && (await featUsesLeft(f, artist)).left && others.length) {
    if (pc) { await openWindow(sessionId, 'arcane_artist', {}); out.push({ line: 'Your illusion could stir an ally within 30 feet: name one and they gain Heroic Inspiration, once until a long rest.' }); }
  }
  if (feat(f, 'abjuration_adept') && school === 'Abjuration' && slot) {
    if (pc && others.length) {
      await openWindow(sessionId, 'abjuration_adept', { temp: 2 * L });
      out.push({ line: `Your ward can settle on you or one creature within 30 feet, for ${2 * L} temporary hit points: say who.` });
    } else {
      await (await import('./activeSpellService.js')).giveTemp({ kind: f.kind, id: f.id }, 2 * L);
      out.push({ line: `${pc ? 'Your ward settles on you' : `${f.name}'s ward settles on ${f.name}`}: ${2 * L} temporary hit points.` });
    }
  }
  const seer = feat(f, 'divination_adept');
  if (seer && school === 'Divination' && slot && await usedOf(f.kind, f.id, useKey(seer))) {
    await setUse(f.kind, f.id, useKey(seer), 0);
    if (pc) out.push({ line: 'The divination clears your sight: you can step into a roll again.' });
  }
  if (pc && feat(f, 'necromancy_adept') && school === 'Necromancy' && slot) {
    const dice = await diceLeft(f);
    if (dice.length) {
      await openWindow(sessionId, 'necromancy_adept', { level: L });
      out.push({ line: `You may turn up to two of your Hit Point Dice (${dice.slice(0, 2).join(' and ')}) into life now: roll them and send "hit dice" with the numbers, and you regain their total plus ${L}.` });
    }
  }
  if (feat(f, 'transmutation_adept') && school === 'Transmutation' && slot) {
    const seq = await seqOf(sessionId);
    const { ledgerKeyForTarget, checkTurnIdentity } = await import('./turnLedgerService.js');
    const key = seq ? await ledgerKeyForTarget(f.kind, f.id) : null;
    const stamp = await slotNow(sessionId, seq);
    if (stamp && (await checkTurnIdentity(sessionId, seq, key)).allowed) {
      const cfg = await readCfg(sessionId);
      cfg.featSpeed = [...(cfg.featSpeed || []).filter((s) => s.stamp === stamp && !(s.kind === f.kind && Number(s.id) === Number(f.id))), { kind: f.kind, id: f.id, stamp, feet: 5 * L }];
      await writeCfg(sessionId, cfg);
      out.push({ line: `${pc ? 'Your' : `${f.name}'s`} Speed rises by ${5 * L} feet until the end of this turn.` });
    }
  }
  const sneak = feat(f, 'spell_subterfuge');
  if (pc && sneak && slot && /^(1 )?action$/i.test(lookupSpell(spell)?.castTime || 'action') && (await featUsesLeft(f, sneak)).left && await seqOf(sessionId)) {
    await openWindow(sessionId, 'spell_subterfuge', {});
    out.push({ line: 'Under cover of the spell you could Dash and Hide together as a Bonus Action.' });
  }
  if (same(spell, 'Find Familiar') && BONDS.some((k) => feat(f, k))) {
    const got = await chooseBonds(sessionId, f, choice);
    const missing = BONDS.filter((k) => feat(f, k) && !got[k]);
    if (Object.keys(got).length) out.push({ line: `Your familiar resists ${names(Object.values(got))} damage.` });
    if (missing.length && pc) {
      await openWindow(sessionId, 'familiar_bond', { missing });
      for (const k of missing) out.push({ line: `Choose what your familiar carries: ${feat(f, k).def.magic.familiarTypes.join(', ')}.` });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// At a roll
// ---------------------------------------------------------------------------

/** What the feats add to Concentration: a bonus to the save, or no save at all. */
export async function concentrationFeats(kind, id, spell) {
  const f = await heldMagicFeats(kind, id);
  const c = feat(f, 'conjuration_adept');
  return {
    bonus: c && c.ability && schoolOf(spell) === 'Conjuration' ? modOf(f.scores[c.ability]) : 0,
    unbreakable: !!feat(f, 'boon_of_the_iron_mind'),
  };
}
/** Iron Mind: of the conditions that stop somebody acting, only these two break their Concentration. */
export async function keepsConcentration(kind, id, condition) {
  return !/^(petrified|unconscious)$/i.test(String(condition || '').trim()) && await holdsMagicFeat(kind, id, 'boon_of_the_iron_mind');
}

/** The feat that gives Resistance to this type, or null. */
export async function featResists(kind, id, damageType) {
  if (!damageType) return null;
  const f = await heldMagicFeats(kind, id);
  return f?.feats.find((x) => ['portal_jumper', 'spell_resistant'].includes(x.key) && same(x.choices.damage_type, damageType))?.name || null;
}

/** Feet the feats add to Speed now. */
export async function featSpeed(sessionId, kind, id) {
  const f = await heldMagicFeats(kind, id);
  if (!f) return 0;
  let n = feat(f, 'transmuted_anatomy') ? 5 : 0;
  if (sessionId && feat(f, 'transmutation_adept')) {
    const cfg = await readCfg(sessionId);
    const stamp = cfg.featSpeed?.length ? await slotNow(sessionId, await seqOf(sessionId)) : null;
    n += (cfg.featSpeed || []).filter((s) => s.stamp === stamp && s.kind === kind && Number(s.id) === Number(id)).reduce((a, s) => a + s.feet, 0);
  }
  return n;
}

/** Illusion Adept: checks to see through their illusions are made at Disadvantage. */
export async function illusionDisadvantage(kind, id) { return await holdsMagicFeat(kind, id, 'illusion_adept') ? 'disadvantage' : null; }

/** Divination Adept: a roll that was stepped into. Spent by the first D20 Test of that creature. */
export async function consumePrescience(sessionId, kind, id) {
  if (!sessionId) return null;
  const cfg = await readCfg(sessionId);
  const p = cfg.prescience;
  if (!p || p.kind !== kind || Number(p.id) !== Number(id)) return null;
  delete cfg.prescience;
  await writeCfg(sessionId, cfg);
  return { mode: p.mode, reason: 'Prescient Intervention' };
}

/** The ways the feats tilt a check or a save. */
export async function featRollEffects(sessionId, kind, id, { kind: rollKind, against = null } = {}) {
  const modes = [];
  const seen = await consumePrescience(sessionId, kind, id);
  if (seen) modes.push(seen);
  if (rollKind === 'save' && /polymorph|shape|transform|petrif/i.test(String(against || '')) && !/petrif/i.test(String(against)) && await holdsMagicFeat(kind, id, 'transmuted_anatomy')) modes.push({ mode: 'advantage', reason: 'Transmuted Anatomy' });
  return { modes };
}
/** A die that joins an ability check: Smooth Talker, Knowledge from the Dead. */
export async function featCheckDie(kind, id, { kind: rollKind, name } = {}) {
  if (rollKind !== 'skill') return null;
  const f = await heldMagicFeats(kind, id);
  const x = f?.feats.find((y) => y.def.magic.checkDie?.includes(low(name)));
  return x ? { label: x.name, dice: '1d4' } : null;
}

/** Familiar Friend's Helpful Friend on one check. { applies, reason } */
export async function helpfulFriend(sessionId, characterId, kind, name) {
  const f = await heldMagicFeats('player', characterId);
  const x = feat(f, 'familiar_friend');
  if (!x) return { applies: false, reason: 'the player does not have the Familiar Friend feat' };
  if (kind !== 'skill') return { applies: false, reason: 'Helpful Friend answers a check with a skill they are proficient in' };
  const { computePcModifier } = await import('./rollRequestService.js');
  if (!computePcModifier(f.row, 'skill', name)?.proficient) return { applies: false, reason: `they are not proficient in ${name}` };
  const fam = await familiarOf(sessionId, 'player', characterId);
  if (!fam || !(await near(sessionId, asWho(fam), { kind: 'player', id: characterId }, 5))) return { applies: false, reason: 'their familiar is not within 5 feet' };
  const { left, max } = await featUsesLeft(f, x);
  if (!left) return { applies: false, reason: `Helpful Friend is spent (${max} of ${max}) until a long rest` };
  await countFeatUse('player', characterId, useKey(x));
  return { applies: true, effect: 'advantage', bonus: 0, reason: `Helpful Friend (${fam.name})` };
}

/** A companion or an enemy has just failed a save: kept so that a die added afterwards can still answer it. */
export async function noteFailedSave(sessionId, r) {
  if (!sessionId || !r) return;
  const cfg = await readCfg(sessionId);
  cfg.lastFailedSave = r;
  await writeCfg(sessionId, cfg);
}

// ---------------------------------------------------------------------------
// Said with the die
// ---------------------------------------------------------------------------

const WORDS = [
  ['moment', String.raw`moment of prescience|prescience`], ['reweave', String.raw`reweave(?: fate)?`], ['omens', String.raw`(?:arcane )?omens?|premonition`],
  ['anatomy', String.raw`(?:transmuted )?anatomy|steadfast body`], ['resist', String.raw`(?:spell )?resist(?:ant)?|magic defiance|defiance`], ['surge', String.raw`power surge|surge|overload`],
  ['dice', String.raw`hit (?:point )?dic?e|fueled evocation|fuel`], ['eruption', String.raw`erupt(?:ion)?|spell overload`], ['beacon', String.raw`(?:healing )?beacon`],
];
const NUMS = String.raw`\d{1,3}(?:\s*(?:,|and|\+|\s)\s*\d{1,3})*`;
const PART = `(?:i\\s+)?(?:use|spend|cast|with|and|add)?\\s*(?:my|the)?\\s*(?:${WORDS.map(([, w]) => w).join('|')})\\b\\s*[,;:-]?\\s*(?:${NUMS})?`;
const SAID = new RegExp(String.raw`^\s*(${NUMS})?\s*[,;:.-]?\s*(${PART}(?:\s*[,;+]?\s*(?:and\s+)?${PART})*)\s*[.!]?\s*$`, 'i');
const numbersIn = (s) => (String(s || '').match(/\d+/g) || []).map(Number);

/** "18, surge, hit dice 5 and 3" → { numbers: [18], spends: [{ how: 'surge', dice: [] }, { how: 'dice', dice: [5,3] }] }, or null. */
export function parseFeatSpend(action) {
  const m = String(action || '').match(SAID);
  if (!m) return null;
  const spends = [];
  const one = new RegExp(`(${WORDS.map(([, w]) => w).join('|')})\\b\\s*[,;:-]?\\s*(${NUMS})?`, 'gi');
  for (const p of m[2].matchAll(one)) {
    // "spell overload" is the boon; "overload" alone is the surge.
    const how = /^spell overload$/i.test(p[1]) ? 'eruption' : WORDS.find(([, w]) => new RegExp(`^(?:${w})$`, 'i').test(p[1]))?.[0];
    if (how) spends.push({ how, dice: numbersIn(p[2]) });
  }
  return spends.length ? { numbers: numbersIn(m[1]), spends } : null;
}

const diceIn = (text) => [...String(text || '').matchAll(/(\d*)d(\d+)/g)].flatMap((m) => Array.from({ length: Number(m[1] || 1) }, () => Number(m[2])));

/** Their unspent Hit Point Dice, largest first: ['d10', 'd8']. */
async function diceLeft(f) {
  const { unspentHitDice } = await import('./restTimeService.js');
  return unspentHitDice(f.kind, f.id);
}
/** Check up to two reported Hit Point Dice against what is left. { dice, total } or { bad }. */
async function readHitDice(f, dice) {
  const left = await diceLeft(f);
  if (!dice.length || dice.length > 2) return { bad: 'Send one or two Hit Point Dice, like "hit dice 5 and 3".' };
  if (dice.length > left.length) return { bad: left.length ? `You have only ${left.length} Hit Point Die left.` : 'You have no Hit Point Dice left.' };
  const wrong = dice.findIndex((n, i) => n < 1 || n > Number(left[i].slice(1)));
  return wrong >= 0 ? { bad: `A ${left[wrong]} cannot show ${dice[wrong]}.` } : { dice, total: dice.reduce((a, b) => a + b, 0) };
}
const spendDiceOf = async (f, n) => (await import('./activeSpellService.js')).spendDice({ kind: f.kind, id: f.id }, n);

/** The waiting damage or healing these words could join: { slot, spell, dice, heals, cast } or null. */
function waitingEffect(cfg) {
  const e = cfg.pendingSpellEffect;
  if (e && !e.species) return { slot: 'pendingSpellEffect', spell: e.spell, dice: diceIn(e.spec), heals: e.kind === 'healing', cast: !!e.slotCast };
  const d = cfg.pendingDamage;
  if (d?.pending?.spellAttack) {
    const spell = d.pending.weapon;
    const last = cfg.lastPlayerCast;
    return { slot: 'pendingDamage', spell, dice: diceIn(d.diceText), heals: false, cast: !!last?.slot && same(last.spell, spell) };
  }
  if (cfg.pendingHeal) return { slot: 'pendingHeal', spell: cfg.pendingHeal.feature, dice: diceIn(cfg.pendingHeal.dice), heals: true, cast: false };
  return null;
}
async function addFlat(sessionId, slot, n) {
  const cfg = await readCfg(sessionId);
  if (slot === 'pendingSpellEffect') cfg.pendingSpellEffect.flat = (Number(cfg.pendingSpellEffect.flat) || 0) + n;
  else cfg.pendingDamage.pending.featureDamageBonus = (Number(cfg.pendingDamage.pending.featureDamageBonus) || 0) + n;
  await writeCfg(sessionId, cfg);
}

/**
 * Settle what the player says with their die. `testWaiting(cfg, dice)` is
 * diceSpendService's reading of the d20 that waits. The shape spendOnDice returns:
 * { action, line }, or { hold, prompt } with nothing spent.
 */
export async function declareOnDice(sessionId, characterId, action, testWaiting) {
  const ask = parseFeatSpend(action);
  if (!ask) return null;
  const f = await heldMagicFeats('player', characterId);
  const bySpell = ask.spends.some((s) => ['moment', 'reweave'].includes(s.how));
  if (!f && !bySpell) return null;
  let numbers = ask.numbers;
  const lines = [];
  for (const s of ask.spends) {
    const r = await declareOne(sessionId, characterId, f, s, numbers, testWaiting);
    if (!r) return null;
    if (r.hold) return lines.length ? { action: numbers.join(' and '), line: [...lines, r.prompt].join(' ') } : r;
    numbers = r.numbers || numbers;
    if (r.line) lines.push(r.line);
  }
  return { action: numbers.join(' and '), line: lines.join(' ') };
}

const hold = (prompt) => ({ hold: true, prompt });
const ADDS = {
  omens: { feat: 'arcane_omens', sides: 4, reaction: true, what: 'a saving throw' },
  anatomy: { feat: 'transmuted_anatomy', sides: 4, reaction: true, con: true, what: 'a Constitution saving throw' },
  resist: { feat: 'spell_resistant', sides: 6, reaction: false, magic: true, what: 'a saving throw against magic' },
};

async function declareOne(sessionId, characterId, f, s, numbers, testWaiting) {
  const cfg = await readCfg(sessionId);
  const said = numbers.join(' and ');
  if (s.how === 'moment' || s.how === 'reweave') return bendTheDie(sessionId, characterId, s, numbers, cfg, testWaiting);

  const add = ADDS[s.how];
  if (add) {
    const x = feat(f, add.feat);
    if (!x) return null;
    if (!numbers.length || s.dice.length !== 1) return hold(`Send the d20 and the d${add.sides} together, like "7, ${s.how} 3".`);
    if (s.dice[0] < 1 || s.dice[0] > add.sides) return hold(`A d${add.sides} cannot show ${s.dice[0]}.`);
    const test = await testWaiting(cfg, numbers);
    const save = test?.slot === 'pendingConcentration' || (test?.slot === 'pendingRoll' && cfg.pendingRoll.kind === 'save');
    if (!save || (add.con && test.slot === 'pendingRoll' && !/^con/i.test(cfg.pendingRoll.name))) return { numbers, line: `${x.name} answers ${add.what} only, so nothing is spent.` };
    if (add.magic && !(await againstMagic(cfg, test))) return { numbers, line: `${x.name} answers a spell or other magic only, so nothing is spent.` };
    if (!test.fails) return { numbers, line: `The ${test.die} is enough. Nothing is spent.` };
    if (test.die === 1) return { numbers, line: 'A natural 1 fails whatever is added to it, so nothing is spent.' };
    const { left, max } = await featUsesLeft(f, x);
    if (!left) return { numbers, line: `${spent(x, max)}. The ${said} stands.` };
    const block = add.reaction ? await reactionBlock(sessionId, f) : null;
    if (block) return { numbers, line: `You cannot use ${x.name}: ${block}. The ${said} stands.` };
    if (add.reaction) await takeReaction(sessionId, f);
    await countFeatUse('player', characterId, useKey(x));
    const fresh = await readCfg(sessionId);
    const field = test.slot === 'pendingRoll' ? 'bendLuck' : 'extra';
    fresh[test.slot][field] = (Number(fresh[test.slot][field]) || 0) + s.dice[0];
    await writeCfg(sessionId, fresh);
    return { numbers, line: `${x.name} adds ${s.dice[0]} to your save (${left - 1} of ${max} left).` };
  }

  const w = waitingEffect(cfg);
  if (s.how === 'dice') {
    const life = !numbers.length && openNow(cfg, 'necromancy_adept');
    if (life && feat(f, 'necromancy_adept')) return drawLife(sessionId, f, s.dice, life);
    const x = feat(f, 'evocation_adept');
    if (!x || !w || w.heals) return null;
    if (!numbers.length) return hold('Send the damage first, then the dice, like "18, hit dice 5 and 3".');
    if (schoolOf(w.spell) !== 'Evocation') return { numbers, line: `${x.name} feeds Evocation spells only, so nothing is spent.` };
    const stamp = await slotNow(sessionId, await seqOf(sessionId));
    if (stamp && cfg.fueledTurn === stamp) return { numbers, line: 'You have fed a spell this turn already, so nothing is spent.' };
    const got = await readHitDice(f, s.dice);
    if (got.bad) return hold(got.bad);
    await spendDiceOf(f, got.dice.length);
    await addFlat(sessionId, w.slot, got.total);
    const fresh = await readCfg(sessionId);
    if (stamp) fresh.fueledTurn = stamp;
    await writeCfg(sessionId, fresh);
    return { numbers, line: `You feed the spell ${got.dice.length === 1 ? 'a Hit Point Die' : 'two Hit Point Dice'}: ${got.total} more damage.` };
  }
  if (s.how === 'surge') {
    const x = feat(f, 'arcane_overload');
    if (!x) return null;
    if (!numbers.length || !w || w.heals || schoolOf(w.spell) !== 'Evocation') return { numbers, line: `${x.name} goes with the damage of an Evocation spell, so nothing is spent.` };
    const { left, max } = await featUsesLeft(f, x);
    if (!left) return { numbers, line: `${spent(x, max)}.` };
    await countFeatUse('player', characterId, useKey(x));
    await addFlat(sessionId, w.slot, f.pb);
    return { numbers, line: `Power surges through the spell: ${f.pb} more damage.` };
  }
  // Every die has to be on the table for a 1 or a 2 to be seen.
  const raise = (dice) => dice.map((n) => (n <= 2 ? 3 : n));
  const each = (dice) => dice.length === w.dice.length && [...dice].sort((a, b) => b - a).every((n, i) => n >= 1 && n <= [...w.dice].sort((a, b) => b - a)[i]);
  if (s.how === 'eruption') {
    const x = feat(f, 'boon_of_erupting_spellpower');
    if (!x) return null;
    if (!w || w.heals || !w.cast) return { numbers, line: 'That goes with the damage of a spell cast with a slot, so nothing is spent.' };
    if (!each(numbers)) return hold(`Send each die on its own (${w.dice.length} of them), then "eruption", so every 1 and 2 can count as a 3.`);
    if (!(await featUsesLeft(f, x)).left) return { numbers: [numbers.reduce((a, b) => a + b, 0)], line: 'Your spellpower has erupted already: it returns when you next roll initiative or rest.' };
    await countFeatUse('player', characterId, useKey(x));
    const fresh = await readCfg(sessionId);
    if (w.slot === 'pendingSpellEffect') fresh.pendingSpellEffect.fells = true; else fresh.pendingDamage.pending.fells = true;
    await writeCfg(sessionId, fresh);
    return { numbers: [raise(numbers).reduce((a, b) => a + b, 0)], line: `Your spellpower erupts: the dice come to ${raise(numbers).reduce((a, b) => a + b, 0)}, and whoever it hurts is thrown down.` };
  }
  if (s.how === 'beacon') {
    if (cfg.pendingHitDice && !w) return await healingBeacon(sessionId, { kind: 'player', id: characterId }) ? { numbers: raise(numbers), line: 'Your familiar\'s warmth lifts the low dice to 3.' } : { numbers, line: 'No familiar\'s warmth reaches you here.' };
    if (!w?.heals) return null;
    if (!(await healingBeacon(sessionId, { kind: 'player', id: characterId }))) return { numbers, line: 'No familiar\'s warmth reaches you here.' };
    if (!each(numbers)) return hold(`Send each die on its own (${w.dice.length} of them), then "beacon", so every 1 and 2 can count as a 3.`);
    return { numbers: [raise(numbers).reduce((a, b) => a + b, 0)], line: `Your familiar's warmth lifts the low dice: ${raise(numbers).reduce((a, b) => a + b, 0)}.` };
  }
  return null;
}

/** Is the save that waits one against a spell or other magic? */
async function againstMagic(cfg, test) {
  if (test.slot === 'pendingConcentration') return false;
  const p = cfg.pendingRoll;
  if (['pendingEnemySpellEffect', 'pendingRetaliation', 'pendingCounteredCast', 'pendingDisplay'].some((k) => cfg[k]?.key && cfg[k].key === p.effectKey)) return true;
  return /spell|magic|curse|hex|enchant|arcane/i.test(`${p.looks || ''} ${p.advantageReason || ''}`);
}

/** Necromancy Adept: life out of Hit Point Dice, right after the spell. */
async function drawLife(sessionId, f, dice, w) {
  const got = await readHitDice(f, dice);
  if (got.bad) return hold(got.bad);
  await spendDiceOf(f, got.dice.length);
  await closeWindow(sessionId, 'necromancy_adept');
  const { applyHealing } = await import('./spellCastService.js');
  const back = await applyHealing({ kind: 'player', id: f.id, name: f.name }, got.total + w.level, 'Life Manipulation', { over: false });
  await tell(sessionId, `${f.name} spent ${got.dice.length} Hit Point ${got.dice.length === 1 ? 'Die' : 'Dice'} after the Necromancy spell and regained ${back} hit points.`);
  return hold(`Life runs back into you: ${got.total} + ${w.level}, and you regain ${back} hit points. ${got.dice.length === 1 ? 'The die is' : 'The dice are'} spent. What do you do?`);
}

/** Pay for a reaction spell playerSpellReady called ready: a feat's own cast when it has one, else the slot. */
export async function payReady(characterId, spell, ready) {
  if (ready.free) return !!(await featFreeCast('player', characterId, spell, ready.level, { free: true })).free;
  return !!(await (await import('./spellCastService.js')).spendSpellSlot(characterId, null, true, null, ready.level)).ok;
}

/** Moment of Prescience and Reweave Fate: said by the player over a d20 of their own that fails. */
async function bendTheDie(sessionId, characterId, s, numbers, cfg, testWaiting) {
  const spell = s.how === 'moment' ? 'Moment of Prescience' : 'Reweave Fate';
  const { playerSpellReady } = await import('./reactionOfferService.js');
  const ready = await playerSpellReady(characterId, spell, s.how === 'moment' ? 8 : 7);
  if (!ready.ok && /not known/.test(ready.reason)) return null;
  const said = numbers.join(' and ');
  if (!numbers.length) return hold(s.how === 'moment' ? 'Send the d20 that failed with it, like "4, moment of prescience".' : 'Send the d20 that failed and two new ones, like "4, reweave 12 and 17".');
  const test = await testWaiting(cfg, numbers);
  if (!test) return { numbers, line: `${spell} answers a d20 of yours that fails, so nothing is spent.` };
  if (!test.fails) return { numbers, line: `The ${test.die} is enough. Nothing is spent.` };
  if (!ready.ok) return { numbers, line: `You cannot cast ${spell}: ${ready.reason}. The ${said} stands.` };
  if (s.how === 'reweave' && (s.dice.length !== 2 || s.dice.some((d) => d < 1 || d > 20))) return hold(`${spell} rolls again with Advantage: send two new d20s, like "${said}, reweave 12 and 17".`);
  const row = await dbGet('SELECT id, name FROM characters WHERE id = ?', [characterId]);
  const block = await reactionBlock(sessionId, row);
  if (block) return { numbers, line: `You cannot cast ${spell}: ${block}. The ${said} stands.` };
  const paid = await payReady(characterId, spell, ready);
  if (!paid) return { numbers, line: `You have no slot for ${spell}. The ${said} stands.` };
  await takeReaction(sessionId, row);
  await tell(sessionId, `${row.name} cast ${spell} (${ready.free ? 'a feat\'s own casting' : `a level ${ready.level} slot`} and their reaction) on their own failed roll.`);
  const both = (n) => (numbers.length > 1 ? [n, n] : [n]);
  if (s.how === 'moment') return { numbers: both(20), line: `You saw it a heartbeat early: the die becomes a 20.${ready.free ? '' : ` A level ${ready.level} slot is spent.`}` };
  const best = Math.max(...s.dice);
  const now = await testWaiting(await readCfg(sessionId), both(best));
  if (now && !now.fails) await askTemp(sessionId, characterId, { kind: 'player', id: characterId, name: 'you' });
  return { numbers: both(best), line: `You pull the thread and roll again: the ${best} stands.${ready.free ? '' : ` A level ${ready.level} slot is spent.`}` };
}
async function askTemp(sessionId, characterId, who) {
  const { postReactionDie } = await import('./playerReactionDiceService.js');
  await postReactionDie(sessionId, { kind: 'feat_die', characterId, label: 'Reweave Fate', dice: '6d10', data: { use: 'temp', who },
    prompt: `🎲 Roll 6d10 for the temporary hit points Reweave Fate gives ${who.name} and send the total.` });
}

// ---------------------------------------------------------------------------
// [FEAT_USE], and Reweave Fate on somebody else
// ---------------------------------------------------------------------------

const no = (reason) => ({ success: false, reason });
const done = (x, line, fact = null) => ({ success: true, feat: x.name, house: true, line, fact: fact || line });

/** Somebody else's failed save still fresh: { roll, who } or null. */
async function failedSaveOf(context, who) {
  const cfg = await readCfg(context.sessionId);
  const r = cfg.lastFailedSave;
  return r && same(r.actor, who.name) ? r : null;
}
/** A failed save turned into a pass: the condition it let in goes. Damage already taken stays, and is said. */
async function undoFailure(context, who, r) {
  const { dbAll } = await import('../database.js');
  const { clearSpellRow } = await import('./enemySpellService.js');
  let freed = null;
  if (['companion', 'enemy', 'player'].includes(who.kind)) {
    const rows = await dbAll('SELECT * FROM spell_effects WHERE target_kind = ? AND target_id = ? ORDER BY id DESC', [who.kind, who.id]);
    const row = rows.find((x) => !r.spell || same(x.spell, r.spell));
    if (row) { await clearSpellRow(row); freed = row.condition_name; }
  }
  const cfg = await readCfg(context.sessionId);
  delete cfg.lastFailedSave;
  await writeCfg(context.sessionId, cfg);
  return freed;
}

/** Reweave Fate cast on a companion, a friend or an enemy who has just failed a save. */
export async function reweaveOther(context, targetName, { level, pay }) {
  const { whoIs } = await import('./activeSpellService.js');
  const who = await whoIs(context, await seqOf(context.sessionId), targetName);
  if (!who || who.kind === 'player') return no('the player says Reweave Fate with their own die, like "4, reweave 12 and 17"');
  const r = await failedSaveOf(context, who);
  if (!r) return no(`${who.name} has not just failed a roll`);
  const { roll } = await import('../utils/rng.js');
  const dice = roll(20, 2, { reason: `Reweave Fate: ${who.name}` }).rolls;
  const die = Math.max(...dice);
  const total = die + (Number(r.modifier) || (Number(r.total) || 0) - (Number(r.takenDie) || 0));
  const passes = die !== 1 && (die === 20 || total >= Number(r.dc));
  await pay();
  const freed = passes ? await undoFailure(context, who, r) : null;
  if (passes) await askTemp(context.sessionId, context.characterId, { kind: who.kind, id: who.id, name: who.name });
  return { success: true, house: true, line: `${who.name} rolls again and ${passes ? `this time it holds${freed ? `: no longer ${freed}` : ''}` : 'it fails all the same'}.`,
    fact: `Reweave Fate at level ${level}: ${who.name} rolled again with Advantage (${dice.join(' and ')}, total ${total}) and ${passes ? 'succeeds' : 'still fails'}${passes && !freed ? '. Hit points already lost to the failed roll are not given back by the engine' : ''}` };
}

export async function useMagicFeat(context, reg, parsed = {}) {
  const f = await heldMagicFeats('player', context.characterId);
  const x = feat(f, reg.key);
  if (!x) return no(`${f?.name || 'the player'} does not have the ${reg.name} feat`);
  const { sessionId } = context;
  const seq = await seqOf(sessionId);
  const cfg = await readCfg(sessionId);
  const uses = await featUsesLeft(f, x);
  const { whoIs, giveTemp } = await import('./activeSpellService.js');
  const me = { kind: 'player', id: f.id, name: f.name };
  const target = parsed.Target ? await whoIs(context, seq, parsed.Target) : null;
  const spendUse = () => countFeatUse('player', f.id, useKey(x));

  switch (x.key) {
    case 'arcane_artist': {
      if (!openNow(cfg, x.key)) return no('it answers an Illusion spell they have just cast');
      if (!uses.left) return no(spent(x, uses.max));
      if (!target || target.kind !== 'companion') return no('Target= must be one ally in the party, not themselves');
      if (!(await near(sessionId, me, target, 30))) return no(`${target.name} is more than 30 feet away`);
      const { grantHeroicInspiration } = await import('./rollRequestService.js');
      const got = await grantHeroicInspiration('companion', target.id);
      if (got.alreadyHeld) return no(`${target.name} holds Heroic Inspiration already`);
      await spendUse(); await closeWindow(sessionId, x.key);
      return done(x, `${target.name} takes heart from it and gains Heroic Inspiration.`);
    }
    case 'arcane_infiltrator': {
      const { dispatchParsedMarker } = await import('./markerPipeline.js');
      const r = (await dispatchParsedMarker('DODGE', { Target: f.name, Bonus: true }, context))?.result;
      return r?.success ? done(x, 'You slip into a guard as you move: attacks against you have Disadvantage until your next turn.', `${f.name} took the Dodge action as a Bonus Action`) : no(r?.reason || 'there is no fight to Dodge in');
    }
    case 'arcane_omens': {
      if (!target || target.kind === 'player') return no('for their own save the player says it with the die, like "7, omens 3"');
      const r = await failedSaveOf(context, target);
      if (!r) return no(`${target.name} has not just failed a saving throw`);
      if (Number(r.takenDie) === 1) return no('a natural 1 fails whatever is added to it');
      if (!uses.left) return no(spent(x, uses.max));
      if (!(await near(sessionId, me, target, 30))) return no(`${target.name} is more than 30 feet away`);
      const block = await reactionBlock(sessionId, f);
      if (block) return no(block);
      await takeReaction(sessionId, f); await spendUse();
      const { postReactionDie } = await import('./playerReactionDiceService.js');
      await postReactionDie(sessionId, { kind: 'feat_die', characterId: f.id, label: x.name, dice: '1d4', data: { use: 'omens', who: { kind: target.kind, id: target.id, name: target.name }, roll: r },
        prompt: `🎲 Roll 1d4 for your premonition and send it: it is added to ${target.name}'s saving throw.` });
      return done(x, `You felt it coming for ${target.name}.`, `${f.name} uses a Reaction on ${target.name}'s failed save; the engine is asking for the 1d4. Do not say how it ends yet`);
    }
    case 'arcane_undertaker': {
      if (!uses.left) return no(spent(x, uses.max));
      const down = target && (target.kind === 'companion' ? await dbGet('SELECT companion_current_hp AS hp FROM companions WHERE id = ?', [target.id]) : target.kind === 'ally' || target.kind === 'enemy' ? { hp: target.row?.currentHp ?? target.row?.current_hp } : null);
      if (target && down && Number(down.hp) > 0) return no(`${target.name} is not at 0 hit points`);
      if (!parsed.Target) return no('Target= must be the creature at 0 hit points they stabilized');
      const { grantHeroicInspiration } = await import('./rollRequestService.js');
      const got = await grantHeroicInspiration('player', f.id);
      if (got.alreadyHeld) return no('they hold Heroic Inspiration already');
      await spendUse();
      return done(x, 'You have stood at that door before. You gain Heroic Inspiration.');
    }
    case 'portal_jumper': {
      if (!uses.left) return no(spent(x, uses.max));
      if (!parsed.Target) return no('Target= must be the place they step to');
      if (seq) {
        const stamp = await slotNow(sessionId, seq);
        if (stamp && cfg.portalTurn === stamp) return no('it works once a turn');
        const mv = await import('./movementService.js');
        const { ledgerKeyForPlayer, checkTurnIdentity } = await import('./turnLedgerService.js');
        const key = await ledgerKeyForPlayer(f.id);
        const turn = await checkTurnIdentity(sessionId, seq, key);
        if (!turn.allowed) return no(turn.reason);
        if (await mv.isSpeedZero(sessionId, 'player', f.id)) return no('they have no movement to spend (speed 0)');
        const budget = await mv.moveBudget(sessionId, seq, key);
        const left = budget ? await mv.speedFor(sessionId, 'player', f.id) * (budget.dashed ? 2 : 1) - budget.spent : 15;
        if (left < 15) return no(`it takes 15 feet of movement and they have ${left}`);
        const zones = await mv.readZones(sessionId, seq);
        const to = mv.normalizeZone(parsed.Target);
        if (zones?.zones.includes(to)) {
          const feet = mv.distanceBetweenZones(zones, mv.positionOf(zones, key), to);
          const gap = typeof feet === 'object' ? feet?.feet : feet;
          if (gap != null && gap > 15) return no(`${parsed.Target} is ${gap} feet away and the step reaches 15`);
          zones.positions = { ...zones.positions, [key]: to };
          await mv.writeZones(sessionId, seq, zones);
        }
        await mv.spendMove(sessionId, seq, key, 15);
        const fresh = await readCfg(sessionId); fresh.portalTurn = stamp; await writeCfg(sessionId, fresh);
      }
      await spendUse();
      return done(x, `You step through a gap that was not there and out again, up to 15 feet away (${uses.left - 1} of ${uses.max} left).`, `${f.name} teleported to ${parsed.Target}, up to 15 ft, for 15 ft of movement; nobody gets an opportunity attack for it`);
    }
    case 'abjuration_adept': {
      const w = openNow(cfg, x.key);
      if (!w) return no('it answers an Abjuration spell they have just cast with a slot');
      const who = target || me;
      if (!(await near(sessionId, me, who, 30))) return no(`${who.name} is more than 30 feet away`);
      await giveTemp(who, w.temp); await closeWindow(sessionId, x.key);
      return done(x, `The ward settles on ${who.kind === 'player' ? 'you' : who.name}: ${w.temp} temporary hit points.`);
    }
    case 'divination_adept': {
      const mode = /dis/i.test(String(parsed.Option || '')) ? 'disadvantage' : /adv/i.test(String(parsed.Option || '')) ? 'advantage' : null;
      if (!target || !mode) return no('it needs Target= and Option="advantage" or Option="disadvantage"');
      if (target.kind === 'ally') return no('the engine rolls no tests for that creature that this could change');
      if (!uses.left) return no(`${x.name} is spent until a long rest or a Divination spell cast with a slot`);
      if (!(await near(sessionId, me, target, 60))) return no(`${target.name} is more than 60 feet away`);
      const block = await reactionBlock(sessionId, f);
      if (block) return no(block);
      await takeReaction(sessionId, f); await spendUse();
      const fresh = await readCfg(sessionId);
      const waits = target.kind === 'player' ? (fresh.pendingRoll ? 'pendingRoll' : fresh.pendingAttack?.attackerKind === 'player' ? 'pendingAttack' : null) : null;
      const { mergeAdvantageState } = await import('./conditionService.js');
      if (waits) { const k = waits === 'pendingRoll' ? 'advantage' : 'mode'; fresh[waits][k] = mergeAdvantageState(fresh[waits][k] === 'normal' ? null : fresh[waits][k], mode); }
      else fresh.prescience = { kind: target.kind, id: target.id, mode };
      await writeCfg(sessionId, fresh);
      return done(x, `You step into the moment: ${target.kind === 'player' ? 'your' : `${target.name}'s`} next roll has ${mode === 'advantage' ? 'Advantage' : 'Disadvantage'}.`);
    }
    case 'spell_subterfuge': {
      if (!openNow(cfg, x.key)) return no('it answers a spell with a casting time of an action, just cast with a slot');
      if (!uses.left) return no(spent(x, uses.max));
      const { dispatchParsedMarker } = await import('./markerPipeline.js');
      const dash = (await dispatchParsedMarker('DASH', { Target: f.name, Bonus: true }, context))?.result;
      if (!dash?.success) return no(dash?.reason || 'there is no turn to Dash in');
      await spendUse(); await closeWindow(sessionId, x.key);
      const hide = (await dispatchParsedMarker('HIDE', { Target: f.name }, context))?.result;
      return done(x, 'You run and vanish in the same breath: Dash and Hide for your Bonus Action.', `${f.name} took Dash and Hide as one Bonus Action${hide?.pending ? '; the engine is asking for the Stealth roll, so do not say whether they are hidden' : hide?.success ? '' : `; the Hide failed: ${hide?.reason || 'refused'}`}`);
    }
    case 'elemental_familiar':
    case 'otherworldly_familiar': {
      const w = openNow(cfg, 'familiar_bond');
      if (parsed.Type && w?.missing?.includes(x.key)) {
        const got = await chooseBonds(sessionId, f, parsed.Type);
        if (!got[x.key]) return no(`Type= must be one of ${x.def.magic.familiarTypes.join(', ')}`);
        return done(x, `Your familiar carries ${got[x.key]}, and resists it.`);
      }
      return x.key === 'elemental_familiar' ? burst(context, f, x, seq, parsed) : no('its type is chosen when Find Familiar is cast; the rest is always on');
    }
    case 'necromancy_adept': return no('the player rolls the dice and sends them, like "hit dice 5 and 3", right after the spell');
    case 'evocation_adept': case 'arcane_overload': case 'boon_of_erupting_spellpower':
      return no('the player says it with the damage they report');
    case 'transmuted_anatomy': case 'spell_resistant': return no('the player says it with the die of the failed save');
    case 'familiar_friend': return no('write Feat="Helpful Friend" on the ROLL_REQUEST');
    default: return no(`${x.name} is always on: the engine applies it`);
  }
}

/** Elemental Familiar's burst: the caster's Bonus Action, the familiar's Reaction, the engine's dice (the familiar is an ally). */
async function burst(context, f, x, seq, parsed) {
  const { sessionId } = context;
  const fam = await familiarOf(sessionId, 'player', f.id);
  if (!fam) return no('they have no familiar here');
  const type = fam.flags?.bonds?.elemental_familiar;
  if (!type) return no('no energy was chosen when Find Familiar was cast');
  if (!(await near(sessionId, { kind: 'player', id: f.id }, asWho(fam), 120))) return no(`${fam.name} is more than 120 feet away`);
  const act = await import('./activeSpellService.js');
  const wanted = `${parsed.Targets || ''},${parsed.Target || ''}`.split(',').map((t) => t.trim()).filter(Boolean);
  const targets = [];
  for (const n of wanted) { const w = await act.whoIs(context, seq, n); if (w && !(w.kind === 'ally' && w.id === fam.id) && !targets.some((t) => t.kind === w.kind && t.id === w.id) && await near(sessionId, asWho(fam), w, 5)) targets.push(w); }
  if (!targets.length) return no('Targets= must name whoever is within 5 feet of the familiar');
  if (seq) {
    const { hasReactionAvailable, useReaction } = await import('./reactionService.js');
    if (!(await hasReactionAvailable(sessionId, seq, fam.name))) return no(`${fam.name} has used its Reaction`);
    const why = await act.pay(sessionId, seq, { kind: 'player', id: f.id }, 'bonus', x.name);
    if (why) return no(why);
    await useReaction(sessionId, seq, fam.name);
  }
  const { spellProfileFor } = await import('./combatStatsService.js');
  const base = spellProfileFor({ ability_scores: f.scores, level: f.level }, f.className, f.subclass);
  const chosen = abilityIn(feat(f, 'familiar_friend')?.choices);
  const mod = chosen ? modOf(f.scores[chosen]) : base?.modifier || 0;
  const dc = 8 + mod + f.pb;
  const { roll } = await import('../utils/rng.js');
  const total = roll(4, 2, { reason: x.name }).total;
  const { addCondition } = await import('./conditionService.js');
  const a = { id: null, name: 'Elemental Burst', caster: { kind: 'ally', id: fam.id, name: fam.name }, dc, data: {} };
  const said = [];
  for (const who of targets) {
    const save = await act.saveOf(context, seq, a, who, 'dex', { harm: { dice: '2d4', type, onSave: 'none' }, fells: true });
    if (save.pending) { said.push('you must make a Dexterity saving throw'); continue; }
    if (save.success) { said.push(`${who.name} is clear of it`); continue; }
    const got = await act.hurt(sessionId, { seq, type, caster: a.caster, spell: a.name, characterId: context.characterId }, who, total);
    const falls = !got.killed && who.kind !== 'ally' && await mediumOrLess(who) && (await addCondition(who.kind, who.id, 'prone')).success;
    said.push(`${who.name} takes ${got.applied} ${type} damage${got.killed ? ' and dies' : falls ? ' and is knocked down' : ''}`);
  }
  return done(x, `${fam.name} bursts with ${type}: ${said.join('; ')}.`);
}
/** Medium or smaller, by the record; somebody nobody has measured is Medium. */
async function mediumOrLess(who) {
  if (who.kind !== 'enemy') return true;
  const row = await dbGet('SELECT name, stats_json FROM combat_enemies WHERE id = ?', [who.id]);
  let size = safeParse(row?.stats_json, null)?.size;
  if (!size) size = (await (await import('./bestiaryLookupService.js')).lookupBestiaryFull(row?.name).catch(() => null))?.size;
  const { sizeIndex } = await import('./featMechanicsService.js');
  return (sizeIndex(size) ?? 2) <= 2;
}

/** Moment of Prescience by a companion, on a save of their own that failed: the die becomes a 20. */
export async function momentForCompanion(context, who, { level, pay }) {
  const r = await failedSaveOf(context, who);
  if (!r) return no(`${who.name} has not just failed a roll`);
  await pay();
  const freed = await undoFailure(context, who, r);
  return { success: true, house: true, line: `${who.name} saw it a heartbeat early, and the failure never happens${freed ? `: no longer ${freed}` : ''}.`,
    fact: `Moment of Prescience at level ${level}: ${who.name}'s failed save counts as a 20 and succeeds${freed ? '' : '. Hit points already lost to the failed roll are not given back by the engine'}` };
}

/** What the ask for a die adds: the feats and reaction spells that could be said with it. Never whether they are needed. */
/** One or two Hit Point Dice the player says they rolled, checked against what is left: { dice, total } or { bad }. */
export const checkHitDice = (kind, id, dice) => readHitDice({ kind, id }, dice);

export async function declareHints(sessionId, characterId) {
  const cfg = await readCfg(sessionId);
  const f = await heldMagicFeats('player', characterId);
  const save = cfg.pendingConcentration?.dcs?.length || (cfg.pendingRoll?.kind === 'save');
  const d20 = save || (cfg.pendingRoll && cfg.pendingRoll.bank !== 'perception') || cfg.pendingAttack?.attackerKind === 'player';
  const out = [];
  if (save && f) {
    for (const [word, a] of Object.entries(ADDS)) {
      const x = feat(f, a.feat);
      if (!x || !(await featUsesLeft(f, x)).left) continue;
      if (a.con && cfg.pendingRoll && !cfg.pendingConcentration && !/^con/i.test(cfg.pendingRoll.name)) continue;
      if (a.magic && !(await againstMagic(cfg, { slot: cfg.pendingRoll ? 'pendingRoll' : 'pendingConcentration' }))) continue;
      out.push(`${x.name}: if it is not enough, send your roll, the word ${word}, then a d${a.sides}.`);
    }
  }
  if (d20) {
    const { playerSpellReady } = await import('./reactionOfferService.js');
    if ((await playerSpellReady(characterId, 'Moment of Prescience', 8)).ok) out.push('Moment of Prescience: send your roll and the words moment of prescience.');
    if ((await playerSpellReady(characterId, 'Reweave Fate', 7)).ok) out.push('Reweave Fate: send your roll, the word reweave, then two new d20s.');
  }
  const w = f ? waitingEffect(cfg) : null;
  if (w && !w.heals) {
    const evoked = schoolOf(w.spell) === 'Evocation';
    const surge = feat(f, 'arcane_overload'); const boon = feat(f, 'boon_of_erupting_spellpower');
    if (evoked && surge && (await featUsesLeft(f, surge)).left) out.push('Arcane Overload: add the word surge after the damage.');
    if (evoked && feat(f, 'evocation_adept') && (await diceLeft(f)).length) out.push('Evocation Adept: after the damage, write hit dice and up to two Hit Point Dice you roll.');
    if (w.cast && boon && (await featUsesLeft(f, boon)).left) out.push('Spell Overload: send each die on its own, then the word eruption.');
  }
  if ((w?.heals || cfg.pendingHitDice) && await healingBeacon(sessionId, { kind: 'player', id: characterId })) out.push('Your familiar is close: send each die on its own, then the word beacon, and every 1 or 2 counts as a 3.');
  return out.length ? ` ${out.join(' ')}` : '';
}

/** A feat's die has come back. */
export async function settleFeatDie(sessionId, ask, total) {
  const { use, who, roll: r } = ask.data || {};
  const context = { sessionId, characterId: ask.characterId };
  if (use === 'temp') {
    await (await import('./activeSpellService.js')).giveTemp(who, total);
    return { line: `⚙ ${who.kind === 'player' ? 'You gain' : `${who.name} gains`} ${total} temporary hit points.`, math: `${ask.label}: rolled ${total}` };
  }
  const now = (Number(r.total) || 0) + total;
  const passes = now >= Number(r.dc);
  const freed = passes ? await undoFailure(context, who, r) : null;
  return {
    line: `⚙ ${who.name}'s saving throw ${passes ? `holds after all${freed ? `: no longer ${freed}` : ''}` : 'still fails'}.`, math: `${ask.label}: 1d4 ${total}`,
    fact: `[SYSTEM FACT, binding: ${ask.label} added ${total} to ${who.name}'s failed save, which ${passes ? `now SUCCEEDS${freed ? ` and ends ${freed}` : '; hit points already lost to it stay lost'}` : 'still fails'}. Narrate it.]`,
  };
}

/** Boon of Erupting Spellpower: whoever the spell hurt is thrown down. */
export async function fellTheHurt(enemyIds) {
  const { addCondition } = await import('./conditionService.js');
  for (const id of enemyIds) await addCondition('enemy', id, 'prone').catch(() => null);
}

// ---------------------------------------------------------------------------
// Help, the turn, the fight
// ---------------------------------------------------------------------------

/** Arcane Safeguard: help with a check, and the helped one is sheltered. The amount, or 0. */
export async function shelterHelped(helper, ally) {
  const f = await heldMagicFeats(helper.kind, helper.id);
  if (!feat(f, 'arcane_safeguard')) return 0;
  await (await import('./activeSpellService.js')).giveTemp(ally, f.pb);
  return f.pb;
}
/** Arcane Infiltrator's bonus-action Dodge: null when nothing here pays for it, else { reason } or { pay }. */
export async function dodgePayment(kind, id) {
  const f = await heldMagicFeats(kind, id);
  const x = feat(f, 'arcane_infiltrator');
  // A Monk's Patient Defense is another door to the same thing, and spends its own.
  if (!x || /monk/i.test(`${f.className} ${f.row.class_levels || ''}`)) return null;
  const { left, max } = await featUsesLeft(f, x);
  return left > 0 ? { pay: () => countFeatUse(kind, id, useKey(x)) } : { reason: spent(x, max) };
}
/** Spell Subterfuge: hiding outlasts a spoken spell or a spell attack, if the turn ends behind three-quarters or total cover. */
export async function staysHidden(sessionId, kind, id) {
  if (!(await holdsMagicFeat(kind, id, 'spell_subterfuge'))) return false;
  const cfg = await readCfg(sessionId);
  cfg.sneakyCast = [...(cfg.sneakyCast || []).filter((s) => !(s.kind === kind && Number(s.id) === Number(id))), { kind, id }];
  await writeCfg(sessionId, cfg);
  return true;
}
/** The end of somebody's turn: a cast from hiding is paid for with cover, or the hiding ends. */
export async function featTurnEnd(sessionId, seq, combatant) {
  const cfg = await readCfg(sessionId);
  if (!cfg.sneakyCast?.length || !combatant) return null;
  const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
  for (const s of cfg.sneakyCast) {
    if (await ledgerKeyForTarget(s.kind, s.id) !== combatant.key) continue;
    cfg.sneakyCast = cfg.sneakyCast.filter((o) => o !== s);
    await writeCfg(sessionId, cfg);
    const { partySaveCover } = await import('./battlefieldService.js');
    const name = s.kind === 'player' ? (await dbGet('SELECT name FROM characters WHERE id = ?', [s.id]))?.name : combatant.name;
    const cover = await partySaveCover(sessionId, name);
    if (cover >= 5) return null;
    const { getEntry, clearField } = await import('./actionStateService.js');
    if (!(await getEntry(sessionId, seq, combatant.key)).hidden) return null;
    await clearField(sessionId, seq, combatant.key, 'hidden');
    await tell(sessionId, `${name} cast from hiding and ended the turn without three-quarters or total cover: they are no longer hidden.`);
    return name;
  }
  return null;
}
/** Initiative gives Boon of Erupting Spellpower back. */
export async function featsOnInitiative(characterId) {
  if (await holdsMagicFeat('player', characterId, 'boon_of_erupting_spellpower')) await setUse('player', characterId, 'sr_mf_eruption', 0);
}
/** The fight is over: what was opened or stored for its next moment closes. */
export async function featsAfterFight(sessionId) {
  await themeAfterFight(sessionId);
  const cfg = await readCfg(sessionId);
  const mine = ['featOpen', 'featSpeed', 'prescience', 'fueledTurn', 'portalTurn', 'sneakyCast', 'lastFailedSave', 'lastPlayerCast'].filter((k) => k in cfg);
  if (!mine.length) return;
  for (const k of mine) delete cfg[k];
  await writeCfg(sessionId, cfg);
}

// ---------------------------------------------------------------------------
// The picks made with a feat
// ---------------------------------------------------------------------------

const CLASS_KEY = (c) => low(c).replace(/[\s-]+/g, '_');
/** Which spells a pick may be. `ctx`: { classes: [ids], initiateList, school } */
function spellFits(entry, rule, ctx) {
  const lvl = Number(entry.level);
  if (rule.level != null ? lvl !== rule.level : lvl < rule.min || lvl > rule.max) return false;
  const school = rule.school === 'chosen' ? ctx.school : rule.school;
  if (school && !same(entry.school, school)) return false;
  const lists = rule.lists === 'magic_initiate' ? [ctx.initiateList].filter(Boolean) : rule.lists === 'class' ? ctx.classes : rule.lists;
  return !lists || (entry.classes || []).some((c) => lists.some((l) => CLASS_KEY(l) === CLASS_KEY(c)));
}
const SMALL = new Set(['a', 'an', 'and', 'by', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with']);
const titleOf = (key) => key.split(' ').map((w, i) => (i && SMALL.has(w) ? w : w.replace(/^[a-z]|(?<=[-/])[a-z]/g, (c) => c.toUpperCase()))).join(' ');
const NAMES = { int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const LABELS = { spellcasting_ability: 'Spellcasting ability', damage_type: 'Damage type', cantrip: 'Cantrip', cantrips: 'Cantrips', school: 'School of magic', level1_spell: 'Level 1 spell', level2_spell: 'Level 2 spell', signature_spell: 'Signature spell' };

/** What the character brings to a feat's picks: their classes, and the list Magic Initiate chose. */
export async function choiceContext(row, held = null) {
  const classes = list(row?.class_levels).map((c) => c?.class).filter(Boolean);
  const { originFeatRows } = await import('./featMechanicsService.js');
  const all = [...(held ?? list(row?.feats)), ...(row?.id ? await originFeatRows(row.id) : [])];
  const mi = all.find((h) => normalizeFeatName(h?.name || h?.key || h) === normalizeFeatName('Magic Initiate'));
  const c = safeParse(mi?.choices, mi?.choices) || {};
  const taken = all.filter((h) => CLASS_KEY(h?.key) === 'boon_of_magic_school_mastery').map((h) => low((safeParse(h.choices, h.choices) || {}).school));
  return { classes: classes.length ? classes : [row?.class].filter(Boolean), initiateList: low(c.spell_list ?? c.spellList ?? c.class) || null, schoolsTaken: taken };
}

/** The picks a feat asks for, ready for a form: [{ id, label, count, options: [{ value, name, level, school, description }] }]. */
export function featChoiceOptions(key, ctx = {}) {
  const def = BY_NAME.get(normalizeFeatName(key));
  return (def?.magic?.choices || []).map((c) => {
    const options = c.spell
      ? Object.entries(SPELL_DATA_ENTRIES).filter(([, e]) => spellFits(e, c.spell.school === 'chosen' ? { ...c.spell, school: null } : c.spell, ctx))
        .map(([k, e]) => ({ value: titleOf(k), name: titleOf(k), level: Number(e.level), school: low(e.school), description: e.description || '' })).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
      : c.from.filter((v) => c.id !== 'school' || !(ctx.schoolsTaken || []).includes(v)).map((v) => ({ value: v, name: NAMES[v] || titleOf(v) }));
    return { id: c.id, label: LABELS[c.id] || c.id, count: c.count || 1, ...(c.spell?.school === 'chosen' ? { bySchool: true } : {}), options };
  });
}

/**
 * Judge the picks made with a feat. `partial`: a draft, where a missing pick is no error.
 * Returns { errors, choices } with the names as the catalog spells them.
 */
export function checkFeatChoices(key, raw, ctx = {}, { partial = false } = {}) {
  const def = BY_NAME.get(normalizeFeatName(key));
  const asks = def?.magic?.choices || [];
  if (!asks.length) return { errors: [], choices: null };
  const given = safeParse(raw, raw);
  if (given != null && (typeof given !== 'object' || Array.isArray(given))) return { errors: [`${def.name}: the choices must be named`], choices: null };
  const errors = [];
  const choices = {};
  const school = low(given?.school) || null;
  for (const c of asks) {
    const label = (LABELS[c.id] || c.id).toLowerCase();
    let v = given?.[c.id];
    if (c.id === 'spellcasting_ability' && v != null) v = ABILITY[low(v)] || v;
    const empty = v == null || v === '' || (Array.isArray(v) && !v.length);
    if (empty) { if (!partial) errors.push(`${def.name}: choose ${c.count > 1 ? `${c.count} ${label}` : `a ${label}`}`); continue; }
    const picks = c.count > 1 ? [].concat(v) : [v];
    if (picks.length !== (c.count || 1) && !(partial && picks.length < c.count)) { errors.push(`${def.name}: choose exactly ${c.count || 1} ${label}`); continue; }
    if (new Set(picks.map(low)).size !== picks.length) { errors.push(`${def.name}: the same ${label} was picked twice`); continue; }
    const ok = [];
    for (const p of picks) {
      if (c.spell) {
        const entry = lookupSpell(String(p));
        if (c.spell.lists === 'magic_initiate' && !ctx.initiateList) errors.push(`${def.name}: Magic Initiate's spell list is not on record, so no spell can be chosen from it`);
        else if (!entry || !spellFits(entry, c.spell, { ...ctx, school })) errors.push(`${def.name}: '${p}' is not a ${label} it can give`);
        else ok.push(String(p).trim());
      } else if (!c.from.includes(low(p))) errors.push(`${def.name}: '${p}' is not one of ${c.from.map((o) => NAMES[o] || o).join(', ')}`);
      else if (c.id === 'school' && (ctx.schoolsTaken || []).includes(low(p))) errors.push(`${def.name}: ${titleOf(low(p))} is chosen already; each time takes a different school`);
      else ok.push(low(p));
    }
    choices[c.id] = c.count > 1 ? ok : ok[0];
  }
  return { errors, choices };
}
/** Does this feat ask for picks made with it? */
export const asksForPicks = (key) => !!BY_NAME.get(normalizeFeatName(key))?.magic?.choices?.length;

/** Which of a feat's picks may be exchanged on gaining a level. */
const SWAPS = { magic_connoisseur: ['level1_spell', 'level2_spell'], arcane_warrior: ['cantrips'] };
/**
 * One exchange a level (Magic Connoisseur, Arcane Warrior): `swap` { feat, from, to }.
 * Returns { error } or { feats, cantrips? } to be written with the level.
 */
export async function swapFeatPick(row, swap, { feats = null } = {}) {
  const held = feats || list(row.feats);
  const at = held.findIndex((h) => h && typeof h === 'object' && normalizeFeatName(h.name || h.key) === normalizeFeatName(swap?.feat));
  const def = BY_NAME.get(normalizeFeatName(swap?.feat));
  const slots = SWAPS[def?.key];
  if (at < 0 || !slots) return { error: `${swap?.feat || 'that feat'} has no pick to exchange` };
  const old = safeParse(held[at].choices, held[at].choices) || {};
  const next = { ...old };
  const slot = slots.find((k) => [].concat(old[k] || []).some((n) => same(n, swap.from)));
  if (!slot) return { error: `${swap.from || 'that spell'} was not chosen with ${def.name}` };
  next[slot] = Array.isArray(old[slot]) ? old[slot].map((n) => (same(n, swap.from) ? swap.to : n)) : swap.to;
  const verdict = checkFeatChoices(def.key, next, await choiceContext(row, held));
  if (verdict.errors.length) return { error: verdict.errors[0] };
  const out = held.map((h, i) => (i === at ? { ...h, choices: verdict.choices } : h));
  return { feats: out, ...(slot === 'cantrips' ? { cantrip: { from: swap.from, to: String(swap.to).trim() } } : {}) };
}

/** For the level-up page: what each held feat may exchange, and for what. */
export async function featSwapOptions(row) {
  const held = list(row.feats).filter((h) => h && typeof h === 'object');
  const ctx = await choiceContext(row, held);
  const out = [];
  for (const h of held) {
    const def = BY_NAME.get(normalizeFeatName(h.name || h.key));
    if (!SWAPS[def?.key]) continue;
    const mine = safeParse(h.choices, h.choices) || {};
    const all = SWAPS[def.key].flatMap((k) => [].concat(mine[k] || []));
    const picks = featChoiceOptions(def.key, ctx).filter((c) => SWAPS[def.key].includes(c.id))
      .flatMap((c) => [].concat(mine[c.id] || []).map((from) => ({ from, options: c.options.filter((o) => !all.some((n) => same(n, o.value))) })));
    if (picks.length) out.push({ feat: def.key, name: def.name, picks });
  }
  return out;
}

const unmade = (def, choices) => (def?.magic?.choices || []).filter((c) => { const v = choices?.[c.id]; return v == null || v === '' || (c.count > 1 && [].concat(v).length < c.count); });
/** Picks a held feat still owes: a fighting style, a warlock's lesson or a mixed heritage gives the feat without asking for them. */
export async function pendingFeatPicks(characterId) {
  const f = await heldMagicFeats('player', characterId);
  const owing = (f?.feats || []).filter((x) => unmade(x.def, x.choices).length);
  if (!owing.length) return [];
  const ctx = await choiceContext(f.row);
  return owing.map((x) => { const ids = unmade(x.def, x.choices).map((c) => c.id); return { feat: x.key, name: x.name, choices: featChoiceOptions(x.key, ctx).filter((c) => ids.includes(c.id)) }; });
}
/** Make those picks, once. Returns { ok } or { ok: false, status, error }. */
export async function chooseFeatPicks(characterId, { feat: key, choices: given } = {}) {
  const row = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!row) return { ok: false, status: 404, error: 'Character not found' };
  const def = BY_NAME.get(normalizeFeatName(key));
  const is = (h) => def && BY_NAME.get(normalizeFeatName(h?.name || h?.key || h)) === def;
  const made = (h) => safeParse(h?.choices, h?.choices) || {};
  const feats = list(row.feats);
  const at = feats.findIndex((h) => is(h) && unmade(def, made(h)).length);
  const { originFeatRows } = await import('./featMechanicsService.js');
  const slot = at >= 0 ? null : (await originFeatRows(characterId)).find((o) => is(o) && unmade(def, made(o)).length);
  if (at < 0 && !slot) return { ok: false, status: 400, error: `${def?.name || key || 'That feat'} has no choice left to make` };
  const old = at >= 0 ? made(feats[at]) : made(slot);
  const open = new Set(unmade(def, old).map((c) => c.id));
  const next = { ...old, ...Object.fromEntries(Object.entries(given || {}).filter(([k]) => open.has(k))) };
  const verdict = checkFeatChoices(def.key, next, await choiceContext(row));
  if (verdict.errors.length) return { ok: false, status: 400, error: verdict.errors.join('; ') };
  if (at >= 0) {
    feats[at] = { ...(typeof feats[at] === 'object' ? feats[at] : { key: def.key, name: def.name }), choices: verdict.choices };
    await dbRun('UPDATE characters SET feats = ? WHERE id = ?', [JSON.stringify(feats), characterId]);
  } else if (slot.slot === 'mixed') {
    await dbRun('UPDATE characters SET mixed_ancestry_json = ? WHERE id = ?', [JSON.stringify({ ...safeParse(row.mixed_ancestry_json, {}), versatileFeatChoices: verdict.choices }), characterId]);
  } else {
    await dbRun('UPDATE character_origin_feats SET choices_json = ? WHERE character_id = ? AND slot = ?', [JSON.stringify(verdict.choices), characterId, slot.slot]);
  }
  // A warlock may trade a lesson away, so its cantrips stay with the feat and off the sheet's own list.
  if (feats[at]?.source !== 'Lessons of the First Ones') {
    await dbRun('UPDATE characters SET known_cantrips = ? WHERE id = ?', [JSON.stringify(withCantrips(row.known_cantrips, grantedCantrips(def.key, verdict.choices))), characterId]);
  }
  return { ok: true, choices: verdict.choices };
}
/** The known cantrips with these added, none twice. */
export function withCantrips(known, add) {
  const have = list(known);
  return [...have, ...add.filter((n) => !have.some((h) => same(h?.name ?? h, n)))];
}

// ---------------------------------------------------------------------------
// The sheet and the DM
// ---------------------------------------------------------------------------

/** For the sheet: the spells feats give and what is left of every counted benefit. */
export async function featMagicFor(characterId) {
  const f = await heldMagicFeats('player', characterId);
  if (!f) return { spells: [], uses: [], pending: [] };
  const spells = [];
  for (const s of featSpells(f)) spells.push({ name: s.name, level: s.level, feat: s.feat, ability: s.ability ? NAMES[s.ability] : null, ...(s.theme ? { past: true } : {}), ...(s.atWill ? { atWill: true } : s.max ? { max: s.max, left: Math.max(0, s.max - await usedOf('player', f.id, s.key)) } : {}) });
  const uses = [];
  for (const x of f.feats) if (x.def.magic?.uses) uses.push({ feat: x.name, ...await featUsesLeft(f, x) });
  return { spells, uses, pending: await pendingFeatPicks(characterId) };
}

/** The DM's lines: what is always prepared, what is free, what is left. */
export async function magicFeatLines(characterId) {
  const { spells, uses } = await featMagicFor(characterId);
  // Energy Affinity sits in the origin slots, which the prompt's own feat block never sees.
  const { formatFeatStateLines, originFeatRows } = await import('./featMechanicsService.js');
  const lines = formatFeatStateLines({ feats: [] }, await originFeatRows(characterId));
  const known = spells.filter((s) => s.level > 0);
  if (known.length) lines.push(`Always prepared by feats and past training: ${known.map((s) => `${s.name} (level ${s.level}${s.atWill ? ', at will without a slot' : s.max ? `, free casts ${s.left}/${s.max}` : ''})`).join(', ')}. A free cast is Free="true" on the SPELL_CAST.`);
  if (uses.length) lines.push(`Feat uses left: ${uses.map((u) => `${u.feat} ${u.left}/${u.max}`).join(', ')}`);
  return lines;
}

const NAMED = [
  ['arcane_artist', /\binspir(?:e|ing magic)\b/i, 'write [FEAT_USE: Feat="Arcane Artist" Target="<the ally>"].'],
  ['arcane_infiltrator', /\b(?:cunning diversion|dodge)\b/i, 'for a bonus-action Dodge write [DODGE: Target="<their name>" Bonus="true"].'],
  ['arcane_omens', /\b(?:omens?|premonition)\b/i, 'for a companion\'s failed save write [FEAT_USE: Feat="Arcane Omens" Target="<name>"]; the engine asks for the 1d4.'],
  ['arcane_undertaker', /\bstabili[sz]e\b/i, 'once the creature at 0 hit points is stable by their Help, write [FEAT_USE: Feat="Arcane Undertaker" Target="<name>"].'],
  ['familiar_friend', /\b(?:familiar|helpful friend)\b/i, 'if their familiar helps with a check, add Feat="Helpful Friend" to the [ROLL_REQUEST].'],
  ['portal_jumper', /\b(?:portal|teleport|step through)\b/i, 'write [FEAT_USE: Feat="Portal Jumper" Target="<the place>"].'],
  ['abjuration_adept', /\bward\b/i, 'if they are placing the ward of the spell they just cast, write [FEAT_USE: Feat="Abjuration Adept" Target="<name>"].'],
  ['divination_adept', /\b(?:prescient|intervention|foresee|advantage)\b/i, 'write [FEAT_USE: Feat="Divination Adept" Target="<name>" Option="advantage|disadvantage"] BEFORE that creature rolls.'],
  ['spell_subterfuge', /\b(?:shroud|subterfuge|dash)\b/i, 'for Dash and Hide together right after a spell write [FEAT_USE: Feat="Spell Subterfuge"].'],
  ['elemental_familiar', /\b(?:burst|familiar)\b/i, 'for the burst write [FEAT_USE: Feat="Elemental Familiar" Targets="<everyone within 5 ft of the familiar>"]; for the energy they choose at the casting, Type="<type>".'],
  ['otherworldly_familiar', /\bfamiliar\b/i, 'for the type they choose at the casting write [FEAT_USE: Feat="Otherworldly Familiar" Type="<type>"].'],
];
/** What to write for a feat the player names in this action. */
export async function magicFeatDirective(characterId, action) {
  const f = await heldMagicFeats('player', characterId);
  if (!f) return '';
  const lines = NAMED.filter(([k, re]) => feat(f, k) && re.test(String(action || ''))).map(([k, , text]) => `${feat(f, k).name}: ${text}`);
  return lines.length ? `\n\n[FEAT: system note: ${lines.join(' ')}]` : '';
}

export default { heldMagicFeats, featSpells, featFreeCast, afterFeatCast, useMagicFeat, declareOnDice, checkFeatChoices, featChoiceOptions, featMagicFor };
