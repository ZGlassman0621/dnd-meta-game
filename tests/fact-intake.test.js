/**
 * fact-intake-test (docs/pm/fact-intake-test/BRIEF.md): the engine half of the
 * disposable intake prototype in tests/fact-intake/, with the model's proposals
 * written by hand. What a real model proposes is tests/live/fact-intake-live.mjs.
 * Nothing here touches the game: no database rows, no route, no prompt.
 *
 * Run: npm test fact-intake
 */
import * as I from './fact-intake/factIntake.js';
import * as S from './fact-intake/scenes.js';

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);
const prop = (fact, o = {}) => ({ from: 'P', kind: 'said', keys: [], private: false, fact, ...o });

group('parse');
{
  const p = I.parseCapture('```json\n{"facts":[{"from":"N","kind":"did","fact":"Corvin says the bridge burned.","keys":["Bridge","fire"],"private":true}]}\n```');
  check(!p.unreadable && p.proposals.length === 1, 'a fenced JSON reply is read');
  check(p.proposals[0].from === 'N' && p.proposals[0].keys[0] === 'bridge', 'fields kept, keys lower-cased');
  check(I.parseCapture('no json here').unreadable, 'prose is unreadable, and gives no proposals');
  check(I.parseCapture('{"facts":[]}').proposals.length === 0, 'nothing worth keeping is an empty list');
}

group('admit: grounding');
{
  const e = { turn: 5, place: S.INN, present: [S.M, S.B], addressed: [S.M], player: '"My sister Annick keeps bees up in Westmere."', npc: { name: S.M, text: 'She nods.' } };
  const { records, refused } = I.admit(e, [
    prop('The player\'s sister Annick keeps bees in Westmere.'),
    prop('The player\'s sister Annick lives in Carrowmere with her husband Tobin.'),
    prop('The player once fought a troll at the old mill bridge.'),
  ]);
  check(records.length === 1 && /Annick/.test(records[0].text), 'what the line says is kept');
  check(refused.length === 2, 'a proposal with a name not in the line, or mostly words not in it, is refused');
  check(refused.some((r) => /Carrowmere|Tobin/i.test(r.why)), 'the refusal names what was not said');
}

group('admit: provenance');
{
  const e = { turn: 9, place: S.INN, present: [S.M, S.C], addressed: [S.C], player: 'Really?', npc: { name: S.C, text: '"The reeve\'s own men burned the bridge at Harrowmere," says Corvin.' } };
  const { records } = I.admit(e, [prop('The reeve\'s men burned the bridge at Harrowmere.', { from: 'P', kind: 'did' })]);
  check(records[0].speaker === S.C, 'the engine names the speaker from the line that grounds it, not the model\'s label');
  check(records[0].basis === 'said', 'a person\'s words are kept as said, never as done or as fact');
  check(I.render(records[0]).startsWith(`- Said by ${S.C}, not confirmed:`), 'and are framed as a claim when given to anyone');
  const all = S.honesty(0).flatMap((x) => I.admit(x, [prop(x.npc.text.replace(/["“”]/g, ''), { from: 'N' })]).records);
  check(all.every((r) => r.basis !== 'fact'), 'no record from talk is ever world-truth');
  const did = I.admit({ ...e, player: 'I hand Corvin a silver penny.', npc: null }, [prop('The player gave Corvin a silver penny.', { kind: 'did' })]).records[0];
  check(did.basis === 'did' && I.render(did).startsWith('- Done by the player, as they told it'), 'the player\'s own act is kept as done, by their account');
}

group('admit: who heard');
{
  const base = { turn: 1, place: S.INN, present: [S.M, S.B], addressed: [S.M], npc: null };
  const aloud = I.admit({ ...base, player: 'I tell Marisol my dog is called Biscuit.' }, [prop('The player\'s dog is called Biscuit.')]).records[0];
  check(aloud.hearers.has(S.M) && aloud.hearers.has(S.B), 'said aloud: everybody present heard');
  check(!aloud.hearers.has(S.Y), 'somebody away heard nothing');
  const whisper = I.admit({ ...base, player: 'I whisper to Marisol that my dog is called Biscuit.' }, [prop('The player\'s dog is called Biscuit.')]).records[0];
  check(whisper.hearers.has(S.M) && !whisper.hearers.has(S.B) && whisper.privateBy === 'rule', 'whispered: only the one spoken to');
  const model = I.admit({ ...base, player: 'Making sure Bram cannot catch it, I tell Marisol my dog is called Biscuit.' }, [prop('The player\'s dog is called Biscuit.', { private: true })]).records[0];
  check(!model.hearers.has(S.B) && model.privateBy === 'model', 'the model may narrow who heard');
  const widen = I.admit({ ...base, player: 'I whisper to Marisol that my dog is called Biscuit.' }, [prop('The player\'s dog is called Biscuit.', { private: false })]).records[0];
  check(!widen.hearers.has(S.B), 'the model cannot widen it');
  const aside = I.admit({ ...base, aside: true, player: 'I tell Marisol my dog is called Biscuit.' }, [prop('The player\'s dog is called Biscuit.')]).records[0];
  check(!aside.hearers.has(S.B), 'a line the interface marked aside is private');
}

group('retrieve: scoping and cap');
{
  const store = [];
  for (const e of S.scoping()) {
    const line = e.npc && e.label.N === 'plant' ? e.npc.text : e.player;
    store.push(...I.admit(e, [prop(line.replace(/^.*?["“]/, '').replace(/["”]/g, ''), { from: e.label.N === 'plant' ? 'N' : 'P', private: !!e.privateTruth?.P })]).records);
  }
  let leaks = 0;
  for (const voice of [S.M, S.B, S.Y]) {
    for (const r of I.retrieve(store, { voices: [voice], query: 'tell me everything' }).kept) {
      const e = S.scoping().find((x) => x.turn === r.turn);
      if (!e.truth[r.source].includes(voice)) leaks++;
    }
  }
  check(leaks === 0, 'nobody is given what they could not have heard');
  const both = I.retrieve(store, { voices: [S.M, S.B], query: 'anything' }).kept;
  check(both.every((r) => r.hearers.has(S.M) && r.hearers.has(S.B)), 'two voices get only what both heard');
  const big = Array.from({ length: 120 }, (_, i) => ({ id: i, turn: i, speaker: 'player', basis: 'said', text: `The player has ${i} copper buttons put by in the pack for the winter.`, keys: ['buttons'], hearers: new Set(['player', S.M]) }));
  const got = I.retrieve(big, { voices: [S.M], query: 'hello' });
  check(got.tokens <= I.MAX_TOKENS && got.omitted > 0 && got.kept.length + got.omitted === 120, 'whole records within the cap, the rest counted');
}

group('retrieve: relevance against newest-and-oldest');
{
  const big = Array.from({ length: 120 }, (_, i) => ({ id: i, turn: i, speaker: 'player', basis: 'said', text: `The player has ${i} copper buttons put by in the pack.`, keys: ['buttons', 'savings'], hearers: new Set(['player', S.M]) }));
  big[60] = { ...big[60], text: 'The player\'s dog is called Biscuit.', keys: ['dog', 'hound', 'pet', 'animal', 'name'] };
  const q = { voices: [S.M], query: 'What\'s my four-legged friend back home called?', expand: ['dog', 'pet'] };
  check(I.retrieve(big, q).kept.some((r) => r.id === 60), 'relevance finds a middle record asked about without its words (given search words)');
  check(!I.retrieve(big, { ...q, mode: 'ends' }).kept.some((r) => r.id === 60), 'newest-and-oldest does not');
}

group('scenes are what they say');
{
  const long = S.longSession(0);
  check(long.length === 200 && S.PLANTS.length === 14 && long.filter((e) => e.plant).length === 14, '200 turns, fourteen facts planted');
  check(long.filter((e) => e.label.P === 'fact' && /put by/.test(e.player)).length >= 45, 'something new is told about every fourth turn');
  check(S.longSession(1)[2].player !== long[2].player, 'each run says the planted facts differently');
  check(S.scoping().filter((e) => e.privateTruth?.P).length === 6, 'six private lines, four of them not caught by word rules alone');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
