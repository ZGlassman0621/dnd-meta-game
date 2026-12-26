/** What the loop's tests and its live scenes both need: a second job in the first chapter, and a far place. */
import { dbGet, dbRun } from '../../server/database.js';

/** A side job. The adventure the MVP opens on has none of its own. */
export async function sideQuest(f, { title, beginning, giver, place, refused = 'Nobody else was asked.', state = 'offered', slot = 'side-1' }) {
  const chapter = await dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status = 'current'", [f.campaignId]);
  const main = await dbGet("SELECT * FROM chapter_quests WHERE chapter_id = ? AND kind = 'main'", [chapter.id]);
  const person = await dbGet('SELECT id FROM chapter_people WHERE chapter_id = ? AND name = ?', [chapter.id, giver]);
  const at = await dbGet('SELECT id FROM chapter_places WHERE chapter_id = ? AND name = ?', [chapter.id, place]);
  const q = Number((await dbRun("INSERT INTO quests (character_id, title, premise, antagonist, stages, status) VALUES (?, ?, ?, '{}', '[]', 'offered')", [f.characterId, title, beginning])).lastInsertRowid);
  const row = { ...main, quest_id: q, slot_id: slot, kind: 'side', title, beginning, middle: 'They look into it.', ending: 'It is settled.', state, giver_person_id: person.id, place_id: at.id, refusal_branch: refused, objectives_json: '[]', resolution_json: JSON.stringify([{ kind: 'flag', ref: 'never' }]), content_tags_json: '[]', checks_json: '[]' };
  delete row.id;
  const cols = Object.keys(row);
  const id = Number((await dbRun(`INSERT INTO chapter_quests (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(row))).lastInsertRowid);
  return id;
}

/** The chapter's road to `name` is `hours` long. */
export async function farPlace(f, name, hours) {
  await dbRun('UPDATE chapter_places SET road_hours = ? WHERE campaign_id = ? AND name = ?', [hours, f.campaignId, name]);
  return dbGet('SELECT * FROM chapter_places WHERE campaign_id = ? AND name = ?', [f.campaignId, name]);
}
