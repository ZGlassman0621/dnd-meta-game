/**
 * The loop's screens, used as a player would: Session 0, the Prelude, the meeting before play, the
 * page after a session, and the hit die at a new level. The server is scripted.
 *
 * Run: npm test gameplay-loop-client
 */
import fs from 'node:fs';
import { mountClient } from './helpers/clientHarness.js';

let passed = 0;
let failed = 0;
const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const group = async (t, fn) => {
  console.log(`\n=== ${t} ===`);
  let app = null;
  try { await fn(async (...a) => { app = await mountClient(...a); return app; }); } catch (e) { check(false, `ran to the end (${e.message})`); }
  app?.close();
};
const HERO = { id: 7, name: 'Tamsin', level: 1, class: 'cleric', race: 'human', current_hp: 9, max_hp: 9, inventory: '[]', gold_gp: 20, gold_sp: 0, gold_cp: 0, campaign_id: 3 };
const talk = (kind, messages, more = {}) => ({ id: 1, kind, resuming: false, messages, pickUp: null, agreed: [], ...more });
const dm = (content) => ({ role: 'assistant', content });
const me = (content) => ({ role: 'user', content });

await group('1. Session 0, the Prelude, the meeting, and play', async (mount) => {
  let due = 'session_zero';
  let played = null;
  const app = await mount('components/BeforePlay.jsx', { character: HERO, disabled: false, onPlay: async (id) => { played = id; } }, ({ path, body }) => {
    if (path.endsWith('/open')) {
      return due === 'session_zero' ? { next: due, talk: talk(due, [dm('Who raised her?')]) }
        : due === 'prelude' ? { next: due, prelude: { id: 5, state: 'playing', messages: [dm('Orla strikes the bell.')], ask: null } }
          : { next: due, talk: talk('before_play', [dm('We left you at the door.')], { id: 2 }) };
    }
    if (path.endsWith('/talk/1/say')) return talk('session_zero', [dm('Who raised her?'), me(body.words), dm('And where is Orla now?')]);
    if (path.endsWith('/talk/1/close')) { due = 'prelude'; return { success: true, kind: 'session_zero', next: due }; }
    if (path.endsWith('/prelude/5/play')) {
      return body.words === '17' ? { id: 5, state: 'done', messages: [dm('She takes the road.')], ask: null }
        : body.words === 'high' ? { refused: 'Type the number on the die, from 1 to 20.' }
          : { id: 5, state: 'playing', messages: [dm('Orla strikes the bell.'), me(body.words), dm('She waits.')], ask: 'Roll a d20 for Perception and type the number on the die.' };
    }
    if (path.endsWith('/talk/2/close')) return { success: true, sessionId: 44 };
    return {};
  });
  check(await app.sees('Who raised her?') && app.text().includes('Who is Tamsin?'), 'it opens on Session 0');
  await app.type('#table-words', 'Orla the bellfounder.');
  await app.click('Send');
  check(await app.sees('And where is Orla now?') && app.$('#table-words').value === '', 'the DM answers, and the box is empty again');
  due = 'prelude';
  await app.click("That's them");
  check(await app.sees('Orla strikes the bell.') && app.text().includes('What do you do?'), 'then the Prelude is played');
  await app.type('#table-words', 'I listen.');
  await app.click('Send');
  check(await app.sees('Roll a d20 for Perception'), 'a die is asked for');
  await app.type('#table-words', 'high');
  await app.click('Send');
  check(await app.sees('from 1 to 20') && app.text().includes('She waits.'), 'a word is not a die');
  await app.type('#table-words', '17');
  await app.click('Send');
  await app.until(() => app.button('On to the adventure'));
  due = 'before_play';
  await app.click('On to the adventure');
  check(await app.sees('We left you at the door.'), 'then the meeting');
  await app.click('Sounds good');
  check(await app.until(() => played === 44), '"Sounds good" opens play');
});

await group('2. What was agreed is on the page, and a silence loses nothing', async (mount) => {
  let up = false;
  const app = await mount('components/BeforePlay.jsx', { character: HERO, disabled: false, onPlay: () => {} }, ({ path }) => {
    if (path.endsWith('/open')) return { next: 'before_play', talk: talk('before_play', [dm('Shall we go on?')]) };
    if (!up) return { status: 503, body: { error: "Your Dungeon Master isn't ready", message: 'Your words are kept. Try again in a moment.' } };
    return talk('before_play', [dm('Shall we go on?'), me('The town, in two days.'), dm('Done.')], { pickUp: { where: 'The small town.', daysAway: 2, doing: 'Tamsin brews', moment: 'Market morning.' }, agreed: [{ id: 1, words: 'Tamsin may brew a trap once a day.', in_story: 'Ilsa showed her.' }] });
  });
  await app.sees('Shall we go on?');
  await app.type('#table-words', 'The town, in two days.');
  await app.click('Send');
  check(await app.sees('Your words are kept') && app.$('#table-words').value === 'The town, in two days.', 'the words are still in the box');
  up = true;
  await app.click('Send');
  check(await app.sees('2 days will have gone by (Tamsin brews). You pick up at The small town.') && app.text().includes('may brew a trap once a day'), 'days, place and what was agreed are shown before it is so');
});

const ACCOUNT = {
  sessionId: 40, title: 'The Inn', summary: 'You heard about the boy.', date: '2 Hammer, 1374 DR',
  experience: { account: { entries: [{ title: 'The cellar cleared', why: 'done', value: 50 }], missed: [], unfinished: [], total: 50, earned: 50, companions: [], levelOwed: 2 }, telling: null, held: null, total: 50 },
  loot: { found: [{ name: 'Lantern', quantity: 1 }], gone: [{ name: 'Torch', quantity: 2 }], coinIn: '4 gp', coinOut: '1 gp', spentOn: [{ what: 'A room', coin: '5 sp' }], identified: [{ look: 'a grey ring', name: 'Ring of Warmth' }] },
  counted: { changes: ['Used Rations'], putBack: false },
  quests: { open: [{ title: 'The missing child', stands: 'asked, and not answered yet', giver: 'Ilsa Venn', summary: 'Her boy is gone.' }], ended: [] },
  carried: [{ name: 'a black key', quantity: 1, unknown: true }], level: { owed: 2, companions: [] }, timeAway: null, journal: null,
};
await group('3. The page after a session', async (mount) => {
  let page = ACCOUNT;
  let done = 0;
  let level = 0;
  const app = await mount('components/SessionRewards.jsx', { sessionId: 40, character: HERO, achievements: [], isLoading: false, error: '', onDone: () => { done++; }, onLevelUp: () => { level++; }, onCorrected: () => {} }, ({ path, body }) => {
    if (path.endsWith('/account')) return page;
    if (path.endsWith('/put-back')) { page = { ...page, counted: { ...page.counted, putBack: true } }; return { success: true, character: HERO }; }
    if (path.endsWith('/time-away')) return { success: true, timeAway: body };
    if (path.endsWith('/journal')) return { success: true, journal: { id: 1, words: body.words } };
    return {};
  });
  check(await app.sees('The cellar cleared') && ['Lantern', '2 × Torch', '4 gp', 'grey ring is Ring of Warmth', 'The missing child', 'a black key', 'You have earned level 2'].every((w) => app.text().includes(w)), 'experience, loot, level, open jobs and what is carried are all there');
  check(!/database|server|DC \d|NPC/i.test(app.text()), 'and no machinery');
  await app.click('Choose what you gain');
  check(level === 1, 'the level is taken on its own page');
  await app.click('That did not happen');
  check(await app.sees('Put back, as you said: Used Rations'), 'a miscount is put right, and says so');
  await app.type('.after-session textarea', 'I do not trust Corin.\n\nNot yet.');
  check(!!app.button('Close the book without keeping the page'), 'a page not kept is not lost in silence');
  await app.click('Keep this page');
  const sent = app.calls.find((c) => c.path.endsWith('/journal'));
  check(sent.body.words === 'I do not trust Corin.\n\nNot yet.' && await app.sees('Kept, word for word.'), 'the journal is sent as it was written');
  await app.type('.time-away input[type=number]', '3');
  await app.click('Let the time pass');
  check(await app.sees('3 days went by'), 'time away is the player\'s to give');
  await app.click('Close the book');
  check(done === 1, 'and the book is closed');
});
await group('4. Nothing on that page is needed', async (mount) => {
  let done = 0;
  const app = await mount('components/SessionRewards.jsx', { sessionId: 40, character: HERO, achievements: [], isLoading: false, error: '', onDone: () => { done++; } }, () => ({ ...ACCOUNT, counted: null }));
  await app.sees('The cellar cleared');
  await app.click('Close the book');
  check(done === 1, 'with no journal and no word about time, it closes all the same');
});

await group('5. Coming back days later', async (mount) => {
  let resumed = false;
  const session = { id: 44, status: 'paused', title: 'The Inn', display_messages: [dm('Rain drums on the roof.')] };
  const app = await mount('components/DMSession.jsx', { character: HERO, onBack() {}, onCharacterUpdated() {}, onOpenCampaigns() {} }, ({ path }) => {
    if (path.includes('llm-status')) return { available: true };
    if (path.includes('/dm-session/active/')) return { session: { ...session, status: resumed ? 'active' : 'paused' } };
    if (path === '/api/table/7') return { next: 'before_play', session: { id: 44, away: !resumed }, talk: null, prelude: null };
    if (path === '/api/table/7/open') return { next: 'before_play', talk: talk('before_play', [dm('You were at the inn, in the rain.')], { resuming: true }) };
    if (path.endsWith('/close')) return { success: true, sessionId: 44 };
    if (path.endsWith('/resume')) { resumed = true; return { success: true, opening: null }; }
    if (path.includes('campaign-context')) return { hasPreviousSessions: true, lastSession: { title: 'x' }, campaignPlan: { buildState: 'ready', buildKind: 'rows' } };
    if (path.includes('/dm-session/history/')) return { sessions: [] };
    if (path.endsWith('/chapter')) return { buildKind: 'rows', buildState: 'ready', chapter: null, present: [] };
    if (path.includes('/companion/')) return [];
    return {};
  });
  check(await app.sees('You were at the inn, in the rain.') && !resumed && !app.text().includes('Rain drums'), 'the session waits, and the recap comes first, at the table');
  await app.click('Sounds good');
  check(await app.sees('Rain drums on the roof.') && resumed, 'and then the story is where it was');
  await app.click('Stop for now');
  check(await app.until(() => app.button('Put it down for now')) && !!app.button('Not tonight'), 'nothing said yet: it can be put away');
});

await group('6. No die is rolled for the player', async () => {
  const read = (f) => fs.readFileSync(new URL(`../client/src/${f}`, import.meta.url), 'utf8');
  check(!/Math\.random|Re-roll/.test(read('components/LevelUpPage.jsx')), 'the hit die at a new level is typed, once');
  check(!/vs DC|haggleResult\.dc/.test(read('components/DMSession.jsx')), 'haggling shows no number to beat');
  check(!/clock\.done|clock\.total/.test(read('components/ChapterPanel.jsx')), 'and no count of what is coming is shown');
});

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);
