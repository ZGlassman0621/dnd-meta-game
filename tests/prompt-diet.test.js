/**
 * The DM is sent the rules its moment needs (docs/pm/prompt-diet/BRIEF.md): what is cut,
 * when, that nothing else changes, and that every doubt sends the whole prompt. The model
 * is stubbed: what Kimi does with it is tests/live/prompt-diet-live.mjs and
 * tests/live/character-voices-live.mjs.
 *
 * Run: npm test prompt-diet
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test prompt-diet`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
const { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture, cleanupTurnFixture } = await import('./helpers/llmHarness.js');
const { purgeFixtures, purgeLeftovers } = await import('./helpers/purgeFixtures.js');
const { recallFixtures } = await import('./helpers/recallFixtures.js');

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);

await initDatabase();
const { createDMSystemPrompt, applyLeanTransforms, GATED_RULES: ALL_RULES } = await import('../server/services/dmPromptBuilder.js');
const { shapePrompt, readSituation, fightSigns, FULL_PROMPT } = await import('../server/services/promptShapeService.js');
const C = await import('../server/services/campaignChapterService.js');
const { initializeTurnOrder } = await import('../server/services/combatTurnService.js');
const { createEncounterEnemies } = await import('../server/services/enemyCombatService.js');

const hero = { name: 'TEST_PD Hero', first_name: 'TEST', class: 'Fighter', race: 'Human', level: 3, current_hp: 20, max_hp: 20, ability_scores: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 } };
const whole = createDMSystemPrompt(hero, { companions: [] });
// engine-gaps: what is said of a bare shelf is one of two rules, by whether the campaign's record rolls its shops.
const inChapter = createDMSystemPrompt(hero, { companions: [], chapterBlock: '=== CURRENT CHAPTER (engine record) ===\n=== END CURRENT CHAPTER ===' });
const times = (text, part) => text.split(part).length - 1;
const ONE_OF_TWO = ALL_RULES.filter(({ text }) => times(whole, text) !== times(inChapter, text));
const GATED_RULES = ALL_RULES.filter((r) => !ONE_OF_TWO.includes(r) || whole.includes(r.text));
const PEACEFUL = { fightRules: false, peaceRules: true, classes: ['fighter'] };
const FIGHTING = { fightRules: true, peaceRules: false, classes: ['fighter'] };
/** Every marker taught with its fields. */
const taught = (text) => new Set([...text.matchAll(/\[([A-Z][A-Z_]+)(?::|\])/g)].map((m) => m[1]));
const CLASS_RULES = { rogue: 'Sneak Attack (rogue', barbarian: '[RAGE:', paladin: '[LAY_ON_HANDS:', bard: '[INSPIRATION:', fighter: '[SECOND_WIND:', artificer: '[ARTIFICER_CREATE:' };
const FIGHT_ONLY = ['[ATTACK: Attacker', '[ENEMY_ATTACK:', '[ENEMY_FLEE:', '[ENEMY_SURRENDER:', '[COMBAT_SETTLE:', '[COMBAT_ESCAPE:', '[ZONES:', '[MOVE:', '[FLANK:', '[IMPROVISE:', '[ALARM_RAISED:', '[SET_COVER:', '[ENEMY_CAST:', '[MULTIATTACK:', '[LAIR_CREATE:', '[ENEMY_DISPLAY:', 'Per-turn flow'];

await purgeLeftovers('TEST_PD');
const made = [];
const fixtures = [];
let server = null;
const F = recallFixtures(made);

try {
  group('1. What is cut, and that nothing else moves');
  {
    check(GATED_RULES.length > 10 && GATED_RULES.every(({ text }) => whole.split(text).length === 2), 'every gated rule is in the whole prompt word for word, exactly once');
    check(ONE_OF_TWO.length === 2 && ONE_OF_TWO.every(({ text }) => times(whole, text) + times(inChapter, text) === 1), 'only the shelf rule differs by campaign, and each campaign has exactly one of the two');
    check(shapePrompt(whole) === whole && shapePrompt(whole, FULL_PROMPT) === whole, 'no situation, or an unsure one: the whole prompt, unchanged');
    const calm = shapePrompt(whole, PEACEFUL);
    const cut = GATED_RULES.filter(({ text }) => !calm.includes(text)).reduce((n, { text }) => n + text.length, 0);
    check(whole.length - calm.length === cut, 'exactly the cut rules are missing, to the character');
    check(whole.length - calm.length > 15000, `a peaceful turn is ${whole.length - calm.length} characters lighter`);
    check(FIGHT_ONLY.every((m) => !calm.includes(m)), 'a peaceful turn carries no rules for running a fight');
    check(shapePrompt(calm, PEACEFUL) === calm, 'cutting twice is cutting once');
    check(shapePrompt('An older prompt with other words.', PEACEFUL) === 'An older prompt with other words.', 'a prompt without those words is left alone');
  }

  group('2. What a peaceful turn still needs');
  {
    const calm = shapePrompt(whole, PEACEFUL);
    for (const m of ['COMBAT_START', 'SPELL_CAST', 'HP_CHANGE', 'HEALERS_KIT', 'ROLL_REQUEST', 'CONDITION_ADD', 'CONDITION_REMOVE', 'SEARCH', 'DISPLAY', 'MASTERY_SET', 'SET_ROOM', 'GENERATE_DUNGEON', 'COLD_SCENE', 'PERCEPTION_PREROLL', 'PERCEPTION_USE', 'ROOM_LIGHT', 'REST', 'TIME_ADVANCE', 'LOOT_DROP', 'MERCHANT_SHOP', 'PROMISE_MADE', 'NPC_WANTS_TO_JOIN']) check(taught(calm).has(m), `${m} is still taught`);
    check(/HP_CHANGE: Fall=30/.test(calm) && /Trap="dangerous"/.test(calm), 'falls and traps outside a fight keep their tables');
    check(/without the source the marker is refused/.test(calm), 'charming and grappling keep their rule');
  }

  group('3. A fight');
  {
    const fight = shapePrompt(whole, FIGHTING);
    check(FIGHT_ONLY.every((m) => fight.includes(m)), 'every rule for running a fight is there');
    const lost = [...taught(whole)].filter((m) => !taught(fight).has(m) && !m.startsWith('ARTIFICER_'));
    check(lost.every((m) => ['RAGE', 'INSPIRATION', 'LAY_ON_HANDS', 'MERCHANT_SHOP', 'MERCHANT_REFER', 'MERCHANT_COMMISSION', 'ADD_ITEM', 'SERVICE_BOUGHT', 'NPC_WANTS_TO_JOIN', 'RECRUIT_ASK', 'COMPANION_TERMS', 'COMPANION_STRAIN', 'COMPANION_LEAVES', 'COMPANION_GOAL', 'COMPANION_ADVICE', 'TIE', 'CHILD', 'BODY', 'SYSTEM', 'LOCK_OPEN', 'LOOT_TAKE', 'HARVEST', 'ITEM_IDENTIFY', 'LOOT_GIVE', 'PARTY_TERMS', 'MAGIC_SALE', 'MAGIC_BUY', 'MAGIC_ORDER', 'REWARD_SET', 'THEFT', 'ESTATE', 'ACCOMPLISHED', 'COMPANION_PRESENCE'].includes(m)), `only shopping, looting, recruiting and absent classes are gone (${lost.join(', ')})`);
    const both = shapePrompt(whole, { fightRules: true, peaceRules: true, classes: ['fighter'] });
    check(FIGHT_ONLY.every((m) => both.includes(m)) && both.includes('[MERCHANT_SHOP:'), 'a fight that may be about to start: both kinds');
    check(!/LAIR_CREATE/.test(shapePrompt(applyLeanTransforms(whole), PEACEFUL)) && applyLeanTransforms(shapePrompt(whole, FIGHTING)).includes('LEAN') === applyLeanTransforms(whole).includes('LEAN'), 'the lean diagnostic still works beside it');
  }

  group('4. Classes');
  {
    for (const [cls, words] of Object.entries(CLASS_RULES)) {
      const has = shapePrompt(whole, { fightRules: true, peaceRules: true, classes: [cls] });
      check(has.includes(words) && Object.entries(CLASS_RULES).every(([c, w]) => c === cls || !has.includes(w)), `${cls}: its own rules and nobody else's`);
    }
    check(Object.values(CLASS_RULES).every((w) => shapePrompt(whole, { fightRules: true, peaceRules: true, classes: null }).includes(w)), 'a party that cannot be read: every class');
    const calm = (cls) => shapePrompt(whole, { fightRules: false, peaceRules: true, classes: [cls] });
    check(calm('paladin').includes('[LAY_ON_HANDS:') && calm('bard').includes('[INSPIRATION:') && calm('artificer').includes('[ARTIFICER_LEARN_PLAN:') && calm('fighter').includes('[SECOND_WIND:'), 'what a class can do outside a fight stays outside a fight');
  }

  group('5. Signs of a fight in the words');
  {
    const scene = ['Bree sweeps her step. “Back again?”'];
    const signs = (action, replies = scene) => fightSigns({ action, replies });
    for (const a of ['I attack the bandit.', 'I draw my sword and wait.', 'I punch him in the mouth.', 'I loose an arrow at the wolf.', 'I sneak up behind the guard.', 'I hide behind the barrels.', 'I cast Fire Bolt at the door.', 'I charge!', 'I run for the trees.', 'I grapple her.', 'I search the bodies.', 'I throw my mug at Kenn.', '"I\'ll kill you for that."', 'I say, "Draw your blade, coward."', '']) check(signs(a).length > 0, `fight rules go: ${a || '(nothing said)'}`);
    for (const a of ['"Do you remember me?"', 'I ask Tomas, "What happened to you on the road? Who attacked you?"', '"Have you heard about the rats? Did anybody fight them?"', 'I sit by the fire and say nothing.', 'I walk to the small town.', 'I buy a bedroll.', 'I look around the castle yard.']) check(signs(a).length === 0, `peaceful: ${a}`);
    for (const r of ['The rat lunges out of the dark.', 'He draws a long knife from his sleeve.', 'Something growls behind the barrels.', 'Three men step out, hands reaching for their weapons.', 'She rushes toward you.', 'It is over. [COMBAT_END]', 'You strike home. [ATTACK: Attacker="Player" Target="Goblin"]']) check(signs('What now?', [r]).length > 0, `after: ${r}`);
    check(signs('What now?', ['[ENEMY_FLEE: Enemy="Rat 1"] It bolts.', 'Quiet settles.']).includes('fight_just_now') && !signs('What now?', ['[ENEMY_FLEE: Enemy="Rat 1"] It bolts.', 'Quiet settles.', 'Dust drifts.']).length, 'the aftermath of a fight lasts two replies');
    check(signs('What now?', []).includes('no_scene_yet'), 'no reply from the DM yet: a doubt');
  }

  group('6. The situation as the engine has it');
  {
    const f = await F.fresh('TEST_PD Record');
    const characterId = Number((await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [f.sessionId])).character_id);
    const read = (action = '"And then?"', extra = {}) => readSituation({ sessionId: f.sessionId, characterId, campaignId: f.campaignId, action, messages: [{ role: 'assistant', content: 'Rain falls.' }], ...extra });
    const cfg = (o) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(o), f.sessionId]);
    const chapter = await C.currentChapter(f.campaignId);
    const here = await dbGet('SELECT * FROM chapter_places WHERE id = ?', [chapter.current_place_id]);
    await dbRun("UPDATE chapter_places SET type = 'other', dangers_json = '[]' WHERE id = ?", [here.id]);
    await cfg({});
    let s = await read();
    check(!s.fightRules && s.peaceRules && s.reasons[0] === 'peaceful' && Array.isArray(s.classes), `talk in a safe place is peaceful (${s.reasons})`);
    check((await read('"And then?"', { intent: true })).fightRules, 'one of the fight or scene buttons: fight rules');
    await cfg({ pendingRoll: { skill: 'Persuasion' }, pendingDowntimeNarratives: [] });
    check(!(await read()).fightRules, 'an ordinary check waiting is not a fight');
    for (const k of ['pendingAttack', 'pendingInitiative', 'pendingMarkerCorrections', 'pendingSomethingNew']) { await cfg({ [k]: { a: 1 } }); check((await read()).fightRules, `${k} waiting: fight rules`); }
    await cfg({});
    await dbRun('UPDATE chapter_places SET dangers_json = ?, cleared = 0, waves_done = 0 WHERE id = ?', [JSON.stringify([{ monster: 'giant rat', count: 4, wave: 1 }]), here.id]);
    check((await read()).reasons.includes('dangerous_place'), 'where the record has enemies waiting: fight rules');
    await dbRun('UPDATE chapter_places SET cleared = 1 WHERE id = ?', [here.id]);
    check(!(await read()).fightRules, 'once they are dealt with: peaceful');
    await dbRun("UPDATE chapter_places SET type = 'dungeon' WHERE id = ?", [here.id]);
    check((await read()).fightRules, 'any dungeon: fight rules');
    await dbRun("UPDATE chapter_places SET type = 'other' WHERE id = ?", [here.id]);
    const other = await dbGet('SELECT * FROM chapter_places WHERE chapter_id = ? AND id != ? LIMIT 1', [chapter.id, here.id]);
    if (other) {
      await dbRun("UPDATE chapter_places SET name = 'Beer Cellar', cleared = 0, waves_done = 0, dangers_json = ? WHERE id = ?", [JSON.stringify([{ monster: 'giant rat', count: 4, wave: 1 }]), other.id]);
      check((await read('I go down to the cellar.')).fightRules && !(await read('I ask, "What is in the cellar?"')).fightRules, 'going where enemies wait: fight rules; asking about it: not');
    } else check(false, 'the fixture has a second place');
    await dbRun('UPDATE characters SET current_hp = 0 WHERE id = ?', [characterId]);
    check((await read()).reasons.includes('hero_down'), 'the hero at 0 HP: fight rules');
    await dbRun('UPDATE characters SET current_hp = max_hp WHERE id = ?', [characterId]);
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', ['{broken', f.sessionId]);
    check((await read()).fightRules, 'a state that cannot be read: everything');
    s = await readSituation({ sessionId: f.sessionId, characterId: -1, action: '"Hello."', messages: [{ role: 'assistant', content: 'Rain.' }] });
    check(s.fightRules && s.peaceRules && s.classes === null && shapePrompt(whole, s) === whole, 'no such hero: the whole prompt');
    s = await readSituation({ sessionId: f.sessionId, characterId, action: '"Hello."', messages: null });
    check(s === FULL_PROMPT, 'an error: the whole prompt');
  }

  group('7. The real route');
  {
    const llm = installLlmStub();
    server = await startTurnServer();
    const f = await seedTurnFixture(dbRun, { prefix: 'TEST_PD_ROUTE', hp: 30, maxHp: 30 });
    fixtures.push(f);
    const say = (action) => server.post(`/api/dm-session/${f.sessionId}/message`, { action });
    const setWhole = async (last) => dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: whole }, { role: 'user', content: 'Begin.' }, { role: 'assistant', content: last }]), f.sessionId]);
    const stored = async () => JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages)[0].content;
    await setWhole('Bree sweeps her step. “Back again?”');
    llm.reply('Bree leans on her broom. “Quiet day.”');
    let res = await say('"How is trade?"');
    check(res.status === 200 && FIGHT_ONLY.every((m) => !llm.lastCall.system.includes(m)) && llm.lastCall.system.includes('[MERCHANT_SHOP:') && llm.lastCall.system.includes('[COMBAT_START:'), 'talk: no fight rules sent; shopping and how a fight starts are');
    const kept = await stored();
    check(kept.startsWith(whole.slice(0, 60000)) && GATED_RULES.every(({ text }) => kept.includes(text)), 'every rule is still in the saved game');
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata);
    check(meta.prompt_shape?.fight_rules === false && meta.prompt_shape.cut_chars > 10000 && meta.prompt_shape.reasons[0] === 'peaceful', 'the call log says which shape went out and why');
    llm.reply('He stumbles back, cursing.');
    await say('I draw my sword and attack him.');
    check(FIGHT_ONLY.every((m) => llm.lastCall.system.includes(m)) && llm.lastCall.system.includes('[MERCHANT_SHOP:'), 'the player attacks: the fight rules are there on that very turn');

    // The DM starts one on a peaceful turn: the next call has the rules.
    await setWhole('Bree sweeps her step. “Back again?”');
    llm.reply('The shutters burst open. [COMBAT_START: Enemies="Goblin (HP 7, AC 15, ATK +4, DMG 1d6+2)"]');
    res = await say('"How is trade?"');
    check(FIGHT_ONLY.every((m) => !llm.lastCall.system.includes(m)) && (await dbAll('SELECT id FROM combat_enemies WHERE session_id = ?', [f.sessionId])).length === 1, 'a fight nobody saw coming still starts');
    llm.reply('The goblin crouches. [ENEMY_ATTACK: Enemy="Goblin" Target="Player"]');
    llm.reply('The goblin crouches. [ENEMY_ATTACK: Enemy="Goblin" Target="Player"]');
    const before = llm.callCount;
    await say('1');
    check(llm.callCount > before && FIGHT_ONLY.every((m) => llm.lastCall.system.includes(m)) && !llm.lastCall.system.includes('[MERCHANT_SHOP:'), 'and every call after it carries the rules for a fight, without the shop');
  }

  group('8. A fight on record');
  {
    const f = await seedTurnFixture(dbRun, { prefix: 'TEST_PD_FIGHT', hp: 30, maxHp: 30 });
    fixtures.push(f);
    const [gob] = await createEncounterEnemies(f.sessionId, 1, [{ name: 'Goblin', maxHp: 7, armorClass: 15, attackBonus: 4, damageDice: '1d6+2', dexMod: 2 }]);
    await initializeTurnOrder(f.sessionId, 1, [{ name: 'Hero', type: 'player' }, { name: 'Goblin', type: 'enemy', key: `combat:${f.sessionId}:1:${gob.id}` }]);
    const read = () => readSituation({ sessionId: f.sessionId, characterId: f.characterId, action: '"Peace, friend."', messages: [{ role: 'assistant', content: 'Rain.' }] });
    let s = await read();
    check(s.fightRules && !s.peaceRules && s.reasons[0] === 'fight', 'a fight on: its rules, whatever is said');
    await dbRun('DELETE FROM combat_turn_state WHERE session_id = ?', [f.sessionId]);
    s = await read();
    check(!s.fightRules, `and not once it is over (${s.reasons})`);
  }
} finally {
  if (server) await server.close();
  restoreLlm();
  for (const f of fixtures) await cleanupTurnFixture(dbRun, f).catch(() => {});
  await purgeFixtures(made).catch((e) => console.warn('cleanup:', e.message));
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);
