// A hero with a chapter under them, for the loot tests: places, dangers, people and jobs written straight into the record.
import { dbAll, dbGet, dbRun, hero, svc, withDice } from './reviewFight.js';

const insert = (table, row) => dbRun(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, Object.values(row)).then((r) => Number(r.lastInsertRowid));
// Handlers register when their service loads, as the turn route loads them.
for (const s of ['lootSearchService', 'lootTradeService', 'durabilityService', 'lootPartyService', 'theftService', 'estateService', 'lootDropService', 'magicItemDiscoveryService', 'attunementService', 'restTimeService', 'spellCastService', 'mythicService']) await svc(s);
export const L = await svc('lootLedgerService');
export const P = await svc('lootPlanService');
export const lootOf = (f, where = '1 = 1', args = []) => dbAll(`SELECT * FROM loot_items WHERE character_id = ? AND ${where} ORDER BY id`, [f.characterId, ...args]);
export const pack = async (f) => L.packOf(f.characterId);
/** places: [{ name, type, size, dangers, features, main, people }]; the hero stands in the first. */
export async function world({ level = 3, places = [{ name: 'Harrow Cellar', type: 'dungeon', dangers: [{ monster: 'bandit captain', count: 1, wave: 1 }], main: true }], planned = false, ...cols } = {}) {
  const f = await hero({ level, ...cols });
  await dbRun("UPDATE campaigns SET build_kind = 'rows' WHERE id = ?", [f.campaignId]);
  const max = Math.min(20, level + 1);
  f.chapterId = await insert('campaign_chapters', { campaign_id: f.campaignId, character_id: f.characterId, number: 1, slot_id: 'c1', title: 'Under Harrow', summary: 'Trouble below.', level_min: level, level_max: max, status: 'current', exit_json: '{}', situation: 'Trouble below.', consequence_exit: 'It goes on.', clock_steps_json: '[]', loot_planned: planned ? 1 : 0 });
  f.places = {};
  for (const [i, p] of places.entries()) {
    const loc = await insert('locations', { campaign_id: f.campaignId, name: p.name, location_type: p.type === 'dungeon' ? 'dungeon' : 'town' });
    f.places[p.name] = await insert('chapter_places', { campaign_id: f.campaignId, chapter_id: f.chapterId, location_id: loc, slot_id: `p${i}`, name: p.name, type: p.type || 'dungeon', description: `${p.name}.`, features_json: JSON.stringify(p.features || []), dangers_json: JSON.stringify(p.dangers || []), size: p.size || null });
    for (const who of p.people || []) {
      const npc = await insert('npcs', { name: who, race: 'Human' });
      await insert('chapter_people', { campaign_id: f.campaignId, chapter_id: f.chapterId, npc_id: npc, slot_id: `n${npc}`, name: who, role: 'villager', place_id: f.places[p.name] }).catch(async (e) => { throw new Error(`${e.message}: ${(await dbAll('PRAGMA table_info(chapter_people)')).filter((c) => c.notnull && c.dflt_value == null).map((c) => c.name)}`); });
    }
    if (p.main) f.mainPlace = f.places[p.name];
  }
  f.quest = await insert('chapter_quests', { campaign_id: f.campaignId, chapter_id: f.chapterId, quest_id: 0, slot_id: 'q1', kind: 'main', state: 'offered', title: 'The Harrow Job', beginning: 'b', middle: 'm', ending: 'e', place_id: f.mainPlace ?? null, resolution_json: '{}', reward_tier: 'uncommon', reward_gold_each: 20 });
  f.go = (name) => dbRun('UPDATE campaign_chapters SET current_place_id = ? WHERE id = ?', [f.places[name], f.chapterId]);
  await f.go(places[0].name);
  return f;
}
export { dbAll, dbGet, dbRun, insert, withDice };
