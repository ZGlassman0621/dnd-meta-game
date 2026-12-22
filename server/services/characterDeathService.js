/**
 * A dead player character (audit W5). The rules layer already records the
 * death; this is what makes play stop there: no turn is taken, no session is
 * started, and the player is told so in plain words. The session can still be
 * ended, which is how the story is kept. The one way back is a spell somebody
 * else casts (revivalService.js, slowRevivalService.js).
 */
import { dbGet } from '../database.js';

/** { id, name } when this character is dead, else null. */
export async function deadCharacter(characterId) {
  const c = await dbGet('SELECT id, name, is_dead FROM characters WHERE id = ?', [characterId]);
  return c?.is_dead ? { id: c.id, name: c.name || 'Your character' } : null;
}

export const deathNotice = (dead) => `${dead.name} has died. Their story ends here.`;

/** While a companion could still act on it: true, and says nothing of what may come. */
export const fallenNotice = (dead) => `${dead.name} has died.`;

/** The body every refusal to play a dead character answers with. */
export const deadCharacterBody = (dead) => ({ error: deathNotice(dead), code: 'CHARACTER_DEAD', characterDead: true });
