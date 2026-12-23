/**
 * Aurora's Whole Realms Catalogue (TSR, 1992): Realms goods and services the 2024 books do
 * not price (docs/pm/economy-basis, 2026-12-22). Second in the price order, after the book.
 *
 * EMPTY ON PURPOSE. The catalogue is not in this repo and was not reachable when this was
 * built; no price here may be guessed. To fill it, add rows exactly as printed:
 *   { name: 'Cloak, wool', costCp: 80, page: 41, kind: 'goods' | 'service' }
 * A row with the name of an unbased item in merchantLootTables.js prices that item.
 *
 * It is a price reference only. Aurora's Emporium opens in 1358 DR: before that nobody in
 * play can shop there, and a price is the same in every era (Zach, 2026-12-22).
 */
export const AURORAS_CATALOGUE = [];

export function catalogueEntry(name) {
  const key = String(name || '').trim().toLowerCase();
  return AURORAS_CATALOGUE.find((r) => r.name.toLowerCase() === key) || null;
}
export const catalogueSource = (row) => `Aurora's Whole Realms Catalogue p. ${row.page}`;
