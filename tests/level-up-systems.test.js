/**
 * level-up-systems-review (docs/pm/level-up-systems-review/BRIEF.md, Zach 2026-12-29).
 *
 * Every branch of the rulings: the player's own hit die; prerequisites met and unmet, a basis there or not; the
 * ability or a feat; a companion's way hidden until it is seen; heirs taking their levels; the grace and what comes
 * after it; and a retcon that leaves no ghost on any surface.
 *
 * Run: npm test level-up-systems
 */
import express from 'express';
import { check, companion, dbAll, dbGet, dbRun, finish, group, hero, safeParse, svc } from './helpers/reviewFight.js';
import { installLlmStub, restoreLlm } from './helpers/llmHarness.js';
import { inn, mark, said } from './helpers/companyWorld.js';
import { mountClient } from './helpers/clientHarness.js';

const { default: characterRouter } = await import('../server/routes/character.js');
const { default: dmRouter } = await import('../server/routes/dmSession.js');
const M = await import('../server/config/multiclassRules.js');
const { HIT_DICE } = await import('../server/config/levelProgression.js');
const B = await svc('classBasisService'); const R = await svc('retrainService'); const X = await svc('retconService');
const V = await svc('companionLevelService'); const View = await svc('companionViewService'); const H = await svc('heroStoryService');
const T = await svc('tableTalkService'); const E = await svc('estateService');
const J = JSON.stringify;
const app = express(); app.use(express.json()); app.use('/api/character', characterRouter); app.use('/api/dm-session', dmRouter); app.use('/api/companion', (await import('../server/routes/companion.js')).default);
const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
const call = async (method, path, body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: J(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const level = (id, body) => call('POST', `character/level-up/${id}`, body);
/** Between sessions, unless told otherwise. */
const rest = (f, status = 'completed') => dbRun('UPDATE dm_sessions SET status = ?, rewards_claimed = 1 WHERE character_id = ?', [status, f.characterId]);
const at = async (o = {}) => { const { cls = 'Fighter', level: l = 1, subclass = null, levels, ...more } = o; const f = await hero({ cls, level: l, experience: 355000, subclass, class_levels: J(levels || [{ class: cls, level: l, subclass }]), feats: '[]', skills: '[]', known_spells: '[]', known_cantrips: '[]', prepared_spells: '[]', ...more }); await rest(f); return f; };
const never = (f) => dbRun('DELETE FROM dm_sessions WHERE character_id = ?', [f.characterId]);
const col = async (f, k) => safeParse((await f.pc())[k], null);

await group('1. The player rolls their own hit die', async () => {
  const f = await at();
  const before = await f.pc();
  for (const [what, body] of [['no number', {}], ['the old average', { hpRoll: 'average' }], ['nought', { rollValue: 0 }], ['more than the die has', { rollValue: 11 }], ['half a number', { rollValue: 3.5 }], ['words', { rollValue: '7' }]]) {
    const r = await level(f.characterId, { selectedClass: 'Fighter', ...body });
    check(r.status === 400 && /your own d10/.test(r.body.error) && Number((await f.pc()).level) === 1, `${what}: refused, no level taken`);
  }
  const random = Math.random; let rolled = 0; Math.random = () => { rolled++; return random(); };
  const r = await level(f.characterId, { selectedClass: 'Fighter', rollValue: 7 }); Math.random = random;
  check(r.status === 200 && Number((await f.pc()).max_hp) === Number(before.max_hp) + 9 && r.body.levelUpSummary.rolled === 7, 'a 7 on the die and +2 Constitution are 9 hit points');
  check(rolled === 0, 'and the engine rolled nothing');
  const weak = await at({ scores: { con: 6 } }); const had = Number((await weak.pc()).max_hp);
  await level(weak.characterId, { selectedClass: 'Fighter', rollValue: 1 });
  check(Number((await weak.pc()).max_hp) === had + 1, 'a 1 with a poor Constitution is still one');
  const info = await call('GET', `character/level-up-info/${f.characterId}`);
  check(info.body.classOptions.every((o) => !('average' in o.hpGain)), 'the page is offered no fixed amount');
  await rest(f, 'active');
  check((await level(f.characterId, { selectedClass: 'Fighter', rollValue: 5 })).status === 409 && (await call('GET', `character/can-level-up/${f.characterId}`)).body.canLevelUp === false, 'nobody grows in the middle of a session');
  await rest(f, 'paused');
  check((await level(f.characterId, { selectedClass: 'Fighter', rollValue: 5 })).status === 409, 'nor while one is put down');
});

await group('2. A new class: the abilities for it, in both', async () => {
  const all = { str: 13, dex: 13, con: 13, int: 13, wis: 13, cha: 13 }; const none = Object.fromEntries(Object.keys(all).map((k) => [k, 12]));
  const missing = Object.keys(HIT_DICE).filter((c) => !M.MULTICLASS_PREREQUISITES[c] && c !== 'keeper');
  check(!missing.length, `every class has a rule (${missing.join(', ') || 'none without'})`);
  for (const c of Object.keys(M.MULTICLASS_PREREQUISITES)) {
    if (M.prerequisiteGaps({ scores: all, held: [], newClass: c }).length || !M.prerequisiteGaps({ scores: none, held: [], newClass: c }).length) check(false, `${c} is judged at 13`);
  }
  // The 2024 book's own table.
  const book = { barbarian: ['str'], bard: ['cha'], cleric: ['wis'], druid: ['wis'], fighter: ['str|dex'], monk: ['dex', 'wis'], paladin: ['str', 'cha'], ranger: ['dex', 'wis'], rogue: ['dex'], sorcerer: ['cha'], warlock: ['cha'], wizard: ['int'] };
  for (const [c, groups] of Object.entries(book)) {
    const scores = { ...none, ...Object.fromEntries(groups.map((g) => [g.split('|')[0], 13])) };
    const each = groups.every((g) => M.prerequisiteGaps({ scores: { ...scores, ...Object.fromEntries(g.split('|').map((a) => [a, 12])) }, held: [], newClass: c }).length === 1);
    check(!M.prerequisiteGaps({ scores, held: [], newClass: c }).length && each && (c !== 'fighter' || !M.prerequisiteGaps({ scores: { ...none, dex: 13 }, held: [], newClass: c }).length), `${c}: ${groups.join(' and ')} 13`);
  }
  // Zach's table for the third-party classes (2026-12-29): every set of scores that is enough, and what the page says.
  const ruled = {
    blood_hunter: ['str+int dex+int', 'Strength or Dexterity 13 and Intelligence 13'], pugilist: ['str', 'Strength 13'],
    magus: ['str+int dex+int', 'Strength or Dexterity 13 and Intelligence 13'], warlord: ['str+int str+cha dex+int dex+cha', 'Strength or Dexterity 13 and Intelligence or Charisma 13'],
    warden: ['str+wis str+con', 'Strength 13 and Wisdom or Constitution 13'], scholar: ['int', 'Intelligence 13'],
    duelist: ['dex', 'Dexterity 13'], spellshot: ['dex+int', 'Dexterity 13 and Intelligence 13'],
  };
  const abilities = Object.keys(all);
  for (const [c, [enough, words]] of Object.entries(ruled)) {
    const ways = enough.split(' ').map((w) => w.split('+'));
    let right = M.prerequisiteWords(c) === words;
    for (let bits = 0; bits < 64; bits++) { // every mix of 13s and 12s
      const high = abilities.filter((_, i) => bits & (1 << i));
      const open = !M.prerequisiteGaps({ scores: { ...none, ...Object.fromEntries(high.map((a) => [a, 13])) }, held: [], newClass: c }).length;
      if (open !== ways.some((w) => w.every((a) => high.includes(a)))) right = false;
    }
    check(right, `${c}: ${words}`);
  }
  const f = await at({ scores: { str: 16, dex: 12 } });
  const no = await level(f.characterId, { selectedClass: 'Rogue', rollValue: 5 });
  check(no.status === 422 && /Dexterity 13/.test(no.body.error) && /Tamsin|TEST/.test(no.body.error) && Number((await f.pc()).level) === 1, `the new class's own (${no.body.error})`);
  const g = await at({ scores: { str: 12, dex: 12, int: 16 } });
  const both = await level(g.characterId, { selectedClass: 'Wizard', rollValue: 3 });
  check(both.status === 422 && /Strength or Dexterity 13/.test(both.body.error), 'and the one they have');
  check((await call('POST', `character/${g.characterId}/class-basis`, { class: 'Wizard', words: 'My grandmother taught me letters.' })).status === 422, 'no story gets round it');
  const opt = (await call('GET', `character/level-up-info/${g.characterId}`)).body.classOptions.find((o) => o.class === 'Wizard');
  check(opt.gaps.length === 1 && /Strength or Dexterity/.test(opt.whyNot), 'and the page says so before anything is asked');
  check((await call('POST', `character/${f.characterId}/class-basis`, { class: 'Magus', words: 'I once met a magus on the road.' })).status === 400, 'a class nobody may play is not talked about either');
});

await group('3. And something in their story that leads there', async () => {
  const f = await at({ scores: { dex: 15, int: 14 } });
  const bare = await level(f.characterId, { selectedClass: 'Rogue', rollValue: 5 });
  check(bare.status === 422 && bare.body.needsBasis && Number((await f.pc()).level) === 1, 'able, and nothing said yet: it waits');
  await dbRun("UPDATE dm_sessions SET summary = 'Tamsin spent three nights with Old Pell the lockpick, who showed her how to open the granary door.' WHERE character_id = ?", [f.characterId]);
  const stub = installLlmStub();
  try {
    stub.reply('[BASIS: Holds="yes" Kind="teacher" Because="A dragon taught Tamsin the shadow arts in Waterdeep."]');
    const made = await call('POST', `character/${f.characterId}/class-basis`, { class: 'Rogue', words: 'I have always been sneaky I suppose.' });
    check(made.body.holds === false, 'a reason that is not on record does not count, even from the DM');
    check(made.body.waits && !/no\b.*never|cannot/i.test(made.body.says), `it waits, and nobody says never ("${made.body.says}")`);
    const lines = await B.basisLines(f.characterId);
    check(lines.length === 1 && lines[0].includes('CLASS_BASIS') && /not a quest/.test(lines[0]), 'the DM is asked to let a chance come up, and not to make a quest of it');
    const opt = (await call('GET', `character/level-up-info/${f.characterId}`)).body.classOptions.find((o) => o.class === 'Rogue');
    check(opt.basis.state === 'waiting' && !J(opt).includes((await B.basisOf(f.characterId, 'rogue')).opening), 'what the DM is to lay is not on the page');
    check((await level(f.characterId, { selectedClass: 'Rogue', rollValue: 5 })).status === 422, 'still not before it happened');
    stub.reply('[BASIS: Holds="yes" Kind="teacher" Because="Old Pell the lockpick showed Tamsin how to open the granary door."]');
    const holds = await call('POST', `character/${f.characterId}/class-basis`, { class: 'Rogue', words: 'Old Pell showed me locks.' });
    check(holds.body.holds && holds.body.kind === 'teacher', 'one small true thing is enough');
    const up = await level(f.characterId, { selectedClass: 'Rogue', rollValue: 5 });
    const row = await B.basisOf(f.characterId, 'rogue');
    check(up.status === 200 && row.state === 'taken' && /Old Pell/.test(row.words), 'the class is taken, and why is on record');
    check(/How they came to the ways of a rogue: Old Pell/.test(await H.storyBlock(f.characterId, f.campaignId)), 'and the DM reads it with the rest of their life');
    // The DM out of reach: the record speaks, both ways.
    const g = await at({ scores: { int: 14 } });
    await dbRun("UPDATE dm_sessions SET summary = 'Tamsin copied star charts for the wizard Ilmar every evening.' WHERE character_id = ?", [g.characterId]);
    for (let i = 0; i < 6; i++) stub.reply({ status: 500, error: 'down' });
    check((await B.askBasis({ characterId: g.characterId, className: 'wizard', words: 'copied star charts for Ilmar every evening' })).holds, 'with no DM to ask, words the record bears out are enough');
  } finally { restoreLlm(); }
  const h = await at({ scores: { int: 14 } }); await never(h);
  check((await B.askBasis({ characterId: h.characterId, className: 'wizard', words: 'My aunt kept a library of spells.' })).holds, 'before anything is played, their past is the player\'s to tell');
  // In play.
  const w = await inn(); await w.set('ability_scores', J({ str: 14, dex: 14, con: 12, int: 14, wis: 10, cha: 10 }));
  await B.writeBasis({ characterId: w.characterId, className: 'wizard', state: 'waiting', opening: 'a hedge wizard at the inn' });
  await said(w, 'I sit with Maret and copy the runes she draws.');
  check((await mark(w, 'CLASS_BASIS', { Class: 'Wizard', Kind: 'practice', What: 'The king of the moon crowned them archmage' }, { narrative: 'Maret draws a rune.' })).success === false, 'what never happened opens nothing');
  check((await mark(w, 'CLASS_BASIS', { Class: 'Bard', Kind: 'practice', What: 'Maret draws a rune and they copy it' }, { narrative: 'Maret draws a rune, and you copy it.' })).success === false, 'nor a class nobody asked for');
  check((await mark(w, 'CLASS_BASIS', { Class: 'Wizard', Kind: 'practice', What: 'Maret draws a rune and they copy it' }, { narrative: 'Maret draws a rune, and you copy it.' })).success && (await B.basisOf(w.characterId, 'wizard')).state === 'ready', 'once it was lived, the way is open');
});

await group('4. The hero\'s own way, and what led to it', async () => {
  const f = await at({ level: 2 });
  check((await level(f.characterId, { selectedClass: 'Fighter', rollValue: 4 })).status === 422, 'level 3 asks for a subclass');
  const r = await level(f.characterId, { selectedClass: 'Fighter', rollValue: 4, subclass: 'Champion', subclassStory: 'She won the ring at Harrow three years running.' });
  check(r.status === 200 && (await f.pc()).subclass === 'Champion', 'any of them, freely');
  check(/What made them this: Champion: She won the ring/.test(await H.storyBlock(f.characterId, f.campaignId)), 'and the player\'s own words go to the DM');
  const w = await at({ level: 2, levels: [{ class: 'Warlord', level: 1, subclass: 'Tactician' }, { class: 'Fighter', level: 1, subclass: null }], subclass: 'Tactician', cls: 'Warlord' });
  await level(w.characterId, { selectedClass: 'Fighter', rollValue: 4 });
  check((await w.pc()).class === 'Fighter' && (await w.pc()).subclass === null, 'one class never wears the other\'s subclass');
  const older = await at({ level: 2, levels: [{ class: 'Warlord', level: 1, subclass: 'Tactician' }, { class: 'Fighter', level: 1, subclass: null }], subclass: 'Tactician', cls: 'Fighter' });
  await level(older.characterId, { selectedClass: 'Fighter', rollValue: 4 });
  check((await older.pc()).subclass === null, 'nor on a sheet that already had it wrong');
  const p = await at({ cls: 'Paladin', scores: { cha: 14 } });
  const opt = (await call('GET', `character/level-up-info/${p.characterId}`)).body.classOptions[0];
  check(opt.choices.fightingStyles.length > 5, 'a paladin of level 2 is offered a Fighting Style');
  await level(p.characterId, { selectedClass: 'Paladin', rollValue: 4, fightingStyle: 'defense' });
  check((await col(p, 'feats')).some((x) => x.key === 'defense' && x.category === 'fighting_style') && (await p.pc()).fighting_style === 'Defense', 'and has it where the engine reads it');
  check((await level(p.characterId, { selectedClass: 'Paladin', rollValue: 4, fightingStyle: 'archery', subclass: 'Oath of Devotion' })).status === 400, 'one level brings one');
});

await group('5. The ability or a feat, never both; and only what a level teaches', async () => {
  const f = await at({ level: 3, subclass: 'Champion' });
  const send = (asiChoice) => level(f.characterId, { selectedClass: 'Fighter', rollValue: 5, asiChoice });
  for (const [what, c] of [['both at once', { type: 'feat', feat: 'alert', increases: { str: 2 } }], ['both the other way', { type: 'asi', feat: 'resilient', increases: { str: 2 } }], ['one point', { type: 'asi', increases: { str: 1 } }], ['three', { type: 'asi', increases: { str: 2, dex: 1 } }], ['a half point', { type: 'asi', increases: { str: 0.5, dex: 1.5 } }], ['no such ability', { type: 'asi', increases: { luck: 2 } }], ['a feat with no name', { type: 'feat' }]]) {
    const r = await send(c); check(r.status === 400 && Number((await f.pc()).level) === 3, `${what}: refused (${r.body.error})`);
  }
  const hp = Number((await f.pc()).max_hp);
  const r = await send({ type: 'feat', feat: 'durable', featName: 'Durable', featAbilityChoice: 'con' });
  const s = await col(f, 'ability_scores');
  check(r.status === 200 && s.con === 15 && s.str === 16 && s.dex === 14, 'a half-feat raises the one it names by one, and nothing else');
  check(Number((await f.pc()).max_hp) === hp + 7, '15 is no higher a modifier than 14');
  const k = await at({ level: 3, subclass: 'Champion', scores: { con: 15 } }); const had = Number((await k.pc()).max_hp);
  await level(k.characterId, { selectedClass: 'Fighter', rollValue: 5, asiChoice: { type: 'feat', feat: 'durable', featAbilityChoice: 'con' } });
  check(Number((await k.pc()).max_hp) === had + 7 + 4, 'and 16 is one more for every level they have');
  check((await level(k.characterId, { selectedClass: 'Fighter', rollValue: 5, asiChoice: { type: 'asi', increases: { str: 2 } } })).status === 400, 'a level that brings neither takes neither');
  // Left open, and settled later.
  const w = await at({ level: 3, subclass: 'Champion' });
  await level(w.characterId, { selectedClass: 'Fighter', rollValue: 5 });
  const waiting = (x) => call('POST', `character/${w.characterId}/waiting-choice`, x);
  check((await waiting({ level: 8, asiChoice: { type: 'asi', increases: { str: 2 } } })).status === 400, 'only a choice that is owed');
  const two = await Promise.all([waiting({ level: 4, asiChoice: { type: 'asi', increases: { str: 2 } } }), waiting({ level: 4, asiChoice: { type: 'asi', increases: { dex: 2 } } })]);
  const now = await col(w, 'ability_scores');
  check(two.filter((x) => x.status === 200).length === 1 && now.str + now.dex === 32, 'settled once, however often it is sent');
  // Spells.
  const m = await at({ cls: 'Sorcerer', scores: { cha: 16 }, prepared_spells: J(['Shield', 'Sleep']), known_cantrips: J(['Fire Bolt']) });
  const learn = (x) => level(m.characterId, { selectedClass: 'Sorcerer', rollValue: 4, ...x });
  for (const [what, x] of [['cantrips it does not teach', { newCantrips: ['Light'] }], ['a spell far above them', { newSpells: ['Wish'] }], ['another class\'s', { newSpells: ['Cure Wounds'] }], ['too many', { newSpells: ['Magic Missile', 'Charm Person', 'Thunderwave', 'Burning Hands', 'Fog Cloud', 'Jump', 'Grease', 'Color Spray', 'Expeditious Retreat', 'Mage Armor', 'Disguise Self', 'Detect Magic'] }], ['one let go they never had', { swapSpell: { old: 'Web', new: 'Magic Missile' } }]]) {
    const r2 = await learn(x); check(r2.status === 400 && Number((await m.pc()).level) === 1, `${what}: refused (${r2.body.error})`);
  }
  const offer = (await call('GET', `character/level-up-info/${m.characterId}`)).body.classOptions[0].choices;
  check(offer.newSpellsKnown === 2 && J(offer.swapFrom) === J(['Shield', 'Sleep']), 'a sorcerer of level 2 learns two, and may exchange one');
  const got = await learn({ swapSpell: { old: 'Sleep', new: 'Magic Missile' }, newSpells: ['Charm Person', 'Thunderwave', 'Magic Missile'] });
  check(got.status === 200 && J(await col(m, 'prepared_spells')) === J(['Shield', 'Magic Missile', 'Charm Person', 'Thunderwave']) && !(await col(m, 'known_spells')).length, `a real exchange and both new ones, kept where they are read (${got.body.error || J(await col(m, 'prepared_spells'))})`);
  // What is learned by level is not a day's choice (2024 PHB).
  const put = (f2, l) => call('PUT', `character/${f2.characterId}`, { prepared_spells: J(l) });
  check((await put(m, ['Shield', 'Magic Missile', 'Charm Person', 'Jump'])).status === 400, 'a sorcerer does not trade one away on the sheet');
  const c = await at({ cls: 'Cleric', level: 1, scores: { wis: 16 }, prepared_spells: J(['Bless', 'Cure Wounds']) });
  check((await put(c, ['Bless', 'Guiding Bolt'])).status === 200, 'a cleric prepares as before');
  const ek = await at({ level: 2 });
  const view = (await call('GET', `character/level-up-info/${ek.characterId}`)).body.classOptions[0].subclassOptions.find((x) => x.name === 'Eldritch Knight');
  check(view.newSpells === 3 && view.newCantrips === 2, 'an Eldritch Knight begins with three spells and two cantrips');
  const knight = await level(ek.characterId, { selectedClass: 'Fighter', rollValue: 5, subclass: 'Eldritch Knight', newCantrips: ['Fire Bolt', 'Light'], newSpells: ['Shield', 'Magic Missile', 'Burning Hands'] });
  check(knight.status === 200 && (await col(ek, 'prepared_spells')).length === 3, `and has them (${knight.body.error || ''})`);
});

await group('6. A companion\'s way: theirs, unseen until it is seen, and it acts', async () => {
  const f = await inn(); const w = await companion(f, 'Wren', { level: 2 });
  await dbRun("UPDATE npcs SET occupation = 'Soldier', personality_trait_1 = 'studies every fight like a book' WHERE id = ?", [w.npc]);
  await w.set('progression_type', 'class_based'); await w.set('companion_class_levels', J([{ class: 'Fighter', level: 2, subclass: null }])); await w.set('companion_experience', 1000);
  await V.settleCompanionLevels(f.characterId);
  const row = await w.row(); const way = row.companion_subclass;
  check(!!way && !!row.subclass_seed && !row.subclass_shown, `they have one (${way}), grown out of "${row.subclass_seed}"`);
  const told = async () => `${J(View.seenByPlayer(row))}${J(await V.choicesTold(f.characterId))}${await V.levelDirective(f.characterId, f.sessionId)}`;
  await dbRun('UPDATE companion_level_choices SET told = 1 WHERE companion_id = ?', [w.id]);
  check(!(await told()).includes(way), 'no page, no telling, and no word of a level names it');
  const lines = (await V.levelLines(f.characterId)).join('\n');
  for (const p of [`companion/character/${f.characterId}`, `companion/${w.id}`, `companion/${w.id}/progression`]) { const x = await call('GET', p); check(x.status === 200 && !J(x.body).includes(way), `${p.replace(/\d+/g, ':id')} does not say it (${x.status})`); }
  check(lines.includes(way) && /Never say its name/.test(lines), 'the DM knows, and is told to let it be seen');
  check((await mark(f, 'COMPANION_PATH', { Who: 'Wren', Shown: 'She called down the moon and rode it' }, { narrative: 'Wren steps aside and reads the bandit\'s feet.' })).success === false, 'nothing is shown that was not on the page');
  check((await mark(f, 'COMPANION_PATH', { Who: 'Wren', Shown: 'Wren reads the bandit\'s feet and steps aside' }, { narrative: 'Wren reads the bandit\'s feet, and steps aside.' })).success && !!(await w.row()).subclass_shown, 'once it has been, it has');
  check(J(View.seenByPlayer(await w.row())).includes(way), 'and then their page says it');
  // The voice often shows it and says nothing to the engine (live, 2026-12-29): asked and answered twice, or on the page by name, it has been told.
  const hide = (sub = 'Battle Master') => dbRun('UPDATE companions SET companion_subclass = ?, subclass_shown = 0 WHERE id = ?', [sub, w.id]);
  const seen = async (reply, action = '') => { await V.noteLevelTold(f.characterId, f.sessionId, reply, action); return !!(await w.row()).subclass_shown; };
  await hide();
  check(!await seen('"Shield and spear, mostly," says Wren.', '"Wren, what kind of fighter are you, really?" I ask her.'), 'asked once, a first piece of it');
  check(!await seen('Wren pours the ale.', 'I ask Wren for another ale.'), 'talk of something else is not it');
  check(!await seen('Ilsa shrugs. "My mother."', '"Where did you learn to do that?" I ask Ilsa.'), 'nor is somebody else asked the same');
  check(await seen('Wren eases out of her stance. "Drill yard, at first."', 'I lower my stave. "Where did you learn to do that?"'), 'asked again and answered, it has been told');
  await hide(); check(await seen('Wren calls it Combat Superiority, and laughs.'), 'named by what it does, it has been seen');
  await hide('Champion'); check(!await seen('Wren nods at the champion of the fair.'), 'a champion at the fair is not hers');
  // One way's answers do not stay under another, and a part in the chapter is not a living.
  await dbRun("UPDATE npcs SET occupation = 'rival' WHERE id = ?", [w.npc]);
  await dbRun("UPDATE companions SET companion_subclass = 'Battle Master', companion_class_levels = ?, subclass_choices_json = ?, subclass_seed = NULL WHERE id = ?", [J([{ class: 'Fighter', level: 3, subclass: 'Battle Master' }]), J({ cavalier_bonus_proficiency: 'History' }), w.id]);
  await V.settleWay(w.id, { fresh: true });
  check(!/cavalier/.test((await w.row()).subclass_choices_json || ''), 'what another way asked of her is gone with it');
  check(!/rival/.test((await w.row()).subclass_seed) && /studies every fight/.test((await w.row()).subclass_seed), `it grows out of her, not her part in the chapter ("${(await w.row()).subclass_seed}")`);
  await dbRun("UPDATE npcs SET occupation = 'Soldier' WHERE id = ?", [w.npc]); await dbRun('UPDATE companions SET companion_subclass = ?, companion_class_levels = ?, subclass_choices_json = ?, subclass_seed = ?, subclass_shown = 1 WHERE id = ?', [way, row.companion_class_levels, row.subclass_choices_json, row.subclass_seed, w.id]);
  // It acts: what it asks is answered where the engine reads it.
  const o = await companion(f, 'Osk', { level: 3 });
  await o.set('progression_type', 'class_based'); await o.set('companion_subclass', 'Battle Master'); await o.set('companion_class_levels', J([{ class: 'Fighter', level: 3, subclass: 'Battle Master' }]));
  await V.settleWay(o.id, { fresh: true });
  const picks = safeParse((await o.row()).subclass_choices_json, {});
  check(Object.values(picks).flat().filter(Boolean).length >= 3, `a Battle Master has manoeuvres (${Object.values(picks).flat().join(', ')})`);
});

await group('7. The next hero takes their levels', async () => {
  const make = async (name, l) => { const dead = await at({ level: l, subclass: 'Champion' }); await dead.set('is_dead', 1); const h = await at({ experience: 0 }); await never(h); await h.set('name', name); return { dead, h }; };
  const inherit = (d, h, x) => call('POST', `character/${h.characterId}/estate/inherit`, { from: d.characterId, age: 'young', experience: 'seasoned', ...x });
  { const { dead, h } = await make('Ilse', 4);
    check((await inherit(dead, h, { connection: 'kin', words: '' })).status === 400, 'family has to say who');
    const r = await inherit(dead, h, { connection: 'kin', words: 'Her younger sister, who kept the farm.' });
    const pc = await h.pc();
    check(r.status === 200 && Number(pc.heir_level) === 3 && Number(pc.level) === 1 && /level 3/.test(r.body.says), 'the heir of a level 4 hero begins at 3');
    const start = await call('POST', 'dm-session/start', { characterId: h.characterId });
    check(start.status === 409 && start.body.levelsOwed?.to === 3, 'and does not play before the levels are taken');
    await level(h.characterId, { selectedClass: 'Fighter', rollValue: 6 });
    check((await R.levelsOwed(h.characterId)).at === 2, 'one at a time');
    const last = await level(h.characterId, { selectedClass: 'Fighter', rollValue: 6, subclass: 'Battle Master', subclassStory: 'She drilled the village watch.', subclass_choices: undefined });
    check(last.status === 200 && await R.levelsOwed(h.characterId) === null, `with every choice of each (${last.body.error || 'subclass and all'})`);
    check((await level(h.characterId, { selectedClass: 'Fighter', rollValue: 6 })).status === 400, 'and no further than that');
    check(/They come after .*kept the farm/.test(await H.storyBlock(h.characterId, h.campaignId)), 'the DM knows who they were to the last one'); }
  { const { dead, h } = await make('Wren', 5); const c = await companion(dead, 'Wren');
    check((await inherit(dead, h, { connection: 'companion', personId: 999999 })).status === 400, 'somebody who never travelled with them did not');
    await inherit(dead, h, { connection: 'companion', personId: c.npc });
    const pc = await h.pc();
    check(Number(pc.heir_npc_id) === c.npc && Number(pc.heir_level) === 4 && (await c.row()).status === 'departed', 'a companion taken over leaves the company: nobody is two people'); }
  { const { dead, h } = await make('Other Name', 5); const c = await companion(dead, 'Wren');
    check((await inherit(dead, h, { connection: 'companion', personId: c.npc })).status === 400 && (await c.row()).status === 'active', 'and is made under their own name'); }
  { const { dead, h } = await make('Harl', 3);
    const npc = Number((await dbRun("INSERT INTO npcs (name, race) VALUES ('Harl Dace', 'Human')")).lastInsertRowid);
    await dbRun('INSERT INTO npc_relationships (character_id, npc_id, disposition) VALUES (?, ?, 0)', [dead.characterId, npc]);
    check(!J((await E.estateOf(h.characterId)).dead).includes('Harl Dace'), 'somebody they never met is not on the page');
    await dbRun("UPDATE npc_relationships SET first_met_date = '1492-01-01' WHERE npc_id = ?", [npc]);
    check((await inherit(dead, h, { connection: 'known', personId: npc })).status === 200, 'somebody they had met can take up after them'); }
  { const { dead, h } = await make('Sparrow', 1);
    await inherit(dead, h, { connection: 'unmet', words: 'A letter carrier who was one day too late.' });
    check((await h.pc()).heir_level === null && await R.levelsOwed(h.characterId) === null, 'after a level 1 hero, level 1'); }
});

await group('8. Session 0 asks what they hope to become', async () => {
  const f = await at(); await never(f);
  const stub = installLlmStub({ strict: false, fallback: 'Tell me more about her.' });
  try {
    await T.openTalk(f.characterId, f.campaignId);
    const system = J(stub.calls.at(-1) || {});
    check(/love to see this person become/.test(system), 'the DM asks, once, and lightly');
    const talk = await T.openTalkOf(f.characterId);
    await dbRun('UPDATE table_talks SET messages_json = ? WHERE id = ?', [J([{ role: 'assistant', content: 'What would you love to see her become?' }, { role: 'user', content: 'A real bladesinger one day. It began with the elf Saeril who danced with a sword at the fair.' }]), talk.id]);
    stub.reply('[LIFE: Kind="thread" Toward="a real bladesinger" Words="It began with the elf Saeril, who danced with a sword at the fair."]');
    await T.closeTalk(talk.id);
    const [t] = await dbAll("SELECT * FROM hero_story WHERE character_id = ? AND kind = 'thread'", [f.characterId]);
    check(t?.toward === 'a real bladesinger', `the hope is on record (${t?.toward})`);
    check(await H.hookLine(f.characterId, f.campaignId) === '', 'nothing of it in the first session');
    await dbRun("INSERT INTO dm_sessions (character_id, title, setting, tone, model, status, messages) VALUES (?, 't', 's', 't', 'm', 'completed', '[]')", [f.characterId]);
    check(/Saeril.*leads toward a real bladesinger.*Never say so/s.test(await H.hookLine(f.characterId, f.campaignId)), 'from the second on, one sign of it may cross their path');
  } finally { restoreLlm(); }
});

// ── A retcon ───────────────────────────────────────────────────────────────
await group('9. Every table with words in it is on one list or the other', async () => {
  const names = (await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((t) => t.name);
  const open = [];
  for (const t of names) {
    const cols = await dbAll(`PRAGMA table_info(${t})`);
    const scoped = cols.some((c) => /^(character_id|campaign_id|session_id|companion_id|recruited_by_character_id|from_character_id)$/.test(c.name));
    const words = cols.some((c) => /TEXT/i.test(c.type) && !/^(created_at|updated_at|state|status|kind|type|source)$/.test(c.name));
    if (scoped && words && !X.SURFACES[t] && !X.LEFT_ALONE[t]) open.push(t);
    for (const c of X.SURFACES[t]?.[1] || []) if (!cols.some((x) => x.name === c)) check(false, `${t} has no ${c}`);
  }
  check(!open.length, `nothing unaccounted for (${open.join(', ') || 'none'})`);
  const both = Object.keys(X.SURFACES).filter((t) => X.LEFT_ALONE[t]); const gone = [...Object.keys(X.SURFACES), ...Object.keys(X.LEFT_ALONE)].filter((t) => !names.includes(t));
  check(!both.length && !gone.length, `and nothing twice or long gone (${[...both, ...gone].join(', ') || 'none'})`);
});

await group('10. Whose it is', async () => {
  const r = (text, o = {}) => X.rewriter({ pairs: [['Sleep', 'Magic Missile'], ['Champion', 'Battle Master'], ['Light', 'Mending'], ['Eldritch Blast', 'Fire Bolt']], self: ['Tamsin Vale', 'Tam'], isPlayer: true, others: ['Wren'], ...o }).text(text, o.voice);
  for (const [was, is] of [
    ['You cast Sleep on the guards.', 'You cast Magic Missile on the guards.'],
    ['Tamsin casts Sleep, and the guards fall.', 'Tamsin casts Magic Missile, and the guards fall.'],
    ['Wren casts Sleep on the guards.', null], ["Wren's Sleep spell took them.", null],
    ['You need sleep.', null], ['A light burns in the window.', null], ['The Champion of Harrow bows to you.', null],
    ['Tamsin is a Champion now.', 'Tamsin is a Battle Master now.'],
    ['You hurl an Eldritch Blast.', 'You hurl a Fire Bolt.'], ['You went to sleep.', null],
    ['Wren watched. You cast Sleep.', 'Wren watched. You cast Magic Missile.'],
    // Said by a player and written by the game, live (2026-12-29).
    ['I step in front of Bram and cast Sleep on it.', 'I step in front of Bram and cast Magic Missile on it.'], ['I wait, and Wren steps up and casts Sleep.', null], ['You watch the witch step up and cast Sleep.', null],
    ['The player cast Sleep on a stray dog.', 'The player cast Magic Missile on a stray dog.'], ['The witch raised a hand and cast Sleep.', null], ['You kneel by the dog, breathe out and cast Sleep.', 'You kneel by the dog, breathe out and cast Magic Missile.'],
    ['⚙ Sleep does not come: Tamsin Vale carries no component pouch.', '⚙ Magic Missile does not come: Tamsin Vale carries no component pouch.'], ['⚙ Sleep does not come: Wren carries no component pouch.', null],
    ['“You cast *Sleep* on it,” says Bram.', '“You cast *Magic Missile* on it,” says Bram.'],
  ]) { const got = r(was); check(got === (is ?? was), `"${was}" → "${got}"`); }
});

/** Put a name on every surface there is, as the hero's own doing. */
async function haunt(f, words) {
  const s = f.sessionId; const c = f.characterId; const camp = f.campaignId;
  await dbRun('UPDATE dm_sessions SET messages = ?, summary = ?, recap = ?, rolling_summary = ?, transcript = ?, play_log = ? WHERE id = ?', [J([{ role: 'system', content: `Sheet\n${words}` }, { role: 'user', content: 'I look about.' }, { role: 'assistant', content: words }]), words, words, words, J([{ role: 'assistant', content: words }]), J([{ who: 'dm', text: words }]), s]);
  await dbRun("INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, source_session_id) VALUES (?, ?, 'event', 'Tamsin', ?, ?)", [camp, c, words, s]);
  await dbRun('INSERT INTO journal_entries (character_id, campaign_id, session_id, words) VALUES (?, ?, ?, ?)', [c, camp, s, words]);
  await dbRun("INSERT INTO story_chronicles (campaign_id, character_id, session_id, session_number, summary) VALUES (?, ?, ?, 1, ?)", [camp, c, s, words]).catch(() => dbRun('INSERT INTO story_chronicles (campaign_id, character_id, session_id, summary) VALUES (?, ?, ?, ?)', [camp, c, s, words]));
  await dbRun("INSERT INTO hero_story (character_id, campaign_id, kind, words, source, state) VALUES (?, ?, 'event', ?, 'session_zero', 'told')", [c, camp, words]);
  await dbRun("INSERT INTO table_talks (character_id, campaign_id, kind, messages_json, recap, state) VALUES (?, ?, 'before_play', ?, ?, 'open')", [c, camp, J([{ role: 'assistant', content: words }]), words]);
  await dbRun("INSERT INTO session_accomplishments (character_id, campaign_id, session_id, source_key, kind, title, why, difficulty, points) VALUES (?, ?, ?, 'x', 'quest', ?, ?, 'easy', 10)", [c, camp, s, words, words]).catch(() => null);
  await dbRun('INSERT INTO character_biography (character_id, entry_type, body) VALUES (?, ?, ?)', [c, 'note', words]).catch(() => null);
  for (const k of ['character_memories', 'campaign_notes']) await dbRun(`UPDATE characters SET ${k} = ? WHERE id = ?`, [words, c]);
  if (f.comps[0]) await dbRun('UPDATE companions SET what_they_know = ? WHERE id = ?', [J([words]), f.comps[0].id]).catch(() => null);
}
/** Every text of this hero's in the whole database that still has the name: the search the eraser is judged by. */
async function ghosts(f, name) {
  const found = [];
  for (const { name: t } of await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")) {
    if (['ai_call_log', 'retrains', 'themes', 'theme_abilities', 'ancestry_feats'].includes(t)) continue;
    const cols = (await dbAll(`PRAGMA table_info(${t})`)).map((c) => c.name);
    const where = t === 'characters' ? 'id = ?' : cols.includes('character_id') ? 'character_id = ?' : cols.includes('recruited_by_character_id') ? 'recruited_by_character_id = ?' : cols.includes('session_id') ? 'session_id IN (SELECT id FROM dm_sessions WHERE character_id = ?)' : cols.includes('campaign_id') ? 'campaign_id = (SELECT campaign_id FROM characters WHERE id = ?)' : null;
    if (!where) continue;
    for (const row of await dbAll(`SELECT * FROM ${t} WHERE ${where}`, [f.characterId])) for (const [k, v] of Object.entries(row)) if (typeof v === 'string' && v.includes(name)) found.push(`${t}.${k}`);
  }
  return [...new Set(found)];
}

await group('11. The grace: one thing for another, and no ghost of it', async () => {
  const f = await at({ cls: 'Sorcerer', level: 3, scores: { cha: 16 }, prepared_spells: J(['Shield', 'Sleep']), known_cantrips: J(['Fire Bolt']) });
  await companion(f, 'Wren', { cls: 'Wizard', spells_known: J(['Sleep']) });
  await haunt(f, 'You cast Sleep on the guards. Wren casts Sleep on the dog.');
  await dbRun("UPDATE characters SET concentrating_on = 'Sleep' WHERE id = ?", [f.characterId]);
  check((await ghosts(f, 'You cast Sleep')).length >= 12, `it is everywhere to begin with (${(await ghosts(f, 'You cast Sleep')).length} surfaces)`);
  const go = (x) => call('POST', `character/${f.characterId}/retrain`, x);
  await rest(f, 'active'); check((await go({ kind: 'spell', old: 'Sleep', to: 'Magic Missile' })).status === 409, 'not in the middle of a session');
  await rest(f, 'paused'); check((await go({ kind: 'spell', old: 'Sleep', to: 'Magic Missile' })).status === 409, 'nor with one put down');
  await rest(f);
  for (const [what, x] of [['above them', { kind: 'spell', old: 'Sleep', to: 'Wish' }], ['not theirs', { kind: 'spell', old: 'Web', to: 'Magic Missile' }], ['a cantrip for a spell', { kind: 'spell', old: 'Sleep', to: 'Light' }], ['known already', { kind: 'spell', old: 'Sleep', to: 'Shield' }], ['no such thing', { kind: 'race', old: 'Human', to: 'Elf' }]]) check((await go(x)).status === 400, `${what}: refused`);
  const r = await go({ kind: 'spell', old: 'Sleep', to: 'Magic Missile' });
  check(r.status === 200 && J(await col(f, 'prepared_spells')) === J(['Shield', 'Magic Missile']) && !/Sleep/.test(r.body.says), 'changed, and nothing says what it had been');
  const left = await ghosts(f, 'You cast Sleep');
  check(!left.length, `no ghost anywhere (${left.join(', ') || 'none'})`);
  check((await f.pc()).concentrating_on === null, 'and nobody goes on holding a spell they never had');
  const kept = await ghosts(f, 'Wren casts Sleep on the dog');
  check(kept.length >= 12 && J(await dbGet('SELECT spells_known FROM companions WHERE id = ?', [f.comps[0].id])).includes('Sleep'), 'and Wren\'s own is Wren\'s still');
  const trail = await dbGet("SELECT * FROM retrains WHERE character_id = ? AND kind = 'spell'", [f.characterId]);
  check(trail.old_name === 'Sleep' && trail.fence === 'grace' && Object.keys(safeParse(trail.surfaces_json, {}).changed).length >= 12, 'the builder has a trail of it');
  check((await go({ kind: 'cantrip', old: 'Fire Bolt', to: 'Light' })).status === 200 && (await go({ kind: 'spell', old: 'Shield', to: 'Charm Person' })).status === 200, 'as often as they like until level 5');
  for (const put of [{ prepared_spells: J(['Magic Missile']) }, { known_cantrips: '[]' }, { known_cantrips: J(['Light', 'Mending', 'Prestidigitation', 'Mage Hand', 'Ray of Frost', 'Message']) }]) { const p = await call('PUT', `character/${f.characterId}`, put); check(p.status === 400, `no save goes round it (${Object.keys(put)[0]}: ${p.status})`); }
  const again = await call('POST', `character/${f.characterId}/commit`, { known_cantrips: J(['Mending']) });
  check(again.status === 400 && /learned/.test(again.body.error), `nor the creator, for somebody already played with (${again.status} ${again.body.error})`);
  const fresh = await at({ cls: 'Sorcerer', level: 1, scores: { cha: 16 }, prepared_spells: J(['Shield', 'Sleep']) }); await never(fresh);
  check((await call('PUT', `character/${fresh.characterId}`, { prepared_spells: J(['Shield', 'Jump']) })).status === 200, 'somebody nobody has played yet is still being made');
  // The subclass.
  const g = await at({ level: 3, subclass: 'Champion' }); await haunt(g, 'You fight as a Champion of the old school. Your Improved Critical lands.');
  await g.set('subclass_origin_explanation', 'Champion: She won the ring.');
  const s = await call('POST', `character/${g.characterId}/retrain`, { kind: 'subclass', to: 'Psi Warrior', story: 'Her mind broke the ring.' });
  check(s.status === 200 && (await g.pc()).subclass === 'Psi Warrior' && (await col(g, 'class_levels'))[0].subclass === 'Psi Warrior', `another way (${s.body.error || 'taken'})`);
  const old = [...await ghosts(g, 'Champion'), ...await ghosts(g, 'Improved Critical')];
  check(!old.length, `with its features, and no ghost (${old.join(', ') || 'none'})`);
  // The feat.
  const h = await at({ level: 4, subclass: 'Champion', scores: { con: 15 }, feats: '[]' });
  await h.set('level', 3); await h.set('class_levels', J([{ class: 'Fighter', level: 3, subclass: 'Champion' }]));
  await level(h.characterId, { selectedClass: 'Fighter', rollValue: 5, asiChoice: { type: 'feat', feat: 'durable', featAbilityChoice: 'con' } });
  const max = Number((await h.pc()).max_hp); await haunt(h, 'You are Durable, and it shows.');
  const x = await call('POST', `character/${h.characterId}/retrain`, { kind: 'feat', level: 4, choice: { type: 'asi', increases: { str: 2 } } });
  const sc = await col(h, 'ability_scores');
  check(x.status === 200 && sc.con === 15 && sc.str === 18 && !(await col(h, 'feats')).length && Number((await h.pc()).max_hp) === max - 4, `a feat for two points: its own point and hit points go with it (${x.body.error || ''})`);
  const y = await call('POST', `character/${h.characterId}/retrain`, { kind: 'feat', level: 4, choice: { type: 'feat', feat: 'durable', featAbilityChoice: 'con' } });
  const sc2 = await col(h, 'ability_scores');
  check(y.status === 200 && sc2.str === 16 && sc2.con === 16 && Number((await h.pc()).max_hp) === max, `and back, exactly (${y.body.error || ''})`);
});

await group('12. Levels taken back and taken again', async () => {
  const f = await at({ cls: 'Fighter', level: 1, scores: { dex: 14, con: 14 } });
  const start = await f.pc();
  await level(f.characterId, { selectedClass: 'Fighter', rollValue: 9 });
  await level(f.characterId, { selectedClass: 'Fighter', rollValue: 2, subclass: 'Champion', subclassStory: 'She won the ring.' });
  const full = await f.pc(); await haunt(f, 'You fight as a Champion now.');
  check((await call('POST', `character/${f.characterId}/retrain/levels`, { to: 0 })).status === 400, 'nobody goes below level 1');
  const b = await call('POST', `character/${f.characterId}/retrain/levels`, { to: 1 });
  const pc = await f.pc();
  check(b.status === 200 && Number(pc.level) === 1 && Number(pc.max_hp) === Number(start.max_hp) && pc.subclass === null && pc.subclass_origin_explanation === start.subclass_origin_explanation, 'back to where they stood at level 1');
  check((await call('POST', 'dm-session/start', { characterId: f.characterId })).status === 409, 'and no play until the levels are taken again');
  const info = (await call('GET', `character/level-up-info/${f.characterId}`)).body.classOptions[0];
  check(info.hpGain.rolled === 9 && (await level(f.characterId, { selectedClass: 'Fighter', rollValue: 10 })).status === 400, 'a die already rolled stands: a 9 is not rolled again for a 10');
  await level(f.characterId, { selectedClass: 'Fighter', rollValue: 9 });
  const last = await level(f.characterId, { selectedClass: 'Fighter', rollValue: 2, subclass: 'Psi Warrior', subclassStory: 'Her mind broke it.' });
  check(last.status === 200 && Number((await f.pc()).max_hp) === Number(full.max_hp) && await R.levelsOwed(f.characterId) === null, `the same dice, another way (${last.body.error || ''})`);
  const left = await ghosts(f, 'Champion'); check(!left.length, `and what they were before is nowhere (${left.join(', ') || 'none'})`);
});

await group('13. From level 5 on, small things only', async () => {
  const f = await at({ cls: 'Sorcerer', level: 6, scores: { cha: 16 }, subclass: 'Draconic Sorcery', prepared_spells: J(['Shield', 'Sleep', 'Web']), known_cantrips: J(['Fire Bolt']) });
  const go = (x) => call('POST', `character/${f.characterId}/retrain`, x);
  check((await call('POST', `character/${f.characterId}/retrain/levels`, { to: 3 })).status === 400, 'no levels are taken back');
  const w = await go({ kind: 'subclass', to: 'Wild Magic Sorcery', story: 'x' });
  check(w.status === 400 && /long rest in a town|town/.test(w.body.error), `another way has to have come about (${w.body.error})`);
  await haunt(f, 'You cast Sleep on the guards.');
  check((await go({ kind: 'spell', old: 'Sleep', to: 'Magic Missile' })).status === 200 && !(await ghosts(f, 'cast Sleep')).length, 'one spell can change, as cleanly as ever');
  const two = await go({ kind: 'spell', old: 'Web', to: 'Misty Step' });
  check(two.status === 400 && /next level/.test(two.body.error), 'and not a second at the same level');
  const learned = await level(f.characterId, { selectedClass: 'Sorcerer', rollValue: 3, newSpells: ['Fly'] });
  check(learned.status === 200 && (await go({ kind: 'spell', old: 'Fly', to: 'Fireball' })).status === 200, `a new pick, misread, is put right before anybody played with it (${learned.body.error || ''})`);
  check((await go({ kind: 'spell', old: 'Web', to: 'Misty Step' })).status === 200, 'and a new level brings its own one');
  await dbRun("INSERT INTO dm_sessions (character_id, title, setting, tone, model, status, messages, rewards_claimed) VALUES (?, 't', 's', 't', 'm', 'completed', '[]', 1)", [f.characterId]);
  check((await go({ kind: 'spell', old: 'Fireball', to: 'Haste' })).status === 400, 'played with, it stands like the rest');
  // A long rest in a town.
  await dbRun("INSERT INTO locations (campaign_id, name, location_type) VALUES (?, 'Harrow', 'town')", [f.campaignId]);
  await dbRun('UPDATE dm_sessions SET game_start_day = 40, game_start_year = 1492 WHERE character_id = ?', [f.characterId]);
  const { daysBetween } = await import('../server/config/harptos.js'); const day = daysBetween(1, 1, 40, 1492) * 24;
  await f.set('current_location', 'Harrow'); await f.set('last_long_rest_hour', day - 48);
  check((await go({ kind: 'subclass', to: 'Wild Magic Sorcery', story: 'The storm took her.' })).status === 400, 'an old night does not count');
  await f.set('last_long_rest_hour', day + 20);
  const t = await go({ kind: 'subclass', to: 'Wild Magic Sorcery', story: 'The storm took her.' });
  check(t.status === 200 && (await f.pc()).subclass === 'Wild Magic Sorcery', `rested in a town, they may turn (${t.body.error || ''})`);
  // Or a moment.
  const g = await at({ level: 7, subclass: 'Champion' }); const turn = (moment) => call('POST', `character/${g.characterId}/retrain`, { kind: 'subclass', to: 'Psi Warrior', story: 'It woke in her.', moment });
  await dbRun("UPDATE dm_sessions SET summary = 'In the cellar the crystal cracked open and Tamsin heard its voice in her mind.' WHERE character_id = ?", [g.characterId]);
  const stub = installLlmStub();
  try {
    stub.reply('[TURN: Happened="yes" What="A god of thunder raised Tamsin from the dead in Calimport."]');
    check((await turn('A god raised me.')).status === 400, 'what never happened turns nobody');
    stub.reply('[TURN: Happened="yes" What="The crystal cracked open in the cellar and Tamsin heard its voice in her mind."]');
    const ok = await turn('The crystal spoke in my mind.'); check(ok.status === 200, `what did, may (${ok.body.error || ''})`);
  } finally { restoreLlm(); }
});

await group('14. A companion changes as a person does', async () => {
  const f = await at({ level: 5 }); const w = await companion(f, 'Wren', { level: 4, cls: 'Fighter' });
  await w.set('progression_type', 'class_based'); await w.set('companion_subclass', 'Champion'); await w.set('companion_class_levels', J([{ class: 'Fighter', level: 4, subclass: 'Champion' }]));
  await dbRun("UPDATE dm_sessions SET summary = 'Wren fights as a Champion. The Champion of Harrow bows.' WHERE character_id = ?", [f.characterId]);
  const talk = (words) => call('POST', `character/${f.characterId}/retrain/companion`, { companionId: w.id, words });
  const stub = installLlmStub();
  try {
    stub.reply('[RETHINK: Kind="nothing" Why="She likes the ring too well."]');
    check((await talk('You could learn to use your head, Wren.')).body.changed === false && (await w.row()).companion_subclass === 'Champion', 'they may say no');
    stub.reply('[RETHINK: Kind="way" Old="Champion" New="Lord of Dragons" Why="Why not."]');
    check((await talk('Be a lord of dragons, Wren.')).body.changed === false, 'and never what is not there');
    stub.reply('[RETHINK: Kind="way" Old="Champion" New="Battle Master" Why="She always did count the steps."]');
    const r = await talk('You count every step. Why not fight that way?');
    const row = await w.row();
    check(r.body.changed && row.companion_subclass === 'Battle Master' && Object.values(safeParse(row.subclass_choices_json, {})).flat().length >= 3, 'or yes, and it acts');
    check(!r.body.says.includes('Battle Master') && !r.body.says.includes('Champion'), `a way the player has not seen is not told them now ("${r.body.says}")`);
    const { summary } = await dbGet('SELECT summary FROM dm_sessions WHERE character_id = ?', [f.characterId]);
    check(/Wren fights as a Battle Master/.test(summary) && /Champion of Harrow/.test(summary), 'and nobody remembers another');
    check(!J(stub.calls.map((c) => c.body ?? c)).includes('MULTICLASS'), 'nothing of the rules is put in their mouth');
  } finally { restoreLlm(); }
});

await group('15. Taking levels back never brings an old choice with it', async () => {
  const f = await at({ level: 2 });
  await level(f.characterId, { selectedClass: 'Fighter', rollValue: 5, subclass: 'Champion', subclassStory: 'She won the ring.' });
  await level(f.characterId, { selectedClass: 'Fighter', rollValue: 5, asiChoice: { type: 'asi', increases: { str: 2 } } });
  await call('POST', `character/${f.characterId}/retrain`, { kind: 'subclass', to: 'Psi Warrior', story: 'Her mind broke the ring.' });
  const b = await call('POST', `character/${f.characterId}/retrain/levels`, { to: 3 });
  check(b.status === 200 && (await f.pc()).subclass === 'Psi Warrior' && (await col(f, 'class_levels'))[0].subclass === 'Psi Warrior' && !/Champion/.test((await f.pc()).subclass_origin_explanation), `changed, then a level back: what it is now stays (${(await f.pc()).subclass})`);
  const m = await at({ cls: 'Sorcerer', level: 1, scores: { cha: 16 }, prepared_spells: J(['Shield', 'Sleep']), known_cantrips: J(['Fire Bolt']) });
  await level(m.characterId, { selectedClass: 'Sorcerer', rollValue: 4, newSpells: ['Charm Person', 'Thunderwave'] });
  await call('POST', `character/${m.characterId}/retrain`, { kind: 'spell', old: 'Sleep', to: 'Magic Missile' });
  await call('POST', `character/${m.characterId}/retrain/levels`, { to: 1 });
  check(J(await col(m, 'prepared_spells')) === J(['Shield', 'Magic Missile']), `nor an old spell (${(await m.pc()).prepared_spells})`);
  const again = await level(m.characterId, { selectedClass: 'Sorcerer', rollValue: 4, newSpells: ['Fog Cloud', 'Thunderwave'] });
  check(again.status === 200 && !(await ghosts(m, 'Charm Person')).length, 'and what was picked on it is gone too');
});

await group('15b. The next session, played: nothing the model, a companion or a page is given has the old name', async () => {
  const f = await at({ cls: 'Fighter', level: 3, subclass: 'Champion', feats: '[]', prepared_spells: '[]' });
  const m = await at({ cls: 'Sorcerer', level: 3, scores: { cha: 16 }, prepared_spells: J(['Shield', 'Sleep']), known_cantrips: J(['Fire Bolt']) });
  const probe = async (h, bad, ask, line) => {
    await companion(h, 'Wren'); await haunt(h, line);
    await dbRun("UPDATE dm_sessions SET start_time = datetime('now', '-1 hour'), end_time = datetime('now'), session_number = 1 WHERE character_id = ?", [h.characterId]).catch(() => null);
    const r = await call('POST', `character/${h.characterId}/retrain`, ask);
    check(r.status === 200, `changed (${r.body.error || ask.to})`);
    const { tableFacts } = await svc('tableTalkService'); const { afterSession } = await svc('afterSessionService'); const { companyLines } = await svc('companyLinesService');
    check(!bad.test(await tableFacts(await h.pc(), h.campaignId)), 'the meeting before play');
    check(!bad.test(J(await afterSession(h.sessionId))), 'the account after the last one');
    check(!bad.test(J(await companyLines(h.characterId, { sessionId: h.sessionId }))), 'what the company knows');
    for (const path of ['', '/journal', '/campaign-notes', '/estate']) { const x = await call('GET', `character/${h.characterId}${path}`); check(x.status === 200 && !bad.test(J(x.body)), `the page's own: ${path || 'sheet'} (${x.status})`); }
    const stub = installLlmStub({ strict: false, fallback: 'The road is quiet. Wren looks up.' });
    try {
      const go = await call('POST', 'dm-session/start', { characterId: h.characterId });
      const id = go.body.sessionId || (await dbGet("SELECT MAX(id) AS id FROM dm_sessions WHERE character_id = ? AND status = 'active'", [h.characterId])).id;
      check(go.status === 200 && !!id, `a new session begins (${go.status} ${J(go.body).slice(0, 160)})`);
      const turn = await call('POST', `dm-session/${id}/message`, { action: 'Wren, do you remember how we got past the guards?' });
      check(turn.status === 200, `and a turn is played (${turn.status} ${J(turn.body).slice(0, 160)})`);
      const sent = J(stub.calls.map((c) => c.messages)); const at0 = sent.search(bad);
      check(stub.calls.length >= 2 && at0 < 0, `not in ${stub.calls.length} calls, ${sent.length} characters ${at0 < 0 ? '' : sent.slice(Math.max(0, at0 - 160), at0 + 60)}`);
      check(!bad.test((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [id])).messages), 'nor in what the session keeps');
    } finally { restoreLlm(); }
  };
  await probe(f, /\bChampion\b|Improved Critical|Remarkable Athlete/, { kind: 'subclass', to: 'Psi Warrior', story: 'Her mind broke the ring.' }, 'You fight as a Champion, and your Improved Critical lands on the guards.');
  await probe(m, /cast(?:s|ing)? Sleep|\bSleep\b(?! (?:on it|well))/, { kind: 'spell', old: 'Sleep', to: 'Magic Missile' }, 'You cast Sleep on the guards, and pass.');
});

// ── The pages ──────────────────────────────────────────────────────────────
const net = async ({ method, path, body }) => { if (path === '/api/spells' || path.startsWith('/api/spells?')) return { status: 200, body: await spellList(path) }; return call(method, path.replace(/^\/api\//, ''), body); };
const { default: spellRouter } = await import('../server/routes/spells.js').catch(() => ({}));
const spellServer = spellRouter && await new Promise((r) => { const a = express(); a.use('/api/spells', spellRouter); const s = a.listen(0, () => r(s)); });
const spellList = async (path) => (spellServer ? (await fetch(`http://127.0.0.1:${spellServer.address().port}${path}`)).json() : { spells: [] });
const pages = [];
const open = async (file, props) => { const p = await mountClient(file, props, net); pages.push(p); return p; };

await group('16. The level-up page', async () => {
  const f = await at({ level: 1, scores: { dex: 14, int: 8 } });
  let done = null;
  const p = await open('components/LevelUpPage.jsx', { character: await f.pc(), onBack: () => {}, onLevelUp: (c) => { done = c; } });
  await p.until(() => p.$('.class-option.multiclass'));
  const card = (n) => [...p.document.querySelectorAll('.class-option.multiclass')].find((x) => x.querySelector('.class-name').textContent === n);
  check(card('Magus')?.getAttribute('aria-disabled') === 'true' && card('Wizard')?.getAttribute('aria-disabled') === 'true' && card('Rogue')?.getAttribute('aria-disabled') === 'false', 'a class nobody may play, one out of reach, and one within it look different');
  card('Wizard').click();
  check(await p.sees('Intelligence 13') && !p.$('.class-asking textarea'), 'out of reach: it says what it asks, and asks nothing');
  card('Rogue').click();
  check(await p.until(() => p.$('.class-asking textarea')), 'within it: it asks what in their story leads there');
  const stub = installLlmStub({ strict: false, fallback: '[BASIS: Holds="no" Opening="A locksmith at the market needs a patient hand."]' });
  try {
    p.type('.class-asking textarea', 'I always liked locks.');
    [...p.document.querySelectorAll('.class-asking button')][0].click();
    check(await p.until(() => /not yet|come up|wait|chance/i.test(p.$('.class-asking')?.textContent || '')) && !p.text().includes('A locksmith at the market'), `it waits, and the page keeps the DM's plan to itself ("${p.$('.class-asking')?.textContent.slice(-160)}")`);
  } finally { restoreLlm(); }
  p.$('.class-option.existing').click();
  await p.until(() => p.$('.roll-row input'));
  check(!/average/i.test(p.text()) && ![...p.document.querySelectorAll('button')].some((b) => /roll/i.test(b.textContent)), 'no fixed amount, and no button that rolls');
  p.type('.roll-row input', '11'); check(!p.$('.hp-option-value.rolled'), 'an 11 is no d10');
  p.type('.roll-row input', '8'); check(await p.sees('+10 HP'), 'an 8 is ten with Constitution');
  await p.click('Review Level Up'); await p.click('Become level 2');
  await p.until(() => done);
  check(Number((await f.pc()).level) === 2, 'and the level is taken');
});

await group('17. Before a session: change a choice', async () => {
  const f = await at({ cls: 'Sorcerer', level: 3, scores: { cha: 16 }, prepared_spells: J(['Shield', 'Sleep']), known_cantrips: J(['Fire Bolt']) });
  await companion(f, 'Wren', { level: 2 });
  let now = null;
  const p = await open('components/RetrainPanel.jsx', { character: await f.pc(), onChanged: (c) => { now = c; }, onLevelUp: () => {} });
  const start = await p.until(() => p.document.querySelector('.retrain button, .retrain summary'));
  start?.click();
  check(await p.sees('Until level 5'), `the page says what may change (${p.text().slice(0, 200)})`);
  const pick = async (word) => { const s = await p.until(() => [...p.document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.textContent.includes(word)))); const o = [...s.options].find((x) => x.textContent.includes(word)); p.type(s, o.value); await new Promise((r) => setTimeout(r, 60)); };
  p.button('Spell: Sleep').click(); await pick('Magic Missile');
  [...p.document.querySelectorAll('.retrain-form .tbtn')].find((b) => !b.disabled)?.click();
  check(await p.until(() => now) && J(await col(f, 'prepared_spells')) === J(['Shield', 'Magic Missile']) && !p.text().includes('Sleep'), `changed, and the page does not remember (${(await f.pc()).prepared_spells})`);
});

for (const p of pages) p.close();
spellServer?.close(); server.close();
finish();
