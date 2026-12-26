/**
 * Can they rest here? The DM's call, over what is on record (A7;
 * combat-systems-review, 2026-12-23).
 *
 * There is no checklist and no formula: a lone traveller who finds a cave, walls
 * it with branches and lights a small fire has planned like a sensible person,
 * and a party that lies down where more are coming has not. When the player means
 * to rest the DM is given the facts and asked to judge. The engine gives the
 * rest its effects only when it really happens: never in a running fight, and
 * never in the same breath as one starting.
 */
import { dbAll, dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { currentChapter, nextWave, placeById, placeDangers } from './campaignChapterService.js';
import { heardFight, placeNow } from './meetingService.js';
import { runningFight } from './defeatOutcomeService.js';
import { hasShelter } from './weatherService.js';

const RESTS = /\b(?:rest|sleep|camp|bed down|lie down|settle (?:in|down)|turn in|nap|catch (?:my|our) breath|bandage (?:my|our)selves|make camp|bedroll|take watch|keep watch)\b/i;
export const meansToRest = (action) => RESTS.test(String(action || '').replace(/"[^"]*"|“[^”]*”/g, ' '));

/** What is on record that bears on lying down here. Facts, no verdict. */
export async function restFacts(sessionId, characterId) {
  const pc = await dbGet('SELECT campaign_id, current_location, inventory FROM characters WHERE id = ?', [characterId]);
  const chapter = await currentChapter(pc?.campaign_id);
  const place = await placeById(chapter?.current_place_id);
  const facts = [];
  if (place) {
    if (nextWave(place)) facts.push(`more enemies are still at ${place.name} and know it well`);
    else if (placeDangers(place).length) facts.push(`${place.name} has been cleared of what was in it`);
  }
  const here = await placeNow(characterId);
  const about = await dbAll("SELECT name, how_left FROM enemy_records WHERE character_id = ? AND state = 'alive' AND place = ? AND how_left IN ('fled', 'active') ORDER BY id DESC LIMIT 6", [characterId, here]);
  if (here && about.length) facts.push(`still alive and last seen here: ${about.map((e) => `${e.name}${e.how_left === 'fled' ? ', who ran' : ', left standing'}`).join('; ')}`);
  if (await heardFight(sessionId, characterId)) facts.push('there was a fight here within the hour, and anybody near enough heard it');
  const comps = (await dbAll("SELECT n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND COALESCE(c.companion_current_hp, 0) > 0", [characterId])).map((c) => c.name);
  facts.push(comps.length ? `${comps.join(', ')} could keep watch by turns with the player` : 'the player is alone, with nobody to share a watch');
  const { untilLongRest } = await import('./restTimeService.js');
  const { absoluteHour, clockFor } = await import('./healersKitService.js');
  const soon = untilLongRest(await dbGet('SELECT last_long_rest_hour FROM characters WHERE id = ?', [characterId]), absoluteHour(await clockFor(characterId)));
  if (soon) facts.push(`the player slept a full night's rest not long ago, and another long rest would do them no good for about ${soon} hour${soon === 1 ? '' : 's'} yet: a short rest is what there is`);
  try { if (hasShelter(pc?.current_location, safeParse(pc?.inventory, []))) facts.push('they have shelter from the weather'); } catch { /* unknown is unsaid */ }
  return facts;
}

/** Rides the action when the player means to rest; never stored. '' otherwise. */
export async function restDirective(sessionId, characterId, action) {
  if (!meansToRest(action) || await runningFight(sessionId)) return '';
  const facts = await restFacts(sessionId, characterId);
  return `[RESTING HERE: you judge it, as a Dungeon Master would, from what the player has done about it and from what is so. On record: ${facts.join('; ')}. There is no list of precautions to tick off: sensible care taken in the story counts, being alone is no reason by itself, and lying down where enemies are known to be coming is a mistake the world answers. If the rest really happens, write its REST marker. If something comes before it is done, tell that and write no REST: a rest broken off gives nothing.]`;
}

export default { meansToRest, restFacts, restDirective };
