/**
 * What every price charged rested on (docs/pm/economy-basis, 2026-12-22; migration 139).
 * An `unbased` row is a number no book, catalogue or wage gave: the exception, on record.
 */
import { dbAll, dbRun } from '../database.js';
import { coinWords } from './campaignBuilder/serviceRules.js';

/** Write one down. Never fails the sale it records. */
export async function logPrice({ campaignId = null, characterId, kind, what, seller = null, place = null, count = 1, unitCp, chargedCp, basis = 'unbased', source = null, note = null, day = null }) {
  if (basis === 'unbased') console.warn(`[price] unbased: ${what} from ${seller || 'somebody'}, ${coinWords(unitCp)}`);
  try {
    await dbRun(`INSERT INTO price_log (campaign_id, character_id, kind, what, seller, place, count, unit_cp, charged_cp, basis, source, note, game_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [campaignId, characterId, kind, what, seller, place, count, Math.round(unitCp), Math.round(chargedCp), basis, source, note, day]);
  } catch (e) { console.error('[price] not logged (non-fatal):', e.message); }
}

/** Every price charged in a campaign; or only those on one basis. */
export const priceLog = (campaignId, basis = null) => dbAll(`SELECT * FROM price_log WHERE campaign_id = ?${basis ? ' AND basis = ?' : ''} ORDER BY id`, basis ? [campaignId, basis] : [campaignId]);
