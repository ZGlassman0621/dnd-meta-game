/**
 * How many spell slots of each level somebody has (arcana-spells-feats, 2026-12-27).
 *
 * characters.spell_slots is written by nothing in the app: a character made and levelled
 * here keeps '{}', and every leveled cast was refused for want of a slot. The maximum comes
 * from the class tables; a stored map (imports, older rows, tests) still wins.
 *
 * One map by spell level, Pact Magic included, as spell_slots_used counts it. Several
 * classes use the multiclass table; one caster among them keeps its own class table (2024
 * PHB ch. 2, "Multiclassing": only one Spellcasting feature follows its own class).
 */
import { safeParse } from '../utils/safeParse.js';
import { getSpellSlots, getMulticlassSpellSlots } from '../config/levelProgression.js';

const byLevel = (t) => (t?.slots ? { [t.level]: Number(t.slots) } : { ...(t || {}) });
const some = (m) => Object.values(m).some((n) => Number(n) > 0);

function fromClasses(classLevelsRaw, className, level, subclass) {
  const entries = [].concat(safeParse(classLevelsRaw, []) || []).filter((c) => typeof c?.class === 'string' && Number(c.level) > 0);
  if (!entries.length) return className ? byLevel(getSpellSlots(String(className), Number(level) || 1, subclass)) : {};
  const own = entries.map((c) => ({ class: c.class, level: Number(c.level), subclass: c.subclass || (String(c.class).toLowerCase() === String(className || '').toLowerCase() ? subclass : null) }));
  const casters = own.map((c) => byLevel(getSpellSlots(c.class, c.level, c.subclass))).filter(some);
  if (casters.length < 2) return casters[0] || {};
  const { spellSlots, pactMagic } = getMulticlassSpellSlots(own);
  const all = { ...(spellSlots || {}) };
  for (const [l, n] of Object.entries(byLevel(pactMagic))) all[l] = (Number(all[l]) || 0) + Number(n);
  return all;
}

/** A character row's slots by spell level. */
export function playerSlotMax(row) {
  const stored = safeParse(row?.spell_slots, {}) || {};
  return some(stored) ? stored : fromClasses(row?.class_levels, row?.class, row?.level, row?.subclass);
}
/** A companion row's. */
export function companionSlotMax(row) {
  return row?.companion_class ? fromClasses(row.companion_class_levels, row.companion_class, row.companion_level, row.companion_subclass) : {};
}

export default { playerSlotMax, companionSlotMax };
