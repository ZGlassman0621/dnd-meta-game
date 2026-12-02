// speciesChoicesService.js — the picks a species trait asks for
// (creator-polish-round-2, 2026-12-02). Pure: no database access.
//
// The slots come from the same module the creator renders
// (client/src/data/speciesChoices.js). A pick for a slot the species no
// longer offers is dropped; a pick a slot cannot hold is refused. Unmade
// picks are never refused here: a draft is allowed to be incomplete, and
// the creator's Review holds the character until they are made.
import { CASTING_ABILITIES, choiceSlotsFor, dragonTypeByKey, slotPicks } from '../../client/src/data/speciesChoices.js';
import { resolveSpecies } from './speciesService.js';
import { safeParse } from '../utils/safeParse.js';

const norm = (value) => String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

export function parseSpeciesChoices(value) {
  const parsed = typeof value === 'string' ? safeParse(value, null) : value;
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
}

export function speciesSlots({ race = '', subrace = null, mixed = null } = {}) {
  if (mixed) return choiceSlotsFor({ mixed });
  const resolved = resolveSpecies(race, subrace || null);
  if (!resolved) return [];
  return choiceSlotsFor({ entry: resolved.entry, subrace: resolved.variant?.name || '' });
}

/** The skills the picks grant, normalized like the skill list ('animal_handling'). */
export function chosenSpeciesSkills(value, species) {
  const choices = parseSpeciesChoices(value);
  if (!choices) return [];
  return speciesSlots(species)
    .filter((slot) => slot.kind === 'skill')
    .flatMap((slot) => slotPicks(choices, slot).slice(0, slot.count))
    .map(norm);
}

/**
 * { ok, errors, normalized }. `lists` carries the creator's membership
 * lists: { skills, tools } as display names.
 */
export function validateSpeciesChoices(value, species, lists) {
  if (value == null) return { ok: true, errors: [], normalized: null };
  const raw = parseSpeciesChoices(value);
  if (!raw) return { ok: false, errors: ['speciesChoices: must be an object of picks'], normalized: null };
  const errors = [];
  const out = {};
  for (const slot of speciesSlots(species)) {
    const picks = slotPicks(raw, slot);
    if (!picks.length) continue;
    if (picks.length > slot.count) {
      errors.push(`speciesChoices: ${slot.label} takes ${slot.count}, got ${picks.length}`);
      continue;
    }
    if (new Set(picks.map(norm)).size !== picks.length) {
      errors.push(`speciesChoices: ${slot.label} names the same pick twice`);
      continue;
    }
    if (slot.kind === 'dragon') {
      const dragon = dragonTypeByKey(picks[0]);
      if (!dragon) errors.push(`speciesChoices: '${picks[0]}' is not a dragon type`);
      else out[slot.key] = dragon.key;
      continue;
    }
    if (slot.kind === 'lineage' || slot.kind === 'ability') {
      const hit = (slot.kind === 'ability' ? CASTING_ABILITIES : slot.options)
        .find((o) => norm(o.key) === norm(picks[0]) || norm(o.name) === norm(picks[0]));
      if (!hit) errors.push(`speciesChoices: '${picks[0]}' is not a choice for ${slot.label}`);
      else out[slot.key] = hit.key;
      continue;
    }
    const known = slot.kind === 'skill' ? lists.skills : lists.tools;
    const values = [];
    for (const pick of picks) {
      const hit = known.find((name) => norm(name) === norm(pick));
      const narrowed = Array.isArray(slot.from) && !slot.from.includes(norm(pick));
      if (!hit || narrowed) errors.push(`speciesChoices: '${pick}' is not a choice for ${slot.label}`);
      else values.push(slot.kind === 'skill' ? norm(hit) : hit);
    }
    out[slot.key] = values;
  }
  return { ok: errors.length === 0, errors, normalized: Object.keys(out).length ? out : null };
}

/** DM prompt line for the dragon type; skills and tools already print with the sheet. */
export function formatDragonLine(value, species = {}) {
  const dragon = dragonTypeByKey(parseSpeciesChoices(value)?.draconic_ancestry);
  if (!dragon) return '';
  const slot = speciesSlots(species).find((s) => s.kind === 'dragon');
  const resistance = slot?.noResistance ? '' : `resistance to ${dragon.damage} damage; `;
  return `Dragon type: ${dragon.name} — ${resistance}Breath Weapon deals ${dragon.damage} damage (15-ft cone or 30-ft line, chosen each use; Dex save)`;
}
