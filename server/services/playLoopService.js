/**
 * The loop in a turn (gameplay-systems-review, Zach 2026-12-26): what the DM is told besides the
 * scene itself, and what is settled once the reply is written. Word of jobs that ended while the
 * player was elsewhere, whoever is back from an errand, a thread of the hero's own past, and what
 * was agreed outside the story.
 */
import { dbGet } from '../database.js';
import { errandDirective, errandLines, errandTold, settleErrands } from './errandService.js';
import { hookDirective, hookHeard, judgeHooks } from './hookLifeService.js';
import { hookLine } from './heroStoryService.js';

const tried = async (what, fn, none) => { try { return await fn(); } catch (e) { console.error(`[loop] ${what} failed (non-fatal):`, e.message); return none; } };

/** Rides the player's words, this turn only. Nothing in a fight: news and errands wait for its end. */
export async function loopDirectives(campaignId, { sessionId, fighting = false }) {
  if (!campaignId || fighting) return [];
  await tried('settling errands', () => settleErrands(campaignId, { sessionId }), []);
  return [
    await tried('errands', () => errandDirective(campaignId), ''),
    await tried('word of the world', () => hookDirective(campaignId), ''),
  ].filter(Boolean);
}

/** Once the reply is as the player will read it: what it told is told. */
export async function afterReply(campaignId, reply) {
  if (!campaignId) return;
  await tried('errands told', () => errandTold(campaignId, reply), null);
  await tried('word that reached them', () => hookHeard(campaignId, reply), []);
}

/** After the turn is saved; the player never waits on it. */
export const thinkAhead = (campaignId, sessionId) => judgeHooks(campaignId, { sessionId }).catch((e) => console.warn('[hooks] not judged yet; tried again later:', e.message));

/** What holds this turn, for the live block at the end of the DM's prompt. */
export async function loopLines(characterId, { sessionId = null } = {}) {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  if (!pc?.campaign_id) return [];
  const { agreementLines } = await import('./tableTalkService.js');
  const thread = sessionId ? await tried('a personal thread', () => hookLine(characterId, pc.campaign_id), '') : '';
  const { socialLines } = await import('./socialCheckService.js');
  const { neededLines } = await import('./neededCheckService.js');
  return [
    ...await tried('what stands between them', () => socialLines(characterId), []),
    ...await tried('what the story waits on', () => neededLines(pc.campaign_id), []),
    ...await tried('agreements', () => agreementLines(characterId, pc.campaign_id), []),
    ...await tried('who is out', () => errandLines(pc.campaign_id), []),
    ...(thread ? [thread] : []),
  ];
}

export default { loopDirectives, afterReply, thinkAhead, loopLines };
