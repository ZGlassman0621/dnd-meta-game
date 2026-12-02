// speciesMagicService.js — the spells a species, lineage or legacy gives
// (species-2024-rebuild, 2026-12-02).
//
// A leveled species spell opens at its character level, is always prepared,
// and has free casts that spend no spell slot (2024 PHB pp. 186–197). The
// free casts are counted in characters.species_uses_json:
//   { used: { "<spell, lower case>": n }, lineage_cantrip: "<name>",
//     cantrip_swap_ready: true }
// Nothing here is stored on the character beyond those counters: which spells
// a character has is derived from the species, the picks and the level, so a
// level-up opens the level 3 and 5 spells by itself.
import { innateSpellsFor, resolveSpecies } from './speciesService.js';
import { parseSpeciesChoices } from './speciesChoicesService.js';
import { canonicalizeSpellName } from './spellSelectionService.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { ELVEN_LINEAGES, GNOMISH_LINEAGES, FIENDISH_LEGACIES, THAUMATURGY, DWARF } from '../data/species/base2024.js';
import { CASTING_ABILITIES, LINEAGE_OPTIONS } from '../../client/src/data/speciesChoices.js';
import { isFinishedCharacter } from './creationLockService.js';
import { shortRestSpell } from './ancestryFeatEngineService.js';
import { dbGet, dbAll, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';

const MIXED_LINEAGES = [
  { species: 'elf', trait: 'Elven Lineage', table: ELVEN_LINEAGES, pick: 'elven_lineage', ability: 'elven_ability' },
  { species: 'gnome', trait: 'Gnomish Lineage', table: GNOMISH_LINEAGES, pick: 'gnome_lineage', ability: 'gnome_ability' },
  { species: 'tiefling', trait: 'Fiendish Legacy', table: FIENDISH_LEGACIES, pick: 'fiendish_legacy', ability: 'fiendish_ability' },
];

const lower = (v) => String(v || '').trim().toLowerCase();
const key = (name) => canonicalizeSpellName(String(name || '').trim());
const proficiency = (level) => 2 + Math.floor((Math.max(1, Number(level) || 1) - 1) / 4);
const abilityName = (k) => CASTING_ABILITIES.find((a) => a.key === lower(k))?.name || null;

function mixedRecord(row) {
  const parsed = safeParse(row?.mixed_ancestry_json, null);
  return parsed && Array.isArray(parsed.traits) && parsed.traits.length ? parsed : null;
}

const hasTrait = (record, species, trait) => (record?.traits || [])
  .some((t) => lower(t?.species) === species && lower(t?.trait) === lower(trait));

/** Names of the ancestry feats a character or companion holds. */
export async function ancestryFeatNames(id, kind = 'player') {
  const [table, owner] = kind === 'companion'
    ? ['companion_ancestry_feats', 'companion_id']
    : ['character_ancestry_feats', 'character_id'];
  const rows = await dbAll(
    `SELECT af.feat_name FROM ${table} h JOIN ancestry_feats af ON h.feat_id = af.id WHERE h.${owner} = ?`,
    [id]
  );
  return rows.map((r) => r.feat_name);
}

export function parseSpeciesUses(value) {
  const parsed = typeof value === 'string' ? safeParse(value, null) : value;
  const out = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ...parsed } : {};
  out.used = out.used && typeof out.used === 'object' ? { ...out.used } : {};
  return out;
}

/** Every spell the species gives, with its casting ability, ignoring level. */
function sourcesFor(row) {
  const choices = parseSpeciesChoices(row?.species_choices_json) || {};
  const mixed = mixedRecord(row);
  const out = { spells: [], swapDefault: null };
  const push = (spell, ability) => out.spells.push({ ...spell, ability });
  if (mixed) {
    for (const m of MIXED_LINEAGES) {
      if (!hasTrait(mixed, m.species, m.trait)) continue;
      const lineage = m.table.find((l) => l.key === choices[m.pick]);
      if (!lineage) continue;
      for (const s of lineage.spells) push(s, abilityName(choices[m.ability]));
      if (lineage.swapCantrip) out.swapDefault = lineage.swapCantrip;
    }
    if (hasTrait(mixed, 'tiefling', 'Otherworldly Presence')) push(THAUMATURGY, abilityName(choices.fiendish_ability));
    if (hasTrait(mixed, 'aasimar', 'Light Bearer')) push({ name: 'Light', level: 0 }, 'Charisma');
    return out;
  }
  const resolved = resolveSpecies(row?.race, row?.subrace || null);
  if (!resolved) return out;
  const chosen = resolved.variant?.grants?.castingAbility ? abilityName(choices.lineage_ability) : null;
  const fixed = resolved.entry.id === 'aasimar' ? 'Charisma' : null;
  for (const s of innateSpellsFor(row.race, row.subrace || null)) {
    if (s?.name) push(s, chosen || fixed);
  }
  out.swapDefault = ELVEN_LINEAGES.find((l) => l.variant === resolved.variant?.name)?.swapCantrip || null;
  return out;
}

/**
 * What the character has right now:
 *   { cantrips: [{name, ability}],
 *     spells: [{name, level, ability, max, used, left, reset}],
 *     locked: [{name, atLevel}],
 *     swap: { current, ready } | null }
 */
export function speciesMagicFor(row) {
  const level = Number(row?.level) || 1;
  const uses = parseSpeciesUses(row?.species_uses_json);
  const { spells, swapDefault } = sourcesFor(row);
  const out = { cantrips: [], spells: [], locked: [], swap: null };
  const current = swapDefault ? (uses.lineage_cantrip || swapDefault) : null;
  if (current) out.swap = { current, ready: uses.cantrip_swap_ready === true };
  const seen = new Set();
  for (const s of spells) {
    const name = swapDefault && s.name === swapDefault && Number(s.level) === 0 ? current : s.name;
    if (seen.has(key(name))) continue;
    seen.add(key(name));
    if (Number(s.level) === 0) { out.cantrips.push({ name, ability: s.ability }); continue; }
    if (Number(s.atLevel) > level) { out.locked.push({ name, atLevel: Number(s.atLevel) }); continue; }
    const max = /proficiency bonus/i.test(s.uses || '') ? proficiency(level) : 1;
    const used = Math.min(max, Math.max(0, Number(uses.used[key(name)]) || 0));
    // Hellish Wrath: the legacy's Hellish Rebuke returns on a short rest.
    const quick = shortRestSpell(row);
    const reset = /short or long/i.test(s.uses || '') || (quick && key(quick) === key(name)) ? 'short' : 'long';
    out.spells.push({ name, level: Number(s.level), ability: s.ability, max, used, left: max - used, reset });
  }
  return out;
}

/** The save DC of a species spell, from the ability chosen for it
 *  (8 + Proficiency Bonus + modifier), or null when the actor has none. */
export function speciesSpellDc(row, spellName) {
  const spell = speciesMagicFor(row).spells.find((s) => key(s.name) === key(spellName));
  const ability = CASTING_ABILITIES.find((a) => a.name === spell?.ability)?.key;
  if (!ability) return null;
  const scores = typeof row.ability_scores === 'string' ? safeParse(row.ability_scores, {}) : (row.ability_scores || {});
  const score = Number(scores?.[ability]);
  if (!Number.isFinite(score)) return null;
  return 8 + proficiency(row.level) + Math.floor((score - 10) / 2);
}

/** DM prompt line; empty when the species gives no spells. */
export function formatSpeciesMagicLine(row) {
  const magic = speciesMagicFor(row);
  if (!magic.cantrips.length && !magic.spells.length) return '';
  const using = (a) => (a ? ` [${a}]` : '');
  const parts = [];
  if (magic.cantrips.length) parts.push(`cantrips ${magic.cantrips.map((c) => `${c.name}${using(c.ability)}`).join(', ')}`);
  if (magic.spells.length) {
    parts.push(`always prepared ${magic.spells.map((s) => `${s.name}${using(s.ability)} (level ${s.level}; free casts ${s.left}/${s.max}, back on a ${s.reset === 'short' ? 'short or long' : 'long'} rest)`).join(', ')}`);
  }
  const how = magic.spells.length
    ? ' When the player casts one of these without a slot, add Free="true" to [SPELL_CAST]; the engine counts it. With no slot left the free cast is used by itself.'
    : '';
  return `Species magic: ${parts.join('; ')}.${how}`;
}

async function readRow(id, kind = 'player') {
  if (kind === 'companion') {
    const { loadSpeciesActor } = await import('./speciesTraitService.js');
    return loadSpeciesActor('companion', id);
  }
  const row = await dbGet('SELECT id, level, race, subrace, mixed_ancestry_json, species_choices_json, species_uses_json, known_cantrips FROM characters WHERE id = ?', [id]);
  return row ? { ...row, ancestry_feat_names: await ancestryFeatNames(row.id) } : row;
}

async function writeUses(id, uses, kind = 'player') {
  const table = kind === 'companion' ? 'companions' : 'characters';
  await dbRun(`UPDATE ${table} SET species_uses_json = ? WHERE id = ?`, [JSON.stringify(uses), id]);
}

/**
 * The free cast of a species spell, if this cast is one. Asked for with
 * Free="true", or used by itself when no slot of that level is left.
 * { free: false } — pay as usual; { free: true, source, left, max };
 * { refused: true, reason } — a free cast was asked for and cannot be made.
 */
export async function speciesFreeCast(id, spellName, level, { free = false, slotsLeft = 0, kind = 'player', peek = false } = {}) {
  const row = await readRow(id, kind);
  if (!row) return { free: false };
  const spell = speciesMagicFor(row).spells.find((s) => key(s.name) === key(spellName));
  if (!spell) return { free: false };
  if (!free && slotsLeft > 0) return { free: false };
  if (Number(level) > spell.level) {
    return free ? { refused: true, reason: `the free ${spell.name} is cast at level ${spell.level} — cast it with a slot to upcast` } : { free: false };
  }
  if (spell.left <= 0) {
    return free ? { refused: true, reason: `no free casts of ${spell.name} left (${spell.max}/${spell.max} spent) — they return on a rest` } : { free: false };
  }
  if (!peek) {
    const uses = parseSpeciesUses(row.species_uses_json);
    uses.used[key(spell.name)] = spell.used + 1;
    await writeUses(id, uses, kind);
  }
  return { free: true, source: 'Species', left: spell.left - 1, max: spell.max };
}

/** A rest returns free casts and species trait uses; a long rest also opens
 *  the High Elf cantrip swap. */
export async function resetSpeciesUses(id, restType, kind = 'player') {
  const row = await readRow(id, kind);
  if (!row) return [];
  const magic = speciesMagicFor(row);
  const uses = parseSpeciesUses(row.species_uses_json);
  const reset = [];
  for (const s of magic.spells) {
    if (s.used > 0 && (restType === 'long' || s.reset === restType)) {
      delete uses.used[key(s.name)];
      reset.push(s.name);
    }
  }
  // Trait uses (speciesTraitService): a long rest returns all of them, a short
  // rest the short-rest ones.
  let traitsReset = false;
  const { traitKeysForRest } = await import('./speciesTraitService.js');
  for (const k of traitKeysForRest(row, restType, Object.keys(uses.traits || {}))) {
    uses.traits = { ...uses.traits };
    delete uses.traits[k];
    traitsReset = true;
  }
  // Breath Practiced: a short rest gives back one Breath Weapon use.
  const breathSpent = Number(uses.traits?.breath_weapon) || 0;
  if (restType === 'short' && breathSpent > 0 && row.ancestry_feat_names.includes('Breath Practiced')) {
    uses.traits = { ...uses.traits, breath_weapon: breathSpent - 1 };
    traitsReset = true;
  }
  const opens = restType === 'long' && magic.swap && !magic.swap.ready && kind === 'player';
  if (opens) uses.cantrip_swap_ready = true;
  if (reset.length || opens || traitsReset) await writeUses(id, uses, kind);
  return reset;
}

/** High Elf: replace the lineage cantrip with another Wizard cantrip, once per long rest. */
export async function swapLineageCantrip(characterId, cantripName) {
  const row = await readRow(characterId);
  if (!row) return { ok: false, status: 404, error: 'Character not found' };
  const { swap } = speciesMagicFor(row);
  if (!swap) return { ok: false, status: 400, error: 'This character has no lineage cantrip to replace' };
  if (!swap.ready) return { ok: false, status: 409, error: 'The lineage cantrip can be replaced once after each long rest' };
  const spell = lookupSpell(String(cantripName || '').trim());
  const wizard = (spell?.classes || []).some((c) => lower(c) === 'wizard');
  if (!spell || Number(spell.level) !== 0 || !wizard) {
    return { ok: false, status: 400, error: `'${cantripName}' is not a Wizard cantrip` };
  }
  const chosen = String(cantripName).trim();
  const known = safeParse(row.known_cantrips, []);
  const list = Array.isArray(known) ? known : [];
  if (key(chosen) === key(swap.current)) return { ok: false, status: 400, error: `You already have ${swap.current}` };
  if (list.some((c) => key(c) === key(chosen))) return { ok: false, status: 400, error: `You already know ${chosen}` };
  const at = list.findIndex((c) => key(c) === key(swap.current));
  const next = at >= 0 ? list.map((c, i) => (i === at ? chosen : c)) : [...list, chosen];
  const uses = parseSpeciesUses(row.species_uses_json);
  uses.lineage_cantrip = chosen;
  uses.cantrip_swap_ready = false;
  await dbRun('UPDATE characters SET known_cantrips = ?, species_uses_json = ? WHERE id = ?', [JSON.stringify(next), JSON.stringify(uses), characterId]);
  return { ok: true, replaced: swap.current, cantrip: chosen, knownCantrips: next };
}

/** Dwarven Toughness: extra Hit Point maximum per character level. */
export function speciesHpPerLevel(row) {
  const mixed = mixedRecord(row);
  if (mixed) return hasTrait(mixed, 'dwarf', 'Dwarven Toughness') ? 1 : 0;
  const resolved = resolveSpecies(row?.race, row?.subrace || null);
  const traits = resolved ? (resolved.variant?.traits || resolved.entry.traits || []) : [];
  return traits.includes(DWARF.toughness) ? 1 : 0;
}

// --- One-time lineage pick (ancestry-feat-refit, 2026-12-02) ---------------
// A character saved before lineages existed has none. They may choose once, on
// a finished character; after that it is locked like every species pick.

/** The lineage or legacy picks still owed:
 *  [{ slot, label, options: [{key,name,summary}], abilities: [{key,name}] }] */
export function pendingLineagePicks(row) {
  if (!isFinishedCharacter(row)) return [];
  const ask = (m) => ({ slot: m.pick, label: m.trait, options: LINEAGE_OPTIONS[m.pick], abilities: CASTING_ABILITIES });
  const mixed = mixedRecord(row);
  if (mixed) {
    const choices = parseSpeciesChoices(row.species_choices_json) || {};
    return MIXED_LINEAGES.filter((m) => hasTrait(mixed, m.species, m.trait) && !m.table.some((l) => l.key === choices[m.pick])).map(ask);
  }
  const resolved = resolveSpecies(row.race, row.subrace || null);
  if (!resolved || resolved.variant) return [];
  return MIXED_LINEAGES.filter((m) => m.species === resolved.entry.id).map(ask);
}

export async function chooseLineage(characterId, { slot, lineage, ability } = {}) {
  const row = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!row) return { ok: false, status: 404, error: 'Character not found' };
  const pending = pendingLineagePicks(row);
  const owed = pending.find((p) => p.slot === slot) || (!slot && pending.length === 1 ? pending[0] : null);
  if (!owed) return { ok: false, status: 409, error: 'This character has no lineage left to choose. A lineage is chosen once and cannot be changed.' };
  const m = MIXED_LINEAGES.find((x) => x.pick === owed.slot);
  const picked = m.table.find((l) => l.key === lower(lineage));
  if (!picked) return { ok: false, status: 400, error: `'${lineage}' is not a choice for ${owed.label}` };
  const casting = CASTING_ABILITIES.find((a) => a.key === lower(ability));
  if (!casting) return { ok: false, status: 400, error: 'Choose Intelligence, Wisdom or Charisma as the spellcasting ability' };

  const mixed = mixedRecord(row);
  const choices = { ...(parseSpeciesChoices(row.species_choices_json) || {}) };
  if (mixed) {
    choices[m.pick] = picked.key;
    choices[m.ability] = casting.key;
  } else {
    choices.lineage_ability = casting.key;
  }
  const next = {
    ...row,
    subrace: mixed ? row.subrace : picked.variant,
    species_choices_json: JSON.stringify(choices),
    speed: picked.speed > 30 ? Math.max(Number(row.speed) || 30, picked.speed) : row.speed,
  };
  const known = safeParse(row.known_cantrips, []);
  const list = Array.isArray(known) ? known : [];
  const have = new Set(list.map((c) => lower(c?.name ?? c)));
  const added = speciesMagicFor(next).cantrips.map((c) => c.name).filter((n) => !have.has(lower(n)));
  await dbRun(
    'UPDATE characters SET subrace = ?, species_choices_json = ?, speed = ?, known_cantrips = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [next.subrace, next.species_choices_json, next.speed, JSON.stringify([...list, ...added]), characterId]
  );
  return { ok: true, lineage: picked.variant, ability: casting.name, cantripsAdded: added };
}
