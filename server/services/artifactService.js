/**
 * Where an artifact lies, and the old tale told of it (Zach 2026-12-28).
 *
 * The engine decides. From 600 DR on, and for a hero of level 17 or higher, a new chapter now and then
 * has one lying in a guarded place nobody has set foot in yet. There is one of each in all the world.
 * Before that it is nowhere to be found; at most its legend is heard, once in the world, as a thing
 * nobody has seen. Who brought it, and why it lies there, is the DM's to tell.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { pick } from '../utils/rng.js';
import { ARTIFACTS, ARTIFACT_LEGEND_CHANCE, ARTIFACT_LEVEL, ARTIFACT_LIES_CHANCE, ARTIFACT_YEAR, artifactRow } from '../data/arcanaItems.js';
import { DANGER_SITE_TYPES, SETTLEMENT_TYPES } from './campaignBuilder/catalogs.js';
import { addItem, addSource, chance, claimUnique, norm } from './lootLedgerService.js';

const TOLD_IN = new Set([...SETTLEMENT_TYPES, 'inn', 'temple']);
const NAMES = ARTIFACTS.map((a) => a.name);
const legendOf = (a) => `The legend of ${a.name}`;
const isYear = (year) => year != null && Number(year) >= ARTIFACT_YEAR;

const inHands = async () => new Set((await dbAll(`SELECT name FROM loot_items WHERE state != 'placed' AND name IN (${NAMES.map(() => '?').join(', ')})`, NAMES)).map((r) => r.name));

/** One that was laid where nobody will come again, unfound: nobody was ever told of it, so it may lie elsewhere. */
async function freeUnfound() {
  const rows = await dbAll(`SELECT i.id, i.name FROM loot_items i JOIN loot_sources s ON s.id = i.source_id JOIN chapter_places p ON p.id = s.place_id
    JOIN campaign_chapters c ON c.id = p.chapter_id JOIN characters h ON h.id = i.character_id
    WHERE i.state = 'placed' AND i.name IN (${NAMES.map(() => '?').join(', ')}) AND (c.status = 'advanced' OR h.is_dead = 1)`, NAMES);
  for (const r of rows) {
    await dbRun('DELETE FROM loot_items WHERE id = ?', [r.id]);
    await dbRun('DELETE FROM loot_uniques WHERE name_key = ?', [norm(r.name)]);
  }
}

/** Does an artifact lie somewhere in this new chapter? Its name and the place's, or null. */
export async function layArtifact(scene, places, tier) {
  if (!isYear(scene.year) || scene.level < ARTIFACT_LEVEL) return null;
  await freeUnfound();
  const fit = places.filter((p) => DANGER_SITE_TYPES.includes(p.type) && !Number(p.entered) && safeParse(p.dangers_json, []).length);
  const gone = new Set((await dbAll('SELECT name_key FROM loot_uniques')).map((r) => r.name_key));
  const free = ARTIFACTS.filter((a) => !gone.has(norm(a.name)));
  if (!fit.length || !free.length || !chance(ARTIFACT_LIES_CHANCE, 'does an artifact lie in this chapter')) return null;
  const { name } = pick(free, 'which artifact');
  const place = pick(fit, 'where the artifact lies');
  if (!(await claimUnique(name, scene.campaignId, `lying in ${place.name}`))) return null;
  const at = { campaignId: scene.campaignId, characterId: scene.pc.id };
  const sourceId = await addSource({ ...at, place, kind: 'room', name: `what was laid up in ${place.name}`, planned: true, tier, day: scene.day });
  await addItem({ ...at, sourceId, kind: 'magic', item: artifactRow(name) });
  return { name, place: place.name };
}

/** Is an old tale of one of them known in this new chapter? One at most, and each is told once in the world. */
export async function startLegend(scene) {
  if (!isYear(scene.year)) return null;
  // A tale the last chapter knew and nobody told was never heard: it may still be, one day.
  await dbRun("DELETE FROM loot_uniques WHERE campaign_id = ? AND how LIKE 'legend:%'", [scene.campaignId]);
  const gone = new Set((await dbAll('SELECT name_key FROM loot_uniques')).map((r) => r.name_key));
  const found = await inHands();
  const untold = ARTIFACTS.filter((a) => !gone.has(norm(legendOf(a))) && !found.has(a.name));
  if (!untold.length || !chance(ARTIFACT_LEGEND_CHANCE, 'is an old legend known here')) return null;
  const a = pick(untold, 'which legend');
  return (await claimUnique(legendOf(a), scene.campaignId, `legend:${scene.chapter.id}`)) ? a.name : null;
}

/** The tale, for the DM, where there are people to tell it and until it has been told. */
export async function legendLines(scene) {
  if (!scene.chapter || !TOLD_IN.has(scene.place?.type)) return [];
  const row = await dbGet('SELECT * FROM loot_uniques WHERE campaign_id = ? AND how = ?', [scene.campaignId, `legend:${scene.chapter.id}`]);
  const a = row && ARTIFACTS.find((x) => norm(legendOf(x)) === row.name_key);
  // Somebody has it: no legend any more, and no hint of what the strange thing in their pack may be.
  if (!a || (await inHands()).has(a.name)) return [];
  const sessions = await dbAll('SELECT messages FROM dm_sessions WHERE character_id = ? ORDER BY id DESC LIMIT 3', [scene.pc.id]);
  const told = sessions.flatMap((s) => safeParse(s.messages, []) || []).some((m) => m?.role === 'assistant' && norm(m.content).includes(norm(a.legend.word)));
  if (told) {
    await dbRun("UPDATE loot_uniques SET how = 'told' WHERE name_key = ?", [row.name_key]);
    return [];
  }
  return [`An old legend somebody here may know, if the talk turns to such things: ${a.legend.tale}. It is told once, as a legend and by its name, ${a.name}. Nobody has seen it or knows anyone who has, most doubt there ever was one, and nobody can say where it might be.`];
}

export default { layArtifact, startLegend, legendLines };
