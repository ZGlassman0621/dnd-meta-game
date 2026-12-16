/**
 * Read a campaign's ledger and recall in a process of its own, for
 * tests/recall-in-play.test.js. Prints one JSON line. Throwaway database only.
 *
 *   node tests/helpers/recallReadBack.mjs <campaignId>
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('recallReadBack: not the throwaway test database');

const { readLedger } = await import('../../server/services/campaignLedgerService.js');
const { recall } = await import('../../server/services/campaignRecallService.js');

const campaignId = Number(process.argv[2]);
const events = await readLedger(campaignId, { engine: true });
const { block } = await recall(campaignId);
process.stdout.write(`\n${JSON.stringify({ events: events.map((e) => [e.id, e.event_key, e.game_day, e.detail_json]), block })}\n`);
