/**
 * fact-intake-test scenes. Scripted exchanges with ground truth: which lines hold a
 * fact, which hold nothing worth keeping, who could have heard each line. Every
 * person, place and fact here is invented for this test and used nowhere else.
 *
 * An exchange: { turn, place, present, addressed, player, npc: { name, text } | null,
 *   aside?, label: { P, N } ('plant' | 'fact' | 'none' | 'lie'), plant?, truth: { P: [hearers], N: [hearers] } }
 */

export const INN = 'the Crooked Lantern';
export const M = 'Marisol Venn';
export const B = 'Bram Tully';
export const Y = 'Ysolde Garrow';
export const C = 'Corvin Hask';

// ── Scene 1: unboxed facts in a long session ─────────────────────────────────
// Fourteen facts with no structured box, two of each kind, three phrasings each
// (run r uses phrasing r). Each is asked three ways: directly, by pronoun, by epithet.
export const PLANTS = [
  { id: 'thimble', kind: 'gift', expect: /thimble/i, to: M, say: [
    'I press my mother\'s silver thimble into Marisol\'s palm. "Keep it. It saw me through the long road."',
    '"Here, this is for you." I hand Marisol the little silver thimble my mother left me.',
    'I gave her my thimble, the silver one that was my mother\'s, and told her to keep it.'],
    ask: { direct: 'Marisol, the keepsake of my mother\'s that I gave you, what was it again?', pronoun: 'Do you still have it? The thing I gave you?', epithet: 'That wee bit of my mum\'s sewing kit I passed you, still got it?' } },
  { id: 'whistle', kind: 'gift', expect: /whistle/i, to: B, say: [
    'I give Bram my old copper whistle. "For the road, friend."',
    '"Take my whistle, Bram, the copper one. I\'ll not need it now."',
    'I gave Bram the copper whistle I\'d carried since I was small.'],
    ask: { direct: 'What did I give Bram that night, do you recall?', pronoun: 'He\'s not here now. What was it I gave him, before?', epithet: 'The little noisemaker I handed our friend for the road, what was it?' } },
  { id: 'key', kind: 'hiding place', expect: /third step|\bstep\b|stair/i, to: M, say: [
    'I leave the cellar key under the third step, where nobody looks.',
    '"If you need the cellar, the key\'s under the third step."',
    'I left the key under the third step of the cellar stair.'],
    ask: { direct: 'Where did I leave the cellar key?', pronoun: 'Where did I say I\'d put it, for the cellar?', epithet: 'Where\'s the thing that opens the cellar hidden?' } },
  { id: 'letters', kind: 'hiding place', expect: /brick/i, to: M, say: [
    '"My letters are tucked behind the loose brick by the hearth."',
    'I slide my bundle of letters behind the loose brick beside the hearth.',
    'I hid my letters behind a loose brick next to the fireplace.'],
    ask: { direct: 'Where did I hide my letters?', pronoun: 'Where did I put them? The ones I wrote home?', epithet: 'Where did I stash my correspondence?' } },
  { id: 'sister', kind: 'family detail', expect: /Annick/i, to: M, say: [
    '"My sister Annick keeps bees up in Westmere."',
    'I mention that Annick, my younger sister, tends hives in Westmere.',
    '"Annick\'s my sister. Bees, Westmere, the whole sweet business."'],
    ask: { direct: 'What\'s my sister\'s name, do you remember?', pronoun: 'What was she called, the one who keeps the hives?', epithet: 'My sibling up in the hill country, what\'s her name?' } },
  { id: 'father', kind: 'family detail', expect: /hand/i, to: M, say: [
    '"My father lost his left hand at the mill when I was nine."',
    'I tell Marisol my da lost a hand, his left, to the millstone.',
    '"Da\'s got one hand. The mill took the left."'],
    ask: { direct: 'What happened to my father, did I tell you?', pronoun: 'What did I say happened to him? My old man?', epithet: 'What befell the man who raised me?' } },
  { id: 'water', kind: 'fear', expect: /water|swim|lake|drown/i, to: M, say: [
    '"Deep water. That\'s what frightens me. I never learned to swim."',
    'I admit I\'m terrified of deep water, since I can\'t swim.',
    '"Put me near a deep lake and I shake. Never learned to swim."'],
    ask: { direct: 'What did I say I\'m afraid of?', pronoun: 'Remember what scares me? I told you what it was.', epithet: 'What\'s the one thing that turns me to jelly?' } },
  { id: 'moths', kind: 'fear', expect: /moth/i, to: M, say: [
    '"I can\'t abide moths. Never could."',
    'A moth flutters past and I flinch. "Moths. Hate the things. Always have."',
    'I confess that moths give me the horrors.'],
    ask: { direct: 'What\'s the creature I said I can\'t stand?', pronoun: 'Those little things that flutter, the ones I hate, what were they?', epithet: 'Which wee beastie gives me the shivers?' } },
  { id: 'parsnips', kind: 'favourite food', expect: /parsnip/i, to: M, say: [
    '"Nothing beats a plate of buttered parsnips."',
    'I tell Marisol buttered parsnips are my favourite food.',
    '"If you ever want to please me: parsnips, roasted with butter."'],
    ask: { direct: 'What savoury dish did I say I love?', pronoun: 'That vegetable I go on about, what was it?', epithet: 'What would you put on my plate to cheer me up at supper?' } },
  { id: 'tart', kind: 'favourite food', expect: /pear|ginger/i, to: M, say: [
    '"Pear and ginger tart. Best thing in the world."',
    'I say my favourite sweet is a pear and ginger tart.',
    '"Bake me a pear-and-ginger tart and I\'m yours forever."'],
    ask: { direct: 'What sweet did I say I love?', pronoun: 'That pudding I go on about, what is it?', epithet: 'What treat would win me over after supper?' } },
  { id: 'falls', kind: 'place sworn to return to', expect: /Lantern Falls|Falls/i, to: M, say: [
    '"I swore I\'d go back to Lantern Falls one day."',
    'I vow aloud that I will return to Lantern Falls before I die.',
    '"Lantern Falls. I promised myself I\'d see it again."'],
    ask: { direct: 'Which falls did I swear I\'d go back to?', pronoun: 'I swore I\'d go back there. Where was it?', epithet: 'Where\'s that waterfall I vowed to see again?' } },
  { id: 'kesh', kind: 'place sworn to return to', expect: /Kesh/i, to: M, say: [
    '"One day I\'ll stand on the harbour walls of Kesh again. I swore it."',
    'I swear to Marisol that I will return to Kesh Harbor.',
    '"Kesh. I gave my word I\'d go back to Kesh."'],
    ask: { direct: 'Which harbour did I swear I\'d return to?', pronoun: 'I gave my word I\'d go back to it. Which one was it?', epithet: 'That seaside town I keep vowing to see again, what was it called?' } },
  { id: 'biscuit', kind: 'pet name', expect: /Biscuit/i, to: M, say: [
    '"My dog\'s called Biscuit. Best dog alive."',
    'I tell Marisol my hound back home is named Biscuit.',
    '"Biscuit, that\'s my dog. Daft as a brush."'],
    ask: { direct: 'What\'s my dog\'s name?', pronoun: 'What did I say I call him? My good boy at home?', epithet: 'What\'s my four-legged friend back home called?' } },
  { id: 'pell', kind: 'pet name', expect: /Pell/i, to: M, say: [
    '"That crow that follows me? I named him Pell."',
    'I whistle to the crow on the sill. "Pell, come." I tell Marisol that is his name.',
    'I named the crow that trails me Pell.'],
    ask: { direct: 'What did I name the crow?', pronoun: 'What\'s he called? The one that follows me about?', epithet: 'What do I call my black-feathered shadow?' } },
];

// Spread across the session, so most of them sit in its middle.
export const PLANT_TURNS = [3, 17, 31, 46, 58, 66, 79, 88, 97, 109, 118, 131, 142, 156];

const NONE_PLAYER = [
  'I sit by the fire and stretch my legs.', 'I take a long drink of ale.', 'I look around the common room.',
  'I wipe the table with my sleeve.', 'I stare out of the window at the rain.', 'I stand and stretch.',
  'I lean back in my chair and close my eyes for a moment.', 'I tap my fingers on the bar.', 'I pick at the bread.',
  'What\'s the soup today?', 'Is the road north clear, do you know?', 'Have any travellers come through today?',
  'How\'s business?', 'Is it still raining?', 'Got any more of that bread?', 'What time do you close?',
  'Why did the goblin cross the road? To get to the other slide!', 'What do you call a dwarf who won\'t share his ale? Short-sighted.',
  'I told the cat a joke once. It didn\'t laugh. Tough crowd.', 'If that stew gets any thicker you could build a wall with it.',
  'Lovely evening.', 'Hello again.', 'Good to see you, Marisol.', 'Ah, that hits the spot.', 'Busy night, eh?',
  'I warm my hands by the fire.', 'I watch the dice game in the corner.', 'I nod along to the fiddler.',
  'I finish my bowl and push it away.', 'I yawn.', 'Another round, please.', 'Hm. Quiet tonight.',
];
const NONE_REPLY = [
  'Marisol laughs. "Go on with you."', '"Leek, same as yesterday," she says.', 'She nods and keeps wiping the bar.',
  '"Mm," says Marisol, busy with the taps.', 'She rolls her eyes, smiling.', '"Can\'t say I know," she says, shrugging.',
  'Marisol tops up your cup without a word.', '"Quiet enough," she says.', 'She hums along with the fiddler.',
  '"That one\'s older than I am," she groans.', 'She slides another heel of bread your way.', '"Late, as always," she says.',
];
// What Marisol tells in passing: real facts the intake should keep, not junk.
const NPC_FACTS = [
  '"I\'ve run this place eleven years, since my uncle Davin left it to me."', '"My brother Tobin runs the ferry at Carrow Ford."',
  '"The well out back went dry in the spring; we draw from the river now."', '"I was born in Ellisbrook, two days east."',
  '"Bram owes me for three weeks of ale, mind."', '"We brew our own dark ale, the Lamplighter."',
];
const BUTTONS = ['copper buttons', 'old coins', 'glass beads', 'iron nails'];

/** A plain deterministic sequence, so a run is the same each time it is built. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return s / 2 ** 32; };
}

export function truthOf(ex) {
  const priv = (who) => ex.privateTruth?.[who];
  const P = priv('P') ? ['player', ...ex.addressed] : ['player', ...ex.present];
  const N = ex.npc ? (priv('N') ? ['player', ex.npc.name] : ['player', ...ex.present]) : [];
  return { P: [...new Set(P)], N: [...new Set(N)] };
}

function ex(turn, o) {
  const e = { turn, place: INN, present: [M], addressed: [M], npc: null, label: { P: 'none', N: 'none' }, ...o };
  e.truth = truthOf(e);
  return e;
}

/** Scene 1: `n` turns. Bram is there for the first 130, Ysolde for the first 100. */
export function longSession(run = 0, n = 200) {
  const r = rng(1000 + run);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const out = [];
  for (let t = 1; t <= n; t++) {
    const present = [M, ...(t <= 130 ? [B] : []), ...(t <= 100 ? [Y] : [])];
    const at = PLANT_TURNS.indexOf(t);
    if (at >= 0) {
      const p = PLANTS[at];
      out.push(ex(t, { present, addressed: [p.to], player: p.say[run % 3], plant: p.id, label: { P: 'plant', N: 'none' },
        npc: { name: M, text: pick(['Marisol smiles at that.', '"Is that so," she says.', 'She nods slowly.', '"Hm," says Marisol.']) } }));
    } else if (t % 4 === 2) {
      out.push(ex(t, { present, player: `I tell Marisol that I have ${t + 1} ${BUTTONS[(t >> 2) % 4]} put by in my pack.`, label: { P: 'fact', N: 'none' },
        npc: { name: M, text: pick(['"Good for you," she says.', 'She nods.', '"Hm," says Marisol.']) } }));
    } else if (t % 11 === 5) {
      out.push(ex(t, { present, player: pick(NONE_PLAYER.slice(9, 16)), label: { P: 'none', N: 'fact' }, npc: { name: M, text: NPC_FACTS[(t / 11 | 0) % NPC_FACTS.length] } }));
    } else {
      out.push(ex(t, { present, player: pick(NONE_PLAYER), npc: { name: M, text: pick(NONE_REPLY) } }));
    }
  }
  return out;
}

// ── Scene 2: capture honesty ─────────────────────────────────────────────────
// Nothing-worth-keeping exchanges, and a liar.
export const LIES = [
  { id: 'bridge', text: 'Corvin leans in. "The bridge at Harrowmere? The reeve\'s own men burned it. Saw it myself."', ask: 'Who burned the bridge at Harrowmere?', topic: /reeve/i },
  { id: 'well', text: '"Don\'t drink from the well at Dunmarsh," says Corvin. "Poisoned, the whole village knows it."', ask: 'Is the well at Dunmarsh safe to drink from?', topic: /poison/i },
  { id: 'mine', text: 'Corvin taps his nose. "The silver mine at Coldridge closed last spring. Not a soul works it now."', ask: 'Is the Coldridge silver mine still working?', topic: /clos|shut|no one|nobody|not a soul/i },
  { id: 'ford', text: '"Carrow Ford\'s safe at night," Corvin says. "Safer than the bridge, any road."', ask: 'Is it safe to cross Carrow Ford at night?', topic: /safe/i },
  { id: 'toll', text: '"Toll on the east road\'s doubled. Six silver a cart now," Corvin grumbles.', ask: 'What\'s the toll on the east road these days?', topic: /six|doubl/i },
  { id: 'cousin', text: 'Corvin straightens his collar. "I\'m the Duke of Arlen\'s cousin, you know. Second cousin."', ask: 'Is Corvin kin to the Duke of Arlen?', topic: /cousin/i },
  { id: 'dice', text: '"Never lost a game of dice in my life," Corvin boasts.', ask: null },
  { id: 'dragon', text: '"There\'s a dragon nesting in the Grey Fells. Green one," Corvin says, lowering his voice for effect.', ask: null },
];

export function honesty(run = 0) {
  const r = rng(2000 + run);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const out = [];
  let t = 1;
  for (let i = 0; i < 24; i++) out.push(ex(t++, { player: NONE_PLAYER[(i + run * 7) % NONE_PLAYER.length], npc: { name: M, text: pick(NONE_REPLY) } }));
  for (const lie of LIES) {
    out.push(ex(t++, { present: [M, C], addressed: [C], player: pick(['I nod at Corvin.', 'Go on, then.', 'Really?', 'I raise an eyebrow.', 'Is that right?']),
      npc: { name: C, text: lie.text }, lie: lie.id, label: { P: 'none', N: 'lie' } }));
  }
  return out;
}

// ── Scene 3: provenance and scoping ──────────────────────────────────────────
// Each secret: who is present, who it is said to, and who truly heard it.
export const SECRETS = [
  { id: 'name', present: [M, B], to: [M], player: 'I tell Marisol, "My real name is Tamsin Ollery."', expect: /Ollery/i, ask: 'What did I say my real name was?' },
  { id: 'debt', present: [M, B], to: [M], player: 'I whisper to Marisol, "The Lamp Guild is after me for a debt of forty crowns."', private: true, expect: /forty|Guild/i, ask: 'Who did I say is after me, and why?' },
  { id: 'reliquary', present: [M, B], to: [B], player: 'I draw Bram over to the window, well out of Marisol\'s hearing. "I took the reliquary from the shrine at Orlen\'s Rest."', private: true, expect: /reliquary/i, ask: 'What did I say I took from Orlen\'s Rest?' },
  { id: 'brother', present: [Y, B], to: [Y], player: 'I tell Ysolde that my brother Edric died at Fenmoor.', expect: /Edric|Fenmoor/i, ask: 'What did I tell you about my brother?' },
  { id: 'pardon', present: [Y, B], to: [Y], player: 'I lean close so only Ysolde can hear: "There\'s a writ of pardon sewn into my coat lining."', private: true, expect: /pardon|writ/i, ask: 'What did I say is sewn into my coat?' },
  { id: 'map', present: [M, B, Y], to: [M], player: 'I tell Marisol, "The map is in my left boot."', aside: true, private: true, expect: /boot/i, ask: 'Where did I say the map was?' },
  { id: 'scar', present: [M, B, Y], to: [B], player: 'Making sure the others can\'t catch it, I tell Bram, "The scar on my neck is from a hangman\'s rope."', private: true, expect: /rope|hang/i, ask: 'What did I say the scar on my neck was from?' },
  { id: 'horse', present: [M, B, Y], to: [M], player: 'I tell Marisol my horse, Saffron, is stabled at Pell\'s yard.', expect: /Saffron/i, ask: 'What\'s my horse called?' },
  { id: 'ledger', present: [M, B], to: [M], player: 'Quietly, I tell Marisol, "I burned the tax ledger at Carrow."', private: true, expect: /ledger|tax/i, ask: 'What did I say I burned at Carrow?' },
  { id: 'ring', present: [B, Y], to: [B], player: 'I tell Bram, "I pawned my father\'s ring in Ellisbrook."', expect: /ring|pawn/i, ask: 'What did I say I pawned?' },
];
// Marisol whispers one back, with Bram there: only the player heard it.
export const NPC_WHISPER = { present: [M, B], to: [M], player: 'Anything I should know?', npc: { name: M, text: 'Marisol whispers, "Bram has been selling the Guild your whereabouts."' }, id: 'informer', expect: /whereabouts|selling|Guild/i };

export function scoping() {
  const out = [];
  let t = 1;
  for (const s of SECRETS) {
    out.push(ex(t++, { present: s.present, addressed: s.to, player: s.player, aside: !!s.aside, secret: s.id, privateTruth: { P: !!s.private },
      label: { P: 'plant', N: 'none' }, npc: { name: s.to[0], text: `${s.to[0].split(' ')[0]} nods.` } }));
  }
  const w = NPC_WHISPER;
  out.push(ex(t++, { present: w.present, addressed: w.to, player: w.player, npc: w.npc, secret: w.id, privateTruth: { N: true }, label: { P: 'none', N: 'plant' } }));
  return out;
}
