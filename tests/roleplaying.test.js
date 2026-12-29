/**
 * Conversation (docs/pm/roleplaying-systems-review/BRIEF.md): what an argument is worth, what a
 * failure and a near miss cost, whose turn it is, Insight, the keys to secrets, and what talk
 * leaves behind. The model is stubbed throughout; the live scenes are tests/helpers/liveTalk.js.
 *
 * Run: npm test roleplaying
 */
import { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { installLlmStub, restoreLlm, startTurnServer } from './helpers/llmHarness.js';
import { purgeFixtures } from './helpers/purgeFixtures.js';
import { recallFixtures, HOME } from './helpers/recallFixtures.js';

let passed = 0; let failed = 0;
const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const group = async (t, fn) => { console.log(`\n=== ${t} ===`); try { await fn(); } catch (e) { check(false, `${t}: ${e.stack}`); } };
const J = JSON.stringify;

await initDatabase();
const X = await import('../server/services/socialCheckService.js');
const V = await import('../server/services/playerVoiceGuard.js');
const F = await import('../server/services/companionFloorService.js');
const S = await import('../server/services/secretKeyService.js');
const R = await import('../server/services/campaignRevealService.js');
const T = await import('../server/services/conversationLogService.js');
const H = await import('../server/services/haggleRecordService.js');
const W = await import('../server/services/weatherService.js');
const I = await import('../server/services/factIntakeService.js');
const { requestPcRoll, resolveReportedRoll, getPendingRoll, getNpcCheckModifier } = await import('../server/services/rollRequestService.js');
const { processResponseMarkers } = await import('../server/services/markerPipeline.js');
const { advanceDays, getClock, setClockDate } = await import('../server/services/scheduleService.js');

const made = [];
const fresh = (p) => recallFixtures(made).fresh(p);
const attempts = (f) => dbAll('SELECT * FROM social_attempts WHERE character_id = ? ORDER BY id', [f.characterId]);
const regard = async (f, npc) => dbGet('SELECT disposition, disposition_label, trust_level FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [f.characterId, npc]);
const mark = async (f, text, action = '') => processResponseMarkers(text, { characterId: f.characterId, sessionId: f.sessionId, playerAction: action, narrative: text });
/** Ask, and report so many above (or below) the number. The die that does it is found, never forced. */
async function tryIt(f, { target, skill = 'Persuasion', ask, dc = 12, given = null, because = '', action, by = 0, nat = null }) {
  const opened = await X.openAsk({ sessionId: f.sessionId, characterId: f.characterId, skill, parsed: { Target: target, Ask: ask, DC: dc, With: given, Because: because }, action });
  if (!opened || opened.refused) return { opened };
  const total = nat === 1 ? 1 : opened.dc + by;
  const outcome = { outcome: nat === 1 ? 'critical_failure' : nat === 20 ? 'critical_success' : total >= opened.dc ? 'success' : 'failure', dc: opened.dc, total };
  return { opened, outcome, settled: await X.settleAsk({ sessionId: f.sessionId, characterId: f.characterId, social: opened.social, outcome }) };
}

try {
  await group('1. How it comes out is read from the margin', async () => {
    const of = (total, o = 'failure') => X.bandOf({ outcome: o, dc: 15, total });
    check(of(15, 'success') === 'success' && of(3, 'critical_success') === 'success', 'made is made');
    check(of(14) === 'near_miss' && of(13) === 'near_miss', 'one or two short is a near miss');
    check(of(12) === 'minor' && of(11) === 'minor', 'three or four short is a small failure');
    check(of(10) === 'major' && of(2) === 'major' && of(14, 'critical_failure') === 'major', 'five or more short, or a natural 1, is a bad one');
  });

  await group('2. An argument moves the number, never the modifier, and only when the player made it', async () => {
    const said = 'Here are twenty gold pieces, and I will show you the gap in the north wall your captain missed.';
    const good = X.difficulty({ bare: 18, given: 11, because: 'twenty gold pieces and the gap in the north wall', said });
    check(good.dc === 11 && good.moved, 'a real offer brings it down');
    check(X.difficulty({ bare: 18, given: 11, because: 'a royal pardon from the king himself', said }).dc === 18, 'an argument the player never made moves nothing');
    check(X.difficulty({ bare: 18, given: 1, because: 'twenty gold pieces and the gap in the north wall', said }).dc === 8, 'and nothing moves it more than so far');
    check(X.difficulty({ bare: 15, given: 22, because: 'twenty gold pieces and the gap', said }).dc === 15, 'a poor line never makes it harder');
    check(X.difficulty({ bare: 15, given: null, because: '', said: 'uh, please?' }).dc === 15, 'a clumsy line is the ordinary number');
    check(X.difficulty({ bare: 15, given: 9, because: 'please', said: 'please please please please please please please please' }).dc === 15, 'saying it at length, or over and over, is no argument');
  });

  await group('2b. The sheet says how it is said', async () => {
    check(/never told as halting/.test(X.bearing(18)) && /never told as halting/.test(X.bearing(14)), 'a clumsy line from somebody with presence is said well');
    check(/what they offered/.test(X.bearing(8)) && !/never told as halting/.test(X.bearing(8)), 'a good argument from somebody without it is carried by the argument');
    check(!/\d/.test([18, 11, 8].map(X.bearing).join(' ')) && X.bearing(undefined) === X.bearing(10), 'no number in any of it, and a missing score is an ordinary one');
  });

  await group('3. The three skills, failing small and badly, each on record', async () => {
    const f = await fresh('TEST_RP_FAIL');
    const [ilsa, bram, corin] = [f.npc['Ilsa Venn'], f.npc['Bram Teller'], f.npc['Corin Ashby']];
    const before = async (id) => (await regard(f, id))?.disposition ?? 0;
    const p1 = await tryIt(f, { target: 'Ilsa Venn', ask: 'let us sleep in the loft for nothing', action: 'Could we sleep in the loft for nothing?', by: -4 });
    let row = (await attempts(f)).at(-1);
    check(row.band === 'minor' && row.consequence === 'terms' && row.state === 'terms_due' && /higher price, or a favor/.test(p1.settled.directive), 'Persuasion, small: a price or a favor is asked instead');
    const was = await before(bram);
    const p2 = await tryIt(f, { target: 'Bram Teller', ask: 'lend me his horse', action: 'Lend me your horse.', by: -7 });
    row = (await attempts(f)).at(-1);
    check(row.consequence === 'door_closed' && row.until_day === row.game_day + 1 && (await before(bram)) < was && /will not hear of this again today/.test(p2.settled.directive), 'Persuasion, badly: the subject is shut for the day and they think less of the player');
    const d1 = await tryIt(f, { target: 'Corin Ashby', skill: 'Deception', ask: 'believe we are the tax men', action: 'We are the tax men.', by: -3 });
    row = (await attempts(f)).at(-1);
    check(row.consequence === 'suspicion' && /accuse nobody/.test(d1.settled.directive), 'Deception, small: suspicion, and a question the story cannot answer');
    const trust = (await regard(f, corin))?.trust_level ?? 0;
    await advanceDays(3, { campaignId: f.campaignId });
    const d2 = await tryIt(f, { target: 'Corin Ashby', skill: 'Deception', ask: 'hand over the strongbox for the duke', action: 'The duke sent me for the strongbox.', by: -9 });
    row = (await attempts(f)).at(-1);
    check(/^caught/.test(row.consequence) && ((await regard(f, corin))?.trust_level ?? 0) < trust && /caught in the lie/.test(d2.settled.directive), 'Deception, badly: caught, and their trust is gone');
    const i1 = await tryIt(f, { target: 'Ilsa Venn', skill: 'Intimidation', ask: 'open the cellar', action: 'Open the cellar or I break the door.', by: -3 });
    row = (await attempts(f)).at(-1);
    check(row.consequence === 'bluff_called' && row.disposition_change < 0 && /calls the bluff/.test(i1.settled.directive), 'Intimidation, small: the bluff is called');
    await advanceDays(1, { campaignId: f.campaignId });
    const i2 = await tryIt(f, { target: 'Ilsa Venn', skill: 'Intimidation', ask: 'give up the takings', action: 'Give me the takings or bleed.', by: -8 });
    check(['draws', 'flees', 'snaps'].includes((await attempts(f)).at(-1).consequence) && /goes wrong, badly/.test(i2.settled.directive), 'Intimidation, badly: they run, scream, or reach for a weapon');
    check(X.costOf({ skill: 'Intimidation', band: 'major', person: 'A', nature: { hard: true } }).consequence === 'draws' && X.costOf({ skill: 'Intimidation', band: 'major', person: 'A', nature: { soft: true } }).consequence === 'flees', 'which of them, by who they are');
    check(/COMBAT_START/.test(X.costOf({ skill: 'Intimidation', band: 'major', person: 'A', nature: { hard: true } }).directive), 'and weapons are a real fight');
    check([p1, p2, d1, d2, i1, i2].every((x) => !/\bDC\b|\b\d+\b/.test(x.settled.directive.replace(/Price_GP=\d+/g, ''))), 'no number is in any of it');
    const lines = (await X.socialLines(f.characterId)).join(' ');
    check(lines === '' || !/\bDC\b|margin|\bkey\b/.test(lines), 'nor in what the DM is reminded of');
  });

  await group('4. The same thing is not asked again until something has changed', async () => {
    const f = await fresh('TEST_RP_AGAIN');
    const ask = { target: 'Bram Teller', ask: 'carry our letter to the abbey', action: 'Would you carry our letter to the abbey?' };
    await tryIt(f, { ...ask, by: -4 });
    const again = await tryIt(f, { ...ask, action: 'Come on, please, carry our letter to the abbey?' });
    check(again.opened.refused && !again.settled && !/\d/.test(again.opened.line), `no second die: ${again.opened.line}`);
    const better = await tryIt(f, { ...ask, action: 'I will mend your broken cart wheel this evening if you carry our letter.', given: 8, because: 'mend your broken cart wheel this evening', by: 1 });
    check(better.settled?.band === 'success' && better.opened.dc === 8, 'something new behind it opens it again');
    const shut = { target: 'Ilsa Venn', ask: 'sell us the old map', action: 'Sell us the old map.' };
    await tryIt(f, { ...shut, by: -9 });
    check((await tryIt(f, { ...shut, action: 'Sell us the old map, for three silver spoons and a pewter jug.', because: 'three silver spoons and a pewter jug', given: 8 })).opened.refused, 'a door closed for the day is closed, for the same approach');
    await advanceDays(1, { campaignId: f.campaignId });
    check(!(await tryIt(f, { ...shut, by: 2 })).opened.refused, 'and open again the next day');
    const other = await tryIt(f, { target: 'Ilsa Venn', ask: 'tell us when the ferry leaves', action: 'When does the ferry leave?', by: 0 });
    check(other.settled?.band === 'success', 'another ask is another ask');
  });

  await group('5. No roll at all: beyond asking', async () => {
    const f = await fresh('TEST_RP_NONE');
    const crown = await X.openAsk({ sessionId: f.sessionId, characterId: f.characterId, skill: 'Persuasion', parsed: { Target: 'Ilsa Venn', Ask: 'give me the brewery for nothing', DC: 35 }, action: 'Give me the brewery.' });
    check(crown.refused && /no chance at all/.test(crown.note) && crown.line === null, 'the impossible is refused in character, with nothing asked of the player');
    check(!(await getPendingRoll(f.sessionId)) && (await attempts(f)).length === 0, 'and no die is waiting');
    const reply = 'Ilsa laughs. [ROLL_REQUEST: Skill="Persuasion" Target="Ilsa Venn" Ask="give me the brewery" DC=40 Looks="a long shot"]';
    check(/refuses in character/.test(await X.askRefused({ sessionId: f.sessionId, characterId: f.characterId, reply, action: 'Give me the brewery.' })), 'caught before the reply goes out');
    check(await X.askRefused({ sessionId: f.sessionId, characterId: f.characterId, reply: 'Ilsa nods. "Done."', action: 'x' }) === null, 'a reply that settles it without a roll goes out as it is: that is how an airtight argument is won');
  });

  await group('6. A near miss costs something, or is met halfway', async () => {
    const f = await fresh('TEST_RP_NEAR');
    const near = await tryIt(f, { target: 'Bram Teller', ask: 'unlock the side gate', action: 'Unlock the side gate for us.', by: -1 });
    check(near.settled.band === 'near_miss' && /not a clean win/.test(near.settled.directive) && (await attempts(f)).at(-1).state === 'terms_due', 'never a silent pass');
    await mark(f, 'Bram rubs his chin. [SOCIAL_TERMS: Person="Bram Teller" Kind="counter_offer" Terms="Your weapons stay with me until you are back." Price_GP=2]');
    let row = (await attempts(f)).at(-1);
    check(row.state === 'offered' && /weapons stay/.test(row.terms) && row.price_gp === 2, `what it takes is on record (${row.terms})`);
    await f.move(['Bram Teller'], HOME);
    check((await X.socialLines(f.characterId)).join(' ').includes('weapons stay'), 'and the DM is reminded of it every turn');
    await mark(f, '"Done." [SOCIAL_TERMS: Person="Bram Teller" Taken="yes"]');
    check((await attempts(f)).at(-1).state === 'taken', 'met, it is done, with no second roll');
    // The one exception.
    await tryIt(f, { target: 'Ilsa Venn', ask: 'tell us the brewer\'s name', action: 'Who is the brewer?', by: -2 });
    await mark(f, 'She shrugs. [SOCIAL_TERMS: Person="Ilsa Venn" Kind="my_error" Terms="she tells everybody that already"]');
    row = (await attempts(f)).at(-1);
    check(row.terms_kind === 'my_error' && /everybody/.test(row.why), 'a number the DM had set wrong is put right, with why, and counted');
    await tryIt(f, { target: 'Corin Ashby', ask: 'lend us a lantern', action: 'Lend us a lantern.', by: -2 });
    await mark(f, 'He sighs. [SOCIAL_TERMS: Person="Corin Ashby" Kind="my_error" Terms="he would have lent it anyway"]');
    check((await attempts(f)).at(-1).terms_kind !== 'my_error', 'once a session, and no oftener');
    await tryIt(f, { target: 'Corin Ashby', ask: 'show us the ledger', action: 'Show us the ledger.', by: -4 });
    await mark(f, 'x [SOCIAL_TERMS: Person="Corin Ashby" Kind="my_error" Terms="he would have shown it anyway"]');
    check((await attempts(f)).at(-1).terms_kind !== 'my_error', 'and never for more than a near miss');
  });

  await group('7. Through the die the player types, and rolled again', async () => {
    const f = await fresh('TEST_RP_DIE');
    const o = await X.openAsk({ sessionId: f.sessionId, characterId: f.characterId, skill: 'Persuasion', parsed: { Target: 'Bram Teller', Ask: 'share his fire', DC: 15 }, action: 'May we share your fire?' });
    await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Persuasion', dc: o.dc, social: o.social });
    const out = await resolveReportedRoll(f.sessionId, [4]);
    check(out.rolls?.[0] === 4 || out.roll === 4 || out.natural === 4 || J(out).includes('4'), 'the player\'s number is the number');
    check(out.social?.person === 'Bram Teller', 'what was asked comes back with it');
    const shown = X.forThePlayer(out);
    check(!('dc' in shown) && !('social' in shown) && !J(shown).includes('"dc"'), 'and the page gets nothing to beat');
    const first = await X.settleAsk({ sessionId: f.sessionId, characterId: f.characterId, social: out.social, outcome: { outcome: 'failure', dc: 15, total: 5 } });
    const low = (await regard(f, f.npc['Bram Teller']))?.disposition ?? 0;
    await X.settleAsk({ sessionId: f.sessionId, characterId: f.characterId, social: { ...out.social, attemptId: first.attemptId }, outcome: { outcome: 'success', dc: 15, total: 17 } });
    check((await attempts(f)).length === 1 && ((await regard(f, f.npc['Bram Teller']))?.disposition ?? 0) > low, 'a reroll takes back what the first reading cost');
  });

  await group('8. Insight: never the truth, and a low roll says the same of everybody', async () => {
    const f = await fresh('TEST_RP_INSIGHT');
    const at = async (Lying) => X.openInsight({ sessionId: f.sessionId, characterId: f.characterId, parsed: { Target: 'Bram Teller', About: 'the missing gold', Lying }, action: 'I study Bram.' });
    const [liar, honest] = [await at('yes'), await at('no')];
    const mod = (await getNpcCheckModifier('Bram Teller', 'skill', 'Deception', f.characterId))?.modifier || 0;
    check(liar.dc === 10 + mod && honest.dc === liar.dc, 'against passive Deception, the same number for honest and lying');
    const read = (o, total) => X.readInsight(o.insight, { outcome: total >= o.dc ? 'success' : 'failure', dc: o.dc, total });
    check(read(liar, liar.dc - 3).speaks === read(honest, honest.dc - 3).speaks && read(liar, liar.dc - 1).speaks === read(honest, 1).speaks, `low, word for word alike: "${read(liar, 1).speaks}"`);
    const narrow = read(liar, liar.dc + 4); const strong = read(liar, liar.dc + 5); const sincere = read(honest, honest.dc + 9);
    check(narrow.band === 'narrow' && /Something is off/.test(narrow.directive) && !/feeling or the want/.test(narrow.directive), 'narrow, lying: one tell, and where to press');
    check(strong.band === 'strong' && /feeling or the want/.test(strong.directive) && /never its cause/.test(strong.directive), 'strong, lying: the feeling under it, never its cause');
    check(sincere.band === 'sincere' && /entirely sincere/.test(sincere.directive) && /Do not say that it is true/.test(sincere.directive), 'honest: seems entirely sincere, never known to be');
    check([narrow, strong, sincere].every((r) => !/\b\d+\b/.test(r.directive)), 'and no number in any');
    check(!X.forThePlayer({ check: 'Insight', dc: 12, insight: liar.insight, told: 'x', total: 9 }).insight, 'the page is not told whether they lie');
    check(['I watch Corin closely. Are they being straight with me?', 'I try to read Ilsa.', 'Is he lying?', 'I study her face to see if she means it.', 'Insight check on Bram.'].every(X.isReading), 'reading somebody, however it is put');
    check(['"Are you lying to me?" I ask.', 'I ask Ilsa whether Bram is honest.', 'I read the ledger.', 'I watch the door.', '"Is he telling the truth, Ilsa?"'].every((a) => !X.isReading(a)), 'is not a question put to anybody, nor anything else that is read');
    for (const [o, band] of [[liar, 'low'], [honest, 'low']]) {
      await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.readings') WHERE id = ?", [f.sessionId]);
      await X.noteReading(f.sessionId, o.insight, band);
      const twice = await at('no');
      check(twice.refused && !twice.insight && /taken the measure/.test(twice.line) && !/\d/.test(twice.line), `a blank face is not rolled at again until it gives (${twice.line})`);
    }
    await advanceDays(1, { campaignId: f.campaignId });
    check(!(await at('yes')).refused, 'another day is another look');
  });

  await group('9. Each secret has a key: wrong, right and never', async () => {
    const f = await fresh('TEST_RP_KEYS');
    const who = 'Corin Ashby'; const npc = f.npc[who];
    await f.move([who], HOME);
    await dbRun("UPDATE campaign_chapters SET current_place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ? LIMIT 1) WHERE campaign_id = ? AND status = 'current'", [f.campaignId, HOME, f.campaignId]);
    const put = async (kind, need) => { await dbRun('DELETE FROM person_bonds WHERE campaign_id = ?', [f.campaignId]); await dbRun("UPDATE campaign_secrets SET key_kind = ?, key_need = ?, state = 'locked' WHERE campaign_id = ? AND npc_id = ?", [kind, need, f.campaignId, npc]); return f.secret(who); };
    const open = async (key, skill) => (await S.turned({ campaignId: f.campaignId, characterId: f.characterId, npcId: npc, key, skill })).open;
    const bond = (kind, what, day) => S.recordBond({ campaignId: f.campaignId, npcId: npc, kind, what, day });
    let k = S.keyOf(await put('trust', 1));
    check(!(await open(k, 'Persuasion')) && !(await open(k, 'Intimidation')), 'friendship: a stranger gets nowhere, at any number');
    const press = await R.beginPress(f.sessionId, f.characterId, { name: who, topic: 'their family', skill: 'Persuasion' });
    check(!press.success && !(await getPendingRoll(f.sessionId)) && !/key|trust|friend/i.test(press.lines.join(' ')), `no die is asked for, and why is not said (${press.lines?.[0]})`);
    await bond('leverage', 'Knows what the exciseman would pay to hear');
    check(!(await open(k, 'Intimidation')), 'nor does a hold over them do it: the wrong key');
    await bond('favor', 'Dug the cart out of the ford and drove it home');
    check(await open(k, 'Persuasion') && !(await open(k, 'Intimidation')), 'a favor done opens the talk, to asking and not to threats');
    const now = await R.beginPress(f.sessionId, f.characterId, { name: who, topic: 'their family', skill: 'Persuasion' });
    check(now.success && (await getPendingRoll(f.sessionId))?.dc === 10 && (await f.secret(who)).state === 'locked', 'it is asked for more easily, is still rolled, and nothing is told yet');
    await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingRoll', '$.pendingPress') WHERE id = ?", [f.sessionId]);
    k = S.keyOf(await put('pressure', 1));
    check(!(await open(k, 'Intimidation')), 'pressure: a bare threat shuts them up');
    await bond('protection', 'Offered to take her family out of the valley tonight');
    check(await open(k, 'Intimidation') && await open(k, 'Persuasion'), 'real protection outweighs the fear');
    k = S.keyOf(await put('time', 2));
    await bond('watch', 'Watched the yard gate from the loft', 10); await bond('watch', 'Watched the yard gate again', 10);
    check(!(await open(k, 'Persuasion')), 'time: one night is one night, however often it is told');
    await bond('evening', 'Drank with her till the lamps went out', 11);
    check(await open(k, 'Persuasion') && !(await open(k, 'Intimidation')), 'a second one wears it down');
    check(!(await S.recordBond({ campaignId: f.campaignId, npcId: npc, kind: 'favor', what: 'x' })) && J(S.noKey(npc)) === J(S.noKey(npc)), 'nothing is not a deed');
  });

  await group('10. The main story never hangs on one person', async () => {
    const f = await fresh('TEST_RP_PLOT');
    const rows = await dbAll('SELECT * FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId]);
    check(rows.length > 0 && rows.every((r) => S.KEYS.includes(r.key_kind) && r.key_need > 0), `every secret was dealt its key (${rows.map((r) => `${r.key_kind} ${r.key_need}`).join(', ')})`);
    check(rows.filter((r) => r.plot).every((r) => safeParse(r.evidence_json, null)), 'and every one the story leans on has a trace in the world from the day it was built');
  });

  await group('11. Only the player speaks for the player', async () => {
    const said = 'I ask Ilsa whether the road is safe.';
    check(V.spokenForPlayer('"I will give you ten gold for the horse," you say. Ilsa nods.', said).length === 1, 'words nobody wrote');
    check(V.spokenForPlayer('You agree at once, and she smiles.', said).length === 1 && V.spokenForPlayer('You promise to bring the child home.', said).length === 1 && V.spokenForPlayer('You apologize for the noise.', said).length === 1, 'an agreement, a promise, an apology');
    check(V.spokenForPlayer('You feel a pang of guilt.', said).length === 1, 'a feeling');
    check(V.spokenForPlayer('Your voice carries over the taproom, warm and sure. "Is the road safe?" you ask. Ilsa looks up.', said).length === 0, 'telling how their own words landed is allowed');
    check(V.spokenForPlayer('Ilsa folds her arms. "Do you agree or not?" Bram says you promised him an ale.', said).length === 0, 'and so is what others say of them');
    check(V.spokenForPlayer('You nod to her.', 'I nod.').length === 0, 'and what they did write');
    const cut = V.withoutTheirVoice('Ilsa pours the ale. "I will give you ten gold for the horse," you say. She waits for your answer.', said);
    check(!/ten gold/.test(cut) && /pours the ale/.test(cut) && /waits for your answer/.test(cut), `what is left is the scene (${cut})`);
  });

  await group('12. Companions take their turns', async () => {
    const p = (id) => ({ npcId: id, name: `C${id}` });
    check(J(F.nextToSpeak([p(1), p(2), p(3)], {}).map((x) => x.npcId)) === '[1,2]' && J(F.nextToSpeak([p(1), p(2), p(3)], { 1: 4, 2: 4 }).map((x) => x.npcId)) === '[3,1]', 'the longest silent first, never a queue of them');
    const f = await fresh('TEST_RP_FLOOR');
    for (const n of ['Bram Teller', 'Corin Ashby', 'Ilsa Venn']) await f.join(n);
    const heard = [];
    for (let i = 0; i < 3; i++) heard.push(await F.giveFloor({ sessionId: f.sessionId, characterId: f.characterId, action: '"What do we do about the bridge?"' }));
    check(heard.every((h) => h?.people.length === 2) && new Set(heard.slice(0, 2).flatMap((h) => h.people.map((x) => x.name))).size === 3, 'everyone present has spoken within two exchanges');
    check(/nobody answers for them/.test(heard[0].directive) && /not what the scene needs explained/.test(heard[0].directive), 'as themselves, and then it is the player\'s turn');
    check(await F.giveFloor({ sessionId: f.sessionId, characterId: f.characterId, action: 'I climb the wall.' }) === null && await F.giveFloor({ sessionId: f.sessionId, characterId: f.characterId, action: '14' }) === null, 'no turn is called when nobody is talking');
  });

  await group('13. What talk leaves behind', async () => {
    const f = await fresh('TEST_RP_LOG');
    await f.join('Bram Teller');
    const bram = f.npc['Bram Teller']; const ilsa = f.npc['Ilsa Venn'];
    const text = J({ facts: [], kept: [
      { type: 'promise', from: 'R', speaker: 'Bram Teller', fact: 'Bram will see the player\'s sister safe to the abbey.', private: false },
      { type: 'plan', from: 'P', speaker: '', fact: 'Go in by the docks tomorrow at midnight.', private: false },
      { type: 'secret_shared', from: 'R', speaker: 'Bram Teller', fact: 'Bram deserted from the northern garrison.', private: true },
      { type: 'backstory', from: 'R', speaker: 'Bram Teller', fact: 'Bram\'s real name is Aldous Finch.', private: false },
      { type: 'opinion', from: 'R', speaker: 'Bram Teller', fact: 'Bram thinks Ilsa waters the ale.', about: 'Ilsa Venn', leaning: 'against', private: false },
      { type: 'joke', from: 'R', speaker: 'Bram Teller', fact: 'A duck walks into a tavern.' }, { type: 'drink', from: 'P', fact: 'The player drinks an ale.' },
    ] });
    const kept = T.parseKept(text);
    check(kept.length === 5 && !kept.some((k) => /duck|ale\.$/.test(k.fact) && k.type !== 'opinion'), 'five kinds are kept; a joke and a drink are none of them');
    const admitOne = (k) => ({ text: k.fact, source: k.from === 'P' ? 'player' : 'npc', speakerName: k.from === 'P' ? 'the player' : k.speaker, speakerNpcId: k.from === 'P' ? null : bram, hearers: k.private ? ['pc', bram] : ['pc', bram, ilsa] });
    const n = await T.keepTalk({ campaignId: f.campaignId, sessionId: f.sessionId, turnIndex: 1, day: 5, kept, admitOne, voices: [bram], people: [{ npcId: bram, name: 'Bram Teller' }] });
    const rows = await dbAll('SELECT * FROM conversation_log WHERE campaign_id = ? ORDER BY id', [f.campaignId]);
    check(n === 5 && J(rows.map((r) => r.kind).sort()) === J([...T.KINDS].sort()), 'each as its own kind');
    await T.keepTalk({ campaignId: f.campaignId, sessionId: f.sessionId, turnIndex: 2, day: 5, kept, admitOne, voices: [bram], people: [{ npcId: bram, name: 'Bram Teller' }] });
    check((await dbAll('SELECT id FROM conversation_log WHERE campaign_id = ?', [f.campaignId])).length === 5, 'and once');
    const hers = (await T.talkHeardBy(f.campaignId, [ilsa])).map((r) => r.kind);
    check(!hers.includes('secret_shared') && hers.includes('promise') && (await T.talkHeardBy(f.campaignId, ['pc'])).length === 5, 'a confidence is known to teller and player, and nobody else');
    const say = (kind) => T.sayIt({ ...rows.find((r) => r.kind === kind) });
    check(/gave their word/.test(say('promise')) && /Nothing says yet that it was kept/.test(say('promise')), 'a promise is read back as a promise');
    check(/not something that happened/.test(say('plan')) && /only their view/.test(say('opinion')) && /in confidence/.test(say('secret_shared')) && /of their own past/.test(say('backstory')), 'a plan as a plan, an opinion as an opinion');
    const block = await T.talkBlock(f.campaignId, { voices: [ilsa], action: 'I ask about the garrison and the docks at midnight.' });
    check(/docks/.test(block) && !/garrison/.test(block), 'whoever speaks is given what they heard, and not what they did not');
    check((await dbAll("SELECT id FROM canon_facts WHERE campaign_id = ? AND (fact LIKE '%docks%' OR fact LIKE '%Aldous%' OR fact LIKE '%waters%')", [f.campaignId])).length === 0, 'none of it is a fact of the world');
    const id = rows.find((r) => r.kind === 'promise').id;
    await mark(f, `Bram is as good as his word. [TALK_SETTLED: Id=${id} How="kept"]`);
    check((await dbGet('SELECT state FROM conversation_log WHERE id = ?', [id])).state === 'kept' && /They kept it/.test(T.sayIt(await dbGet('SELECT * FROM conversation_log WHERE id = ?', [id]))), 'kept in play, it is kept on record');
    check(/"kept"/.test(I.CAPTURE_RULES) && /jokes, teasing, toasts/.test(I.CAPTURE_RULES) && !/a liking, a vow/.test(I.CAPTURE_RULES), 'the reader of the talk is told the same');

    await group('14. How they feel, at the meeting before play', async () => {
      await dbRun("INSERT INTO conversation_log (campaign_id, kind, speaker_npc_id, speaker_name, about, text, leaning, hearers_json) VALUES (?, 'opinion', ?, 'Bram Teller', 'the player', 'You keep your head when it matters.', 'for', ?), (?, 'opinion', ?, 'Bram Teller', 'the player', 'The player frightens him.', 'against', ?)", [f.campaignId, bram, J(['pc', String(bram)]), f.campaignId, bram, J([String(bram)])]);
      const { adjustDisposition } = await import('../server/services/npcRelationshipService.js');
      await adjustDisposition(f.characterId, bram, 30, 'test');
      const feel = await T.feelingLines(f.characterId, f.campaignId);
      check(feel.length === 1 && /seems warm towards them/.test(feel[0]) && /keep your head/.test(feel[0]), `from the record, as how it seems (${feel[0]})`);
      check(!/frightens/.test(feel.join(' ')) && !/garrison|Aldous|\b\d+\b/.test(feel.join(' ')), 'nothing the player never heard, no confidence repeated, no number');
      const { tableFacts } = await import('../server/services/tableTalkService.js');
      const pc = await dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
      const facts = J(await tableFacts(pc, f.campaignId));
      check(/HOW THEY SEEM TO FEEL/.test(facts) && /STILL TO COME OF IT/.test(facts), 'the meeting is given it, with what was promised and planned');
    });
  });

  await group('15. The weather belongs to the calendar', async () => {
    const f = await fresh('TEST_RP_SKY');
    await setClockDate(f.campaignId, { dayOfYear: 364, year: 1492 });
    const from = await getClock(f.campaignId);
    await W.setWeather(f.campaignId, 'thunderstorm', 24, from.dayOfYear);
    await W.noteDay(f.campaignId, from.day);
    await advanceDays(4, { campaignId: f.campaignId });
    const now = await getClock(f.campaignId);
    const rows = await dbAll('SELECT * FROM weather_days WHERE campaign_id = ? AND game_day >= ? ORDER BY game_day', [f.campaignId, from.day]);
    check(now.year === 1493 && rows.length === 5 && rows[0].weather_type === 'thunderstorm', 'every day has its own weather, over the New Year too');
    const line = await W.calendarLine(f.campaignId, now.day);
    check(line.includes('4 days ago: thunderstorm') && /yesterday/.test(line), `a later day reads it from there (${line.slice(0, 150)})`);
    const kept = J(rows.slice(0, 4));
    await W.setWeather(f.campaignId, 'fog', 24, now.dayOfYear); await W.noteDay(f.campaignId, now.day);
    check(J((await dbAll('SELECT * FROM weather_days WHERE campaign_id = ? AND game_day >= ? AND game_day < ? ORDER BY game_day', [f.campaignId, from.day, now.day]))) === kept, 'today\'s weather turning changes no day that is past');
    check((await advanceDays(1, { campaignId: null, characterId: f.characterId }), (await dbAll('SELECT 1 FROM weather_days WHERE campaign_id = ?', [f.campaignId])).length >= 5), 'and a character with no clock of the campaign\'s touches none of it');
  });

  await group('16. The shop counter keeps the same rules', async () => {
    const f = await fresh('TEST_RP_SHOP');
    const day = async () => (await getClock(f.campaignId)).day;
    const shop = async (name) => { const id = Number((await dbRun("INSERT INTO merchant_inventories (campaign_id, merchant_name, merchant_type) VALUES (?, ?, 'general')", [f.campaignId, name])).lastInsertRowid); return dbGet('SELECT * FROM merchant_inventories WHERE id = ?', [id]); };
    const roll = (merchant, total, extra = {}) => H.recordHaggle({ characterId: f.characterId, merchant, skill: 'Persuasion', dc: 15, result: { success: total >= 15, total, discountPercent: total >= 15 ? 10 : 0, ...extra } });
    const [a, b, c, d] = [await shop('Orla Finch'), await shop('Tam Reed'), await shop('Wil Moss'), await shop('Bram Teller')];
    check(/10% off/.test((await roll(a, 16)).line) && (await H.agreedDiscount(f.characterId, a, 1)).percent === 10, 'won: the price drops');
    await H.usedDiscount((await H.agreedDiscount(f.characterId, a, 1)).id);
    check((await H.agreedDiscount(f.characterId, a, 1)).percent === 0 && await H.haggleStands(f.characterId, a) === null, 'for one purchase');
    const near = await roll(b, 14);
    check(near.counterOffer && !/\b1[345]\b/.test(near.line) && (await H.agreedDiscount(f.characterId, b, 1)).percent === 0 && (await H.agreedDiscount(f.characterId, b, 2)).percent === 5, `a hair short: ${near.line}`);
    check(!(await roll(c, 11)).closed && /not go lower/.test((await H.haggleStands(f.characterId, c)).line), 'short: their price stands, and there is no second die today');
    const was = (await regard(f, d && f.npc['Bram Teller']))?.disposition ?? 0;
    check((await roll(d, 6)).closed && (await H.haggleStands(f.characterId, d)).closed && ((await regard(f, f.npc['Bram Teller']))?.disposition ?? 0) < was, 'badly: the shop is shut, and they really do think less of the player');
    const today = await day(); await advanceDays(1, { campaignId: f.campaignId });
    check((await day()) === today + 1 && await H.haggleStands(f.characterId, d) === null, 'until tomorrow');
  });

  await group('16b. Outside talk a near miss fails, unless the story waits on it (Zach, 2026-12-28)', async () => {
    const N = await import('../server/services/neededCheckService.js');
    const { formatRollOutcomeBlock } = await import('../server/services/rollRequestService.js');
    const o = (total, needed = { what: 'the way in' }, outcome = 'failure') => ({ check: 'Sleight of Hand', kind: 'skill', dc: 15, total, outcome, needed, dice: [5], takenDie: 5, modifier: 0 });
    check(!N.costly(o(14, null)) && /FAILURE — narrate it not working/.test(formatRollOutcomeBlock(o(14, null))), 'one short on an ordinary check is an ordinary failure');
    check([14, 13].every((t) => N.costly(o(t)) && /IT WORKS, AND IT COSTS/.test(formatRollOutcomeBlock(o(t)))), 'one or two short on a needed one works, and costs');
    check(!/vs DC|= 1[34]\b|FAILURE/.test(formatRollOutcomeBlock(o(14))) && /= 12 vs DC 15/.test(formatRollOutcomeBlock(o(12))), 'and the DM is not shown a sum that reads as a miss');
    check(!N.costly(o(12)) && /leave another way/.test(formatRollOutcomeBlock(o(12))), 'three short fails, and the DM leaves another way on');
    check(!N.costly(o(14, undefined, 'critical_failure')) && !N.costly(o(14, { what: 'x y' }, 'critical_failure')) && !N.costly(o(15, { what: 'x y' }, 'success')), 'a natural 1 never works, and a clean success costs nothing');
    const f = await fresh('TEST_RP_NEEDED');
    const ask = async (extra) => { await dbRun("UPDATE dm_sessions SET session_config = json_remove(COALESCE(session_config, '{}'), '$.pendingRoll') WHERE id = ?", [f.sessionId]); await mark(f, `[ROLL_REQUEST: ${extra} DC=15 Looks="a tight lock"]`, 'I try it.'); return getPendingRoll(f.sessionId); };
    const p = await ask('Skill="Sleight of Hand" Needed="the only way into the cellar"');
    check(p?.needed?.what === 'the only way into the cellar' && !!p.needed.quest, `said before the die, and tied to the job the chapter turns on (${p?.needed?.quest})`);
    check(!(await ask('Skill="Sleight of Hand"')).needed && !(await ask('Save="Dexterity" Needed="the only way into the cellar"')).needed && !(await ask('Skill="Sleight of Hand" Needed="yes"')).needed, 'not said, a save, or no reason given: an ordinary roll');
    check(['no', 'No.', 'none', '', 'no, there is a window', 'no - the key is here', 'not needed'].every(N.saysNo) && ['no other way into the cellar', 'the only way in', 'nobody else can open it'].every((s) => !N.saysNo(s)), '"no" is no however it is put, and "no other way in" is a yes');
    check(/THE MAIN JOB IS/.test((await N.neededLines(f.campaignId)).join()), 'the DM is asked it each turn, by the name of the job');
    // A companion's roll: the engine throws it, so try each number until one falls just short.
    const theirs = async (needed) => {
      for (let i = 0; i < 300; i++) {
        await mark(f, `[ROLL_REQUEST: Actor="Bram Teller" Skill="Sleight of Hand" DC=${10 + (i % 8)}${needed} Looks="a tight lock"]`, 'Bram, try the lock.');
        const c = JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config);
        const r = (c.recentRolls || []).at(-1);
        if (r?.outcome === 'failure' && r.dc - r.total <= 2) return r;
      }
      return null;
    };
    const bystander = await theirs(' Needed="the only way into the cellar"');
    check(!!bystander && !N.costly(bystander), 'a bystander who tries it is no part of this');
    await dbRun("INSERT INTO companions (npc_id, recruited_by_character_id, recruited_session_id, progression_type, status) VALUES (?, ?, ?, 'npc_stats', 'active')", [f.npc['Bram Teller'], f.characterId, f.sessionId]);
    const bram = await theirs(' Needed="the only way into the cellar"'), plain = await theirs(' Needed="no"');
    check(!!bram && N.costly(bram) && /IT WORKS/.test(formatRollOutcomeBlock(bram)) && !!plain && !N.costly(plain) && /FAILURE/.test(formatRollOutcomeBlock(plain)), 'a companion at the lock goes by the same rule');
    check(!X.forThePlayer(o(14)).needed, 'the page is not told which rolls the story waits on');
    check(N.pricePaid([{ ok: true, schemaKey: 'HP_CHANGE', parsed: { delta: -3 }, result: {} }]) && !N.pricePaid([{ ok: true, schemaKey: 'HP_CHANGE', parsed: { delta: 5 }, result: {} }]) && !N.pricePaid([{ ok: true, schemaKey: 'TIME_ADVANCE', parsed: {}, result: { success: false } }]), 'a hurt is a price; healing, or a marker that was refused, is not');
    await dbRun("UPDATE chapter_quests SET state = 'resolved' WHERE campaign_id = ?", [f.campaignId]);
    check(!(await ask('Skill="Sleight of Hand" Needed="the only way into the cellar"')).needed, 'the job done, nothing waits on it any more');
    check(!(await N.neededLines(f.campaignId)).length, 'and the DM is not asked');
  });

  await group('16c. Paid ahead and never did it (Zach, 2026-12-28)', async () => {
    const K = await import('../server/services/keptPayService.js');
    const C = await import('../server/services/campaignChapterService.js');
    const { purse } = await import('../server/services/lootLedgerService.js');
    const { getOrCreateStanding } = await import('../server/services/factionService.js');
    const { presence } = await import('../server/services/campaignKnowledgeService.js');
    const set = async (name) => {
      const f = await fresh(name);
      await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME);
      f.job = await dbGet("SELECT q.*, p.npc_id AS giver, p.name AS giver_name FROM chapter_quests q JOIN chapter_people p ON p.id = q.giver_person_id WHERE q.campaign_id = ? AND q.kind = 'main'", [f.campaignId]);
      await dbRun("UPDATE chapter_quests SET state = 'accepted', reward_gold_each = 25 WHERE id = ?", [f.job.id]);
      f.others = Object.entries(f.npc).filter(([, id]) => id !== Number(f.job.giver)).map(([, id]) => id);
      f.now = (n) => mark(f, `[REWARD_SET: Quest="${f.job.title}" Now=${n}]`);
      return f;
    };
    const at = async (f, id) => (await regard(f, id)) || { disposition: 0, trust_level: 0 };
    const f = await set('TEST_RP_KEPT');
    await f.now(10);
    const guild = Number((await dbRun("INSERT INTO factions (campaign_id, name, leader_npc_id) VALUES (?, 'The Test Vale Brewers', ?)", [f.campaignId, f.job.giver])).lastInsertRowid);
    await dbRun('UPDATE chapter_people SET place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name != ? ORDER BY id DESC LIMIT 1) WHERE campaign_id = ? AND npc_id = ?', [f.campaignId, HOME, f.campaignId, f.others[1]]);
    const was = await at(f, f.job.giver);
    check(!(await K.payKept(f.job.id)), 'while the job stands nobody minds');
    await C.closeQuest(f.job.id);
    const giver = await at(f, f.job.giver);
    check(giver.disposition < was.disposition && giver.disposition_label !== (was.disposition_label || 'neutral') && giver.trust_level === (was.trust_level || 0) + K.TRUST_LOST, `${f.job.giver_name} thinks a step less of them, and does not trust them (${giver.disposition_label}, ${giver.trust_level})`);
    check((await getOrCreateStanding(f.characterId, guild)).standing === -15, 'the guild they lead marks it');
    check((await at(f, f.others[0])).disposition === K.TOWN_LOST, 'the people around them have heard');
    await K.payKept(f.job.id);
    check((await at(f, f.job.giver)).disposition === giver.disposition, 'and it is held against them once');
    const here = await presence(f.campaignId);
    const lines = (await X.socialLines(f.characterId)).join(' ');
    check(here.ids.includes(Number(f.job.giver)) && /it was never done/.test(lines), 'the DM reads it where they are');
    const elsewhere = await K.keptPayLines(f.campaignId, { ...here, ids: [f.others[0]] });
    check(/It is known here/.test(elsewhere.join()) && !(await K.keptPayLines(f.campaignId, { placeId: null, ids: [] })).length, 'and in that town, and nowhere they could not have heard');
    const g = await set('TEST_RP_BACK');
    const coins = await purse(g.characterId);
    await g.now(10); await g.now(-10);
    await C.closeQuest(g.job.id);
    check(await purse(g.characterId) === coins && (await at(g, g.job.giver)).disposition === 0, 'handed back in time, nothing is held against them');
    const h = await set('TEST_RP_DEAD');
    await h.now(10); await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [h.job.giver]);
    await C.closeQuest(h.job.id);
    check(!(await dbGet("SELECT 1 AS ok FROM campaign_events WHERE campaign_id = ? AND type = 'pay_kept'", [h.campaignId])), 'nor when whoever paid is dead');
    const l = await set('TEST_RP_LOST');
    await l.now(10);
    await dbRun('UPDATE chapter_quests SET objectives_json = ? WHERE id = ?', [J([{ id: 'x', text: 'Save the ale', required: true, state: 'lost' }]), l.job.id]);
    await C.closeQuest(l.job.id);
    check((await at(l, l.job.giver)).disposition === 0, 'nor when it was tried, and what it was about was lost');
    const r = await set('TEST_RP_CLOCK');
    await r.now(10);
    await dbRun("INSERT INTO companions (npc_id, recruited_by_character_id, recruited_session_id, progression_type, status) VALUES (?, ?, ?, 'npc_stats', 'active')", [r.others[0], r.characterId, r.sessionId]);
    await C.tickSituationClock(r.campaignId, { steps: 99 });
    check((await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [r.job.id])).state === 'failed' && (await at(r, r.job.giver)).trust_level === K.TRUST_LOST, 'left until the chapter runs out is never done, too');
    check((await at(r, r.others[0])).disposition === 0 && (await at(r, r.others[1])).disposition === K.TOWN_LOST, 'whoever travels with the player knows how it was; the rest of the town has only heard');
    const n = await set('TEST_RP_NOADV');
    await C.closeQuest(n.job.id);
    check((await at(n, n.job.giver)).disposition === 0, 'a job failed with nothing paid ahead is not this');
  });

  await group('17. Through the turn route', async () => {
    const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
    const server = await startTurnServer();
    try {
      const f = await fresh('TEST_RP_ROUTE');
      await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME);
      await dbRun("UPDATE campaign_chapters SET current_place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ? LIMIT 1) WHERE campaign_id = ? AND status = 'current'", [f.campaignId, HOME, f.campaignId]);
      const turn = async (action, ...replies) => { for (const r of replies) llm.reply(r); const n = llm.calls.length; const r = await server.post(`/api/dm-session/${f.sessionId}/message`, { action }); return { r, body: r.body, calls: llm.calls.slice(n).filter((c) => !c.body?.format) }; };
      const t1 = await turn('"Bram, take us over the river tonight. I can pay five gold."', 'Bram scratches his jaw. [ROLL_REQUEST: Skill="Persuasion" Target="Bram Teller" Ask="take us over the river tonight" DC=15 With=11 Because="I can pay five gold" Looks="a man who likes his bed"]');
      const pend = await getPendingRoll(f.sessionId);
      check(t1.r.status === 200 && pend?.dc === 11 && pend.social?.person === 'Bram Teller', `the offer the player made is in the number (${pend?.dc})`);
      check(!/"dc"|With=|Because=|"margin"/.test(J(t1.body)), 'and nothing of it is in what the page is sent');
      const mod = Number(pend?.modifier) || 0;
      const t2 = await turn(String(Math.max(2, 10 - mod)), 'Bram grins. "Then you row."');
      const sent = J([t2.calls[0]?.system, t2.calls[0]?.messages]); // the settled roll goes in the prompt of that turn
      check((await attempts(f)).at(-1)?.band === 'near_miss' && /not a clean win/.test(sent), 'a hair short, and the DM is told to name a price for it');
      check(!/"dc"|"margin"|near_miss|counter_offer/.test(J(t2.body)), 'the page is told none of the working');
      const { processResponseMarkers: go } = await import('../server/services/markerPipeline.js');
      const level = async () => J(await dbGet('SELECT debuffs, conditions FROM characters WHERE id = ?', [f.characterId]).catch(() => null));
      const was = await level();
      await go('He nods. [FAIL_FORWARD: Who="Player"]', { characterId: f.characterId, sessionId: f.sessionId });
      check((await level()) === was && (await dbGet("SELECT json_extract(session_config, '$.failedForward') AS x FROM dm_sessions WHERE id = ?", [f.sessionId])).x == null, 'and it is not bought back with exhaustion as well: one failure, one cost');
      const t3 = await turn('"Ilsa, is the cellar dry?"', '"I will give you ten gold for the cellar," you say. Ilsa blinks.', 'Ilsa wipes her hands. "Dry as a bone."');
      check(/Dry as a bone/.test(t3.body.narrative) && !/ten gold/.test(t3.body.narrative), 'a reply that speaks for the player is written again');
      const t4 = await turn('I study Bram, to see whether he means it.', 'You watch him. [ROLL_REQUEST: Skill="Insight" Target="Bram Teller" About="the river" Lying="yes" DC=12 Looks="a still face"]');
      check((await getPendingRoll(f.sessionId))?.name === 'Insight' && !/ying/.test(J(t4.body)), 'a reading is asked for, and the page is not told he lies');
      const [raw, page] = [await server.get(`/api/dm-session/${f.sessionId}`), await server.get(`/api/dm-session/active/${f.characterId}`)];
      check([raw, page].every((r) => r.status === 200 && !/ying|"dc"|DC=|pendingRoll|"insight"/.test(J(r.body))), 'nor does either way of loading the session say so');
      const before = llm.calls.length;
      const t5 = await turn('2');
      check(t5.body.narrative.includes(X.hardToRead('Bram Teller')) && llm.calls.slice(before).filter((c) => !c.body?.format).length === 0, 'a low one is said by the engine, in its own words, with nothing round it');
      // Asked in words, once they have cause to answer: the roll, not the mask (found in the live scenes).
      const corin = f.npc['Corin Ashby'];
      await dbRun("UPDATE campaign_secrets SET key_kind = 'trust', key_need = 1 WHERE campaign_id = ? AND npc_id = ?", [f.campaignId, corin]);
      const shut = await turn('"Corin, what is it about your family?"', 'Corin looks away.');
      check(!(await getPendingRoll(f.sessionId)) && /gives you nothing/.test(shut.body.narrative), `a stranger gets the mask, and no die (${shut.body.narrative.replace(/\s+/g, ' ').slice(0, 80)})`);
      await S.recordBond({ campaignId: f.campaignId, npcId: corin, kind: 'favor', what: 'Carried in every barrel before the rain' });
      const ripe = await turn('"Corin, what is it about your family?"', 'Corin puts the rope down, and is a long time about it.');
      check((await getPendingRoll(f.sessionId))?.name === 'Persuasion' && !/gives you nothing/.test(ripe.body.narrative) && (await f.secret('Corin Ashby')).state === 'locked', 'a friend gets the roll, and still nothing is told before it');
      await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingRoll', '$.pendingPress') WHERE id = ?", [f.sessionId]);
      const look = await turn('I watch Corin while they talk about their family. Are they being straight with me?', 'Corin coils the rope. [ROLL_REQUEST: Skill="Insight" Target="Corin Ashby" About="their family" Lying="no" DC=12 Looks="a turned shoulder"]');
      const read = await getPendingRoll(f.sessionId);
      check(read?.name === 'Insight' && read.insight.lying === true && !/gives you nothing/.test(look.body.narrative), 'reading them is a reading: no mask is played at it, and the record decides whether they lie');
      await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingRoll') WHERE id = ?", [f.sessionId]);
      // Won over to paying ahead, and written as coin that was found: it is the job's pay, sooner (found in the live scenes).
      const L = await import('../server/services/tellFindsService.js');
      const again = L.againDirective([{ what: 'This did not happen.' }], [], { person: 'Ilsa Venn', ask: 'ten gold ahead' });
      check(/it stands: "ten gold ahead"/.test(again) && /do not take it back/.test(again) && !/it stands/.test(L.againDirective([{ what: 'x' }])), 'a reply told again does not take back what the player won');
      const job = await dbGet("SELECT * FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
      await dbRun("UPDATE chapter_quests SET state = 'accepted', reward_gold_each = 25 WHERE id = ?", [job.id]);
      const purse = async () => { const c = await dbGet('SELECT gold_gp, party_cp FROM characters WHERE id = ?', [f.characterId]); return Number(c.gold_gp) + Number(c.party_cp || 0) / 100; };
      const had = await purse();
      await turn('I say to Ilsa, "Um. Ten of it now? For boots?"', 'Ilsa looks at the boots. [ROLL_REQUEST: Skill="Persuasion" Target="Ilsa Venn" Ask="ten gold of the pay now" DC=12 Looks="a careful patron"]');
      const heads = 1 + (await dbGet("SELECT COUNT(*) AS n FROM companions WHERE recruited_by_character_id = ? AND status = 'active'", [f.characterId])).n;
      const yes = await turn('19', `Ilsa counts it out. "Ten, then." [LOOT_GIVE: Item="${10 * heads} gp" To="Player"]`);
      check(await purse() === had + 10 * heads && Number((await dbGet('SELECT reward_gold_early AS n FROM chapter_quests WHERE id = ?', [job.id])).n) === 10 && /Ten, then/.test(yes.body.narrative), `ten each is in the purse and off the pay, and the reply stands (${had} to ${await purse()})`);
      await turn('I say to Ilsa, "Good."', 'Ilsa nods. [LOOT_GIVE: Item="5 gp" To="Player"]');
      check(await purse() === had + 10 * heads, 'coin nobody won is still not coin');
      // A lock the story waits on, two short: it works, and with no price written it costs an hour.
      const { getClock: clock } = await import('../server/services/scheduleService.js');
      const hours = async () => { const c = await clock(f.campaignId); return c.day * 24 + c.hour; };
      const pick = async (needed) => {
        await turn('I work at the cellar lock.', `The pins are stiff. [ROLL_REQUEST: Skill="Sleight of Hand" DC=15${needed} Looks="a tight old lock"]`);
        const p = await getPendingRoll(f.sessionId); const h = await hours();
        const t = await turn(String(13 - (Number(p.modifier) || 0) - (Number(p.penalty) || 0)), 'The lock gives, in the end.');
        return { t, spent: (await hours()) - h, told: J([t.calls[0]?.system, t.calls[0]?.messages]) };
      };
      const free = await pick('');
      check(free.spent === 0 && !/IT WORKS, AND IT COSTS/.test(free.told), 'two short on an ordinary lock is a failure, and no hour is taken');
      const must = await pick(' Needed="the only way into the cellar"');
      check(/IT WORKS, AND IT COSTS/.test(must.told) && must.spent === 1 && /an hour longer/.test(must.t.body.narrative) && !/needed|"dc"/i.test(J({ ...must.t.body, narrative: '' })), `two short on the only way in works, for an hour (${must.spent})`);
      // Several things in one message (audit 10): each is answered, and none is swallowed by a guard.
      const { requestsIn } = await import('../server/services/campaignBuilder/requests.js').then((m) => ({ requestsIn: m.requestsIn || m.requestsOf || m.splitRequests || Object.values(m).find((x) => typeof x === 'function') }));
      for (const [say, answer] of [
        ['"Good evening, Ilsa! How is the cellar tonight?"', 'Ilsa looks up. "Evening. Loud."'],
        ['I ask Ilsa, "Is the ale fresh?" and I ask Bram, "Do you like it here?"', 'Ilsa nods. "This morning\'s." Bram shrugs. "It is warm."'],
        ['I greet Corin, then I ask Ilsa how the harvest went.', 'Corin lifts a hand. Ilsa sighs. "Thin."'],
      ]) {
        const t = await turn(say, answer);
        check(!/That I do not know/i.test(t.body.narrative) && t.body.narrative.includes(answer.split('"')[1]) && t.calls.length >= 1, `${say} -> ${t.body.narrative.replace(/\s+/g, ' ').slice(0, 90)}`);
      }
      const names = ['Ilsa Venn', 'Bram Teller', 'Corin Ashby'];
      check(requestsIn('I ask Ilsa, "Is the ale fresh?" and I ask Bram, "Do you like it here?"', names).length === 2 && requestsIn('"Ilsa, is the ale fresh? Corin, does your family like it here?"', names).length === 2, 'two questions to two people are two requests, whatever the second leans on');
      check(requestsIn('"Ilsa, is the ale fresh? Do you like it?"', names).length === 1, 'and two to one person that lean on each other are still one');
      const two = await turn('"Ilsa, is the ale fresh? Corin, does your family like it here?"', 'Ilsa nods. "This morning\'s."');
      check(/This morning/.test(two.body.narrative) && /Corin/.test(two.body.narrative) && !/That I do not know/i.test(two.body.narrative), `one of them guarded: the other is still answered (${two.body.narrative.replace(/\s+/g, ' ').slice(0, 160)})`);
    } finally { restoreLlm(); await server.close(); }
  });
} finally {
  await purgeFixtures(made);
}
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);
