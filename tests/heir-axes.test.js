/**
 * heir-axes (docs/pm/heir-axes/BRIEF.md, Zach 2026-12-29): the level an heir begins at, from the dead hero's level,
 * the heir's age and their experience; the caps; and the whole climb to that level with every choice.
 *
 * Run: npm test heir-axes
 */
import express from 'express';
import { check, dbRun, finish, group, hero, safeParse, svc } from './helpers/reviewFight.js';
import { mountClient } from './helpers/clientHarness.js';
import { HEIR_AGES, HEIR_EXPERIENCE, heirLevel } from '../client/src/data/heirRules.js';

const { default: characterRouter } = await import('../server/routes/character.js');
const { default: dmRouter } = await import('../server/routes/dmSession.js');
const R = await svc('retrainService'); const E = await svc('estateService');
const J = JSON.stringify;
const app = express(); app.use(express.json()); app.use('/api/character', characterRouter); app.use('/api/dm-session', dmRouter);
const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
const call = async (method, path, body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: J(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };

const at = async ({ cls = 'Fighter', level = 1, subclass = null, ...more } = {}) => {
  const f = await hero({ cls, level, experience: 0, subclass, class_levels: J([{ class: cls, level, subclass }]), feats: '[]', skills: '[]', known_spells: '[]', known_cantrips: '[]', prepared_spells: '[]', ...more });
  await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
  return f;
};
/** A dead hero of this level, and a level 1 hero never played to take up after them. */
const pair = async (level, heirOpts = {}, name = 'Ilse') => {
  const dead = await at({ level, subclass: level >= 3 ? 'Champion' : null }); await dead.set('is_dead', 1);
  const heir = await at(heirOpts); await dbRun('DELETE FROM dm_sessions WHERE character_id = ?', [heir.characterId]); await heir.set('name', name);
  return { dead, heir };
};
const inherit = (dead, heir, more) => call('POST', `character/${heir.characterId}/estate/inherit`, { from: dead.characterId, connection: 'kin', words: 'Her younger sister, who kept the farm.', ...more });

const table = (rows, max) => { for (const [party, age, experience, want] of rows) { const got = heirLevel(party, age, experience, max); check(got === want, `party ${party}, ${age}, ${experience}: ${want} (${got})`); } };

await group('1. Age and experience move the level', async () => {
  table([
    [12, 'child', 'hardened', 3], [12, 'teen', 'seasoned', 10], [12, 'young', 'seasoned', 11], [12, 'prime', 'seasoned', 12], [12, 'middle', 'seasoned', 11], [12, 'old', 'seasoned', 9],
    [8, 'prime', 'green', 3], [8, 'prime', 'some', 6], [8, 'prime', 'hardened', 10], [8, 'old', 'some', 3],
  ]);
});

await group('2. The caps, and never under 1', async () => {
  table([
    [20, 'child', 'legendary', 3], [1, 'child', 'green', 1], [3, 'teen', 'green', 1],
    [15, 'prime', 'green', 5], [20, 'prime', 'some', 10],
    [8, 'prime', 'legendary', 10], [9, 'prime', 'legendary', 11], [10, 'prime', 'legendary', 14], [9, 'old', 'legendary', 10], [1, 'prime', 'legendary', 3],
    [18, 'prime', 'hardened', 19], [19, 'prime', 'legendary', 19], [20, 'prime', 'seasoned', 19],
  ]);
  check(heirLevel(8, 'ancient', 'seasoned') === null && heirLevel(8, 'prime', 'godlike') === null, 'only the ages and amounts listed');
  let top = 0;
  for (let party = 1; party <= 20; party++) for (const a of HEIR_AGES) for (const e of HEIR_EXPERIENCE) { const l = heirLevel(party, a.key, e.key); if (!(l >= 1 && l <= 19)) top++; }
  check(top === 0, 'no hero the game can hold gives an heir under 1 or over 19');
});

await group('3. Past level 25, which the game cannot reach yet', async () => {
  table([
    [25, 'prime', 'green', 5], [29, 'prime', 'green', 5], [30, 'prime', 'green', 6], [50, 'prime', 'green', 10],
    [27, 'prime', 'some', 10], [28, 'prime', 'some', 11], [30, 'prime', 'some', 12], [50, 'prime', 'some', 20],
    [25, 'prime', 'seasoned', 25], [32, 'prime', 'seasoned', 31], [50, 'prime', 'seasoned', 46],
    [25, 'prime', 'hardened', 27], [38, 'prime', 'hardened', 39], [50, 'prime', 'hardened', 50],
    [50, 'prime', 'legendary', 54], [60, 'prime', 'seasoned', 56],
  ], 100);
});

await group('4. Taking up after somebody', async () => {
  { const { dead, heir } = await pair(12);
    const bad = await inherit(dead, heir, { age: 'ancient', experience: 'seasoned' });
    check(bad.status === 400 && (await heir.pc()).heir_of === null, `a made-up age is refused, and nothing passes (${bad.body.error})`);
    const offer = (await E.estateOf(heir.characterId));
    check(offer.fresh === true && offer.dead.find((d) => d.id === dead.characterId).level === 12, 'the page is told the level the dead hero reached');
    const r = await inherit(dead, heir, { age: 'old', experience: 'some' });
    const pc = await heir.pc();
    check(r.status === 200 && Number(pc.heir_level) === 7 && Number(pc.experience) === 23000 && /level 7/.test(r.body.says), `old and lightly tried after 12: 7 (${pc.heir_level})`); }
  { const { dead, heir } = await pair(8);
    await inherit(dead, heir, { age: 'child', experience: 'green' });
    check((await heir.pc()).heir_level === null && await R.levelsOwed(heir.characterId) === null, 'a green child has no levels to take'); }
  { const { dead, heir } = await pair(5);
    await dbRun("INSERT INTO dm_sessions (character_id, title, messages, status) VALUES (?, 'Earlier', '[]', 'completed')", [heir.characterId]);
    check((await E.estateOf(heir.characterId)).fresh === false, 'a hero already played is asked neither');
    await inherit(dead, heir, { age: 'prime', experience: 'legendary' });
    check((await heir.pc()).heir_level === null, 'and keeps their own level'); }
});

/** Every level up to the heir's, each through the same route any hero uses. */
const climb = async (heir, cls, choices) => {
  for (let to = 2; ; to++) {
    if (!await R.levelsOwed(heir.characterId)) return to - 1;
    const r = await call('POST', `character/level-up/${heir.characterId}`, { selectedClass: cls, rollValue: 4, ...(choices[to] || {}) });
    if (r.status !== 200) { check(false, `level ${to} of ${cls}: ${r.body.error}`); return to - 1; }
  }
};
const col = async (f, k) => safeParse((await f.pc())[k], []);

await group('5. A legendary heir above the hero before them, every choice', async () => {
  const { dead, heir } = await pair(10);
  await inherit(dead, heir, { age: 'prime', experience: 'legendary' });
  check(Number((await heir.pc()).heir_level) === 14, 'fourteen after a hero of ten');
  const reached = await climb(heir, 'Fighter', {
    3: { subclass: 'Champion', subclassStory: 'She drilled the village watch.' },
    4: { asiChoice: { type: 'asi', increases: { str: 2 } } },
    6: { asiChoice: { type: 'feat', feat: 'durable', featAbilityChoice: 'con' } },
    8: { asiChoice: { type: 'asi', increases: { dex: 2 } } },
    12: { asiChoice: { type: 'asi', increases: { con: 2 } } },
    14: { asiChoice: { type: 'asi', increases: { wis: 2 } } },
  });
  const pc = await heir.pc();
  const scores = safeParse(pc.ability_scores, {});
  check(reached === 14 && Number(pc.level) === 14 && pc.subclass === 'Champion', `level ${pc.level} ${pc.subclass}`);
  check(scores.str === 18 && scores.dex === 16 && scores.con === 17 && scores.wis === 14 && (await col(heir, 'feats')).length === 1, `every ability increase and the feat (${pc.ability_scores})`);
  const more = await call('POST', `character/level-up/${heir.characterId}`, { selectedClass: 'Fighter', rollValue: 4 });
  check(more.status === 400, 'and no further');
});

await group('6. A spellcaster heir keeps what each level teaches', async () => {
  const { dead, heir } = await pair(6, { cls: 'Sorcerer', scores: { cha: 16 }, known_cantrips: J(['Fire Bolt', 'Light', 'Mage Hand', 'Prestidigitation']), prepared_spells: J(['Shield', 'Sleep']) });
  await inherit(dead, heir, { age: 'young', experience: 'seasoned' });
  const reached = await climb(heir, 'Sorcerer', {
    2: { newSpells: ['Magic Missile', 'Charm Person'] },
    3: { subclass: 'Draconic Sorcery', subclassStory: 'Her grandmother had scales at the wrists.', newSpells: ['Misty Step', 'Web'] },
    4: { asiChoice: { type: 'asi', increases: { cha: 2 } }, newCantrips: ['Ray of Frost'] },
    5: { newSpells: ['Fireball', 'Counterspell'] },
  });
  const known = [...await col(heir, 'prepared_spells'), ...await col(heir, 'known_spells')];
  check(reached === 5 && await R.levelsOwed(heir.characterId) === null, 'five after a hero of six');
  check(['Magic Missile', 'Charm Person', 'Misty Step', 'Web', 'Fireball', 'Counterspell'].every((s) => known.includes(s)) && (await col(heir, 'known_cantrips')).includes('Ray of Frost'), `their spells and cantrips (${known.join(', ')})`);
  const undo = await call('PUT', `character/${heir.characterId}`, { prepared_spells: ['Shield', 'Sleep'] });
  check(undo.status === 400 && (await col(heir, 'prepared_spells')).includes('Fireball'), `a save that knows only level 1 cannot take the climb back (${undo.body.error})`);
  const start = await call('POST', 'dm-session/start', { characterId: heir.characterId });
  check(start.body.levelsOwed === undefined, 'and nothing of the climb stands between them and play');
});

await group('7. The page asks both, and shows the level before the choice', async () => {
  const { dead, heir } = await pair(12);
  const page = await mountClient('components/EstatePanel.jsx', { character: await heir.pc(), onChanged: () => {} }, ({ method, path, body }) => call(method, path.replace(/^\/api\//, ''), body));
  const dbName = `Take up after ${(await dead.pc()).name}`;
  await page.until(() => page.button(dbName));
  // Other dead heroes from the groups above are offered too; this one is the newest, so it is first.
  page.button(dbName).click();
  await page.until(() => page.$('select[name="age"]'));
  const yes = () => page.button('Yes, take it up');
  page.type('select:not([name])', 'kin');
  await page.until(() => page.$('textarea'));
  page.type('textarea', 'Her younger sister, who kept the farm.');
  await new Promise((r) => setTimeout(r, 60));
  check(yes().disabled, 'not before both are answered');
  page.type('select[name="age"]', 'old');
  page.type('select[name="experience"]', 'some');
  check(await page.sees('would begin at level 7') && !yes().disabled, 'old and lightly tried: level 7, said before the choice');
  yes().click();
  check(await page.sees('begins at level 7') && Number((await heir.pc()).heir_level) === 7, 'and that is the level given');
  page.close();
});

server.close();
finish();
