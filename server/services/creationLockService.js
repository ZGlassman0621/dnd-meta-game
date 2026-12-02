// creationLockService.js — species, class and subclass are settled once a
// character is created (Zach, 2026-11-29). Pure: no database access.
//
// A finished character is any row that is not a draft. Both save paths
// (PUT /api/character/:id and POST /api/character/:id/commit) ask here
// before writing anything, so a refused save changes nothing at all.
//
// Re-sending the stored value is not a change: edit mode re-sends every
// field, and an older row may spell a pick differently ("Wizard" /
// "wizard", "Blood Hunter" / "blood_hunter"). Only these three are
// locked — scores, skills, spells and every other field stay editable.
// Level-up is its own route and is not a caller.

const DRAFT_PHASES = new Set(['creating', 'prelude_setup', 'prelude', 'ready_for_primary']);

export function isFinishedCharacter(row) {
  return !!row && !DRAFT_PHASES.has(row.creation_phase);
}

const norm = (value) => String(value ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '-');

function parseJson(value) {
  if (typeof value !== 'string') return value ?? null;
  try { return JSON.parse(value); } catch { return null; }
}

// What makes a mixed record the species it is: the two parents and the
// traits taken from them. Size, the feat pick and the budget trade are
// not the species and are not compared.
function mixedIdentity(record) {
  const parsed = parseJson(record);
  if (!parsed || typeof parsed !== 'object') return '';
  const parents = (Array.isArray(parsed.parents) ? parsed.parents : []).map(norm).sort();
  const traits = (Array.isArray(parsed.traits) ? parsed.traits : [])
    .map((t) => [norm(t?.species), norm(t?.trait), norm(t?.form)].join(':'))
    .sort();
  return JSON.stringify([parents, traits]);
}

// class:subclass pairs, level numbers ignored.
function classPairs(entries) {
  return entries.map((e) => `${norm(e?.class)}:${norm(e?.subclass)}`).sort().join('|');
}

/**
 * The refusal for a save that would change a finished character's
 * species, class or subclass, or null when the save may go ahead.
 *
 * @param row      stored row: creation_phase, race, subrace,
 *                 mixed_ancestry_json, species_choices_json, class,
 *                 subclass, class_levels
 * @param incoming only the fields this save would write; a key left
 *                 undefined is not being written. `mixed` is the
 *                 validated record (null clears it).
 */
export function creationLockRefusal(row, incoming) {
  if (!isFinishedCharacter(row)) return null;
  const changed = [];
  const differs = (key) => incoming[key] !== undefined && norm(incoming[key]) !== norm(row[key]);

  const mixedDiffers = incoming.mixed !== undefined
    && mixedIdentity(incoming.mixed) !== mixedIdentity(row.mixed_ancestry_json);
  // A trait pick already stored is part of the species. One never made
  // (an older character) may still be made.
  let picksDiffer = false;
  if (incoming.speciesChoices !== undefined) {
    const stored = parseJson(row.species_choices_json) || {};
    const sent = parseJson(incoming.speciesChoices) || {};
    const flat = (v) => [v].flat().map(norm).sort().join('|');
    picksDiffer = Object.entries(stored).some(([key, v]) => flat(v) !== flat(sent[key] ?? ''));
  }
  if (mixedDiffers || picksDiffer || differs('race') || differs('subrace')) changed.push('species');

  let classDiffers = differs('class');
  let subclassDiffers = differs('subclass');
  if (incoming.classLevels !== undefined) {
    const sent = parseJson(incoming.classLevels);
    const stored = parseJson(row.class_levels);
    const storedList = Array.isArray(stored) && stored.length
      ? stored
      : [{ class: row.class, subclass: row.subclass }];
    if (!Array.isArray(sent) || classPairs(sent) !== classPairs(storedList)) classDiffers = true;
  }
  if (classDiffers) changed.push('class');
  if (subclassDiffers) changed.push('subclass');

  // A finished character cannot be turned back into a draft, which
  // would unlock all three.
  if (incoming.creationPhase !== undefined && DRAFT_PHASES.has(incoming.creationPhase)) {
    return 'A finished character cannot become unfinished again. Nothing was saved.';
  }

  if (!changed.length) return null;
  const list = changed.length === 1
    ? changed[0]
    : `${changed.slice(0, -1).join(', ')} and ${changed[changed.length - 1]}`;
  return `A finished character's ${list} cannot be changed. Nothing was saved.`;
}
