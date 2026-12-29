// Shared by the companions-systems-review suites: a chapter with an inn and somebody in it to ask along, what
// the player has said on the session's record, and one marker put through the real handlers.
import { dbGet, dbRun } from '../../server/database.js';
import { safeParse } from '../../server/utils/safeParse.js';
import { svc } from './reviewFight.js';
import { world } from './lootWorld.js';

const { dispatchParsedMarker } = await svc('markerPipeline');
export const MARET = 'Maret Holt';

export async function inn(o = {}) {
  const f = await world({ places: [{ name: 'The Tilted Cup', type: 'tavern', people: [MARET, 'Osric Fell'] }, { name: 'Harrow Cellar', type: 'dungeon', main: true }], ...o });
  f.ctx = { sessionId: f.sessionId, characterId: f.characterId };
  f.comps = [];
  f.pc = () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
  f.npc = async (name) => Number((await dbGet('SELECT npc_id FROM chapter_people WHERE chapter_id = ? AND name = ?', [f.chapterId, name])).npc_id);
  return f;
}

const write = (f, messages) => dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify(messages), f.sessionId]);
/** What the player has said, on the session's record. */
export const said = (f, ...lines) => write(f, [{ role: 'system', content: 'DM.' }, ...lines.flatMap((l) => [{ role: 'user', content: l }, { role: 'assistant', content: 'Go on.' }])]);
/** Time goes by at the table: some exchanges. */
export async function pass(f, exchanges = 3) {
  const messages = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages, []) || [];
  for (let i = 0; i < exchanges; i++) messages.push({ role: 'user', content: 'We go on.' }, { role: 'assistant', content: 'On.' });
  await write(f, messages);
}
/** One marker through the real handlers, with what the player read and what they typed. */
export const mark = async (f, key, parsed, { narrative = '', action = '' } = {}) => (await dispatchParsedMarker(key, parsed, { sessionId: f.sessionId, characterId: f.characterId, narrative, playerAction: action })).result;
