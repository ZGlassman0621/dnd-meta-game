/**
 * The session's experience log (experience-systems-review, 2026-12-24): what is written down, when,
 * how high, and what is refused. Real fights through finishFight and real markers through the
 * pipeline, on the throwaway database.
 */
import { check, companion, dbAll, dbGet, dbRun, D, fight, group, hero } from './helpers/reviewFight.js';
import * as log from '../server/services/experienceLogService.js';
import { payExperience } from '../server/services/xpService.js';
import { endSession } from '../server/services/sessionEndService.js';
import { recordEnemies } from '../server/services/enemyRecordService.js';

let passed = 0; let failed = 0;
const ok = (c, m) => { if (c) passed++; else failed++; check(c, m); };
const rows = (f) => log.entries(f.characterId);
const last = async (f) => (await rows(f)).at(-1);
const xp = async (f) => (await f.pc()).experience || 0;
/** End this session and open another for the same hero, as leaving and coming back does. */
async function nextSession(f) {
  await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE id = ?", [f.sessionId]);
  f.sessionId = Number((await dbRun("INSERT INTO dm_sessions (character_id, title, status, messages, session_config) VALUES (?, 'S', 'active', '[]', '{}')", [f.characterId])).lastInsertRowid);
  f.ctx.sessionId = f.sessionId;
}
const beat = async (f, x, ending = 'won', dead = x.foes) => { for (const e of dead) { await e.set('status', 'dead'); await e.set('current_hp', 0); } const r = await D.finishFight(f.sessionId, x.seq, { ending }); await x.over(); return r; };
const passes = (f, name, kind = 'skill') => dbRun("INSERT INTO roll_log (session_id, character_id, actor_type, actor_name, check_kind, check_name, dc, total, outcome) VALUES (?, ?, 'pc', 'Tamsin', ?, ?, 12, 17, 'success')", [f.sessionId, f.characterId, kind, name]);
const told = (f, o) => log.propose(o, { ...f.ctx });
const FOUR = ['Bandit 1', 'Bandit 2', 'Bandit 3', 'Bandit 4'];

await group('A fight is written down when it ends, and pays at session end alone', async () => {
  const f = await hero({ level: 1 });
  const x = await fight(f, FOUR.slice(0, 2));
  ok((await rows(f)).length === 0, 'nothing is written while it runs');
  await beat(f, x);
  const r = await last(f);
  ok(r.kind === 'fight' && r.state === 'earned' && r.title.startsWith('Beat 2 Bandits'), `it is there the moment it ends (${r.title}: ${r.why})`);
  ok(r.value > 0 && r.difficulty === 'Deadly' && r.value === 100, `at the hero's own level's value (${r.difficulty} ${r.value})`);
  ok(await xp(f) === 0, 'and nobody has been paid yet: no experience per kill');
  await D.finishFight(f.sessionId, x.seq, { ending: 'won' });
  ok((await rows(f)).length === 1, 'the same fight is not written twice');
  const end = await endSession(f.sessionId, { characterId: f.characterId });
  ok(end.xp.xpAwarded === 100 && await xp(f) === 100, 'the end pays it once');
  ok((await dbAll('SELECT xp_awarded FROM combat_death_events WHERE session_id = ?', [f.sessionId])).every((e) => !e.xp_awarded), 'and nothing was paid per kill');
});

await group('How it is told: the last one running is no rout', async () => {
  const f = await hero({ level: 1 }); const x = await fight(f, FOUR);
  await x.foes[3].set('status', 'fled');
  await beat(f, x, 'enemy_fled', x.foes.slice(0, 3));
  ok((await last(f)).title.startsWith('Beat 4 Bandits'), `three down and one away is a fight won (${(await last(f)).title})`);
  const y = await fight(f, ['Thug 1', 'Thug 2', 'Thug 3']);
  for (const e of y.foes) await e.set('status', 'fled');
  await D.finishFight(f.sessionId, y.seq, { ending: 'enemy_fled' }); await y.over();
  ok((await last(f)).title.startsWith('Drove off 3 Thugs'), 'all of them running is driving them off');
});

await group('The full value to everybody, and a fifth, a half or all of it by where they were', async () => {
  const f = await hero({ level: 5 });
  const here = await companion(f, 'Bram', { level: 4 }); const away = await companion(f, 'Isolde', { level: 5 }); const gone = await companion(f, 'Odo', { level: 5 });
  for (const c of [here, away, gone]) await c.set('progression_type', 'class_based');
  await away.set('status', 'away');
  const p = await f.mark('COMPANION_PRESENCE', { Name: 'Odo', State: 'absent', Why: 'minding the inn' });
  ok(p.success && (await gone.row()).status === 'absent' && (await gone.row()).absent_why === 'minding the inn', 'staying behind is a real state with its reason');
  ok(!(await f.mark('COMPANION_PRESENCE', { Name: 'Isolde', State: 'absent' })).success, 'somebody away on a task is not marked absent over it');
  f.comps = [here];
  await log.logQuest({ characterId: f.characterId, source: 'q', title: 'The mine', won: true });
  const r = await last(f);
  ok(r.value === 750 && r.companions.map((c) => `${c.name} ${c.full} ${c.value}`).join('; ') === 'Bram 375 375; Isolde 750 375; Odo 750 150', `nobody's share is divided, and each is at their own level's row (${r.companions.map((c) => `${c.name} ${c.value}`).join('; ')})`);
  await f.mark('COMPANION_PRESENCE', { Name: 'Odo', State: 'back' });
  ok((await gone.row()).status === 'active' && (await gone.row()).absent_why === null, 'and they come back');
  const a = await payExperience(f.characterId, f.sessionId);
  ok(a.companions.map((c) => `${c.name} ${c.xp}`).join('; ') === 'Bram 400; Isolde 375; Odo 150', `what is paid is by where they were when it happened, not at the end (${a.companions.map((c) => `${c.name} ${c.xp} ${c.why}`).join('; ')})`);
  ok((await here.row()).companion_experience === 2700 + 400, 'each on top of their own level');
  ok((await here.row()).companion_level === 4 && (await f.pc()).level === 5, 'and nobody is raised a level');
});

await group('Failure still earns, and an unfinished fight waits', async () => {
  const f = await hero({ level: 1 });
  const x = await fight(f, FOUR.slice(0, 3));
  await x.foes[0].set('status', 'dead'); await x.foes[0].set('current_hp', 0);
  await D.finishFight(f.sessionId, x.seq, { ending: 'escaped' }); await x.over();
  let all = await rows(f);
  const open = all.find((r) => r.state === 'open'); const lived = all.find((r) => r.kind === 'survival');
  ok(all.length === 2 && open.value === 0, 'getting away leaves the fight open, worth nothing yet');
  ok(lived.difficulty === 'Medium' && lived.value === 50 && /Got away from/.test(lived.title), `and earns for getting everybody out (${lived.title}: ${lived.why} ${lived.value})`);
  const a = await payExperience(f.characterId, f.sessionId);
  ok(a.total === 50 && a.unfinished.length === 1, 'the session pays the escape and names the fight as unfinished');
  await nextSession(f);
  const y = await fight(f, FOUR.slice(1, 3));
  // The same two, by their records.
  await recordEnemies(f.sessionId, y.seq, f.characterId);
  const was = (await dbAll('SELECT name, record_id FROM combat_enemies WHERE session_id <> ? AND encounter_seq = ? AND name IN (?, ?) ORDER BY id', [f.sessionId, x.seq, FOUR[1], FOUR[2]])).filter((r) => r.record_id);
  for (let i = 0; i < 2; i++) await y.foes[i].set('record_id', was.at(-2 + i).record_id);
  await beat(f, y);
  all = await rows(f);
  const done = all.find((r) => r.id === open.id);
  ok(done.state === 'earned' && done.detail.foes.length === 3, `going back and finishing it pays for all three (${done.title}: ${done.why})`);
  const b = await payExperience(f.characterId, f.sessionId);
  ok(b.entries.length === 1 && b.entries[0].value === done.value && b.total > 0, `once, in the session that finished it (${b.total})`);
});

await group('A session ended in the middle of a fight', async () => {
  const f = await hero({ level: 1 });
  await fight(f, FOUR.slice(0, 2));
  const end = await endSession(f.sessionId, { characterId: f.characterId });
  ok(end.xp.status === 'complete' && end.xp.xpAwarded === 0, 'pays nothing for it');
  ok(end.xp.account.unfinished.length === 1 && (await last(f)).state === 'open', 'and leaves it written down as unfinished');
});

await group('Getting past them pays what beating them pays, with proof and once', async () => {
  const f = await hero({ level: 1 });
  const say = { What: 'Slipped past the bandits at the ford', Kind: 'bypass', Foes: '2 Bandits', Why: 'You went through the reeds on your bellies.' };
  let r = await told(f, say);
  ok(!r.success && /no check passed/.test(r.reason), 'with nothing on record to show how, it is refused');
  await passes(f, 'Stealth');
  r = await told(f, say);
  const e = await last(f);
  ok(r.success && e.kind === 'bypass' && e.value === 100, `with the check passed it is worth the fight (${e.difficulty} ${e.value})`);
  await passes(f, 'Stealth');
  ok(!(await told(f, { ...say, What: 'Crept round the two bandits by the river' })).success, 'the same people are not got past twice');
  const x = await fight(f, FOUR.slice(0, 2));
  await beat(f, x);
  ok((await rows(f)).length === 1, 'and fighting them after all does not pay again');
  ok(!(await told(f, { What: 'Slipped past the shadow lurkers', Kind: 'bypass', Foes: '2 Gloomfish Regents' })).success, 'nobody the bestiary does not know is counted');
});

await group('What else the DM may put forward, and how high', async () => {
  const f = await hero({ level: 3 });
  await passes(f, 'Persuasion');
  await told(f, { What: 'Talked the toll captain into opening the gate', Kind: 'social', Difficulty: 'Easy', Why: 'He had turned three others away.', Who: 'Captain Vosk' });
  let e = await last(f);
  ok(e.kind === 'social' && e.difficulty === 'Medium' && e.value === 150, `talk that turned somebody is Medium at least (${e.difficulty})`);
  await passes(f, 'Persuasion');
  ok(!(await told(f, { What: 'Got a second favor out of Vosk the captain', Kind: 'social', Who: 'Captain Vosk' })).success, 'the same person is won once a session');
  await passes(f, 'Investigation');
  await told(f, { What: 'Found the hidden stair below the chapel', Kind: 'exploration', Difficulty: 'Hard', Why: 'The draft gave it away.' });
  e = await last(f);
  ok(e.kind === 'exploration' && e.difficulty === 'Medium' && e.value === 150, `finding things is Medium at most (${e.difficulty})`);
  ok(!(await told(f, { What: 'Discovered the hidden stair under the chapel', Kind: 'discovery' })).success, 'the same thing told again in other words is refused');
  const c = { ...f.ctx };
  await log.propose({ What: 'Crossed the flooded cellar by rope', Kind: 'survival' }, c);
  ok(!(await log.propose({ What: 'Mapped the northern tunnels fully', Kind: 'exploration' }, c)).success, 'one thing to a reply');
  ok(!(await told(f, { What: 'Gained 300 XP from the statue', Kind: 'discovery' })).success, 'wording the player should not read is sent back');
  const x = await fight(f, ['Bandit 1']);
  ok(!(await told(f, { What: 'Outwitted the robbers with a clever feint', Kind: 'social' })).success, 'nothing is put forward in the middle of a fight');
  await x.over();
  ok((await rows(f)).every((r) => r.state === 'earned') && await xp(f) === 0, 'none of it pays before the end');
});

await group('A session with no danger in it', async () => {
  const f = await hero({ level: 3 });
  await told(f, { What: 'Spent the evening with the ferryman and his daughter', Kind: 'quiet', Difficulty: 'Medium', Why: 'They will carry you over whenever you ask.' });
  ok((await last(f)).difficulty === 'Easy' && (await last(f)).value === 75, 'good company is one small entry');
  ok(!(await told(f, { What: 'Planned the road to the northern pass', Kind: 'quiet', Why: 'You know the way.' })).success, 'and only one');
  const a = await payExperience(f.characterId, f.sessionId);
  ok(a.entries.length === 1 && a.total === 100, `paid with its reason (${a.entries[0].why})`);
  await nextSession(f);
  const none = await endSession(f.sessionId, { characterId: f.characterId });
  ok(none.xp.status === 'complete' && none.xp.xpAwarded === 0, 'a session nobody really played pays nothing');
  await nextSession(f);
  await told(f, { What: 'Shared a long supper with the miller family', Kind: 'quiet', Why: 'They trust you with the key.' });
  await passes(f, 'Persuasion');
  await told(f, { What: 'Won over the suspicious harbor warden', Kind: 'social', Who: 'Harbor warden', Why: 'She owed nobody a favor.' });
  const b = await payExperience(f.characterId, f.sessionId);
  ok(b.entries.length === 1 && b.entries[0].kind === 'social', 'and a quiet entry gives way when the session earned something real');
});

await group('An evening nobody wrote anything down about', async () => {
  const f = await hero({ level: 3 }); await companion(f, 'Bram');
  const sit = (n) => dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: 'x' }, ...Array.from({ length: n + 1 }, () => [{ role: 'user', content: 'We sit by the lake and talk.' }, { role: 'assistant', content: 'The sun goes down.' }]).flat()]), f.sessionId]);
  await sit(4);
  let end = await endSession(f.sessionId, { characterId: f.characterId });
  ok(end.xp.account.entries.length === 1 && end.xp.account.entries[0].difficulty === 'Easy' && /Bram/.test(end.xp.account.entries[0].why), `earns the one small entry, for the company kept (${end.xp.account.entries[0]?.why})`);
  await nextSession(f); await sit(6);
  end = await endSession(f.sessionId, { characterId: f.characterId });
  ok(end.xp.xpAwarded === 0, 'but not a second time running, with nothing to show for it');
  await nextSession(f);
  await f.mark('INSPIRATION_AWARD', { Target: 'Player', For: 'gave the stable boy every coin and took the blame' });
  end = await endSession(f.sessionId, { characterId: f.characterId });
  ok(end.xp.account.entries.length === 1 && /took the blame/.test(end.xp.account.entries[0].why), `and what somebody was inspired for is a reason of its own (${end.xp.account.entries[0]?.why})`);
});

await group('Heroic Inspiration, on the spot and on record', async () => {
  const f = await hero({ level: 2 }); const c = await companion(f, 'Bram');
  await dbRun("UPDATE npcs SET race = 'Dwarf' WHERE id = ?", [c.npc]); // a Human would start out holding it
  const give = (o) => f.mark('INSPIRATION_AWARD', o);
  const why = 'owned up to the theft and lost the captain\'s trust by it';
  let r = await give({ Target: 'Player', For: why });
  ok(r.success && /you have Heroic Inspiration/.test(r.line) && !/engine|marker|XP/i.test(r.line), `given at once, in plain words (${r.line})`);
  ok((await dbGet('SELECT reason, held_by FROM inspiration_awards WHERE character_id = ?', [f.characterId])).reason === why, 'with its reason on record');
  r = await give({ Target: 'Player', For: 'lost the trust of the captain by owning up to a theft' });
  ok(!r.success && /already/.test(r.reason), 'one thing earns it once, however it is told');
  ok(!(await give({ Target: 'Player', For: '' })).success, 'and it has to be for something');
  r = await give({ Target: 'Player', For: 'jumped into the river after the drowning child' });
  ok(r.success && /goes to Bram/.test(r.line), `held already, it goes to a companion (${r.line})`);
  ok((await dbGet('SELECT COUNT(*) AS n FROM inspiration_awards WHERE character_id = ?', [f.characterId])).n === 2, 'both are on record');
  const { hasHeroicInspiration } = await import('../server/services/rollRequestService.js');
  ok((await hasHeroicInspiration('companion', c.id)).held && (await hasHeroicInspiration('player', f.characterId)).held, 'and both hold it');
});

await group('New companions join one level behind', async () => {
  ok([1, 2, 5, 20].map(log.joiningLevel).join() === '1,1,4,19', 'a level 1 party\'s recruit is level 1, a level 5 party\'s is level 4');
});

await group('An aborted session never happened, and the log knows what not to repeat', async () => {
  const f = await hero({ level: 1 });
  const x = await fight(f, FOUR.slice(0, 2)); await beat(f, x);
  const lines = await log.experienceLines(f.characterId, f.sessionId);
  ok(lines.some((l) => /never read it out/.test(l) && /Beat 2 Bandits/.test(l)) && !lines.some((l) => /\b(?:100|XP|Deadly)\b/.test(l)), 'the DM is told what is written down, with no value in it');
  const { default: db } = await import('../server/database.js');
  const tx = await db.transaction('write'); await log.forgetSession(tx, f.sessionId); await tx.commit();
  ok((await rows(f)).length === 0, 'its entries go with it');
});

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed ? 1 : 0);
