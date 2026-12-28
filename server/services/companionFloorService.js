/**
 * Whose turn it is to speak (roleplaying-systems-review RQ4, Zach 2026-12-28): in a scene with
 * several people the talk goes round, and each companion present gets a turn to speak freely, as
 * themselves, unasked. Never background, and never a mouthpiece for what the scene needs told.
 *
 * The order: whoever the player spoke to answers; then up to PER_EXCHANGE companions, whoever
 * has gone longest without a word first; then it is the player's again. So nobody waits long,
 * and a full camp is not a queue of speeches. A companion with nothing to say may let it pass.
 * PER_EXCHANGE is a DEFAULT AWAITING ZACH.
 *
 * It takes no recruitment, loyalty or mood into account: those are another system's.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { ASKS_THE_DM, PRIVATE_WORDS, factsOf, knows, masksFor } from './campaignKnowledgeService.js';

export const PER_EXCHANGE = 2;
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
const SPEAKS = /["“][^"”]{2,}["”]?|\b(?:I (?:say|ask|tell|answer|reply|greet|call|warn|thank|suggest|offer|explain)|we should|let[’']s|shall we)\b|\?/i;

async function companyOf(characterId, scene) {
  if (scene) return scene.here.company.filter((p) => !scene.voices.includes(p.npcId));
  return (await dbAll(`SELECT c.npc_id, n.name, n.nickname FROM companions c JOIN npcs n ON n.id = c.npc_id
    WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND COALESCE(n.lifecycle_status, 'alive') != 'deceased' ORDER BY c.id`, [characterId]))
    .map((c) => ({ npcId: Number(c.npc_id), name: c.name, nickname: c.nickname }));
}

/** Who takes the floor this turn: the longest silent first, never more than PER_EXCHANGE. Pure. */
export const nextToSpeak = (company, last = {}, most = PER_EXCHANGE) => [...company]
  .map((p, i) => ({ p, i, at: Number(last[p.npcId] ?? -1) }))
  .sort((a, b) => a.at - b.at || a.i - b.i).slice(0, most).map((x) => x.p);

/**
 * The floor for one turn, or null: not talk, said to one person alone, or nobody to speak.
 * { people, directive }. The turn is counted when it is given.
 */
export async function giveFloor({ sessionId, characterId, campaignId = null, scene = null, action }) {
  const said = String(action || '');
  if (!said.trim() || /^[\d\s,+]+$/.test(said) || PRIVATE_WORDS.test(said) || ASKS_THE_DM.test(said)) return null;
  if (scene?.acting || !(scene?.voices.length || SPEAKS.test(said))) return null;
  const names = said.toLowerCase();
  // Named outright in what was said: they answer anyway, and it is not their free turn.
  const company = (await companyOf(characterId, scene)).filter((p) => scene || ![p.name, p.name.split(/\s+/)[0], p.nickname].filter(Boolean).some((n) => names.includes(`${n.toLowerCase()},`)));
  if (!company.length) return null;
  const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  const was = cfg.floor || { turn: 0, last: {} };
  const people = nextToSpeak(company, was.last);
  const turn = was.turn + 1;
  const last = { ...was.last, ...Object.fromEntries(people.map((p) => [p.npcId, turn])) };
  await dbRun("UPDATE dm_sessions SET session_config = json_set(COALESCE(session_config, '{}'), '$.floor', json(?)) WHERE id = ?", [JSON.stringify({ turn, last, npcIds: people.map((p) => p.npcId) }), sessionId]);

  const first = scene ? [...scene.here.people, ...scene.here.company].filter((p) => scene.voices.includes(p.npcId)).map((p) => p.name) : [];
  const lines = [`[ENGINE, whose turn it is: this is a conversation and it goes round. ${first.length ? `${list(first)} answers first. Then ` : 'After whoever was spoken to has answered, '}${list(people.map((p) => p.name))} ${people.length > 1 ? 'each take a turn' : 'takes a turn'} of their own and speak${people.length > 1 ? '' : 's'} up unasked, as ${people.length > 1 ? 'themselves' : 'who they are'}: to agree, argue, ask, warn, tease or change the subject, to anybody here. One to three sentences, in a paragraph of ${people.length > 1 ? 'their' : 'its'} own that opens with the speaker's name, and says whom they speak to when that is not plain. They say what they would say, not what the scene needs explained. Somebody with truly nothing to say lets it pass with one small gesture. Then stop: the next turn is the player's, and nobody answers for them.`];
  if (scene && campaignId) {
    const facts = await factsOf(campaignId, { history: true });
    const given = facts.filter((f) => scene.facts.includes(f.id) && f.text);
    for (const p of people) {
      const not = given.filter((f) => !knows(f, p.npcId, facts));
      if (not.length) lines.push(`${p.name} does not know this, and says nothing that shows it: ${not.slice(-8).map((f) => `${f.subject}: ${f.text}`).join(' ')}`);
    }
    for (const m of await masksFor(campaignId, people.map((p) => p.npcId))) lines.push(`${m.name} will not talk about ${String(m.mask_topic).replace(/^\[template\]\s*/, '')}, and does not bring it up.`);
  }
  return { people, directive: `${lines.join(' ')}]` };
}
