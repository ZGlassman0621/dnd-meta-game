/**
 * How to run a scene (docs/pm/dming-guidance/BRIEF.md): the guidance is in every DM call, in
 * peace and in a fight, says all six things, and orders nothing a rule decides. What Kimi
 * does with it is the craft-* scenes in tests/live/prompt-cleanup-live.mjs.
 *
 * Run: npm test dming-guidance
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test dming-guidance`, never against a real database.');

const { createDMSystemPrompt, applyLeanTransforms, SCENE_CRAFT, GATED_RULES } = await import('../server/services/dmPromptBuilder.js');
const { shapePrompt, FULL_PROMPT } = await import('../server/services/promptShapeService.js');

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);
const times = (text, part) => text.split(part).length - 1;

const hero = { name: 'TEST_DG Hero', first_name: 'TEST_DG', class: 'Fighter', race: 'Human', level: 1, current_hp: 12, max_hp: 12, ability_scores: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 13 } };
const BLOCK = '=== CURRENT CHAPTER (engine record) ===\n=== END CURRENT CHAPTER ===';
const saved = process.env.MAIN_VOICE;
const prompts = {};
for (const voice of ['kimi', 'gemma']) {
  process.env.MAIN_VOICE = voice;
  prompts[`${voice}, chapter campaign`] = createDMSystemPrompt(hero, { companions: [], chapterBlock: BLOCK });
  prompts[`${voice}, other campaign`] = createDMSystemPrompt(hero, { companions: [] });
}
if (saved === undefined) delete process.env.MAIN_VOICE; else process.env.MAIN_VOICE = saved;

group('1. It is in every call, once');
const SHAPES = {
  peace: { fightRules: false, peaceRules: true, classes: ['fighter'] },
  'a fight': { fightRules: true, peaceRules: false, classes: ['fighter'] },
  'a fight that may start': { fightRules: true, peaceRules: true, classes: ['fighter'] },
  unsure: FULL_PROMPT,
};
for (const [kind, prompt] of Object.entries(prompts)) {
  check(times(prompt, SCENE_CRAFT) === 1, `${kind}: once in the whole prompt`);
  for (const [shape, s] of Object.entries(SHAPES)) check(times(shapePrompt(prompt, s), SCENE_CRAFT) === 1, `${kind}: sent in ${shape}`);
  check(applyLeanTransforms(prompt).includes(SCENE_CRAFT), `${kind}: the lean prompt keeps it`);
  const at = prompt.indexOf(SCENE_CRAFT);
  check(prompt.indexOf('CARDINAL RULES') < at && at < prompt.indexOf('<!-- CACHE_BREAK:AFTER_CORE -->'), `${kind}: after the Cardinal Rules, inside the part that is cached`);
}
check(!GATED_RULES.some(({ text }) => SCENE_CRAFT.includes(text) || text.includes('RUNNING THE SCENE')), 'it is no gated rule');

group('2. What it says');
for (const [topic, words] of Object.entries({
  pacing: 'PACE BY CHANGE', wants: 'whether or not it helps the player', stakes: 'before it strikes', 'failure moves things': 'failing moves the situation', 'replies that invite': 'End on a beat the player can act on',
  'no menus': 'no need to list it', economy: 'one or two details', senses: 'smell, sound or touch', refusal: 'Anyone may refuse', 'earned feeling': 'where they are earned',
})) check(SCENE_CRAFT.includes(words), topic);
check(SCENE_CRAFT.length <= 2400, `it stays short: ${SCENE_CRAFT.length} characters`);
check(!/\b(?:never|forbidden|must not|do not|don't)\b/i.test(SCENE_CRAFT), 'it says what to do: not one "never"');

group('3. What it leaves to the rules');
check(/The Cardinal Rules, the record and the engine come first: where one of them says otherwise, do that\./.test(SCENE_CRAFT), 'it yields to every rule');
check(SCENE_CRAFT.includes('it brings no new job, price or service, and no hint at what they will not talk about'), 'a want is no job, price, service or hint at a secret');
check(/\(What the record says they will not talk about gets no reason\.\)/.test(SCENE_CRAFT), 'a refusal about a guarded subject still gives no reason');
check(!/\[[A-Z_]+/.test(SCENE_CRAFT) && !/\d/.test(SCENE_CRAFT) && !/\bgold|\bgp\b|\bDC\b/i.test(SCENE_CRAFT), 'no command, number or price in it');
check(!/\b(?:invent|add|introduce|create|bring in)\b/i.test(SCENE_CRAFT), 'it does not ask the DM to add anything (Zach, 2026-12-21)');

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);
