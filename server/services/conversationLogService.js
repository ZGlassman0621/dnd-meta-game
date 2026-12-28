/**
 * What talk leaves behind (roleplaying-systems-review RQ7, Zach 2026-12-28): promises and oaths,
 * secrets shared, plans that affect the world, pieces of somebody's past, and what people think
 * of one another. Each is kept as its own kind, with who said it and who heard. None is a fact:
 * a promise is not kept by being made, a plan is not done, an opinion is its holder's.
 *
 * Jokes, shared drinks and small talk are not kept. What they leave is how people feel, and that
 * is told at the meeting before play (feelingLines), from this record.
 *
 * What the player's own character promises has its place already (spoken_promises, which asks the
 * player whether they said it): it is sent there and is not kept here as well.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { mutual, words } from './factIntakeService.js';
import { PC } from './campaignKnowledgeService.js';
import { sameDeed } from './experienceLogService.js';

export const KINDS = ['promise', 'secret_shared', 'plan', 'backstory', 'opinion'];
/** Lines one prompt carries of it. */
export const MOST = 8;
const clean = (s, n = 300) => String(s ?? '').replace(/[<>[\]{}`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

/** The capture call's "kept" list, as proposals. Anything unreadable is none. */
export function parseKept(text) {
  const s = String(text || '');
  const obj = safeParse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1) || '{}', {});
  return (Array.isArray(obj?.kept) ? obj.kept : []).filter((k) => KINDS.includes(k?.type) && typeof k.fact === 'string' && k.fact.trim()).slice(0, 6).map((k) => ({
    type: k.type, from: k.from === 'R' ? 'R' : 'P', speaker: clean(k.speaker, 80), kind: 'said', fact: clean(k.fact), keys: [], private: k.private === true,
    question: '', answer: null, fits: false, about: clean(k.about, 80) || null, leaning: ['for', 'against', 'mixed'].includes(k.leaning) ? k.leaning : null,
  }));
}

/**
 * Write down what passes the same tests as any words heard: whose they are, that they were
 * said, and who could hear (factIntakeService.admit, given as admitOne).
 */
export async function keepTalk({ campaignId, sessionId, turnIndex, day, kept, admitOne, voices, people }) {
  let written = 0;
  for (const k of kept) {
    const r = admitOne(k);
    if (!r) continue;
    if (k.type === 'opinion' && !k.about) continue;
    if (k.type === 'promise' && r.source === 'player') {
      await askTheirWord({ campaignId, voices, people, text: r.text });
      continue;
    }
    const same = (await dbAll('SELECT id, text, leaning FROM conversation_log WHERE campaign_id = ? AND kind = ? AND speaker_name = ?', [campaignId, k.type, r.speakerName]))
      .find((x) => x.text.toLowerCase() === r.text.toLowerCase() || mutual(x.text, r.text));
    if (same) {
      // Said again to somebody else: they have heard it too now.
      const row = await dbGet('SELECT hearers_json FROM conversation_log WHERE id = ?', [same.id]);
      const all = [...new Set([...safeParse(row.hearers_json, []), ...r.hearers.map(String)])];
      await dbRun('UPDATE conversation_log SET hearers_json = ? WHERE id = ?', [JSON.stringify(all), same.id]);
      continue;
    }
    if (k.type === 'opinion') await dbRun("UPDATE conversation_log SET state = 'past' WHERE campaign_id = ? AND kind = 'opinion' AND speaker_name = ? AND LOWER(about) = LOWER(?) AND state = 'open'", [campaignId, r.speakerName, k.about]);
    await dbRun(`INSERT INTO conversation_log (campaign_id, session_id, turn_index, kind, speaker_npc_id, speaker_name, about, text, leaning, hearers_json, game_day)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [campaignId, sessionId, turnIndex, k.type, r.speakerNpcId, r.speakerName, k.about, r.text, k.type === 'opinion' ? k.leaning : null, JSON.stringify(r.hearers.map(String)), day]);
    written++;
  }
  return written;
}

/** The player gave their word aloud and no marker caught it: they are asked whether they did, like any other. */
async function askTheirWord({ campaignId, voices, people, text }) {
  const to = voices.length === 1 ? people.find((p) => p.npcId === voices[0]) : null;
  const pc = await dbGet('SELECT id FROM characters WHERE campaign_id = ? ORDER BY id LIMIT 1', [campaignId]);
  if (!to || !pc) return;
  const asked = await dbAll('SELECT promise FROM spoken_promises WHERE campaign_id = ? AND npc_id = ?', [campaignId, to.npcId]);
  if (asked.some((a) => sameDeed(a.promise, text) || mutual(a.promise, text))) return;
  const { askAboutPromise } = await import('./campaignLedgerService.js');
  await askAboutPromise(campaignId, pc.id, { id: to.npcId, name: to.name }, text.replace(/^the player (?:promises?|promised|swears?|swore|vows?|vowed|will|gives? (?:his|her|their) word) (?:to |that )?/i, '').replace(/^./, (c) => c.toUpperCase()));
}

const rowOf = (r) => ({ ...r, id: Number(r.id), speakerNpcId: r.speaker_npc_id == null ? null : Number(r.speaker_npc_id), hearers: safeParse(r.hearers_json, []).map((h) => (h === PC ? PC : Number(h))) });

/** Everything on record that all of these heard. With nobody named, what the player did. */
export async function talkHeardBy(campaignId, who = []) {
  const all = who.length ? who : [PC];
  return (await dbAll("SELECT * FROM conversation_log WHERE campaign_id = ? AND state != 'past' ORDER BY id", [campaignId])).map(rowOf).filter((r) => all.every((w) => r.hearers.includes(w)));
}

/** One entry, said as the kind of thing it is. */
export function sayIt(r) {
  const who = r.speaker_name;
  if (r.kind === 'promise') return `${who} gave their word: ${r.text}${r.state === 'open' ? ' Nothing says yet that it was kept.' : r.state === 'kept' ? ' They kept it.' : ' They broke it.'}`;
  if (r.kind === 'plan') return `A plan: ${r.text}${r.state === 'open' ? ' It is a plan, not something that happened.' : r.state === 'kept' ? ' It has been carried out.' : ' It was given up.'}`;
  if (r.kind === 'secret_shared') return `Told in confidence by ${who}: ${r.text}`;
  if (r.kind === 'backstory') return `${who} told this of their own past: ${r.text}`;
  return `What ${who} thinks of ${r.about}, and it is only their view: ${r.text}`;
}

/**
 * For the DM: what those speaking heard said and might act on. What bears on the player's words
 * first, then what is still open, newest first. '' with nothing.
 */
export async function talkBlock(campaignId, { voices = [], action = '', given = '' } = {}) {
  const rows = await talkHeardBy(campaignId, voices);
  if (!rows.length) return '';
  const asked = words(action);
  const scored = rows.filter((r) => !given || !given.includes(r.text)).map((r) => ({
    r, score: [...words(`${r.text} ${r.about || ''} ${r.speaker_name}`)].filter((w) => asked.has(w)).length * 10 + (['promise', 'plan'].includes(r.kind) && r.state === 'open' ? 5 : 0),
  })).filter((x) => x.score > 0);
  const kept = scored.sort((a, b) => b.score - a.score || b.r.id - a.r.id).slice(0, MOST).map((x) => x.r);
  if (!kept.length) return '';
  return `[ENGINE, what was said and is on record. Whoever speaks heard it. It is what people said, not proof that it is so, and nobody recites it: ${kept.map((r) => `(${r.id}) ${sayIt(r)}`).join(' ')} When a promise is kept or broken, or a plan carried out or given up, in this reply: [TALK_SETTLED: Id=${kept[0].id} How="kept"].]`;
}

/** [TALK_SETTLED: Id= How="kept|broken"]: a promise kept or broken, a plan carried out or given up. */
registerHandler('TALK_SETTLED', async (parsed, context) => {
  if (!context?.characterId) return null;
  const campaignId = (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]))?.campaign_id;
  const how = String(parsed?.How || '').toLowerCase();
  const r = await dbRun("UPDATE conversation_log SET state = ? WHERE id = ? AND campaign_id = ? AND kind IN ('promise', 'plan') AND state = 'open'", [how === 'kept' ? 'kept' : 'broken', Number(parsed?.Id), campaignId ?? -1]);
  return Number(r.changes) ? { type: 'talk_settled', success: true, id: Number(parsed.Id), how } : { type: 'talk_settled', success: false, house: true, reason: 'no open promise or plan has that number' };
});

// ── Before play ────────────────────────────────────────────────────────────

const STANDS = { devoted: 'devoted to them', allied: 'firmly on their side', friendly: 'warm towards them', unfriendly: 'cool towards them', hostile: 'set against them', nemesis: 'set against them' };
const LEANS = { for: 'well of', against: 'ill of', mixed: 'both ways of' };

/**
 * How those who travel together seem to feel about one another, for the meeting before play: what
 * the player saw and heard of it, and nothing kept from them. Feeling, never fact.
 */
export async function feelingLines(characterId, campaignId) {
  if (!campaignId) return [];
  const company = await dbAll(`SELECT c.npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
    WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.id`, [characterId]);
  if (!company.length) return [];
  const heard = await talkHeardBy(campaignId, [PC]);
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [characterId]);
  const isPc = (n) => /^(?:the player|you)$/i.test(n || '') || [pc?.name, pc?.nickname, pc?.name?.split(/\s+/)[0]].filter(Boolean).some((x) => x.toLowerCase() === String(n || '').toLowerCase());
  const names = company.map((c) => c.name);
  const inCompany = (n) => names.find((x) => x.toLowerCase() === String(n || '').toLowerCase() || x.split(/\s+/)[0].toLowerCase() === String(n || '').toLowerCase());
  const out = [];
  for (const c of company) {
    const rel = await dbGet('SELECT disposition_label FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [characterId, c.npc_id]);
    const bits = [];
    if (STANDS[rel?.disposition_label]) bits.push(`seems ${STANDS[rel.disposition_label]}`);
    const last = heard.filter((r) => r.kind === 'opinion' && r.speakerNpcId === Number(c.npc_id)).reverse();
    for (const r of last.filter((x) => isPc(x.about) || inCompany(x.about)).slice(0, 3)) bits.push(`spoke ${LEANS[r.leaning] || 'of'} ${isPc(r.about) ? 'them' : inCompany(r.about)} ("${r.text}")`);
    const confided = heard.filter((r) => ['secret_shared', 'backstory'].includes(r.kind) && r.speakerNpcId === Number(c.npc_id)).length;
    if (confided) bits.push('has trusted them with something of their own');
    out.push(`${c.name}: ${bits.length ? bits.join('; ') : 'nothing on record says how they feel; say nothing of it, or that it is hard to tell'}.`);
  }
  for (const r of heard.filter((x) => x.kind === 'opinion' && x.speaker_name === 'the player' && inCompany(x.about)).slice(-3)) out.push(`The player's character said of ${inCompany(r.about)}: "${r.text}"`);
  return out;
}

/** Promises and plans still open that the player heard, for the same meeting. */
export async function standingTalk(campaignId) {
  if (!campaignId) return [];
  return (await talkHeardBy(campaignId, [PC])).filter((r) => ['promise', 'plan'].includes(r.kind) && r.state === 'open').slice(-8).map(sayIt);
}
