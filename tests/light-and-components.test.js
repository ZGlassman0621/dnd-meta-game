/**
 * Light penalties and spell-component gates (light-and-components, 2026-12-03).
 *
 * Light belongs to the room; senses decide what each character sees; the
 * penalty lands on Perception. Verbal, somatic and pouch/focus gates stop a
 * cast before anything is spent. The player rolls every one of their dice.
 */
import { initDatabase, dbRun, dbGet, dbAll } from '../server/database.js';
import * as light from '../server/services/lightService.js';
import { checkSpellComponents } from '../server/services/spellComponentService.js';
import { castSpell } from '../server/services/spellCastService.js';
import * as pre from '../server/services/perceptionPreRollService.js';
import { getPendingRoll, checkPassive } from '../server/services/rollRequestService.js';
import { processResponseMarkers } from '../server/services/markerPipeline.js';
import { addCondition, removeCondition } from '../server/services/conditionService.js';
import { lookupSpell } from '../server/data/spellCatalog.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture } from './helpers/llmHarness.js';

let passed = 0;
let failed = 0;
function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}`); }
}
const group = (name) => console.log(`\n== ${name}`);

await initDatabase();

const llm = installLlmStub();
const server = await startTurnServer(); // registers every marker handler

const fx = await seedTurnFixture(dbRun, { prefix: 'TEST_LIGHT' });
const { characterId: pc, sessionId, campaignId } = fx;
// A scout: Elf (Darkvision 60), WIS 16 and Perception proficiency at level 5 = +6, passive 16.
await dbRun(
  `UPDATE characters SET class = 'Rogue', race = 'Elf', level = 5, ability_scores = ?, skills = ?, inventory = '[]', equipment = '{}' WHERE id = ?`,
  [JSON.stringify({ str: 10, dex: 16, con: 12, int: 10, wis: 16, cha: 10 }), JSON.stringify(['Perception']), pc]
);
const marker = async (text, playerAction = '') => (await processResponseMarkers(text, { characterId: pc, sessionId, narrative: '', playerAction })).handlerResults;
const setInventory = (items) => dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify(items), pc]);
const setConfig = (cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
const config = async () => JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config || '{}');

group('1. Sight: Darkvision, range, magical darkness, carried light');
const scout = await light.sensesFor(pc, 'player', pc);
assert(scout.darkvision === 60, `an elf has Darkvision 60 (got ${scout.darkvision})`);
const dark = { level: 'dark', carried: [] };
assert(light.sightAt(scout, dark, 55).sees === 'dim' && light.sightAt(scout, dark, 55).grayscale, '55 ft in darkness: seen as dim, in grayscale');
assert(light.sightAt(scout, dark, 65).sees === 'unseen', '65 ft in darkness: unseen to 60-ft Darkvision');
assert(light.sightAt(scout, { level: 'dim', carried: [] }, 30).sees === 'bright', 'Darkvision sees dim light as bright within range');
assert(light.sightAt(scout, { level: 'dim', carried: [] }, 70).sees === 'dim', 'beyond range, dim stays dim');
assert(light.sightAt(scout, { level: 'magical_dark', carried: [] }, 5).sees === 'unseen', 'ordinary Darkvision does not see in magical darkness');
assert(light.sightAt({ darkvision: 120, darkNormal: 120, magicNormal: 120 }, { level: 'magical_dark', carried: [] }, 100).sees === 'bright', "Devil's Sight sees normally in magical darkness");
assert(light.sightAt({ darkvision: 240, magicNormal: 60 }, { level: 'magical_dark', carried: [] }, 65).sees === 'unseen', 'Dark Sight sees magical darkness only to 60 ft');
const torch = { level: 'dark', carried: [light.LIGHT_SOURCES.torch] };
assert(light.sightAt({ darkvision: 0 }, torch, 15).sees === 'bright', 'a torch gives bright light within 20 ft');
assert(light.sightAt({ darkvision: 0 }, torch, 35).sees === 'dim', 'and dim light for 20 ft more');
assert(light.sightAt({ darkvision: 0 }, torch, 45).sees === 'unseen', 'and nothing beyond');

group('2. Unassigned rooms change nothing');
assert((await light.currentLight(pc, sessionId)).level === 'bright', 'nothing assigned reads as bright');
assert(await light.formatLightBlock(pc, sessionId) === '', 'and the DM prompt gets no light block');

group('3. Scout passive: 16 lit, 11 in a pitch-black hallway on Darkvision, 16 with a torch');
assert((await checkPassive({ sessionId, characterId: pc, skillName: 'Perception', dc: 16 })).passive === 16, 'passive 16 before');
await marker('[ROOM_LIGHT: Level="dark" Place="the black hallway"]');
assert((await checkPassive({ sessionId, characterId: pc, skillName: 'Perception', dc: 12 })).passive === 11, 'passive 11 in the dark');
let block = await light.formatLightBlock(pc, sessionId);
assert(/PITCH DARK/.test(block), 'the DM block names the light level');
assert(/Darkvision 60 ft/.test(block) && /grayscale|shades of gray/.test(block) && /beyond 60 ft sees NOTHING/.test(block), "and the character's effective sight");
assert(/Passive Perception here: 11/.test(block), 'and their passive here');
const noTorch = (await marker('[LIGHT_SOURCE: Source="Torch"]'))[0].result;
assert(noTorch.success === false && noTorch.lightRefusal, 'a torch the party does not carry is refused');
await setInventory([{ name: "Explorer's Pack", quantity: 1 }]);
assert((await marker('[LIGHT_SOURCE: Source="Torch"]'))[0].result.success === true, "a torch from an Explorer's Pack lights");
assert((await checkPassive({ sessionId, characterId: pc, skillName: 'Perception', dc: 16 })).passive === 16, 'passive 16 by torchlight');
assert((await dbGet('SELECT light_level FROM room_lights WHERE campaign_id = ?', [campaignId])).light_level === 'dark', 'the room itself is still dark');
await marker('[LIGHT_SOURCE: Source="Torch" End="true"]');

group('4. Sight Perception rolls at disadvantage in dim light; hearing does not');
await setConfig({});
await marker('[ROLL_REQUEST: Skill="Perception" DC=12 Looks="tracks on the floor"]', 'I search the floor');
let pending = await getPendingRoll(sessionId);
assert(pending?.advantage === 'disadvantage' && /grayscale/.test(pending.advantageReason), 'disadvantage, and it says why');
await setConfig({});
await marker('[ROLL_REQUEST: Skill="Perception" DC=12 Looks="listening at the door" Hearing=true]');
assert((await getPendingRoll(sessionId))?.advantage == null, 'a hearing check is untouched');
await setConfig({});
await marker('[ROLL_REQUEST: Skill="Perception" DC=12 Looks="a smell of smoke" Sense="smell"]');
assert((await getPendingRoll(sessionId))?.advantage == null, 'a smell check is untouched');
await setConfig({});
const far = (await marker('[ROLL_REQUEST: Skill="Perception" DC=12 Looks="the far end" Distance=65]', 'I search the far end'))[0].result;
assert(far.autoFail && far.lightUnseen && !(await getPendingRoll(sessionId)), 'at 65 ft nothing is seen: no roll is asked');

group('5. The player rolls both dice; one die does not settle it');
await setConfig({});
await marker('[ROLL_REQUEST: Skill="Perception" DC=12 Looks="tracks"]', 'I search');
llm.reply('You bend low over the stone.');
let res = await server.post(`/api/dm-session/${sessionId}/message`, { action: '18' });
assert(/Roll two d20s/i.test(res.body?.narrative || ''), 'one die: both are asked for');
assert((await getPendingRoll(sessionId))?.advantage === 'disadvantage', 'the roll is still waiting');
assert(/LIGHT HERE/.test(llm.lastCall.system) && /PITCH DARK/.test(llm.lastCall.system), 'the turn prompt carries the light');
llm.reply('The dust tells you little.');
res = await server.post(`/api/dm-session/${sessionId}/message`, { action: '18 and 3' });
assert(!(await getPendingRoll(sessionId)), 'two dice settle it');
const logged = await dbGet("SELECT * FROM roll_log WHERE session_id = ? AND source = 'reported' ORDER BY id DESC", [sessionId]);
assert(logged.taken_die === 3, `the lower die is taken (got ${logged.taken_die})`);
assert((llm.lastCall.system.match(/LIGHT HERE/g) || []).length === 1, 'the light block does not pile up turn over turn');

group('6. Bank: banked 14 and passive 16 read as 9 and 11; with a torch 14 and 16');
await setConfig({});
await dbRun('DELETE FROM perception_pre_rolls WHERE session_id = ?', [sessionId]);
await marker('[PERCEPTION_PREROLL: Dungeon="Black Hall"]');
await pre.resolveBankRoll(sessionId, [8, 8, 8]);
const banked = () => dbGet("SELECT banked_die, modifier FROM perception_pre_rolls WHERE session_id = ? AND actor_type = 'pc'", [sessionId]);
assert((await banked()).banked_die === 8 && (await banked()).modifier === 6, 'banked: die 8 + 6 = 14, stored as rolled');
let use = (await marker('[PERCEPTION_USE: Target="Player" Trigger="trap" DC=11]'))[0].result;
assert(use.bankedTotal === 9 && use.passive === 11 && use.effective === 11 && use.outcome === 'success', `dark: banked 9, passive 11, take 11 (got ${use.bankedTotal}/${use.passive}/${use.effective})`);
assert((await banked()).banked_die === 8 && (await banked()).modifier === 6, 'the stored numbers are not changed by the light');
await marker('[LIGHT_SOURCE: Source="Torch"]');
use = (await marker('[PERCEPTION_USE: Target="Player" Trigger="trap" DC=16]'))[0].result;
assert(use.bankedTotal === 14 && use.passive === 16 && use.effective === 16, `torch: 14 and 16, take 16 (got ${use.bankedTotal}/${use.passive}/${use.effective})`);
await marker('[LIGHT_SOURCE: Source="all" End="true"]');
use = (await marker('[PERCEPTION_USE: Target="Player" Trigger="trap" DC=16]'))[0].result;
assert(use.bankedTotal === 9 && use.effective === 11 && use.outcome === 'failure', 'the last number, dark again: 11 against DC 16 fails');
use = (await marker('[PERCEPTION_USE: Target="Player" Trigger="trap" DC=11]'))[0].result;
assert(use.passiveOnly && use.passive === 11, 'with no number left, passive 11 judges');
use = (await marker('[PERCEPTION_USE: Target="Player" Trigger="stealthed_enemy" DC=5 Distance=90]'))[0].result;
assert(use.unseen && use.outcome === 'failure', 'beyond Darkvision the bank cannot see it');
await dbRun('DELETE FROM perception_pre_rolls WHERE session_id = ?', [sessionId]);

group('7. Verbal and somatic gates');
await dbRun(`UPDATE characters SET class = 'Wizard', spell_slots = ?, spell_slots_used = '{}' WHERE id = ?`, [JSON.stringify({ 1: 4, 2: 3, 3: 3, 5: 2 }), pc]);
await setInventory([{ name: 'Component Pouch', quantity: 1 }]);
const used = async () => (await dbGet('SELECT spell_slots_used FROM characters WHERE id = ?', [pc])).spell_slots_used;
await addCondition('player', pc, 'silenced');
let r = await castSpell(pc, 'Misty Step', 2);
assert(r.success === false && r.gate === 'verbal' && /silenced/.test(r.reason) && r.remedy, 'silenced: a verbal spell is refused with a reason and a way out');
assert(await used() === '{}', 'and nothing is spent');
assert((await checkSpellComponents(pc, 'Catapult')).ok, 'silenced: a somatic-only spell is not stopped');
assert((await castSpell(pc, 'Catapult', 1)).success === true, 'and it casts');
await removeCondition('player', pc, 'silenced');
await addCondition('player', pc, 'hands_bound');
r = await castSpell(pc, 'Burning Hands', 1);
assert(r.success === false && r.gate === 'somatic' && /bound/.test(r.reason), 'hands bound: a somatic spell is refused');
assert((await castSpell(pc, 'Misty Step', 2)).success === true, 'and a verbal-only spell casts');
await removeCondition('player', pc, 'hands_bound');
const shown = (await marker('[CONDITION_ADD: Target="Player" Condition="silenced"]'))[0].result;
assert(shown && shown.success !== false, 'the DM can write the silenced condition');
await removeCondition('player', pc, 'silenced');

group('8. Hands full');
const equip = (e) => dbRun('UPDATE characters SET equipment = ? WHERE id = ?', [JSON.stringify(e), pc]);
await equip({ mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' } });
r = await checkSpellComponents(pc, 'Misty Step');
assert(r.ok, 'a verbal-only spell needs no hand');
r = await checkSpellComponents(pc, 'Burning Hands');
assert(!r.ok && r.gate === 'somatic' && /Longsword/.test(r.reason), 'both hands full: a V,S spell is refused');
await equip({ mainHand: { name: 'Wand' }, offHand: { name: 'Shield' } });
assert((await checkSpellComponents(pc, 'Fireball')).ok, 'the hand holding a focus makes the gestures of a spell with a material');
assert(!(await checkSpellComponents(pc, 'Burning Hands')).ok, 'but not of a spell without one');
await equip({ mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' } });
await dbRun('UPDATE characters SET feats = ? WHERE id = ?', [JSON.stringify([{ name: 'War Caster' }]), pc]);
assert((await checkSpellComponents(pc, 'Burning Hands')).ok, 'War Caster casts with both hands full');
await dbRun('UPDATE characters SET feats = ? WHERE id = ?', ['[]', pc]);
await equip({ mainHand: { name: 'Greatsword' } });
assert((await checkSpellComponents(pc, 'Burning Hands')).ok, 'a two-handed weapon alone leaves a hand free');
await equip({});

group('9. Pouch, focus or the material itself');
await setInventory([]);
assert(lookupSpell('Fireball').components.includes('M'), 'Fireball has an ordinary material');
await dbRun("UPDATE characters SET spell_slots_used = '{}' WHERE id = ?", [pc]);
r = await castSpell(pc, 'Fireball', 3);
assert(r.success === false && r.gate === 'focus' && /component pouch/.test(r.reason), 'none of the three: refused');
assert(await used() === '{}', 'and nothing is spent');
for (const [label, item] of [['pouch', 'Component Pouch'], ['focus', 'Crystal'], ['material', 'Sulfur']]) {
  await setInventory([{ name: item, quantity: 1 }]);
  const g = await checkSpellComponents(pc, 'Fireball');
  assert(g.ok, `the ${label} alone is enough (${item})${g.ok ? '' : ` — ${g.reason}`}`);
}
await setInventory([{ name: 'Rope', quantity: 1 }]);
assert(!(await checkSpellComponents(pc, 'Fireball')).ok, 'an unrelated item is not');
await setInventory([{ name: 'Component Pouch', quantity: 1 }]);
r = await castSpell(pc, 'Revivify', 3);
assert(r.success === false && /diamond/.test(r.reason), 'a costly consumed material is still required with a pouch');
await setInventory([{ name: 'Diamond (300 gp)', quantity: 1 }]);
r = await castSpell(pc, 'Revivify', 3);
assert(r.success === true, `with the diamond it casts, pouch or not${r.success ? '' : ` — ${r.reason}`}`);
assert(JSON.parse((await dbGet('SELECT inventory FROM characters WHERE id = ?', [pc])).inventory).length === 0, 'and the diamond is spent');

group('10. The player is told; a Light spell lights the room');
await setConfig({});
await setInventory([]);
llm.reply('You raise your hand. [SPELL_CAST: Caster="Player" Spell="Fireball" Level=3]');
res = await server.post(`/api/dm-session/${sessionId}/message`, { action: 'I throw a fireball down the hall' });
assert(/⚙ Fireball was not cast/.test(res.body?.narrative || '') && /Nothing was spent/.test(res.body.narrative), 'the refusal reaches the player');
await setInventory([{ name: 'Component Pouch', quantity: 1 }]);
llm.reply('Light blooms. [SPELL_CAST: Caster="Player" Spell="Light" Level=0]');
await server.post(`/api/dm-session/${sessionId}/message`, { action: 'I cast Light on my staff' });
assert((await light.currentLight(pc, sessionId)).carried.some((c) => c.key === 'light'), 'the Light spell is carried light');
assert((await checkPassive({ sessionId, characterId: pc, skillName: 'Perception', dc: 10 })).passive === 16, 'and passive is back to 16');

group('11. A long rest ends flames; the room keeps its light');
await light.endLightOnLongRest(pc);
const after = await light.currentLight(pc, sessionId);
assert(after.carried.length === 0 && after.level === 'dark', 'no carried light, the hallway still dark');
await light.enterPlace(pc, 'the sunny yard');
assert((await light.currentLight(pc, sessionId)).level === 'bright', 'an unassigned place reads bright');
await light.enterPlace(pc, 'the black hallway');
assert((await light.currentLight(pc, sessionId)).level === 'dark', 'returning, the hallway is dark as assigned');
assert((await dbAll('SELECT * FROM room_lights WHERE campaign_id = ?', [campaignId])).length === 1, 'one room, one assigned light');

group('12. Search in a fight: the distance to the hidden creature counts');
await dbRun("UPDATE characters SET current_hp = 30, spell_slots_used = '{}' WHERE id = ?", [pc]);
await setConfig({});
await marker('[COMBAT_START: Enemies="Goblin"]');
await marker('[ZONES: Zones="door,far,near" Edges="door-far:65,door-near:55" Places="Player:door,Goblin:far"]');
const { getCurrentEncounterSeq, findActiveEnemy } = await import('../server/services/enemyCombatService.js');
const { setField, getEntry } = await import('../server/services/actionStateService.js');
const { combatFallbackId } = await import('../server/services/worldIdService.js');
const seq = await getCurrentEncounterSeq(sessionId);
const goblin = await findActiveEnemy(sessionId, seq, 'Goblin');
const { getTurnState } = await import('../server/services/combatTurnService.js');
// Initiative is the player's own die; report it, then walk to their turn.
const { resolvePlayerInitiative } = await import('../server/services/combatLoopService.js');
await resolvePlayerInitiative(sessionId, 20);
const { advanceTurn } = await import('../server/services/combatTurnService.js');
let turn = await getTurnState(sessionId, seq);
for (let i = 0; i < 4 && turn?.currentTurn?.type !== 'player'; i++) turn = await advanceTurn(sessionId, seq);
const goblinKey = turn.turnOrder.find((e) => e.type === 'enemy')?.key || combatFallbackId('enemy', goblin.id);
await setField(sessionId, seq, goblinKey, 'hidden', { total: 5 });
let search = (await marker('[SEARCH: Searcher="Player" Target="Goblin" Perception="19"]'))[0].result;
assert(search.success === false && /cannot see/.test(search.reason), `65 ft off in darkness: not found, whatever the total (got ${search.reason || 'found'})`);
assert(!!(await getEntry(sessionId, seq, goblinKey)).hidden, 'the goblin stays hidden');
await marker('[LIGHT_SOURCE: Source="Torch"]');
await setInventory([{ name: 'Torch', quantity: 1 }]);
await marker('[LIGHT_SOURCE: Source="Torch"]');
assert((await light.perceptionLight({ characterId: pc, sessionId, distance: 55 })).effect === 'disadvantage', '55 ft with a torch: past its reach, Darkvision still gives dim sight');

await server.close();
restoreLlm();
console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
