/**
 * A spell cast out of a magic item (arcana-items-creatures, 2026-12-27; 2024 DMG, "Spells
 * cast from items"): no slot, no components, the item's own save DC when it names one,
 * and no class feature that asks for a slot. The cast itself is the ordinary SPELL_CAST;
 * this says, for as long as it runs, that an item is casting.
 *
 * { item, spell, dc, mod, pb, castTime, free, disadvantage, counter }
 *   dc null: the user's own; `free`: part of something already paid for.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

const store = new AsyncLocalStorage();
export const runItemCast = (cast, fn) => store.run(cast, fn);
export const currentItemCast = () => store.getStore() || null;

/** The caster's numbers while an item casts. Somebody with no spellcasting of their own casts at +0. */
export function itemProfile(base) {
  const c = currentItemCast();
  if (!c) return base;
  const own = base || { ability: null, modifier: 0, attackBonus: c.pb, saveDc: 8 + c.pb };
  return { ...own, ...(c.dc != null ? { saveDc: c.dc } : {}), ...(c.mod != null ? { modifier: c.mod } : {}) };
}

export default { runItemCast, currentItemCast, itemProfile };
