/**
 * The reckoning read back, and what must never leak (experience-systems-review, 2026-12-24): the
 * account in the DM's voice is shown only when it is the record; no reply gives experience in a
 * sentence; the prompt asks for deeds without numbers; new companions join one level behind.
 */
import express from 'express';
import { initDatabase, dbGet, dbRun } from '../server/database.js';
import { accountFacts, plainAccount, settleAccount, tellAccount, withoutAwards } from '../server/services/experienceTellService.js';
import { GATED_RULES } from '../server/services/dmPromptBuilder.js';
import { MARKER_SCHEMAS } from '../server/services/markerSchemas.js';
import { stripMarkers } from '../server/services/markerStrip.js';

let passed = 0; let failed = 0;
const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const group = (t) => console.log(`\n=== ${t} ===\n`);

const A = {
  entries: [
    { title: 'Beat 2 Bandits, the ford', why: 'For the party as it stands it was a hard fight.', kind: 'fight', difficulty: 'Hard', value: 225 },
    { title: 'Talked the toll captain round', why: 'He had turned three others away.', kind: 'social', difficulty: 'Medium', value: 150 },
  ],
  missed: [{ title: 'Save the mill', why: 'It was not brought to its end, so there is nothing for the finishing of it.' }],
  unfinished: ['The fight with 3 Wolves'], earned: 375, total: 400, experience: 1300, level: 3, levelOwed: null, atCap: false,
  companions: [{ id: 1, name: 'Bren Holt', xp: 200, share: 'half', why: 'away on a task (scouting)', levelOwed: null }],
};
const GOOD = 'You broke the bandits at the ford, a hard fight, and that is worth 225. Then you talked the toll captain round when he had sent three others off: 150. The mill you could not save, and nothing comes of it; the wolves are still out there, and pay when you finish them. It comes to 375, and I call it 400. Bren was off scouting, so half finds its way there: 200.';

group('Told in plain words');
{
  const p = plainAccount(A);
  check(['225', '150', '400', '375', '200', 'Bren Holt', 'half', 'Save the mill', '3 Wolves'].every((x) => p.includes(x)), 'everything that paid, what did not and why, the total and each companion');
  check(!/engine|marker|benchmark|threshold|Hard\b|Medium\b|_/.test(p), 'with none of the engine\'s words');
  check(/earned level 4/.test(plainAccount({ ...A, levelOwed: 4 })) && !/level/.test(p), 'a level is spoken of when one is owed, and only then');
  check(/no experience to reckon/.test(plainAccount({ ...A, entries: [], missed: [], unfinished: [], total: 0 })), 'nothing done is said plainly');
}

group('The DM\'s telling is shown only when it is the record');
{
  check(settleAccount(GOOD, A) === GOOD, 'a true telling stands');
  check(settleAccount(GOOD.replace('225', '250'), A) === null, 'a wrong number does not');
  check(settleAccount(`${GOOD} And 50 more for your courage.`, A) === null, 'nor an award nobody earned');
  check(settleAccount(GOOD.replace(/Bren.*/, ''), A) === null, 'nor one that leaves out a companion');
  check(settleAccount(`${GOOD} You are close to level 4.`, A) === null, 'nor a level that is not owed');
  check(settleAccount(`${GOOD} The benchmark was met.`, A) === null && settleAccount(`${GOOD} The DC 15 lock helped.`, A) === null, 'nor the engine\'s words');
  check(settleAccount(GOOD.replace('200', 'two hundred'), A) === null, 'nor a sum in words that cannot be checked');
  check(settleAccount(`${GOOD} [XP_AWARD: 500]`, A) === GOOD, 'a marker in it is dropped');
  const bad = await tellAccount(A, { ask: async () => 'You gain 9000 XP!' });
  const down = await tellAccount(A, { ask: async () => { throw new Error('no voice'); } });
  const fine = await tellAccount(A, { ask: async (sys, prompt) => { check(accountFacts(A).every((f) => prompt.includes(f)), 'the DM is given the whole record'); return GOOD; }, strip: stripMarkers });
  check(!bad.byDm && bad.text === plainAccount(A) && !down.byDm && down.text === plainAccount(A), 'a false telling or no voice at all: the plain account stands in');
  check(fine.byDm && fine.text === GOOD, 'and otherwise the DM\'s own');
}

group('No sentence in play gives experience');
{
  check(withoutAwards('The gate opens. You gain 50 XP. The captain nods.') === 'The gate opens. The captain nods.', 'an award in a sentence is taken out');
  check(withoutAwards('You have leveled up! The road is long.') === 'The road is long.', 'and a level');
  const kept = 'You have years of experience with rope. The third level of the tower is dark. She knows the water level 3 feet down.';
  check(withoutAwards(kept) === kept, 'the word in its everyday sense is left alone');
  const m = 'You gain 200 XP [HP_CHANGE: Target="Player" Amount=-3]. Go on.';
  check(withoutAwards(m).includes('[HP_CHANGE: Target="Player" Amount=-3]') && !/XP\b/.test(withoutAwards(m)), 'a marker inside such a sentence is kept');
  check(withoutAwards('"A deal is a deal."\n\nHe spits.') === '"A deal is a deal."\n\nHe spits.', 'and nothing else moves');
}

group('What the DM is told');
{
  const deeds = GATED_RULES.find((r) => r.text.includes('[ACCOMPLISHED:'));
  check(!!deeds && deeds.when.peace && !deeds.when.fight, 'deeds without a fight are taught in peace');
  check(!/\b\d{2,}\b/.test(deeds.text) && !/\bXP\b/.test(deeds.text), 'with no value in it: the DM never knows what a deed pays');
  check(/never leads it/.test(deeds.text) && /offer nothing, hint at nothing/.test(deeds.text), 'and it may not steer play to earn one');
  check(!GATED_RULES.some((r) => r.text.includes('[INSPIRATION_AWARD:')), 'inspiration is taught always, not only in a fight');
  check(MARKER_SCHEMAS.INSPIRATION_AWARD.fields.For.required === true && !!MARKER_SCHEMAS.ACCOMPLISHED && !!MARKER_SCHEMAS.COMPANION_PRESENCE, 'and has to name its reason');
  check(!/ACCOMPLISHED|toll captain/.test(stripMarkers('He waves you on. [ACCOMPLISHED: What="Talked the toll captain round" Kind="social"]')), 'the player never sees the marker');
}

group('New companions join one level behind (the real routes)');
{
  await initDatabase();
  const app = express(); app.use(express.json());
  app.use('/api/companion', (await import('../server/routes/companion.js')).default);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const post = async (path, body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/companion${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
  const hero = async (level) => Number((await dbRun("INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience, experience_to_next_level) VALUES ('TEST_ET Hero', 'Fighter', 'Human', ?, 20, 20, 'Keep', 0, 0)", [level])).lastInsertRowid);
  const npc = async (name) => Number((await dbRun("INSERT INTO npcs (name, race) VALUES (?, 'Dwarf')", [name])).lastInsertRowid);
  const at = async (level) => {
    const pc = await hero(level); const id = await npc(`TEST_ET Recruit ${level}`);
    const r = await post('/recruit', { npc_id: id, recruited_by_character_id: pc, progression_type: 'class_based', companion_class: 'Fighter', starting_level: 12 });
    return { pc, npcId: id, status: r.status, row: await dbGet('SELECT * FROM companions WHERE npc_id = ?', [id]) };
  };
  const five = await at(5); const one = await at(1);
  check(five.status === 201 && five.row.companion_level === 4 && five.row.companion_experience === 2700, `a level 5 party's recruit is level 4 on that level's floor, whatever was asked (${five.row?.companion_level}, ${five.row?.companion_experience})`);
  check(one.status === 201 && one.row.companion_level === 1 && one.row.companion_experience === 0, `a level 1 party's is level 1 (${one.row?.companion_level})`);
  await dbRun("UPDATE companions SET status = 'absent' WHERE id = ?", [five.row.id]);
  check((await post('/recruit', { npc_id: five.npcId, recruited_by_character_id: five.pc, progression_type: 'class_based', companion_class: 'Fighter' })).status >= 400, 'somebody who stayed behind is not recruited a second time');
  const made = await post('/create-party-member', { recruited_by_character_id: five.pc, name: 'TEST_ET Made', race: 'Human', companion_class: 'fighter', level: 9, background: 'Soldier' });
  const madeRow = await dbGet("SELECT c.* FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE n.name = 'TEST_ET Made'");
  check(made.status < 300 && madeRow?.companion_level === 4 && madeRow.companion_experience === 2700, `and so is one made by hand (${made.status}, ${madeRow?.companion_level})`);
  await new Promise((r) => server.close(r));
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed ? 1 : 0);
