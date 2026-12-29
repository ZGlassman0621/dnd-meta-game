/**
 * The after-session account (gameplay-systems-review GQ10, Zach 2026-12-26). Everything on it is
 * read from the record, never from a summary a model wrote:
 *
 *   experience   the account that was paid (experience-systems-review), as it is
 *   loot         what came and went, from the log of the pack and the purse
 *   quests       the open jobs as the player could know them, and those they heard the end of
 *   carried      what matters in the pack; a thing nobody knows is given by its look alone
 *   level        what is owed. It is taken on the level-up page, not here
 *   company      who joined, left, died or grew, and what the player learned of them (companionViewService)
 *   time away    does any time pass before the next session? The player's to say, once
 *   journal      the player's own words. Encouraged, never needed
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { recordEvent } from './campaignLedgerService.js';
import { sessionHoldings } from './sessionHoldingsService.js';
import { packOf } from './lootLedgerService.js';
import { endedSince, openHooks } from './hookLifeService.js';
import { coinWords } from './campaignBuilder/serviceRules.js';
import { getClock } from './scheduleService.js';
import { dayToDate } from '../config/harptos.js';
import { writeJournal } from './heroStoryService.js';
import { spendDays } from './tableTalkService.js';
import { companyOfSession } from './companionViewService.js';

const list = (map) => [...map.values()].map((i) => ({ name: i.name, quantity: i.quantity }));

/** What came to be known this session: [{ look, name }]. */
async function learned(characterId, since) {
  return (await dbAll("SELECT look, name FROM loot_items WHERE character_id = ? AND known = 1 AND kind = 'magic' AND look IS NOT NULL AND LOWER(look) != LOWER(name) AND json_extract(data_json, '$.knownAt') >= ? ORDER BY id", [characterId, since])).map((r) => ({ look: r.look, name: r.name }));
}

async function lootOf(session) {
  const h = await sessionHoldings(session.id);
  if (!h.tracked && !h.gained.size && !h.lost.size) return { found: [], gone: [], coinIn: null, coinOut: null, identified: [] };
  // Come and gone in one evening is neither found nor lost.
  const found = new Map(h.gained); const gone = new Map(h.lost);
  for (const [k, g] of h.gained) {
    const l = h.lost.get(k);
    if (!l) continue;
    const net = g.quantity - l.quantity;
    found.delete(k); gone.delete(k);
    if (net > 0) found.set(k, { ...g, quantity: net }); else if (net < 0) gone.set(k, { ...l, quantity: -net });
  }
  const bought = await dbAll("SELECT label, price_cp FROM service_records WHERE session_id = ? AND status = 'paid' AND price_cp > 0 ORDER BY id", [session.id]);
  return {
    found: list(found), gone: list(gone), coinIn: h.inCp ? coinWords(h.inCp) : null, coinOut: h.outCp ? coinWords(h.outCp) : null,
    spentOn: bought.map((b) => ({ what: b.label, coin: coinWords(b.price_cp) })),
    identified: await learned(session.character_id, session.start_time).catch(() => []),
  };
}

const WORTH_NAMING = new Set(['uncommon', 'rare', 'very rare', 'legendary', 'artifact']);
/** What the player would want to be reminded they carry. Unknown things by their look only. */
async function carried(characterId) {
  return (await packOf(characterId)).filter((i) => i.identified === false || i.loot_id != null || i.category === 'keepsake' || WORTH_NAMING.has(String(i.rarity || '').toLowerCase()))
    .map((i) => ({ name: i.name, quantity: Number(i.quantity) || 1, unknown: i.identified === false }));
}

/** The page, whole. Null when the session is not over. */
export async function afterSession(sessionId) {
  const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
  if (!session || session.status !== 'completed') return null;
  const pc = await dbGet('SELECT id, name, nickname, campaign_id FROM characters WHERE id = ?', [session.character_id]);
  const rewards = safeParse(session.rewards, {}) || {};
  const clock = await getClock(pc.campaign_id);
  const quests = pc.campaign_id ? (await openHooks(pc.campaign_id)).map(({ title, stands, summary, giver }) => ({ title, stands, summary, giver })) : [];
  const from = pc.campaign_id ? Number((await dbGet("SELECT MIN(game_day) AS day FROM campaign_events WHERE campaign_id = ? AND json_extract(detail_json, '$.session') = ?", [pc.campaign_id, Number(sessionId)]))?.day ?? clock.day) : 0;
  const journal = await dbGet('SELECT id, words FROM journal_entries WHERE session_id = ? ORDER BY id DESC LIMIT 1', [sessionId]);
  return {
    sessionId: Number(sessionId), title: session.title, summary: session.summary || null, date: dayToDate(clock.dayOfYear, clock.year).displayDate,
    experience: { account: rewards.account || null, telling: rewards.telling || null, held: rewards.held || null, total: rewards.account?.total ?? rewards.xp ?? 0 },
    loot: await lootOf(session),
    // What the telling said was used and the record had not: counted after play, and the player may say it was not so.
    counted: rewards.counted ? { changes: rewards.counted.changes, putBack: !!rewards.counted.putBack } : null,
    quests: { open: quests, ended: pc.campaign_id ? await endedSince(pc.campaign_id, from) : [] },
    carried: await carried(pc.id),
    level: rewards.account ? { owed: rewards.account.levelOwed || null, companions: (rewards.account.companions || []).filter((c) => c.levelOwed).map((c) => ({ id: c.id, name: c.name, level: c.levelOwed })) } : { owed: null, companions: [] },
    company: await companyOfSession(session),
    timeAway: rewards.timeAway || null,
    journal: journal ? { id: Number(journal.id), words: journal.words } : null,
  };
}

/** Days the player says pass before they play again: once a session, and they pass now. */
export async function timeAway(sessionId, { days, doing = '' }) {
  const session = await dbGet("SELECT * FROM dm_sessions WHERE id = ? AND status = 'completed'", [sessionId]);
  if (!session) return { success: false, reason: 'that session is not over' };
  if (!Number.isInteger(days) || days < 0 || days > 365) return { success: false, reason: 'say how many days, from none to a year' };
  const newer = await dbGet('SELECT 1 AS ok FROM dm_sessions WHERE character_id = ? AND id > ? LIMIT 1', [session.character_id, session.id]);
  if (newer) return { success: false, reason: 'you have played on since; time away is agreed before you play' };
  const said = { days, doing: String(doing || '').trim() };
  const r = await dbRun("UPDATE dm_sessions SET rewards = json_set(COALESCE(rewards, '{}'), '$.timeAway', json(?)) WHERE id = ? AND json_extract(COALESCE(rewards, '{}'), '$.timeAway') IS NULL", [JSON.stringify(said), session.id]);
  if (!Number(r.changes)) return { success: false, reason: 'that is settled already' };
  const campaignId = (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [session.character_id]))?.campaign_id;
  if (days > 0) await spendDays(session.character_id, campaignId, days, said.doing);
  return { success: true, timeAway: said };
}

/**
 * A miscount put right: what was counted from the telling after play goes back, and the correction is
 * written down beside it. Nothing that was played changes.
 */
export async function putBack(sessionId) {
  const session = await dbGet("SELECT * FROM dm_sessions WHERE id = ? AND status = 'completed'", [sessionId]);
  const counted = safeParse(session?.rewards, {})?.counted;
  if (!counted) return { success: false, reason: 'nothing was counted for that session' };
  const taken = await dbRun("UPDATE dm_sessions SET rewards = json_set(rewards, '$.counted.putBack', json('true')) WHERE id = ? AND json_extract(rewards, '$.counted.putBack') IS NULL", [session.id]);
  if (!Number(taken.changes)) return { success: false, reason: 'it was put back already' };
  const pc = await dbGet('SELECT inventory, gold_gp, gold_sp, gold_cp FROM characters WHERE id = ?', [session.character_id]);
  const pack = safeParse(pc.inventory, []);
  for (const item of counted.used || []) {
    const have = pack.find((i) => i.name === item.name && (i.loot_id ?? null) === (item.loot_id ?? null));
    if (have) have.quantity = (Number(have.quantity) || 1) + item.quantity; else pack.push(item);
  }
  const cp = pc.gold_gp * 100 + pc.gold_sp * 10 + pc.gold_cp + (Number(counted.spentCp) || 0);
  await dbRun('UPDATE characters SET inventory = ?, gold_gp = ?, gold_sp = ?, gold_cp = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [JSON.stringify(pack), Math.floor(cp / 100), Math.floor((cp % 100) / 10), cp % 10, session.character_id]);
  const character = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);
  if (character.campaign_id) await recordEvent(character.campaign_id, 'record_corrected', `counted:${session.id}`, { detail: { session: Number(session.id), was: counted.changes } });
  return { success: true, character };
}

/** One entry a session, the player's words as they wrote them. Writing again before playing on replaces their own words. */
export async function journal(sessionId, words) {
  const session = await dbGet("SELECT s.id, s.character_id, c.campaign_id FROM dm_sessions s JOIN characters c ON c.id = s.character_id WHERE s.id = ? AND s.status = 'completed'", [sessionId]);
  if (!session || !session.campaign_id) return null;
  if (typeof words !== 'string' || !words.trim()) return null;
  const had = await dbGet('SELECT id, read_in_talk FROM journal_entries WHERE session_id = ? ORDER BY id DESC LIMIT 1', [sessionId]);
  if (had && had.read_in_talk == null) {
    await dbRun('UPDATE journal_entries SET words = ? WHERE id = ?', [words, had.id]);
    return dbGet('SELECT * FROM journal_entries WHERE id = ?', [had.id]);
  }
  return writeJournal({ characterId: session.character_id, campaignId: session.campaign_id, sessionId: session.id, words });
}

export default { afterSession, timeAway, putBack, journal };
