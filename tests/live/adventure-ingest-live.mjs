#!/usr/bin/env node
/**
 * LIVE adventure-ingestion check (docs/pm/campaign-seed-ingestion/BRIEF.md). NOT part of `npm test`. Run on purpose:
 *
 *   npm run test:adventure-ingest                        read A Most Potent Brew (the transcription) once
 *   npm run test:adventure-ingest -- 5                   five times, different seeds
 *   npm run test:adventure-ingest -- 1 build             ... and build a campaign from it through the real route
 *   npm run test:adventure-ingest -- 1 file path [min max]   read another document (PDF or text)
 *
 * Needs Ollama running with the extractor's and planner's model pulled. Uses a
 * throwaway database in the OS temp folder, never the real one. The acceptance
 * checklist is scored fact by fact. Test characters are invented.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = process.env.INGEST_LIVE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-live-'));
process.env.TURSO_DATABASE_URL = `file:${path.join(OUT, 'ingest-live.db')}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
const { checkStatus } = await imp('server/services/llm.js');
const status = await checkStatus();
if (!status.available) { console.error(`Local AI not available: ${status.error}`); process.exit(2); }
await initDatabase();
const { extractOutline, extractSummary } = await imp('server/services/adventureExtractService.js');
const Library = await imp('server/services/adventureLibraryService.js');
const { buildCampaign } = await imp('server/services/campaignBuildService.js');
const { chapterPromptBlock, playGate } = await imp('server/services/campaignChapterService.js');
const { proseHashes } = await imp('server/services/campaignBuilder/senseChecks.js');
const { indexDocument } = await imp('server/services/campaignBuilder/outlineFormat.js');

const times = Number(process.argv[2]) || 1;
const mode = process.argv[3] || '';
const file = mode === 'file' ? process.argv[4] : path.join(ROOT, 'tests/fixtures/a-most-potent-brew-transcription.txt');
const levels = mode === 'file' ? (process.argv[5] ? { min: Number(process.argv[5]), max: Number(process.argv[6] || process.argv[5]) } : null) : { min: 1, max: 2 };
const text = await Library.documentText({ buffer: fs.readFileSync(file), filename: path.basename(file) });

const has = (v, re) => re.test(JSON.stringify(v ?? null));
const at = (o, re) => o.places.find((p) => re.test(p.name));
const CHECKLIST = [
  ['Glowkindle, gnome brewer', (o) => o.people.some((p) => /glowkindle/i.test(p.name) && /gnome/i.test(p.race || '') && /brewer/i.test(p.occupation || ''))],
  ["Wizard's Tower Brewing Co.", (o) => !!at(o, /brewing co/i) && /brewing co/i.test(o.startPlace)],
  ['he gives the job, as patron', (o) => /glowkindle/i.test(o.quest.giver) && o.people.find((p) => p.name === o.quest.giver).role === 'patron'],
  ['25 gold each', (o) => o.quest.goldEach === 25],
  ['the job: clear the cellar', (o) => o.quest.goal === 'clear_place' && /cellar/i.test(o.quest.goalPlace)],
  ['five areas', (o) => [/cellar/i, /corridor/i, /well room/i, /lab/i, /storeroom/i].every((re) => at(o, re)) && o.places.length === 6],
  ['8 giant rats in the cellar', (o) => at(o, /cellar/i)?.dangers.some((d) => d.monster === 'giant rat' && d.count === 8)],
  ['survivors flee after five', (o) => at(o, /cellar/i)?.fleeAfterKills === 5],
  ['elemental verse puzzle', (o) => at(o, /corridor/i)?.features.some((f) => f.kind === 'puzzle' && /elemental|verse/i.test(f.label))],
  ['blade trap, Dexterity save, 1d10', (o) => at(o, /corridor/i)?.traps.some((t) => /blade/i.test(t.label) && t.save === 'Dexterity' && /^1d10$/i.test(t.damage || ''))],
  ['silver plates, about 50 gold', (o) => at(o, /well room/i)?.treasure.some((t) => /silver plate/i.test(t.item) && t.worthGold === 50)],
  ['3 giant centipedes', (o) => at(o, /well room/i)?.dangers.some((d) => d.monster === 'giant centipede' && d.count === 3)],
  ['Giant Inferno Spider in the Lab', (o) => at(o, /lab/i)?.dangers.some((d) => /inferno spider/i.test(d.called) && d.count === 1)],
  ['AC 14, 32 HP, CR 1', (o) => at(o, /lab/i)?.dangers.some((d) => d.stated?.ac === 14 && d.stated?.hp === 32 && d.stated?.cr === '1')],
  ['Flaming Bite, Burning Web', (o) => at(o, /lab/i)?.dangers.some((d) => has(d.stated?.attacks, /flaming bite/i) && has(d.stated?.attacks, /burning web/i))],
  ['mapped to the giant spider', (o) => at(o, /lab/i)?.dangers.some((d) => d.monster === 'giant spider')],
  ['undamaged spellbook: Detect Magic, Identify, Arcane Lock', (o) => at(o, /lab/i)?.treasure.some((t) => /undamaged spellbook/i.test(t.item) && ['detect magic', 'identify', 'arcane lock'].every((s) => (t.holds || []).some((h) => h.toLowerCase() === s)))],
  ['a rat in the storeroom', (o) => at(o, /storeroom/i)?.dangers.some((d) => /rat/.test(d.monster) && d.count === 1)],
  ['it changes in about a minute', (o) => at(o, /storeroom/i)?.timed.some((t) => t.seconds === 60)],
  ['two Potions of Healing', (o) => at(o, /storeroom/i)?.treasure.some((t) => /potions? of healing/i.test(t.item) && t.count === 2)],
  ['Potion of Invisibility', (o) => has(at(o, /storeroom/i)?.treasure, /potion of invisibility/i)],
  ['Potion of Vitality', (o) => has(at(o, /storeroom/i)?.treasure, /potion of vitality/i)],
  ['returning to him pays out', (o) => o.quest.returnToGiver === true],
  ['100 XP', (o) => o.quest.statedXp === 100],
];

const report = [];
let good = null;
for (let i = 1; i <= times; i++) {
  const started = Date.now();
  try {
    const out = await extractOutline({ text, source: path.basename(file), levels, seed: `live-${i}`, ...(process.env.INGEST_CHUNK ? { chunkChars: Number(process.env.INGEST_CHUNK) } : {}) });
    const s = extractSummary(out.telemetry);
    const missed = mode === 'file' ? [] : CHECKLIST.filter(([, ok]) => !ok(out.outline)).map(([what]) => what);
    console.log(`run ${i}: ${out.secrets.length} secrets, ${((Date.now() - started) / 1000).toFixed(1)}s, ${s.calls} calls, ${s.fields} fields, first-pass ${s.firstPass}, code-fixed ${s.codeFixed}, repairs ${JSON.stringify(s.repairs)}, failures ${JSON.stringify(s.failures)}; checklist ${CHECKLIST.length - missed.length}/${CHECKLIST.length}${missed.length ? ` MISSED: ${missed.join('; ')}` : ''}`);
    report.push({ ...out, summary: s, missed });
    good ||= out;
  } catch (e) {
    console.log(`run ${i}: FAILED ${e.message} ${JSON.stringify((e.failures || []).map((f) => [f.code, f.path, f.message]))} ${e.telemetry ? JSON.stringify(extractSummary(e.telemetry)) : e.stack}`);
    report.push({ error: e.message, failures: e.failures, telemetry: e.telemetry });
  }
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(report, null, 1));
if (good) console.log(JSON.stringify(good.outline, null, 1), good.secrets.length, 'secrets');

if (mode === 'build' || process.env.INGEST_BUILD) {
  for (const [i, run] of report.entries()) {
    if (!run.outline) continue;
    const started = Date.now();
    const id = await Library.storeOutline({ outline: run.outline, secrets: run.secrets, digest: `live-${i}`, chars: text.length, prose: proseHashes(text) });
    const campaignId = Number((await dbRun("INSERT INTO campaigns (name, description, setting, tone, starting_location, status) VALUES ('TEST_INGEST', '', 'Forgotten Realms', 'heroic fantasy', 'Waterdeep', 'active')")).lastInsertRowid);
    const characterId = Number((await dbRun(
      `INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience_to_next_level, campaign_id, game_day, game_year, ability_scores, armor_class, gold_gp, inventory)
       VALUES (?, 'Fighter', 'Human', 1, 12, 12, 'x', 300, ?, 100, 1492, ?, 16, 5, '[]')`,
      [`TEST_INGEST_${i}`, campaignId, JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 })])).lastInsertRowid);
    try {
      await buildCampaign({ campaignId, characterId, outlineKey: `library:${id}`, seed: `live-build-${i}` });
      const block = await chapterPromptBlock(campaignId);
      const doc = indexDocument(text);
      const copied = block.split('\n').map((l) => doc.run(l)).filter(Boolean);
      const log = await dbAll("SELECT detail_json, slot_id FROM campaign_fill_log WHERE campaign_id = ? AND kind = 'fill'", [campaignId]);
      const templated = log.filter((l) => JSON.parse(l.detail_json).templated.length).map((l) => `${l.slot_id}:${JSON.parse(l.detail_json).templated}`);
      console.log(`build ${i + 1}: ready in ${((Date.now() - started) / 1000).toFixed(1)}s, Play ${(await playGate(campaignId)).open ? 'open' : 'closed'}, templated ${templated.join(' ') || 'none'}; document prose in the DM block: ${copied.length ? copied.join(' | ') : 'none'}; rows ${JSON.stringify(await dbGet('SELECT (SELECT COUNT(*) FROM chapter_places WHERE campaign_id = ?) AS places, (SELECT COUNT(*) FROM chapter_people WHERE campaign_id = ?) AS people, (SELECT COUNT(*) FROM campaign_secrets WHERE campaign_id = ?) AS secrets', [campaignId, campaignId, campaignId]))}`);
      if (i === 0) console.log(block);
      const planted = (run.secrets || []).map((s) => s.text.toLowerCase());
      const logs = JSON.stringify(await dbAll('SELECT system_prompt, user_message, response_text FROM ai_call_log')).toLowerCase();
      console.log(`   document secrets: ${planted.length}; in the DM block or any logged call: ${planted.filter((s) => block.toLowerCase().includes(s) || logs.includes(s)).length}`);
    } catch (e) { console.log(`build ${i + 1}: FAILED ${e.message}`); }
  }
  const logged = await dbAll("SELECT call_purpose, metadata, system_prompt, user_message, response_text FROM ai_call_log WHERE call_purpose = 'adventure_extract'");
  console.log(`extraction calls logged: ${logged.length}; with any prompt or reply kept: ${logged.filter((l) => l.system_prompt || l.user_message || l.response_text !== '[withheld: adventure extraction]').length}`);
}
console.log(`results: ${path.join(OUT, 'results.json')}`);
process.exit(0);
