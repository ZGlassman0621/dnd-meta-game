/**
 * A haggle over the counter is a thing asked of somebody, like any other (roleplaying-systems-review
 * RQ3, RQ9): it comes out one of four ways, it is written down, and it is not rolled again unchanged.
 *
 *   success     the price drops, on the next purchase
 *   near miss   a counter-offer: a little off, for buying more than one thing
 *   minor       their price is their price, for today
 *   major       the shop is shut to the player until tomorrow, and they think less of them
 *
 * What was agreed is read from the record at the sale, never from the page. The counter-offer's
 * terms are DEFAULTS AWAITING ZACH.
 */
import { dbGet, dbRun } from '../database.js';
import { getClock } from './scheduleService.js';
import { adjustDisposition, adjustTrust } from './npcRelationshipService.js';
import { bandOf, costOf, oneStepDown } from './socialCheckService.js';

export const COUNTER = { percent: 5, atLeast: 2 };
const ASK = 'a better price over the counter';

/** Who keeps the shop, as somebody on record in this campaign, or null. */
export async function shopkeeper(merchant) {
  const { npcNamed } = await import('./consequenceService.js');
  return npcNamed(merchant.merchant_name, merchant.campaign_id);
}

/** How the last haggle here stands today, or null when there is nothing in the way of another. */
export async function haggleStands(characterId, merchant) {
  const day = (await getClock(merchant.campaign_id)).day;
  const last = await dbGet('SELECT * FROM social_attempts WHERE character_id = ? AND campaign_id = ? AND person = ? AND ask = ? ORDER BY id DESC LIMIT 1', [characterId, merchant.campaign_id, merchant.merchant_name, ASK]);
  if (!last || last.state === 'used' || last.game_day !== day) return null;
  const n = merchant.merchant_name;
  const line = last.band === 'major' ? `${n} is done with you for today. The shop is open to you again tomorrow.`
    : last.band === 'minor' ? `${n} will not go lower today.`
      : last.band === 'near_miss' ? `${n} has named their terms: ${last.terms}.`
        : `${n} has already given you a better price.`;
  return { row: last, closed: last.band === 'major', line };
}

/** Write down how a haggle came out. Returns what the player is told: { line, counterOffer, closed }. */
export async function recordHaggle({ characterId, merchant, skill, result, dc }) {
  const band = result.success ? 'success' : bandOf({ outcome: result.criticalFail ? 'critical_failure' : 'failure', dc, total: result.total });
  const day = (await getClock(merchant.campaign_id)).day;
  const npc = await shopkeeper(merchant);
  const n = merchant.merchant_name;
  let lost = 0; let trust = 0;
  if (npc && ['minor', 'major'].includes(band)) {
    const cost = costOf({ skill, band, person: n });
    const rel = await dbGet('SELECT disposition FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [characterId, npc.id]);
    lost = cost.step ? oneStepDown(Number(rel?.disposition) || 0) : cost.regard || 0;
    trust = cost.trust || 0;
    if (lost) await adjustDisposition(characterId, Number(npc.id), lost, `${skill}: ${ASK}`);
    if (trust) await adjustTrust(characterId, Number(npc.id), trust);
  }
  const terms = band === 'near_miss' ? `${COUNTER.percent}% off, if you buy ${COUNTER.atLeast} things or more` : band === 'success' ? `${result.discountPercent}% off the next purchase` : null;
  await dbRun(`INSERT INTO social_attempts (campaign_id, character_id, npc_id, person, skill, ask, dc_bare, dc, margin, band, consequence, terms, terms_kind, state, disposition_change, trust_change, game_day, until_day)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [merchant.campaign_id, characterId, npc?.id ?? null, n, skill, ASK, dc, dc, result.total - dc, band,
    { success: 'price_agreed', near_miss: 'counter_offer', minor: 'price_stands', major: 'shop_shut' }[band], terms, terms ? 'discount' : null,
    band === 'success' ? 'agreed' : band === 'near_miss' ? 'standing' : 'settled', lost, trust, day, ['minor', 'major'].includes(band) ? day + 1 : null]);
  return {
    closed: band === 'major',
    counterOffer: band === 'near_miss' ? COUNTER : null,
    line: band === 'success' ? `${n} takes ${result.discountPercent}% off.`
      : band === 'near_miss' ? `${n} will not simply come down, and offers this: ${terms}.`
        : band === 'minor' ? `${n} will not go lower today.`
          : `${n} has had enough. The shop is shut to you until tomorrow.`,
  };
}

/** What comes off a purchase of this many things, by the record: { percent, id }. */
export async function agreedDiscount(characterId, merchant, count) {
  const stands = await haggleStands(characterId, merchant);
  const m = /^(\d+)% off/.exec(stands?.row.terms || '');
  if (!m || (stands.row.band === 'near_miss' && count < COUNTER.atLeast)) return { percent: 0, id: null };
  return { percent: Number(m[1]), id: Number(stands.row.id) };
}

/** An agreed price is good for one purchase. */
export const usedDiscount = (id) => dbRun("UPDATE social_attempts SET state = 'used' WHERE id = ?", [id]);
