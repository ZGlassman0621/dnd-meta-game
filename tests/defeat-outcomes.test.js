/**
 * Campaign play slice, part 2 (docs/pm/campaign-play-slice/BRIEF.md): defeat
 * outcomes as engine decisions, and the low-percentage save. Every branch of
 * every roll is forced, so nothing here depends on luck. Characters are invented.
 *
 * Run: npm test defeat-outcomes
 */
import { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture } from './helpers/llmHarness.js';
import { purgeFixtures } from './helpers/purgeFixtures.js';

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);

await initDatabase();
const D = await import('../server/services/defeatOutcomeService.js');
const L = await import('../server/services/lastChanceService.js');
const C = await import('../server/services/campaignChapterService.js');
const { buildCampaign: buildWith, templateFill } = await import('../server/services/campaignBuildService.js');
const buildCampaign = (input) => buildWith({ fill: templateFill, ...input }); // no model
const { BREWERY } = await import('../server/data/campaignOutlines/brewery.js');
const { applyHpChange, rollDeathSave } = await import('../server/services/characterHpService.js');
const { resolveEnemyAttack } = await import('../server/services/enemyCombatService.js');
const { initializeTurnOrder, getTurnState, advanceTurn } = await import('../server/services/combatTurnService.js');
const { processResponseMarkers } = await import('../server/services/markerPipeline.js');
const { getEntry } = await import('../server/services/actionStateService.js');
const { resolvePlayerInitiative } = await import('../server/services/combatLoopService.js');
const { monsterByKey } = await import('../server/services/campaignBuilder/catalogs.js');
const { assignWorldId } = await import('../server/services/worldIdService.js');

const llm = installLlmStub({ strict: false, fallback: 'A beat passes.' });
const server = await startTurnServer();
// Long stretches here make no request: wake the kept-alive socket before each turn.
const send = server.post;
server.post = async (...args) => { await server.get('/api/dm-session/llm-status').catch(() => {}); return send(...args); };
const RANDOM = Math.random;
/** Every engine die lands at this fraction: 0 lowest, 0.999 highest. */
async function dice(fraction, fn) {
  Math.random = () => fraction;
  try { return await fn(); } finally { Math.random = RANDOM; }
}
const LOW = 0;
const HIGH = 0.999;

const made = [];
async function hero(prefix, { row = false, outline = BREWERY } = {}) {
  const f = await seedTurnFixture(dbRun, { prefix, hp: 20, maxHp: 20 });
  await dbRun("UPDATE characters SET level = 1, armor_class = 1, ability_scores = ?, gold_gp = 12, gold_sp = 3, inventory = '[]' WHERE id = ?",
    [JSON.stringify({ str: 14, dex: 14, con: 12, int: 10, wis: 10, cha: 10 }), f.characterId]);
  await assignWorldId('characters', f.characterId).catch(() => {});
  if (row) await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outline, seed: `${prefix}-seed` });
  made.push(f);
  return f;
}
const BLOCK = { name: 'Bandit', abilities: { str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, skills: {} };
const BEAST = { name: 'Wolf', abilities: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, skills: {} };
/** A fight on the player's turn, with the want fixed for every group. */
async function fight(f, { enemies = ['Bandit'], want = 'kill', block = BLOCK, placeName = null, hp = 8 } = {}) {
  const seq = Number((await dbGet('SELECT COALESCE(MAX(encounter_seq), 0) + 1 AS n FROM combat_enemies WHERE session_id = ?', [f.sessionId])).n);
  const rows = [];
  for (const name of enemies) {
    const r = await dbRun("INSERT INTO combat_enemies (session_id, encounter_seq, name, max_hp, current_hp, armor_class, attack_bonus, damage_dice, dex_mod, status, stats_json) VALUES (?, ?, ?, ?, ?, 10, 5, '1d6', 1, 'active', ?)",
      [f.sessionId, seq, name, hp, hp, JSON.stringify(block)]);
    rows.push({ id: Number(r.lastInsertRowid), name });
  }
  const key = (await dbGet('SELECT world_id FROM characters WHERE id = ?', [f.characterId])).world_id || `player:${f.characterId}`;
  await initializeTurnOrder(f.sessionId, seq, [
    { name: 'Hero', type: 'player', key, initiative: 20 },
    ...rows.map((e) => ({ name: e.name, type: 'enemy', key: `enemy:${f.sessionId}:${seq}:${e.id}`, initiative: 5 })),
  ]);
  const place = placeName ? await dbGet('SELECT * FROM chapter_places WHERE campaign_id = ? AND name = ?', [f.campaignId, placeName]) : null;
  await D.recordFightStart({ sessionId: f.sessionId, encounterSeq: seq, characterId: f.characterId, place, wave: place ? 1 : null });
  await setWant(f, seq, want);
  return { seq, rows, key, place };
}
async function setWant(f, seq, want) {
  const rec = await dbGet('SELECT wants_json FROM fight_records WHERE session_id = ? AND encounter_seq = ?', [f.sessionId, seq]);
  const wants = safeParse(rec.wants_json, {});
  for (const g of Object.keys(wants)) wants[g].want = typeof want === 'string' ? want : want[g];
  await dbRun('UPDATE fight_records SET wants_json = ? WHERE session_id = ? AND encounter_seq = ?', [JSON.stringify(wants), f.sessionId, seq]);
}
const pc = (f) => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
const down = (f, { stable = false } = {}) => dbRun('UPDATE characters SET current_hp = 0, is_unconscious = 1, is_dead = 0, death_save_successes = ?, death_save_failures = 0 WHERE id = ?', [stable ? 3 : 0, f.characterId]);
const heal = (f) => dbRun('UPDATE characters SET current_hp = 20, is_unconscious = 0, is_dead = 0, death_save_successes = 0, death_save_failures = 0, captive_json = NULL, active_conditions = \'[]\' WHERE id = ?', [f.characterId]);
const cfg = async (f) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config, {}) || {};
const clearFight = (f, seq) => dbRun('DELETE FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [f.sessionId, seq]);
const attack = (f, seq, name) => resolveEnemyAttack(f.sessionId, seq, name, { type: 'player', id: f.characterId, name: 'Player', armorClass: 1 }, { reaction: true, noReactionOffer: true });
const record = (f, seq) => dbGet('SELECT * FROM fight_records WHERE session_id = ? AND encounter_seq = ?', [f.sessionId, seq]);
const statuses = async (f, seq) => (await dbAll('SELECT status FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? ORDER BY id', [f.sessionId, seq])).map((e) => e.status);
/** Report the asked-for check with the player's d20, as the route does. */
async function report(f, d20) {
  const pending = (await cfg(f)).pendingRoll;
  const { resolveReportedRoll } = await import('../server/services/rollRequestService.js');
  const outcome = await resolveReportedRoll(f.sessionId, [d20]);
  return { res: await D.settleIntentRoll(f.sessionId, f.characterId, pending?.effectKey, outcome), pending };
}
async function companion(f, name, hp = 10) {
  const n = await dbRun("INSERT INTO npcs (name, race) VALUES (?, 'Human')", [name]);
  const c = await dbRun("INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status) VALUES (?, ?, 'Fighter', 1, 10, ?, 'active')", [Number(n.lastInsertRowid), f.characterId, hp]);
  return Number(c.lastInsertRowid);
}

try {
  const f = await hero('TEST_DO_A');

  group('0. Wants are rolled by the engine, and drive what follows');
  {
    const table = (sentient) => Array.from({ length: 100 }, (_, i) => D.rollWant(sentient, i + 1));
    const count = (list, w) => list.filter((x) => x === w).length;
    const s = table(true);
    const b = table(false);
    check(count(s, 'kill') === 30 && count(s, 'loot') === 20 && count(s, 'capture') === 15 && count(s, 'drive_off') === 15 && count(s, 'talk') === 10 && count(s, 'flee') === 10, 'a sentient group: 30 / 20 / 15 / 15 / 10 / 10');
    check(count(b, 'kill') === 60 && count(b, 'drive_off') === 25 && count(b, 'flee') === 15 && !b.some((w) => ['loot', 'capture', 'talk'].includes(w)), 'a beast: 60 / 25 / 15, and it never robs, captures or talks');
    const pr = await processResponseMarkers('[COMBAT_START: Enemies="Bandit, Bandit, Wolf"]', { characterId: f.characterId, sessionId: f.sessionId });
    const seq = await D.runningFight(f.sessionId);
    const wants = safeParse((await record(f, seq)).wants_json, {});
    check(Object.keys(wants).sort().join() === 'bandit,wolf' && wants.bandit.sentient === true && wants.wolf.sentient === false, 'one want per group, and the stat block says who is sentient');
    check(Object.values(wants).every((w) => D.WANTS.includes(w.want)), 'each is one of the six');
    check(/What each side wants/.test(pr.handlerResults[0].result.systemNote), 'the DM is told');
    await dbRun('UPDATE combat_enemies SET name = ? WHERE session_id = ? AND name = ?', ['Stranger', f.sessionId, 'Wolf']);
    check((await D.effectiveWant(f.sessionId, seq, 'Stranger')).want === 'kill', 'a group with no roll on record just fights');
    await clearFight(f, seq);
    await dbRun("UPDATE dm_sessions SET session_config = '{}' WHERE id = ?", [f.sessionId]);
  }

  group('1. Run and fail / run and get away');
  {
    const x = await fight(f, { enemies: ['Bandit 1', 'Bandit 2'] });
    const ask = await dice(HIGH, () => D.beginRun(f.sessionId, f.characterId));
    let pending = (await cfg(f)).pendingRoll;
    check(ask.asked && ['Athletics', 'Acrobatics'].includes(ask.asked) && pending.dc === 22, `the engine rolls the pursuit (20 + 1) and asks the player for a d20 to beat it (${ask.asked}, ${pending?.dc})`);
    check(!ask.lines.some((l) => /\b22\b/.test(l)), 'the number is not shown');
    check((await D.beginRun(f.sessionId, f.characterId)).success === false, 'a second try while one is waiting is refused');
    let { res } = await report(f, 12);
    check(res.success === false && !res.ending && (await D.runningFight(f.sessionId)) === x.seq, 'caught: the fight goes on');
    check((await getEntry(f.sessionId, x.seq, x.key)).exposed && await D.isExposed(f.sessionId, f.characterId), 'and the party is exposed');
    const hit = await dice(0.5, () => attack(f, x.seq, 'Bandit 1'));
    check(hit.attackMode === 'advantage', 'attacks against them have advantage');
    const esc = await processResponseMarkers('[COMBAT_ESCAPE: How="anyway"]', { characterId: f.characterId, sessionId: f.sessionId });
    check(esc.handlerResults[0].result.success === false, 'the DM cannot hand over the escape the dice refused');
    await heal(f);
    for (let i = 0; i < 3; i++) await advanceTurn(f.sessionId, x.seq);
    check((await getTurnState(f.sessionId, x.seq)).currentTurn.type === 'player' && !(await D.isExposed(f.sessionId, f.characterId)), 'it ends at the start of the player\'s next turn');
    await heal(f);
    const normal = await dice(0.5, () => attack(f, x.seq, 'Bandit 1'));
    check(normal.attackMode == null, 'and so does the advantage');
    await heal(f);
    await dice(LOW, () => D.beginRun(f.sessionId, f.characterId));
    ({ res, pending } = await report(f, 12));
    check(pending.dc === 3 && res.success === true && res.ending === 'escaped', 'a better roll gets away');
    await D.finishFight(f.sessionId, x.seq, { ending: res.ending });
    check((await record(f, x.seq)).ending === 'escaped' && (await statuses(f, x.seq)).every((s) => s === 'active'), 'recorded as an escape, the enemies left standing');
    await clearFight(f, x.seq);
    check((await D.beginRun(f.sessionId, f.characterId)).success === false, 'with no fight there is nothing to run from');
    const tie = await fight(f, {});
    await dice(HIGH, () => D.beginRun(f.sessionId, f.characterId));
    ({ pending } = await report(f, 1));
    check(pending.dc === 22, 'the pursuit has to be beaten, not tied');
    await clearFight(f, tie.seq);
  }

  group('2. Run and hide, then ambush');
  {
    const x = await fight(f, { enemies: ['Bandit 1', 'Bandit 2'] });
    await dice(HIGH, () => D.beginHide(f.sessionId, f.characterId));
    let { res, pending } = await report(f, 10);
    check(pending.name === 'Stealth' && pending.dc === 21 && res.success === false && (await D.runningFight(f.sessionId)) === x.seq, 'Stealth against their Perception (engine: 20 + 0); seen: the fight goes on');
    await dice(LOW, () => D.beginHide(f.sessionId, f.characterId));
    ({ res } = await report(f, 10));
    check(res.success && res.ending === 'hidden', 'unseen: the fight ends hidden');
    await D.finishFight(f.sessionId, x.seq, { ending: 'hidden' });
    await clearFight(f, x.seq);
    check((await record(f, x.seq)).ending === 'hidden' && (await cfg(f)).ambush.enemyIds.length === 2, 'and the two of them can be ambushed');
    await dbRun('UPDATE combat_enemies SET current_hp = 5 WHERE id = ?', [x.rows[0].id]);
    await dice(LOW, () => D.beginAmbush(f.sessionId, f.characterId));
    ({ res } = await report(f, 15));
    const seq2 = await D.runningFight(f.sessionId);
    const back = await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? ORDER BY id', [f.sessionId, seq2]);
    check(res.success && seq2 > x.seq && back.length === 2, 'the ambush starts a new fight with the same two');
    check(back[0].current_hp === 5 && back[0].max_hp === 8 && safeParse(back[0].stats_json, {}).name === 'Bandit', 'wounds and stat block carried over');
    const key = (await pc(f)).world_id;
    await resolvePlayerInitiative(f.sessionId, 15);
    check(!!(await getEntry(f.sessionId, seq2, key)).hidden, 'and the player starts it unseen: advantage on the first attack');
    check((await cfg(f)).ambush === undefined && (await D.beginAmbush(f.sessionId, f.characterId)).success === false, 'it can be sprung once');
    await clearFight(f, seq2);
    const y = await fight(f, {});
    await dice(LOW, () => D.beginHide(f.sessionId, f.characterId));
    await report(f, 10);
    await clearFight(f, y.seq);
    await dice(HIGH, () => D.beginAmbush(f.sessionId, f.characterId));
    ({ res } = await report(f, 3));
    const seq3 = await D.runningFight(f.sessionId);
    await resolvePlayerInitiative(f.sessionId, 15);
    check(res.success === false && seq3 > y.seq && !(await getEntry(f.sessionId, seq3, key)).hidden, 'a spotted ambush starts the fight with no advantage');
    await clearFight(f, seq3);
    await dbRun("UPDATE dm_sessions SET session_config = '{}' WHERE id = ?", [f.sessionId]);
  }

  group('3. Call for help: only people the world has');
  {
    let x = await fight(f, {});
    let r = await dice(HIGH, () => D.callForHelp(f.sessionId, f.characterId));
    check(r.help === 'nobody' && /Nobody is near/.test(r.lines[0]), 'with nobody near, nobody comes, whatever the dice say');
    r = await D.callForHelp(f.sessionId, f.characterId);
    check(r.success === false, 'once per fight');
    await clearFight(f, x.seq);
    const g = await hero('TEST_DO_HELP', { row: true });
    const near = await D.whoIsNear(await pc(g));
    const glow = near.find((p) => p.name === 'Glowkindle');
    check(glow?.dc === D.HELP_DC.here, 'at the brewery Glowkindle is right here');
    check(near.every((p) => !['rival', 'enemy'].includes(p.role)), 'rivals and enemies are not help');
    await C.enterPlace(g.campaignId, 'The Lab');
    check((await D.whoIsNear(await pc(g))).find((p) => p.name === 'Glowkindle')?.dc === D.HELP_DC.near, 'from the lab they are further off');
    await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id IN (SELECT npc_id FROM chapter_people WHERE campaign_id = ? AND name != 'Glowkindle')", [g.campaignId]);
    check((await D.whoIsNear(await pc(g))).length === 1, 'the dead do not come');
    x = await fight(g, {});
    r = await dice(LOW, () => D.callForHelp(g.sessionId, g.characterId));
    check(r.help === 'none' && (await dbAll('SELECT id FROM combat_allies WHERE session_id = ?', [g.sessionId])).length === 0, 'a low roll: nobody comes');
    await clearFight(g, x.seq);
    x = await fight(g, {});
    r = await dice(HIGH, () => D.callForHelp(g.sessionId, g.characterId));
    const ally = await dbGet("SELECT * FROM combat_allies WHERE session_id = ? AND status = 'active'", [g.sessionId]);
    check(r.help === 'arrived' && r.came.join() === 'Glowkindle' && ally?.name === 'Glowkindle', 'a high roll: Glowkindle comes');
    check(ally.max_hp === monsterByKey('commoner').hp && ally.armor_class === monsterByKey('commoner').ac, 'with no stat block of their own, as the book Commoner');
    check((await getTurnState(g.sessionId, x.seq)).turnOrder.some((c) => c.type === 'ally' && c.name === 'Glowkindle'), 'and takes turns');
    await D.finishFight(g.sessionId, x.seq, { ending: 'escaped' });
    check((await dbGet('SELECT status FROM combat_allies WHERE id = ?', [ally.id])).status === 'dismissed', 'and goes home when the fight is over');
    await clearFight(g, x.seq);
    await C.enterPlace(g.campaignId, 'The Lab');
    const lead = await dbRun("INSERT INTO npcs (name, race) VALUES ('TEST_DO Warden', 'Human')");
    await dbRun("INSERT INTO factions (campaign_id, name, influence_areas, leader_npc_id, status) VALUES (?, 'TEST_DO Watch', ?, ?, 'active')", [g.campaignId, JSON.stringify(['The Lab']), Number(lead.lastInsertRowid)]);
    check((await D.whoIsNear(await pc(g))).some((p) => p.name === 'TEST_DO Warden' && p.source === 'faction'), 'the head of a faction that holds this place counts as near');
    await dbRun('DELETE FROM factions WHERE campaign_id = ?', [g.campaignId]);
  }

  group('4. Knockout: only a sentient enemy whose want allows it');
  for (const [want, block, ko] of [
    ['capture', BLOCK, true], ['loot', BLOCK, true], ['talk', BLOCK, true], ['drive_off', BLOCK, true],
    ['kill', BLOCK, false], ['flee', BLOCK, false], ['drive_off', BEAST, false],
  ]) {
    await heal(f);
    await dbRun('UPDATE characters SET current_hp = 1 WHERE id = ?', [f.characterId]);
    const x = await fight(f, { want, block });
    const r = await dice(0.5, () => attack(f, x.seq, 'Bandit'));
    const row = await pc(f);
    const rec = await record(f, x.seq);
    check(row.current_hp === 0 && !row.is_dead && (row.death_save_successes === 3) === ko, `${want}${block === BEAST ? ' (beast)' : ''}: ${ko ? 'stable at 0 HP' : 'dying at 0 HP'}`);
    check(ko ? /wants/.test(safeParse(rec.knockout_json, {}).reason || '') && r.hpResult.knockedOut === true : rec.knockout_json === null, ko ? 'the want that caused it is recorded' : 'and no knockout is recorded');
    if (ko) check(!!(await cfg(f)).pendingRecoveryDie, 'the player\'s own 1d4 for waking is asked for');
    const again = await dice(0.5, () => attack(f, x.seq, 'Bandit'));
    check(want === 'kill' ? again.success !== false && (await pc(f)).death_save_failures === 2 : again.success === false && (await pc(f)).death_save_failures === 0, want === 'kill' ? 'a killer strikes the fallen: from arm\'s length that is a critical, two failures' : 'a group that does not want them dead leaves the fallen alone');
    await clearFight(f, x.seq);
    await dbRun("UPDATE dm_sessions SET session_config = '{}' WHERE id = ?", [f.sessionId]);
  }
  await heal(f);

  group('5. Beaten: prisoner, robbed, spared, driven off, or only death saves');
  for (const [want, block, ending] of [
    ['capture', BLOCK, 'captured'], ['loot', BLOCK, 'robbed'], ['talk', BLOCK, 'spared'], ['drive_off', BLOCK, 'driven_off'],
    ['drive_off', BEAST, 'driven_off'], ['flee', BEAST, 'driven_off'], ['kill', BLOCK, null],
  ]) {
    await heal(f);
    await dbRun('UPDATE characters SET gold_gp = 12, gold_sp = 3 WHERE id = ?', [f.characterId]);
    const x = await fight(f, { want, block });
    await down(f, { stable: block === BLOCK && want !== 'kill' });
    const r = await D.checkRunningFight(f.sessionId, f.characterId);
    check(r.ending === ending, `${want}${block === BEAST ? ' (beast)' : ''}: ${ending || 'no defeat ending, the fight goes on'}`);
    const row = await pc(f);
    if (ending === 'captured') check(safeParse(row.captive_json, {}).captors === 'bandit', 'the captive state is on the character');
    if (ending === 'robbed') check(row.gold_gp === 0 && row.gold_sp === 0 && r.detail.coin.gp === 12, 'every coin is gone, and how much is recorded');
    if (ending && ending !== 'captured') check(row.captive_json === null, 'nobody is a prisoner');
    if (ending) {
      await D.finishFight(f.sessionId, x.seq, { ending: r.ending, detail: r.detail });
      const rec = await record(f, x.seq);
      check(rec.ending === ending && safeParse(rec.detail_json, {}).want === want, 'recorded as its own ending, with the want behind it');
    }
    await clearFight(f, x.seq);
  }
  {
    await heal(f);
    const x = await fight(f, { want: 'capture' });
    await down(f, { stable: true });
    const c = await companion(f, 'TEST_DO Standing');
    check((await D.checkRunningFight(f.sessionId, f.characterId)).ending === null, 'while a companion still stands, it is not over');
    await dbRun('UPDATE companions SET companion_current_hp = 0 WHERE id = ?', [c]);
    check((await D.checkRunningFight(f.sessionId, f.characterId)).ending === 'captured', 'when they fall too, it is');
    await dbRun('DELETE FROM companions WHERE id = ?', [c]);
    await clearFight(f, x.seq);
    await heal(f);
    const y = await fight(f, { enemies: ['Bandit', 'Ogre'], want: { bandit: 'capture', ogre: 'kill' } });
    await down(f, { stable: true });
    check((await D.checkRunningFight(f.sessionId, f.characterId)).ending === null, 'one group that wants them dead keeps the fight going');
    await clearFight(f, y.seq);
    await heal(f);
    const z = await fight(f, {});
    await dbRun('UPDATE characters SET current_hp = 0, is_dead = 1 WHERE id = ?', [f.characterId]);
    check((await D.checkRunningFight(f.sessionId, f.characterId)).ending === 'death', 'death still ends it');
    await D.finishFight(f.sessionId, z.seq, {});
    check((await record(f, z.seq)).ending === 'death', 'and is recorded as death');
    await clearFight(f, z.seq);
    await heal(f);
  }
  {
    const g = await hero('TEST_DO_DECL', { row: true });
    await C.enterPlace(g.campaignId, 'Beer Cellar');
    const x = await fight(g, { want: 'capture', placeName: 'Beer Cellar' });
    check((await D.effectiveWant(g.sessionId, x.seq, 'Bandit')).want === 'kill', 'an outcome the place does not declare is not open there');
    await setWant(g, x.seq, 'drive_off');
    check((await D.effectiveWant(g.sessionId, x.seq, 'Bandit')).want === 'drive_off', 'one it declares is');
    await down(g, { stable: true });
    const r = await D.checkRunningFight(g.sessionId, g.characterId);
    check(r.ending === 'driven_off' && (await C.chapterView(g.campaignId)).chapter.here === "Wizard's Tower Brewing Co.", 'driven off: the party is back at a safe place');
    await clearFight(g, x.seq);
  }

  group('6. Captivity: escape, ransom, and play goes on');
  {
    const g = await hero('TEST_DO_CAP', { row: true });
    const capture = () => dbRun('UPDATE characters SET captive_json = ? WHERE id = ?', [JSON.stringify({ captors: 'bandit', place: 'The Lab', escapeDc: 10, triedDay: null }), g.characterId]);
    check((await D.handleIntent(g.sessionId, g.characterId, 'escape_captivity')).success === false && (await D.handleIntent(g.sessionId, g.characterId, 'pay_ransom')).success === false, 'a free character has nothing to escape or ransom');
    await capture();
    check((await C.enterPlace(g.campaignId, 'The Lab')).success === false, 'a captive goes nowhere');
    llm.reply('The guard shrugs.');
    const turn = await server.post(`/api/dm-session/${g.sessionId}/message`, { action: 'I talk to the guard.' });
    check(turn.status === 200 && turn.body.captive === true, 'play goes on, and the client knows');
    const sent = (await dbGet("SELECT system_prompt FROM ai_call_log WHERE session_id = ? ORDER BY id DESC LIMIT 1", [g.sessionId])).system_prompt;
    check(/is a CAPTIVE of the bandit/.test(sent), 'and the DM is told');
    await D.handleIntent(g.sessionId, g.characterId, 'escape_captivity');
    let { res, pending } = await report(g, 2);
    check(pending.dc === 10 && res.success === false && (await D.captivity(g.characterId)) !== null, 'the captors\' passive Perception is the number; a failure holds');
    check((await D.handleIntent(g.sessionId, g.characterId, 'escape_captivity')).success === false, 'one try a day');
    const { advanceDays } = await import('../server/services/scheduleService.js');
    await advanceDays(1, { campaignId: g.campaignId });
    await D.handleIntent(g.sessionId, g.characterId, 'escape_captivity');
    ({ res } = await report(g, 15));
    check(res.success === true && (await D.captivity(g.characterId)) === null, 'the next day, a success frees them');
    await capture();
    let r = await D.handleIntent(g.sessionId, g.characterId, 'pay_ransom');
    check(r.freed === 'ransom' && (await pc(g)).gold_gp === 0 && (await D.captivity(g.characterId)) === null, 'a ransom takes every coin and frees them');
    await capture();
    r = await D.handleIntent(g.sessionId, g.characterId, 'pay_ransom');
    check(r.freed === 'patron' && (await L.lastingCostLines(g.characterId)).some((l) => /debt/.test(l) || /owe Glowkindle/.test(l)), 'with no coin, the patron pays and is owed');
    await capture();
    await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id IN (SELECT npc_id FROM chapter_people WHERE campaign_id = ?)", [g.campaignId]);
    check((await D.handleIntent(g.sessionId, g.characterId, 'pay_ransom')).success === false, 'with no coin and no patron there is no ransom');
  }

  group('7. The player surrenders: the captor answers from its want');
  for (const [want, block, accepted, ending] of [
    ['capture', BLOCK, true, 'surrendered_captured'], ['loot', BLOCK, true, 'surrendered_robbed'], ['drive_off', BLOCK, true, 'surrendered_driven_off'],
    ['talk', BLOCK, true, 'surrendered_spared'], ['flee', BLOCK, true, 'enemy_fled'], ['kill', BLOCK, true, 'surrendered_captured'], ['drive_off', BEAST, false, undefined],
  ]) {
    await heal(f);
    const x = await fight(f, { want, block });
    const r = await D.surrender(f.sessionId, f.characterId);
    check(r.success && r.accepted === accepted && r.ending === ending, `${want}${block === BEAST ? ' (beast)' : ''}: ${accepted ? ending : 'refused, the fight goes on'}`);
    if (want === 'flee') check((await statuses(f, x.seq)).every((s) => s === 'fled'), 'they run for it');
    await clearFight(f, x.seq);
  }
  await heal(f);
  check((await D.surrender(f.sessionId, f.characterId)).success === false, 'with no fight there is nobody to surrender to');
  {
    const x = await fight(f, { want: 'capture' });
    llm.reply('You say the word.');
    const said = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'I surrender! I give up!' });
    check(said.status === 200 && (await D.captivity(f.characterId)) === null && !said.body.fightEnding, 'saying it in prose is not the act');
    await dbRun('UPDATE combat_turn_state SET current_index = 0 WHERE session_id = ?', [f.sessionId]);
    await dbRun("UPDATE dm_sessions SET session_config = '{}' WHERE id = ?", [f.sessionId]);
    await heal(f);
    llm.reply('They bind your hands.');
    const act = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'I surrender.', combatIntent: 'surrender' });
    check(act.body.combatEnd === true && act.body.fightEnding === 'surrendered_captured' && act.body.captive === true, 'the button is');
    check((await record(f, x.seq)).ending === 'surrendered_captured' && /taken prisoner/.test(act.body.narrative), 'recorded apart from being captured after a defeat');
    check(!(await D.runningFight(f.sessionId)), 'and the fight is over');
    check((await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'x', combatIntent: 'dance' })).status === 400, 'an unknown action is refused');
    await heal(f);
  }

  group('8. Enemies that fled may come back');
  {
    const g = await hero('TEST_DO_REG', { row: true });
    const x = await fight(g, { enemies: ['Bandit 1', 'Bandit 2'] });
    await dbRun("UPDATE combat_enemies SET status = 'fled', current_hp = 4 WHERE session_id = ? AND encounter_seq = ?", [g.sessionId, x.seq]);
    await D.finishFight(g.sessionId, x.seq, {});
    await clearFight(g, x.seq);
    const away = () => dbAll('SELECT status FROM fled_enemies WHERE character_id = ?', [g.characterId]);
    check((await away()).length === 2 && (await record(g, x.seq)).ending === 'enemy_fled', 'both are on record as away');
    check((await dice(LOW, () => D.rollRegroup(g.characterId))).length === 0 && (await away()).every((e) => e.status === 'away'), 'a low roll: they stay away');
    check((await dice(HIGH, () => D.rollRegroup(g.characterId))).length === 2, 'a high roll: they are coming, as a group');
    let back = await D.bringBackReturning(g.sessionId, g.characterId);
    let seq = await D.runningFight(g.sessionId);
    let rows = await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [g.sessionId, seq]);
    check(back.joined === false && rows.length === 2 && rows.every((e) => e.current_hp === 4 && e.max_hp === 8), 'with no fight running it is a new fight, at the HP they left with');
    check((await away()).every((e) => e.status === 'returned') && (await D.bringBackReturning(g.sessionId, g.characterId)) === null, 'they come back once');
    await dbRun("UPDATE combat_enemies SET status = 'fled' WHERE session_id = ? AND encounter_seq = ?", [g.sessionId, seq]);
    await D.finishFight(g.sessionId, seq, {});
    await clearFight(g, seq);
    const y = await fight(g, { enemies: ['Wolf'], block: BEAST });
    await dice(HIGH, () => D.rollRegroup(g.characterId));
    back = await D.bringBackReturning(g.sessionId, g.characterId);
    seq = await D.runningFight(g.sessionId);
    rows = await dbAll('SELECT name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [g.sessionId, seq]);
    check(back.joined === true && seq === y.seq && rows.length === 3, 'with a fight running they join it');
    check((await getTurnState(g.sessionId, seq)).turnOrder.length === 4, 'and are in the turn order');
    await clearFight(g, seq);
    await dbRun("UPDATE fled_enemies SET status = 'returning' WHERE character_id = ?", [g.characterId]);
    await down(g);
    check((await D.bringBackReturning(g.sessionId, g.characterId)) === null, 'nobody is set on a fallen character');
    await heal(g);
  }

  group('9. Stalemate');
  {
    await heal(f);
    await dbRun("UPDATE dm_sessions SET session_config = '{}' WHERE id = ?", [f.sessionId]);
    const x = await fight(f, {});
    const round = async (n) => dbRun('UPDATE combat_turn_state SET round_number = ? WHERE session_id = ? AND encounter_seq = ?', [n, f.sessionId, x.seq]);
    const step = async (n) => { await round(n); return (await D.checkRunningFight(f.sessionId, f.characterId)).ending; };
    check([await step(1), await step(2), await step(3)].every((e) => e === null), 'two quiet rounds are not enough');
    await dbRun('UPDATE combat_enemies SET current_hp = current_hp - 1 WHERE session_id = ? AND encounter_seq = ?', [f.sessionId, x.seq]);
    check(await step(4) === null && await step(5) === null && await step(6) === null, 'a wound starts the count again');
    await dbRun('UPDATE characters SET current_hp = 19 WHERE id = ?', [f.characterId]);
    check(await step(7) === null && await step(8) === null && await step(9) === null, 'on either side');
    await dbRun('UPDATE characters SET current_hp = 20 WHERE id = ?', [f.characterId]);
    check(await step(10) === 'stalemate', `${D.STALEMATE_ROUNDS} quiet rounds (healing is not harm): both sides break off`);
    await D.finishFight(f.sessionId, x.seq, { ending: 'stalemate' });
    check((await record(f, x.seq)).ending === 'stalemate' && (await statuses(f, x.seq)).join() === 'active', 'its own ending, with nobody beaten');
    check((await D.finishFight(f.sessionId, x.seq, { ending: 'won' })).ending === 'stalemate', 'an ending is recorded once');
    await clearFight(f, x.seq);
    const y = await fight(f, {});
    await down(f);
    await dbRun('UPDATE combat_turn_state SET round_number = 1 WHERE session_id = ?', [f.sessionId]);
    await D.checkRunningFight(f.sessionId, f.characterId);
    await dbRun('UPDATE combat_turn_state SET round_number = 9 WHERE session_id = ?', [f.sessionId]);
    check((await D.checkRunningFight(f.sessionId, f.characterId)).ending === null, 'a character making death saves is not a stalemate');
    await clearFight(f, y.seq);
    await heal(f);
  }

  group('10. Driven off and spared are not the party escaping or settling');
  {
    const x = await fight(f, { want: 'drive_off' });
    const r = await D.beginRun(f.sessionId, f.characterId);
    check(r.ending === 'driven_off' && !r.asked, 'enemies who want the party gone let it go: driven off, no roll');
    await clearFight(f, x.seq);
    const y = await fight(f, { want: 'flee' });
    check((await D.beginRun(f.sessionId, f.characterId)).ending === 'escaped', 'enemies who want out do not chase: an escape');
    await clearFight(f, y.seq);
    check(new Set(Object.values(D.ENDING_TEXT)).size === Object.keys(D.ENDING_TEXT).length, 'every ending reads differently');
    const away = await hero('TEST_DO_AWAY', { row: true });
    await C.enterPlace(away.campaignId, 'Beer Cellar');
    const run = await fight(away, { want: 'flee', placeName: 'Beer Cellar' });
    llm.reply('You bolt. [COMBAT_ESCAPE: How="out the door"] [COMBAT_START: Enemies="Ghoul"]');
    const t = await server.post(`/api/dm-session/${away.sessionId}/message`, { action: 'I run for it.', combatIntent: 'run' });
    check(t.body.fightEnding === 'escaped' && !(await dbGet("SELECT 1 AS ok FROM combat_enemies WHERE session_id = ? AND name = 'Ghoul'", [away.sessionId])) && (t.body.narrative.match(/get away/g) || []).length === 1 && !(await D.runningFight(away.sessionId)), 'a run the engine decided is told once, whatever markers the DM adds');
    check((await record(away, run.seq)).ending === 'escaped' && (await C.chapterView(away.campaignId)).chapter.here === "Wizard's Tower Brewing Co.", 'and the party is out of the place it ran from');
    const won = await fight(f, {});
    await dbRun("UPDATE combat_enemies SET status = 'dead', current_hp = 0 WHERE session_id = ? AND encounter_seq = ?", [f.sessionId, won.seq]);
    check((await D.finishFight(f.sessionId, won.seq, {})).ending === 'won', 'a win is still a win');
    await clearFight(f, won.seq);
    for (const [status, ending] of [['fled', 'enemy_fled'], ['surrendered', 'enemy_surrendered'], ['settled', 'settled']]) {
      const z = await fight(f, {});
      await dbRun('UPDATE combat_enemies SET status = ? WHERE session_id = ? AND encounter_seq = ?', [status, f.sessionId, z.seq]);
      check((await D.finishFight(f.sessionId, z.seq, {})).ending === ending, `${status} is recorded as ${ending}`);
      await clearFight(f, z.seq);
    }
    const g = await hero('TEST_DO_ESC', { row: true });
    const w = await fight(g, {});
    const e = await dice(LOW, () => processResponseMarkers('[COMBAT_ESCAPE: How="slipped off"]', { characterId: g.characterId, sessionId: g.sessionId }));
    check(e.handlerResults[0].result.success === false && !!(await cfg(g)).pendingIntent, 'in a row-built campaign a declared escape becomes the player\'s roll');
    await clearFight(g, w.seq);
    const old = await fight(f, {});
    const o = await processResponseMarkers('[COMBAT_ESCAPE: How="slipped off"]', { characterId: f.characterId, sessionId: f.sessionId });
    check(o.handlerResults[0].result.success === true, 'in an older campaign it works as it did');
    await clearFight(f, old.seq);
  }

  group('11. The low-percentage save');
  {
    const g = await hero('TEST_DO_SAVE');
    const dying = (failures = 2) => dbRun('UPDATE characters SET current_hp = 0, is_unconscious = 1, is_dead = 0, death_save_successes = 1, death_save_failures = ? WHERE id = ?', [failures, g.characterId]);
    const rolls = () => dbAll('SELECT * FROM last_chance_rolls WHERE session_id = ?', [g.sessionId]);
    await dying();
    let r = await dice(LOW, () => rollDeathSave(g.characterId, 5, { sessionId: g.sessionId }));
    check(r.outcome === 'saved' && r.savedFromDeath.savior.kind === 'stranger' && r.savedFromDeath.cost === 'debt', 'nobody on record is near: the roll still happens, and a stranger may come');
    for (const t of ['last_chance_rolls', 'lasting_costs']) await dbRun(`DELETE FROM ${t} WHERE character_id = ?`, [g.characterId]);
    const comp = await companion(g, 'TEST_DO Friend');
    await dying(1);
    r = await dice(LOW, () => rollDeathSave(g.characterId, 5, { sessionId: g.sessionId }));
    check(r.failures === 2 && (await rolls()).length === 0, 'a second failure is not the death point: no roll');
    await dying();
    r = await dice(LOW, () => rollDeathSave(g.characterId, 15, { sessionId: g.sessionId }));
    check(r.successes === 2 && (await rolls()).length === 0, 'nor is a success');
    const x = await fight(g, {});
    await dying();
    r = await dice(0.0999, () => rollDeathSave(g.characterId, 5, { sessionId: g.sessionId }));
    let row = await pc(g);
    check(r.outcome === 'saved' && r.died === false && row.is_dead === 0 && row.current_hp === 0 && row.death_save_successes === 3 && row.death_save_failures === 0, 'a 10 saves: alive, stable at 0 HP');
    check(r.savedFromDeath.savior.name === 'TEST_DO Friend' && r.savedFromDeath.roll === 10, 'by the companion who is there');
    const costs = await dbAll('SELECT * FROM lasting_costs WHERE character_id = ?', [g.characterId]);
    check(costs.length === 1 && costs[0].kind === 'debt' && costs[0].owed_to === 'TEST_DO Friend', `always at a lasting cost (${costs[0]?.kind})`);
    check(!!(await cfg(g)).pendingRecoveryDie, 'the player rolls their own 1d4 to wake');
    const check1 = await D.checkRunningFight(g.sessionId, g.characterId);
    check(check1.ending === 'saved' && /TEST_DO Friend gets you out/.test(check1.lines.join()), 'the savior takes them out of the fight');
    check((await D.checkRunningFight(g.sessionId, g.characterId)).ending !== 'saved', 'once');
    await dying();
    r = await dice(LOW, () => rollDeathSave(g.characterId, 5, { sessionId: g.sessionId }));
    check(r.died === true && (await rolls()).length === 1, 'never twice in one fight');
    await clearFight(g, x.seq);
    const y = await fight(g, {});
    await dying();
    r = await dice(0.1, () => rollDeathSave(g.characterId, 1, { sessionId: g.sessionId }));
    check(r.died === true && (await rolls()).length === 2 && (await rolls())[1].roll === 11 && (await rolls())[1].saved === 0, 'an 11 does not: the roll is spent and death stands');
    check((await dbAll('SELECT id FROM lasting_costs WHERE character_id = ?', [g.characterId])).length === 1, 'and costs nothing');
    await dying();
    r = await dice(LOW, () => applyHpChange(g.characterId, -3, 'a blow'));
    check(r.died === true && (await rolls()).length === 2, 'a failed roll is not tried again in that fight either');
    await clearFight(g, y.seq);
    const z = await fight(g, {});
    await dying();
    r = await dice(LOW, () => applyHpChange(g.characterId, -3, 'a blow'));
    row = await pc(g);
    check(r.died === false && r.savedFromDeath && row.is_dead === 0 && row.death_save_successes === 3, 'a killing blow at 0 HP is a death point too');
    await clearFight(g, z.seq);
    await dbRun('UPDATE companions SET companion_current_hp = 0 WHERE id = ?', [comp]);
    check((await L.plausibleSavior(g.characterId))?.kind === 'stranger', 'a fallen companion saves nobody: only a stranger could');
    await dbRun("UPDATE companions SET companion_current_hp = 5, status = 'dismissed' WHERE id = ?", [comp]);
    check((await L.plausibleSavior(g.characterId))?.kind === 'stranger', 'nor does one who has left');
    const h = await hero('TEST_DO_SAVE2', { row: true });
    const who = async () => L.plausibleSavior(h.characterId);
    const only = async (name) => dbRun("UPDATE npcs SET lifecycle_status = CASE WHEN name = ? THEN 'alive' ELSE 'deceased' END WHERE id IN (SELECT npc_id FROM chapter_people WHERE campaign_id = ?)", [name, h.campaignId]);
    await only('Glowkindle');
    check((await who())?.kind === 'patron', 'the patron, when the party is with them');
    await C.enterPlace(h.campaignId, 'The Lab');
    check((await who())?.name === 'Glowkindle', 'from the lab too: they could reach it');
    await C.acceptQuest(h.campaignId, (await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [h.campaignId])).id);
    check((await who())?.name === 'Glowkindle', 'but yes while the party is on their job');
    await dbRun("UPDATE chapter_people SET role = 'ally', place_id = (SELECT current_place_id FROM campaign_chapters WHERE id = chapter_people.chapter_id) WHERE campaign_id = ? AND name = 'Glowkindle'", [h.campaignId]);
    check((await who())?.kind === 'ally', 'an ally at the same place');
    await dbRun("UPDATE chapter_people SET role = 'rival' WHERE campaign_id = ? AND name = 'Glowkindle'", [h.campaignId]);
    check((await who())?.kind === 'stranger', 'a rival saves nobody');
    await dbRun("UPDATE characters SET class = 'Warlock', subclass = 'The Fiend' WHERE id = ?", [h.characterId]);
    check((await who())?.kind === 'power' && 'a warlock\'s patron');
    await dbRun('UPDATE characters SET subclass = NULL WHERE id = ?', [h.characterId]);
    check((await who())?.kind === 'stranger', 'not before a patron is chosen');
    await L.addLastingCost(h.characterId, { kind: 'scar', owedTo: 'Nobody', reason: 'test' });
    check(safeParse((await pc(h)).injuries, []).some((i) => /Scar/.test(i)), 'a scar is on the sheet');
    check(L.LAST_CHANCE_PERCENT === 10, 'ten percent');
    const k = await hero('TEST_DO_SAVE3');
    await companion(k, 'TEST_DO Rescuer');
    const w = await fight(k, {});
    await dbRun('UPDATE characters SET current_hp = 0, is_unconscious = 1, death_save_failures = 2 WHERE id = ?', [k.characterId]);
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify({ pendingDeathSave: { characterId: k.characterId } }), k.sessionId]);
    llm.reply('Hands drag you clear.');
    const turn = await dice(0.0499, () => server.post(`/api/dm-session/${k.sessionId}/message`, { action: '4' }));
    check(turn.body.fightEnding === 'saved' && turn.body.combatEnd === true && /TEST_DO Rescuer saves you/.test(turn.body.narrative), 'through the route: saved, told, and out of the fight');
    check((await record(k, w.seq)).ending === 'saved' && (await pc(k)).is_dead === 0, 'and on record');
    llm.reply('You breathe.');
    await server.post(`/api/dm-session/${k.sessionId}/message`, { action: '2' });
    const sp = (await dbGet('SELECT system_prompt FROM ai_call_log WHERE session_id = ? ORDER BY id DESC LIMIT 1', [k.sessionId])).system_prompt;
    check(/LASTING COSTS the player character carries/.test(sp), 'the DM carries the cost from then on');
  }

  group('12. Win the fight, lose the objective');
  {
    const g = await hero('TEST_DO_OBJ', { row: true });
    const obj = async (id = 'storeroom-rat') => safeParse((await dbGet("SELECT objectives_json FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [g.campaignId])).objectives_json, []).find((o) => o.id === id);
    const setObjectives = (list) => dbRun("UPDATE chapter_quests SET objectives_json = ? WHERE campaign_id = ? AND kind = 'main'", [JSON.stringify(list), g.campaignId]);
    const original = await obj();
    await C.enterPlace(g.campaignId, 'Storeroom');
    const at = async (round, seq) => { await dbRun('UPDATE combat_turn_state SET round_number = ? WHERE session_id = ? AND encounter_seq = ?', [round, g.sessionId, seq]); return D.checkRunningFight(g.sessionId, g.characterId); };
    let x = await fight(g, { enemies: ['Rat'], block: monsterByKey('rat'), placeName: 'Storeroom', hp: 1 });
    await at(10, x.seq);
    check((await obj()).state === 'open', 'at the tenth round the rat can still be stopped');
    await at(11, x.seq);
    const big = await dbGet('SELECT * FROM combat_enemies WHERE id = ?', [x.rows[0].id]);
    check((await obj()).state === 'lost' && big.max_hp === monsterByKey('giant rat').hp && big.attack_bonus === 4, 'past it the objective is lost, and the rat is a Giant Rat');
    await dbRun("UPDATE combat_enemies SET status = 'dead', current_hp = 0 WHERE id = ?", [x.rows[0].id]);
    const end = await D.finishFight(g.sessionId, x.seq, {});
    check(end.ending === 'won' && (await obj()).state === 'lost', 'the fight is won and the objective stays lost');
    check((await dbGet('SELECT 1 AS ok FROM campaign_flags WHERE campaign_id = ? AND flag = ?', [g.campaignId, 'objective:storeroom-rat:lost'])).ok === 1, 'and an exit could wait on it');
    await clearFight(g, x.seq);
    const run = async (list, { status, hp = 0 }) => {
      await setObjectives(list);
      await dbRun("UPDATE chapter_places SET cleared = 0, waves_done = 0 WHERE campaign_id = ? AND name = 'Storeroom'", [g.campaignId]);
      x = await fight(g, { enemies: ['Rat'], block: monsterByKey('rat'), placeName: 'Storeroom', hp: 1 });
      await dbRun('UPDATE combat_enemies SET status = ?, current_hp = ? WHERE id = ?', [status, hp, x.rows[0].id]);
      const r = await D.finishFight(g.sessionId, x.seq, status === 'active' ? { ending: 'escaped' } : {});
      await clearFight(g, x.seq);
      return r;
    };
    const open = { ...original, state: 'open' };
    await run([open], { status: 'dead' });
    check((await obj()).state === 'achieved', 'won in time: achieved');
    await run([open], { status: 'active', hp: 1 });
    check((await obj()).state === 'lost', 'leaving it alive: lost');
    const item = { id: 'it', kind: 'item', place: open.place, item: 'Potion of Healing', description: 'Get it.', state: 'open' };
    await run([item], { status: 'fled', hp: 1 });
    check((await obj('it')).state === 'lost', 'an item: carried off by what fled, won or not');
    await run([item], { status: 'dead' });
    check((await obj('it')).state === 'open', 'still there to find when they are dead');
    await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify([{ name: 'Potion of Healing', quantity: 1 }]), g.characterId]);
    await run([item], { status: 'dead' });
    check((await obj('it')).state === 'achieved', 'achieved in hand');
    const glow = await dbGet("SELECT * FROM chapter_people WHERE campaign_id = ? AND name = 'Glowkindle'", [g.campaignId]);
    const person = { id: 'pp', kind: 'person', place: open.place, person: glow.id, description: 'Keep them alive.', state: 'open', required: true };
    await run([person], { status: 'dead' });
    check((await obj('pp')).state === 'achieved', 'a person: alive when it is over');
    const q = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [g.campaignId]);
    await C.acceptQuest(g.campaignId, q.id);
    const other = (await C.peopleInChapter(glow.chapter_id)).find((p) => p.id !== glow.id);
    await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [other.npc_id]);
    await run([{ ...person, person: other.id }], { status: 'dead' });
    check((await obj('pp')).state === 'lost', 'dead: lost, though the fight was won');
    check((await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [q.id])).state === 'failed', 'and a required objective lost fails its quest');
  }
} catch (e) {
  failed++;
  console.error('  ✗ threw:', e);
} finally {
  Math.random = RANDOM;
  restoreLlm();
  await server.close();
  const left = await purgeFixtures(made);
  check(left === 0, `every test character is cleaned up (${left} left)`);
}
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);
