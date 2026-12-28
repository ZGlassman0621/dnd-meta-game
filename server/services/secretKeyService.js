/**
 * The key to a secret (roleplaying-systems-review RQ6, Zach 2026-12-28): "NPC secrets as locked
 * doors that require the right key — pressure, friendship, or time — and yes, an unearned
 * secret can stay locked forever."
 *
 *   trust      a favor done, being on the same side, an evening shared. Then they can be asked.
 *   pressure   something that outweighs what they fear: real protection, or a hold over them.
 *              A bare threat is neither, and shuts them up.
 *   time       days of watching, nights of company. It is worn down, not argued out of them.
 *
 * The key and how much of it is needed are dealt at build (campaign_secrets.key_kind, key_need).
 * What the party has really done is on record (person_bonds), never in the DM's memory. The DM
 * is told no key and no threshold: it writes down what was done for anybody ([BOND]), and the
 * engine alone knows whether that was the thing that mattered.
 *
 * The numbers are DEFAULTS AWAITING ZACH.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { BONDS_OF, DAILY, EACH_MORE, FITS, TURNED, keyOf } from './campaignBuilder/secretKeys.js';
import { registerHandler } from './markerPipeline.js';
import { sameDeed } from './experienceLogService.js';
import { getClock } from './scheduleService.js';

export { BONDS_OF, KEYS, keyOf, noKey } from './campaignBuilder/secretKeys.js';

/** What stands on record between the party and somebody. */
export const bondsWith = (campaignId, npcId) => dbAll('SELECT * FROM person_bonds WHERE campaign_id = ? AND npc_id = ? ORDER BY id', [campaignId, npcId]);

/** How far the key has turned: { done, open, off } — off is what it takes from the number. */
export async function turned({ campaignId, characterId, npcId, key, skill = null }) {
  const counts = new Set();
  for (const b of await bondsWith(campaignId, npcId)) {
    if (BONDS_OF[key.kind].includes(b.kind)) counts.add(DAILY.includes(b.kind) ? `${b.kind}|${b.game_day}` : `${b.kind}|${b.id}`);
  }
  let done = counts.size;
  if (key.kind === 'trust') {
    // Somebody who already counts the player a friend needs one thing less.
    const rel = await dbGet('SELECT disposition FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [characterId, npcId]);
    if (Number(rel?.disposition) >= 25) done += 1;
  }
  const open = done >= key.need;
  return { done, open: open && (!skill || FITS[key.kind].includes(skill)), turned: open, off: open ? TURNED + EACH_MORE * (done - key.need) : 0 };
}

/** Has this person begun to give on what they keep back? For the DM's playing of them, which knows the mask already. */
export async function loosened(campaignId, characterId, secretId) {
  const s = await dbGet('SELECT id, npc_id, tier, key_kind, key_need FROM campaign_secrets WHERE id = ?', [secretId]);
  return s ? (await turned({ campaignId, characterId, npcId: Number(s.npc_id), key: keyOf(s) })).turned : false;
}

/** Put on record what was done. The same deed twice is one; an evening or a watch is one a day. */
export async function recordBond({ campaignId, npcId, kind, what, sessionId = null, day = null, exact = false }) {
  const words = String(what || '').replace(/[<>[\]{}`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!Object.values(BONDS_OF).flat().includes(kind) || words.length < 6) return false;
  const today = day ?? (await getClock(campaignId)).day;
  const had = (await bondsWith(campaignId, npcId)).filter((b) => b.kind === kind);
  if (DAILY.includes(kind) ? had.some((b) => Number(b.game_day) === Number(today)) : had.some((b) => b.what.toLowerCase() === words.toLowerCase() || (!exact && sameDeed(b.what, words)))) return false;
  await dbRun('INSERT INTO person_bonds (campaign_id, npc_id, kind, what, game_day, session_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [campaignId, npcId, kind, words, today, sessionId, new Date().toISOString()]);
  return true;
}

/** [BOND: Person= Kind= What=]: something the party did for somebody, or holds over them. Nobody is told what it was worth. */
registerHandler('BOND', async (parsed, context) => {
  if (!context?.characterId) return null;
  const campaignId = (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]))?.campaign_id;
  if (!campaignId) return null;
  const { npcNamed } = await import('./consequenceService.js');
  const npc = await npcNamed(String(parsed?.Person || '').trim(), campaignId);
  if (!npc) return { type: 'bond', success: false, reason: `nobody on record is called ${parsed?.Person}` };
  const written = await recordBond({ campaignId, npcId: Number(npc.id), kind: String(parsed?.Kind || '').toLowerCase(), what: parsed?.What, sessionId: context.sessionId ?? null });
  return { type: 'bond', success: true, person: npc.name, written };
});
