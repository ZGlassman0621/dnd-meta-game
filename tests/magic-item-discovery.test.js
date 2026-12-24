/**
 * What is known of a magic thing (loot-systems-review LQ3, LQ4): the pack's own marks, what the DM is told, and
 * packs written before the ledger. The play of it is in loot-found.test.js.
 * Run: npm test magic-item-discovery
 */
import { check, finish, group, hero, svc } from './helpers/reviewFight.js';
import { dbAll, dbGet, dbRun, L } from './helpers/lootWorld.js';

const M = await svc('magicItemDiscoveryService');

await group('Known or not', async () => {
  check(M.discoveryStateOf({ name: 'Longsword' }) === 'identified' && M.discoveryStateOf('Rope') === 'identified', 'a plain thing is known');
  check(M.discoveryStateOf({ name: 'Plain dark ring', identified: false }) === 'unidentified' && M.discoveryStateOf({ name: 'Flame Tongue', identified: true }) === 'identified', 'a found one is not, until it is');
});

await group('What the DM is told', async () => {
  const pack = [{ name: 'Plain dark ring', identified: false, loot_id: 3 }, { name: 'Bag of Holding', identified: true }, { name: 'Longsword' }];
  const said = M.discoveryPromptSection(pack);
  check(said.includes('Plain dark ring') && !/Holding|Longsword/.test(said), 'only what nobody knows, by its look');
  check(!/rarity|uncommon|\+\d|curse/i.test(said), 'no rarity, no bonus, no curse');
  check(M.discoveryPromptSection([{ name: 'Longsword' }]) === '' && M.discoveryPromptSection(null) === '', 'nothing to say, nothing said');
});

await group('A pack from before the ledger', async () => {
  const f = await hero({ items: [{ name: 'Flame Tongue', quantity: 1, identified: false, revealedOne: true, cursed: false }, { name: 'Rope', quantity: 2 }] });
  const { up } = await import('../server/migrations/143_loot.js');
  const { getClient } = await import('../server/database.js').then((m) => ({ getClient: m.getClient || (() => m.db || m.default) }));
  const db = { execute: async (q) => { const { sql, args } = typeof q === 'string' ? { sql: q, args: [] } : q; if (/^\s*(select|pragma)/i.test(sql)) return { rows: await dbAll(sql, args) }; const r = await dbRun(sql, args); return { ...r, rows: [], lastInsertRowid: r.lastInsertRowid }; } };
  void getClient;
  await up(db); await up(db);
  const pack = await L.packOf(f.characterId);
  const row = await dbGet("SELECT * FROM loot_items WHERE character_id = ? AND name = 'Flame Tongue'", [f.characterId]);
  check(pack.length === 2 && pack[0].identified === false && pack[0].loot_id === row?.id && !/Flame/.test(JSON.stringify(pack)), `the name went into the ledger, and the pack says ${pack[0].name}`);
  check((await dbAll("SELECT id FROM loot_items WHERE character_id = ? AND name = 'Flame Tongue'", [f.characterId])).length === 1 && pack[1].quantity === 2, 'once, however often it is run, and the rope is untouched');
});

finish();
