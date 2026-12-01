/**
 * The lock on a secret's content (docs/pm/campaign-secrets-knowledge, 2026-11-30).
 *
 * This is the ONLY module that reads a payload's text out of campaign_secrets, and
 * it reads none that is still locked. unlock() is called by the reveal service, on an
 * engine event, and by nothing else.
 */
import { dbAll, dbRun } from '../database.js';

/** Unlock one payload. True when this call did it. */
export async function unlock(campaignId, secretId) {
  const r = await dbRun("UPDATE campaign_secrets SET state = 'revealed' WHERE id = ? AND campaign_id = ? AND state = 'locked'", [secretId, campaignId]);
  return Number(r.changes) > 0;
}

/** The text of these secrets, by id. A locked one is not in the answer. */
export async function revealedTexts(campaignId, secretIds) {
  if (!secretIds.length) return {};
  const rows = await dbAll(
    `SELECT id, json_extract(payload_json, '$.secret.text') AS text FROM campaign_secrets
      WHERE campaign_id = ? AND state = 'revealed' AND id IN (${secretIds.map(() => '?').join(', ')})`, [campaignId, ...secretIds]);
  return Object.fromEntries(rows.map((r) => [Number(r.id), String(r.text ?? '').replace(/^\[template\]\s*/, '')]));
}
