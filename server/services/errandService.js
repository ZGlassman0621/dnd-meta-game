/**
 * Sending somebody to do it (gameplay-systems-review GQ5, Zach 2026-12-26).
 *
 * "Go and buy us some rope" takes the time it takes. The errand goes on record as they leave:
 * who, what, where, the coin in their hand, the hour they set out and the hour they are due.
 * The player goes on with their own affairs. When the clock passes that hour the engine settles
 * it from what is so: was there a shop, was it on the shelf, was the coin enough, was the person
 * they were sent to alive. A failure always has such a cause. Then the DM brings them back into
 * the story where it fits, never in the middle of a fight.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { getClock } from './scheduleService.js';
import { absoluteHour, clockFor } from './healersKitService.js';
import { outerPlace, placeNow } from './worldAdditionService.js';
import { shopsAt } from './placeShopService.js';
import { roadHours, lengthWords } from './journeyService.js';
import { coinWords, itemCp } from './campaignBuilder/serviceRules.js';
import { runningFight } from './defeatOutcomeService.js';
import { plain } from './heroStoryService.js';
import { purseOf } from './paidServiceService.js';
import { bring } from './lootTradeService.js';
import { moveCoin, sceneOf } from './lootLedgerService.js';

/** An errand in the same place with no length given: a default, awaiting Zach. */
const ABOUT_TOWN = 1;
const chapterOf = (campaignId) => dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [campaignId]);
const placesOf = async (chapterId) => (await dbAll('SELECT * FROM chapter_places WHERE chapter_id = ? ORDER BY id', [chapterId])).map((p) => ({ ...p, offers: safeParse(p.offers_json, null) }));
const bare = (s) => String(s || '').trim().toLowerCase().replace(/^(?:the|a|an|some)\s+/, '');
const single = (s) => bare(s).replace(/(?<=ch|sh|x)es$|(?<!s)s$/, '');
const detailOf = (e) => safeParse(e.detail_json, {}) || {};
export const errandsOut = (campaignId) => dbAll("SELECT * FROM errands WHERE campaign_id = ? AND state = 'out' ORDER BY due_hour, id", [campaignId]);

registerHandler('ERRAND', async (parsed, context) => {
  if (!context?.characterId) return null;
  const refuse = (reason) => ({ type: 'errand', success: false, reason });
  const pc = await dbGet('SELECT id, name, nickname, campaign_id FROM characters WHERE id = ?', [context.characterId]);
  if (!pc?.campaign_id) return null;
  if (context.sessionId && await runningFight(context.sessionId)) return refuse('a fight is on, and nobody leaves it on an errand');
  const who = plain(parsed.Who).slice(0, 80);
  const task = plain(parsed.Task);
  if (!who || !task) return refuse('an errand needs who goes and what for');
  if ([pc.name, pc.nickname, pc.name.split(' ')[0], 'player', 'you'].filter(Boolean).some((n) => bare(n) === bare(who))) return refuse('the player goes themselves, and that is played, not sent on');
  if (await dbGet("SELECT 1 AS ok FROM errands WHERE campaign_id = ? AND state = 'out' AND LOWER(who) = LOWER(?)", [pc.campaign_id, who])) return refuse(`${who} is out on an errand already`);

  const chapter = await chapterOf(pc.campaign_id);
  const places = chapter ? await placesOf(chapter.id) : [];
  const here = places.find((p) => Number(p.id) === Number(chapter?.current_place_id)) || null;
  const to = parsed.Where ? places.find((p) => bare(p.name) === bare(parsed.Where)) || null : here;
  const road = here && to ? await roadHours(pc.campaign_id, here, to, places) : 0;
  const business = Math.max(0, Math.trunc(Number(parsed.Hours) || 0));
  // There and back by the road on record, and the business itself. The DM's hours stand where no road is known.
  const hours = Math.max(1, (road || 0) * 2 + (business || ABOUT_TOWN));
  const coin = Math.max(0, Math.round((Number(parsed.Coin_GP) || 0) * 100 + (Number(parsed.Coin_SP) || 0) * 10 + (Number(parsed.Coin_CP) || 0)));
  if (coin && !(await moveCoin('characters', pc.id, -coin))) return refuse(`they were to be given ${coinWords(coin)} and the purse holds ${coinWords(await purseOf(pc.id))}`);

  const companion = (await dbAll("SELECT c.id, n.name, n.nickname FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active'", [pc.id]))
    .find((c) => [c.name, c.nickname, c.name.split(' ')[0]].filter(Boolean).some((n) => bare(n) === bare(who)));
  if (companion) await dbRun("UPDATE companions SET status = 'absent', absent_why = ? WHERE id = ?", [`sent to ${task}`.slice(0, 120), companion.id]);
  const now = absoluteHour(await getClock(pc.campaign_id));
  const item = plain(parsed.Fetch) || null;
  await dbRun(`INSERT INTO errands (character_id, campaign_id, session_id, who, companion_id, task, place, item, quantity, coin_cp, left_hour, due_hour, detail_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [pc.id, pc.campaign_id, context.sessionId ?? null, companion?.name || who, companion?.id ?? null, task, to?.name || plain(parsed.Where) || null, item, Math.max(1, Math.min(100, Number(parsed.Qty) || 1)), coin, now, now + hours,
      JSON.stringify({ from: here ? Number(here.id) : null, to: to ? Number(to.id) : null })]);
  return { type: 'errand', success: true, who: companion?.name || who, hours, note: `${companion?.name || who} has set out${coin ? ` with ${coinWords(coin)}, which has left the purse` : ''}, and is away about ${lengthWords(hours)}. They are not here until the engine says they are back; how it goes is not known yet, so do not say.` };
});

/** How it went, from what is so. { ok, outcome, spentCp, got } */
async function settle(e, places, level) {
  const d = detailOf(e);
  const to = places.find((p) => Number(p.id) === d.to) || null;
  if (to?.destroyed) return { ok: false, outcome: `${to.name} no longer stands`, spentCp: 0 };
  // Sent to somebody on record who cannot be found.
  const about = (await dbAll(`SELECT p.name, p.fled, COALESCE(n.lifecycle_status, 'alive') AS life FROM chapter_people p LEFT JOIN npcs n ON n.id = p.npc_id JOIN campaign_chapters c ON c.id = p.chapter_id WHERE c.campaign_id = ?`, [e.campaign_id]))
    .find((p) => new RegExp(`\\b${p.name.split(' ')[0].replace(/[^\p{L}'-]/gu, '')}\\b`, 'iu').test(e.task) && (p.life === 'deceased' || p.fled));
  if (about) return { ok: false, outcome: about.life === 'deceased' ? `${about.name} is dead` : `${about.name} has fled, and nobody could say where`, spentCp: 0 };
  if (!e.item) return { ok: true, outcome: 'it was done as asked', spentCp: 0 };
  const holder = to && outerPlace(to, places);
  const shops = holder ? await shopsAt(e.campaign_id, holder, level) : [];
  const where = holder?.name || e.place || 'where they went';
  if (!shops.length) return { ok: false, outcome: `nobody at ${where} sells goods`, spentCp: 0 };
  const want = single(e.item);
  let best = null;
  for (const shop of shops) for (const item of shop.inventory) {
    if ((item.quantity ?? 1) < 1) continue;
    const name = single(item.name);
    const fits = name === want ? 3 : name.split(/[\s,(]+/)[0] === want || name.startsWith(want) ? 2 : want.split(/\s+/).includes(name) ? 1 : 0;
    if (fits && (!best || fits > best.fits || (fits === best.fits && itemCp(item) < itemCp(best.item)))) best = { shop, item, fits };
  }
  if (!best) return { ok: false, outcome: `there is no ${e.item} to be had at ${where}`, spentCp: 0 };
  const each = itemCp(best.item);
  const count = Math.min(Number(e.quantity), best.item.quantity ?? 1, each > 0 ? Math.floor(Number(e.coin_cp) / each) : Number(e.quantity));
  if (count < 1) return { ok: false, outcome: `${best.item.name} costs ${coinWords(each)} at ${where}, and they had ${e.coin_cp ? `only ${coinWords(e.coin_cp)}` : 'no coin'} with them`, spentCp: 0 };
  const short = count < Number(e.quantity) ? (count === (best.item.quantity ?? 1) ? ', which was all there was' : ', which was all the coin would buy') : '';
  return { ok: true, outcome: `they have ${count > 1 ? `${count} × ` : ''}${best.item.name}, for ${coinWords(each * count)}${short}`, spentCp: each * count, got: { shop: best.shop, item: best.item, count } };
}

/** Everybody due by now, whose way back leads to where the party is: settled once, and waiting to be told. */
export async function settleErrands(campaignId, { sessionId = null } = {}) {
  if (sessionId && await runningFight(sessionId)) return [];
  const chapter = await chapterOf(campaignId);
  if (!chapter) return [];
  const now = absoluteHour(await clockFor(chapter.character_id));
  if (!(await errandsOut(campaignId)).some((e) => Number(e.due_hour) <= now)) return [];
  await placeNow(campaignId); // what each settlement has to offer is rolled, if nobody had asked yet
  const places = await placesOf(chapter.id);
  const holderOf = (id) => { const p = places.find((x) => Number(x.id) === Number(id)); return p ? Number(outerPlace(p, places).id) : null; };
  const level = Number((await dbGet('SELECT level FROM characters WHERE id = ?', [chapter.character_id]))?.level) || 1;
  const back = [];
  for (const e of await errandsOut(campaignId)) {
    const d = detailOf(e);
    // They come back to where they were sent from, and wait there.
    if (Number(e.due_hour) > now || (d.from != null && places.some((p) => Number(p.id) === d.from) && holderOf(d.from) !== holderOf(chapter.current_place_id))) continue;
    const r = await settle(e, places, level);
    const did = await dbRun("UPDATE errands SET state = ?, outcome = ?, detail_json = ? WHERE id = ? AND state = 'out'", [r.ok ? 'back' : 'failed', r.outcome, JSON.stringify({ ...d, spentCp: r.spentCp }), e.id]);
    if (!Number(did.changes)) continue;
    const change = Number(e.coin_cp) - r.spentCp;
    if (change > 0) await moveCoin('characters', e.character_id, change);
    if (r.got) {
      const left = r.got.shop.inventory.map((i) => (i === r.got.item ? { ...i, quantity: (i.quantity ?? 1) - r.got.count } : i)).filter((i) => (i.quantity ?? 1) > 0);
      await dbRun('UPDATE merchant_inventories SET inventory = ?, gold_gp = COALESCE(gold_gp, 0) + ?, inventory_version = COALESCE(inventory_version, 0) + 1 WHERE id = ?', [JSON.stringify(left), Math.floor(r.spentCp / 100), r.got.shop.id]);
      await bring(await sceneOf(e.character_id), r.got.item, r.got.count);
    }
    if (e.companion_id != null) await dbRun("UPDATE companions SET status = 'active', absent_why = NULL WHERE id = ? AND status = 'absent'", [e.companion_id]);
    back.push(Number(e.id));
  }
  return back;
}

/** For the DM this turn: who has come back and how it went. */
export async function errandDirective(campaignId) {
  const rows = await dbAll("SELECT * FROM errands WHERE campaign_id = ? AND state != 'out' AND told = 0 ORDER BY id", [campaignId]);
  if (!rows.length) return '';
  return `[BACK FROM AN ERRAND, and with the party now:\n${rows.map((e) => {
    const change = Number(e.coin_cp) - (Number(detailOf(e).spentCp) || 0);
    return `- ${e.who}, sent to ${e.task}. ${e.state === 'back' ? 'Done' : 'It could not be done'}: ${e.outcome}.${change > 0 ? ` They give back ${coinWords(change)}.` : ''}`;
  }).join('\n')}\nBring them back in this reply, where it fits what is going on, with how it went and why. The goods and the coin are counted already: write no marker for them.]`;
}
/** After the reply: whoever it brought back is back. */
export async function errandTold(campaignId, reply) {
  for (const e of await dbAll("SELECT id, who FROM errands WHERE campaign_id = ? AND state != 'out' AND told = 0", [campaignId])) {
    const name = e.who.replace(/^(?:the|a|an)\s+/i, '').split(/\s+/)[/^(?:the|a|an)\s/i.test(e.who) ? 'pop' : 'shift']();
    if (String(reply).toLowerCase().includes(name.toLowerCase())) await dbRun('UPDATE errands SET told = 1 WHERE id = ?', [e.id]);
  }
}
/** Standing facts for every turn: who is still out. */
export async function errandLines(campaignId) {
  const out = await errandsOut(campaignId);
  if (!out.length) return [];
  const now = absoluteHour(await getClock(campaignId));
  return [`OUT ON AN ERRAND, and not here: ${out.map((e) => `${e.who}, to ${e.task}, ${Number(e.due_hour) > now ? `back in about ${lengthWords(Number(e.due_hour) - now)}` : 'done by now and waiting where they were sent from'}`).join('; ')}. How it went is not known.`];
}

export default { errandsOut, settleErrands, errandDirective, errandTold, errandLines };
