// A session in which one quest was finished, ended and paid: Hard for the character's level
// (225 at 3, 375 at 4, 750 at 5), rounded up to 50 when nearest. Returns the payment's account.
import { dbRun } from '../../server/database.js';
import { logQuest } from '../../server/services/experienceLogService.js';
import { payExperience } from '../../server/services/xpService.js';

let n = 0;
export async function payQuest(characterId) {
  n += 1;
  const s = await dbRun("INSERT INTO dm_sessions (character_id, title, status, messages) VALUES (?, 'TEST_paid', 'active', '[]')", [characterId]);
  const sessionId = Number(s.lastInsertRowid);
  await logQuest({ characterId, source: `test:${process.pid}:${n}`, title: 'The mill road', won: true });
  const account = await payExperience(characterId, sessionId);
  await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE id = ?", [sessionId]);
  return { ...account, sessionId };
}
