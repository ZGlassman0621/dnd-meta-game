/**
 * What the DM says happened, happened (docs/pm/engine-gaps/BRIEF.md): a service is paid
 * for, a healer mends what the engine rolls, a road is as long going as coming back, a
 * shop is there because it was rolled, and an ear to a door is not a question about a secret.
 *
 * Through the real turn route, with the DM's replies scripted: this shows what the engine
 * does with them, never what a live model would write.
 *
 * Run: npm test engine-gaps
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test engine-gaps`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
const { installLlmStub, restoreLlm, startTurnServer } = await import('./helpers/llmHarness.js');
const { purgeFixtures } = await import('./helpers/purgeFixtures.js');
const { recallFixtures, HOME } = await import('./helpers/recallFixtures.js');

let passed = 0;
let failed = 0;
const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const dice = Math.random;
const group = async (t, fn) => {
  console.log(`\n=== ${t} ===`);
  try { await fn(); } catch (e) { check(false, `ran to the end (${e.stack?.split('\n').slice(0, 2).join(' ')})`); }
  Math.random = dice;
};

await initDatabase();
const llm = installLlmStub({ strict: false, fallback: 'The wind moves in the trees.' });
const server = await startTurnServer({ companions: true });
const C = await import('../server/services/campaignChapterService.js');
const { createDMSystemPrompt } = await import('../server/services/dmPromptBuilder.js');
const { validateDmMarkers } = await import('../server/services/markerSchemas.js');
const made = [];
const fixtures = recallFixtures(made);
const TOWN = 'The small town';

async function start(prefix, { cast = 'fresh', offers = {} } = {}) {
  const f = await fixtures[cast](prefix);
  f.turn = async (action, ...replies) => { llm.reset(); replies.forEach((r) => llm.reply(r)); return (await server.post(`/api/dm-session/${f.sessionId}/message`, { action })).body; };
  f.pc = () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
  f.purse = async () => { const c = await f.pc(); return c.gold_gp * 100 + c.gold_sp * 10 + c.gold_cp; };
  f.gold = (gp, sp = 0, cp = 0) => dbRun('UPDATE characters SET gold_gp = ?, gold_sp = ?, gold_cp = ? WHERE id = ?', [gp, sp, cp, f.characterId]);
  f.hp = (n) => dbRun('UPDATE characters SET current_hp = ? WHERE id = ?', [n, f.characterId]);
  f.hours = async () => { const c = await dbGet('SELECT current_day AS d, current_hour AS h FROM world_clock WHERE campaign_id = ?', [f.campaignId]); return c.d * 24 + c.h; };
  f.place = (name) => dbGet('SELECT * FROM chapter_places WHERE campaign_id = ? AND name = ? ORDER BY id DESC', [f.campaignId, name]);
  f.rows = () => dbAll('SELECT * FROM service_records WHERE character_id = ? ORDER BY id', [f.characterId]).catch(() => []);
  f.shops = () => dbAll('SELECT * FROM merchant_inventories WHERE campaign_id = ? ORDER BY id', [f.campaignId]);
  f.at = async (name) => dbRun("UPDATE campaign_chapters SET current_place_id = ? WHERE campaign_id = ? AND status = 'current'", [(await f.place(name)).id, f.campaignId]);
  f.block = () => C.chapterPromptBlock(f.campaignId);
  f.notes = async () => JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages).filter((m) => /^\[SYSTEM/.test(String(m.content))).map((m) => m.content).join('\n');
  await dbRun('UPDATE chapter_places SET offers_json = ? WHERE campaign_id = ? AND name = ?', [JSON.stringify({ inn: true, healer: true, shop: true, raises: 0, favor: false, band: 'forgiving', ...offers }), f.campaignId, TOWN]);
  return f;
}

try {
  await group('1. A service is paid for', async () => {
    const f = await start('TEST_EG_PAY');
    await f.at(TOWN);
    await f.gold(1, 0, 0);
    let r = await f.turn('I take a room for the night.', 'She hands you a key. [SERVICE_BOUGHT: Service="bed" Quality="modest" From="Bree Sunmeadow"]');
    check(await f.purse() === 50, `a modest bed takes 5 sp from the purse (${await f.purse()} cp left of 100)`);
    check(/⚙ Paid 5 sp to Bree Sunmeadow/.test(r.narrative) && !r.narrative.includes('SERVICE_BOUGHT'), 'the player is told what was paid, and sees no command');
    const [row] = await f.rows();
    check(row?.status === 'paid' && row.price_cp === 50 && row.provider === 'Bree Sunmeadow' && row.place === TOWN && row.game_day != null, 'it is on record: what, who, where, when');
    await f.turn('I go up to my room.', 'The stairs creak. [SERVICE_BOUGHT: Service="bed" Quality="modest" From="Bree Sunmeadow"]');
    check(await f.purse() === 50 && row, 'the same night told twice is charged once');
    r = await f.turn('I buy the best room as well.', 'She bows. [SERVICE_BOUGHT: Service="bed" Quality="aristocratic" From="Oswin"]');
    check(await f.purse() === 50 && /⚙ Not bought:.*4 gp.*5 sp/.test(r.narrative), 'too dear: nothing is taken, and the player is told it did not happen');
    check(/did NOT happen/.test(await f.notes()), 'and so is the DM');
    r = await f.turn('I ask her to trust me for it.', 'She sighs. "Pay me tomorrow." [SERVICE_BOUGHT: Service="bed" Quality="comfortable" From="Mara Finch" Pay="debt"]');
    check(await f.purse() === 50 && /⚙ Owed to Mara Finch: 8 sp/.test(r.narrative), 'on trust: a debt, stated');
    await f.turn('I sit down.', 'The fire is low.');
    check(/Owed for services: 8 sp to Mara Finch/.test(llm.lastCall.system) && /Purse: 5 sp\./.test(llm.lastCall.system), 'the DM sees the purse and the debt before it speaks');
    await f.gold(2);
    await f.turn('I pay what I owe.', 'She counts it. [SERVICE_BOUGHT: Service="debt" From="Mara Finch"]');
    check(await f.purse() === 120 && (await f.rows()).some((x) => x.status === 'repaid') && !(await f.rows()).some((x) => x.status === 'owed'), 'the debt is paid back, and gone');
    await f.turn('I have my boots mended.', 'He nods. [SERVICE_BOUGHT: Service="other" What="mending boots" From="Tam Cobb" Price_SP=2]');
    const first = await f.purse();
    await f.pass(2);
    await f.turn('I have my boots mended again.', 'He grins. [SERVICE_BOUGHT: Service="other" What="mending boots" From="Tam Cobb" Price_SP=9]');
    check(first === 100 && await f.purse() === 80, 'a price once settled is the same the next time, whatever the DM writes');
    await f.turn('I ride the coach.', 'Hooves clatter. [SERVICE_BOUGHT: Service="coach" Count=10 From="the coachman" Price_GP=50]');
    check(await f.purse() === 50, 'ten miles by coach cost the book\'s 3 cp a mile, not what the DM names');
    await f.turn('I accept her kindness.', 'She waves the coin away. [SERVICE_BOUGHT: Service="meal" From="Bree Sunmeadow" Pay="gift"]');
    check(await f.purse() === 50 && (await f.rows()).at(-1)?.status === 'given', 'what is given freely costs nothing, and is recorded as given');
  });

  await group('2. A healer mends what the engine rolls', async () => {
    const f = await start('TEST_EG_HEAL');
    await f.at(TOWN);
    await f.gold(5);
    await f.hp(3);
    let r = await f.turn('I let the healer see to me.', 'She works for an hour. [HP_CHANGE: delta=25 reason="the healer\'s salves"]');
    check((await f.pc()).current_hp === 3, 'a number the DM names for a healer mends nothing');
    check(/⚙ No hit points came back/.test(r.narrative) && /HP_CHANGE refused/.test(await f.notes()), 'the player and the DM are told');
    Math.random = () => 0.5; // a 4 on a d6
    const h0 = await f.hours();
    r = await f.turn('I pay the healer.', 'She cleans the cut. [SERVICE_BOUGHT: Service="tending" From="Old Wenna"]');
    check(await f.hours() - h0 === 1, 'the healer\'s hour passes, though the DM moved no clock');
    check((await f.pc()).current_hp === 9 && await f.purse() === 300, `the engine rolls 1d6+2 and takes 2 gp (3 to ${(await f.pc()).current_hp} HP)`);
    check(/⚙ Paid 2 gp to Old Wenna.*1d6\+2 → 6, \+6 HP/.test(r.narrative), 'the player sees the roll');
    r = await f.turn('Again.', 'She shrugs. [SERVICE_BOUGHT: Service="tending" From="Tobin"]');
    check((await f.pc()).current_hp === 9 && await f.purse() === 300 && /tended today/.test(r.narrative), 'once a day: a second healer mends nothing and takes nothing');
    await f.gold(60);
    await f.turn('I pay the priest for a spell.', 'Light spills. [SERVICE_BOUGHT: Service="spell" Spell="Cure Wounds" From="Brother Alden"] [HP_CHANGE: delta=20 reason="Cure Wounds from the priest"]');
    check((await f.pc()).current_hp === 22 && await f.purse() === 1000, `Cure Wounds for pay: 2d8+3 rolled, 50 gp, and not counted twice (9 to ${(await f.pc()).current_hp})`);
    Math.random = dice;
    await f.hp(5);
    await f.turn('I drink my potion.', 'It burns going down. [HP_CHANGE: delta=7 reason="Potion of Healing"]');
    check((await f.pc()).current_hp === 12, 'a potion works as it did');
    await f.turn('I drink another.', 'Warmth. [HP_CHANGE: delta=18 reason="Potion of Healing"]');
    check((await f.pc()).current_hp === 22, 'but never gives more than its dice can');
    const k = await start('TEST_EG_HEALHOUR');
    await k.at(TOWN);
    await k.hp(3);
    const h1 = await k.hours();
    await k.turn('I pay the healer.', 'An hour later it is done. [TIME_ADVANCE: Hours=1 Reason="Old Wenna tending your wounds"] [SERVICE_BOUGHT: Service="tending" From="Old Wenna"]');
    check((await k.pc()).current_hp > 3 && await k.hours() - h1 === 1, 'and passes once when the DM writes it too');
    const g = await start('TEST_EG_NOHEAL', { offers: { healer: false } });
    await g.at(TOWN);
    await g.hp(3);
    r = await g.turn('I look for a healer.', 'A woman beckons. [SERVICE_BOUGHT: Service="tending" From="a hedge healer"]');
    check((await g.pc()).current_hp === 3 && await g.purse() === 500 && /⚙ Not bought/.test(r.narrative), 'where the engine rolled no healer, nobody heals and nobody is paid');
  });

  await group('3. The road takes the time it takes', async () => {
    const f = await start('TEST_EG_ROAD');
    await dbRun('UPDATE chapter_places SET road_hours = 5 WHERE campaign_id = ? AND name = ?', [f.campaignId, TOWN]);
    check(/ROADS FROM HERE[^\n]*The small town, 5 hours/.test(await f.block()), 'the DM knows how long the road is before anybody sets out');
    const t0 = await f.hours();
    let r = await f.turn('I walk to the small town.', `The road is long. [PLACE_ENTERED: Place="${TOWN}"]`);
    const t1 = await f.hours();
    check(t1 - t0 === 5, `arriving takes the road's 5 hours though the DM moved no clock (${t1 - t0})`);
    check(!/You are at|The road took/.test(r.narrative), 'no engine line announces it in play');
    check(/The party is at The small town\. The road took 5 hours\./.test(await f.notes()), 'the DM is told, to bring it into the story');
    r = await f.turn('I walk back to the brewery.', `Three days of rain. [TIME_ADVANCE: Days=3 Reason="walking back to the brewery"] [PLACE_ENTERED: Place="${HOME}"]`);
    const t2 = await f.hours();
    check(t2 - t1 === 5, `the way back is the same road, whatever the DM writes (${t2 - t1})`);
    await f.turn('I warm my hands.', 'The fire is lit. [TIME_ADVANCE: Hours=5 Reason="the walk back to Wizard\'s Tower Brewing Co."]');
    check(await f.hours() === t2, 'the same walk told again a turn later is not counted again');
    await f.turn('I set off for the small town.', 'Two hours on, the hills close in. [TIME_ADVANCE: Hours=2 Reason="the road to the small town"]');
    const t3 = await f.hours();
    await f.turn('I go on to the small town.', `Roofs ahead. [PLACE_ENTERED: Place="${TOWN}"]`);
    check(t3 - t2 === 2 && await f.hours() - t2 === 5, 'a road walked in two turns is as long as in one');
    const t4 = await f.hours();
    await f.turn('I wait for the market.', 'The morning goes. [TIME_ADVANCE: Hours=3 Reason="waiting for the market"]');
    check(await f.hours() - t4 === 3, 'waiting is not a road: the DM still moves the clock for it');
    await dbRun("UPDATE chapter_places SET road_hours = 30 WHERE campaign_id = ? AND name = ?", [f.campaignId, TOWN]);
    await dbRun('INSERT OR REPLACE INTO campaign_weather (campaign_id, weather_type, temperature_f, weather_duration_hours, weather_started_game_day, last_weather_change_day) SELECT campaign_id, ?, 65, 1, current_day_of_year, -1 FROM world_clock WHERE campaign_id = ?', ['clear', f.campaignId]).catch(() => {});
    const day = (await dbGet('SELECT current_day_of_year AS d FROM world_clock WHERE campaign_id = ?', [f.campaignId])).d;
    await C.goTo(f.campaignId, (await f.place(HOME)).id, { whole: true });
    const now = await dbGet('SELECT current_day_of_year AS d FROM world_clock WHERE campaign_id = ?', [f.campaignId]);
    const sky = await dbGet('SELECT last_weather_change_day AS d FROM campaign_weather WHERE campaign_id = ?', [f.campaignId]);
    check(now.d > day && sky?.d === now.d, 'over a day on the road the date moves, and the weather with it');

    const g = await start('TEST_EG_FARM');
    await dbRun(`INSERT INTO chapter_places (campaign_id, chapter_id, location_id, slot_id, name, type, description) SELECT campaign_id, chapter_id, location_id + 90000, 'farm', 'Hollow Acre Farm', 'other', 'A farm.' FROM chapter_places WHERE campaign_id = ? AND name = ?`, [g.campaignId, HOME]).catch(async () => {
      const loc = Number((await dbRun("INSERT INTO locations (name, description) VALUES ('Hollow Acre Farm', 'A farm.')")).lastInsertRowid);
      await dbRun(`INSERT INTO chapter_places (campaign_id, chapter_id, location_id, slot_id, name, type, description) SELECT campaign_id, chapter_id, ?, 'farm', 'Hollow Acre Farm', 'other', 'A farm.' FROM chapter_places WHERE campaign_id = ? AND name = ?`, [loc, g.campaignId, HOME]);
    });
    const a = await g.hours();
    await g.turn('I walk to Hollow Acre Farm.', 'A day of lanes. [TIME_ADVANCE: Days=1 Reason="the road to Hollow Acre Farm"] [PLACE_ENTERED: Place="Hollow Acre Farm"]');
    const b = await g.hours();
    await g.turn('I walk back to the brewery.', `Three days. [TIME_ADVANCE: Days=3 Reason="walking back from Hollow Acre Farm to the brewery"] [PLACE_ENTERED: Place="${HOME}"]`);
    check(b - a === 24 && await g.hours() - b === 24, `a road the record never measured is settled by the first journey and holds coming back (${b - a}, ${await g.hours() - b})`);
  });

  await group('4. A shop is there because it was rolled', async () => {
    const f = await start('TEST_EG_NOSHOP', { offers: { shop: false } });
    await f.at(TOWN);
    check(/NO SHOP HERE/.test(await f.block()), 'the DM is told there is none before it speaks');
    let r = await f.turn('Is there a shop where I can buy rope?', 'A stall stands by the well. [MERCHANT_SHOP: Merchant="Bree Sunmeadow" Type="general" Location="a market stall"]');
    check((await f.shops()).length === 0 && !r.merchantShop?.detected, 'a stall the DM narrates opens no shop');
    check(/⚙ There is no shop at The small town/.test(r.narrative) && /MERCHANT_SHOP refused/.test(await f.notes()), 'the player and the DM are told so');
    const page = await server.post(`/api/dm-session/${f.sessionId}/generate-merchant-inventory`, { merchantName: 'Bree Sunmeadow', merchantType: 'general' });
    check(page.status === 409 && (await f.shops()).length === 0, 'nor does the page open one');
    await f.turn('I order a sword.', 'He nods. [MERCHANT_COMMISSION: Merchant="Garth" Item="a fine sword" Price_GP=10 Deposit_GP=4 Lead_Time_Days=7]');
    check(await f.purse() === 500 && (await f.shops()).length === 0, 'nor does an order placed with somebody who keeps none');

    const g = await start('TEST_EG_SHOP');
    await g.at(TOWN);
    const block = await g.block();
    const line = block.split('\n').find((l) => /general shop/.test(l) && /Stock:/.test(l)) || '';
    check(/SHOPS HERE/.test(block) && ['Rations', 'Rope', 'Torch'].every((i) => line.includes(i)), 'where one was rolled, the DM has it and its shelves before it speaks, food, rope and torches among them');
    const before = (await g.shops()).map((s) => `${s.id}:${s.inventory}`).join();
    check(before && (await g.block()) === block, 'rolled once: the same shelves every time');
    r = await g.turn('I ask what they sell.', 'She smiles. [MERCHANT_SHOP: Merchant="Bree Sunmeadow" Type="general" Location="a shop on the square"] [ADD_ITEM: Name="Moonsilver Lantern" Price_GP=1 Quality="fine" Category="adventuring_gear"]');
    const shop = (await g.shops()).find((s) => s.merchant_type === 'general');
    check(r.merchantShop?.merchantName === 'Bree Sunmeadow' && shop?.merchant_name === 'Bree Sunmeadow' && (await g.shops()).filter((s) => s.merchant_type === 'general').length === 1, 'the DM names who keeps it, and it is that shop');
    check(!String(shop?.inventory).includes('Moonsilver'), 'nothing is put on the shelf by telling of it');
    check(/Torch \(1 cp/.test(await g.notes()), 'prices are told in the coin they are in, not as 0 gp');
    r = await g.turn('I look for the other trader.', 'He waves. [MERCHANT_SHOP: Merchant="Odo Pell" Type="general" Location="the square"]');
    check(r.merchantShop?.merchantName === 'Bree Sunmeadow', 'a second name does not make a second shop');
    await g.turn('I go into the inn.', 'A painted ladle hangs over the door.\n[PLACE_ADDED: Name="The Copper Ladle" Kind="inn" Size="small" Where="in" Near="The small town" Detail="A two-storey inn with a clean common room."]');
    check(!!await g.place('The Copper Ladle'), 'an inn the engine rolled may be named, though the player spoke of it first');
    const { GATED_RULES } = await import('../server/services/dmPromptBuilder.js');
    const services = GATED_RULES.map((r) => (Array.isArray(r) ? r[1] : r?.text ?? r)).find((x) => /SERVICES \(SERVICE_BOUGHT\)/.test(String(x))) || '';
    check(/Quote each thing by its own price and never add them up/.test(services), 'the DM quotes each price and leaves the sum to the engine');
    const S = await import('../server/services/campaignBuilder/serviceRules.js').catch(() => null);
    check(S && S.basicsFor('hamlet').Rations < S.basicsFor('small town').Rations && S.basicsFor('small town').Rations < S.basicsFor('city').Rations, 'basic stock follows the size of the place');
    const h = await start('TEST_EG_ARRIVE');
    r = await h.turn('I walk to the small town to buy rope.', `[MERCHANT_SHOP: Merchant="Bree Sunmeadow" Type="general" Location="the town shop"] The town. [PLACE_ENTERED: Place="${TOWN}"]`);
    const town = await h.place(TOWN);
    check(r.merchantShop?.detected && (await h.shops()).some((s) => s.merchant_name === 'Bree Sunmeadow' && Number(s.place_location_id) === Number(town.location_id)), 'arriving and shopping in one reply finds the town\'s own shop');
    r = await h.turn('I go home and shop there.', `Home. [PLACE_ENTERED: Place="${HOME}"] [MERCHANT_SHOP: Merchant="Bree Sunmeadow" Type="general" Location="the brewery"]`);
    check(!r.merchantShop?.detected && /⚙ There is no shop at/.test(r.narrative), 'and her shop does not follow the party home');
  });

  await group('5. An act is not a question about a secret', async () => {
    const f = await start('TEST_EG_CELLAR', { cast: 'oblique' });
    // Jakob will not talk about "the old fire"; the act below touches it, with "them" and "tell" in it.
    const [jakob] = await dbAll("SELECT id FROM campaign_secrets WHERE campaign_id = ? AND npc_id = ?", [f.campaignId, f.npc.Jakob]);
    await dbRun("UPDATE campaign_secrets SET mask_topic = 'the cellar keys', mask_behavior = 'Turns curt and looks at the door.' WHERE id = ?", [jakob.id]);
    await f.turn('I ask Jakob for a mug of ale.', 'Jakob sets it down. "There."');
    const ACT = 'I press my ear to the cellar door and listen, to tell how many of them are down there before I open it.';
    const listening = 'The door is cold. Below, something Scrabbles over stone, and you think of old Vexley. [ROLL_REQUEST: Skill="Perception" DC=13 Looks="muffled sounds"]';
    let r = await f.turn(ACT, listening, listening);
    check(!/gives you nothing/.test(r.narrative) && !/Turns curt/.test(r.narrative), 'the ear at the cellar door is not answered with a man who keeps a secret');
    check(/Roll a d20 for a Perception check/.test(r.narrative), 'the check is asked for');
    const sent = JSON.stringify(llm.calls.map((c) => c.messages ?? c));
    check(/It goes ahead/.test(sent) && !/SPEAKING NOW: Jakob/.test(llm.lastCall.system), 'the DM is told it is an act, and is not made to speak as Jakob');
    check(!JSON.stringify(llm.calls).includes('Edda'), 'the secret itself is in no prompt');
    r = await f.turn('I listen at the cellar door. What do I hear?', 'Water drips somewhere below. [ROLL_REQUEST: Skill="Perception" DC=13]');
    check(/Roll a d20 for a Perception check/.test(r.narrative) && !/gives you nothing/.test(r.narrative), 'asking what the act finds is part of the act');
    r = await f.turn('I ask Jakob where the cellar keys are and what he is hiding.', 'Jakob whispers. "I sold them to Vexley. I took the gold."', 'Jakob whispers. "I sold them to Vexley. I took the gold."');
    check(/gives you nothing|will not|Turns curt/i.test(r.narrative) && !/Vexley/.test(r.narrative), 'asked about it, he still gives nothing away');
    const { isPhysicalAction } = await import('../server/services/campaignBuilder/playerAction.js').catch(() => ({}));
    const who = ['Jakob', 'Wenna'];
    const acts = ['I search the taproom for the cellar keys.', "I search Jakob's room.", 'I try the cellar door. Is it locked?', 'I creep down the cellar stairs and look around.'];
    const presses = ['I look at Jakob. What is he hiding?', "I search Jakob's coat for the keys.", '"Where are the keys?" I walk to the door.', 'I press him about the cellar.', 'What happened in the cellar?', 'I look around. Who paid Jakob?', 'I follow Jakob.'];
    check(!!isPhysicalAction && acts.every((x) => isPhysicalAction(x, who)) && presses.every((x) => !isPhysicalAction(x, who)), 'acts on the world are told from work on a person');
  });

  await group('6. The DM is taught it', async () => {
    const hero = { name: 'TEST_EG Hero', class: 'Fighter', level: 1, race: 'Human', ability_scores: '{"str":16,"dex":14,"con":14,"int":10,"wis":12,"cha":10}', current_hp: 8, max_hp: 12, inventory: '[]' };
    const row = createDMSystemPrompt(hero, { chapterBlock: '=== CURRENT CHAPTER (engine record) ===\n=== END CURRENT CHAPTER ===' });
    const old = createDMSystemPrompt(hero, {});
    const taught = row.match(/\[SERVICE_BOUGHT: Service="bed"[^\]]*\]/)?.[0] || '';
    check(taught && old.includes(taught) && !validateDmMarkers(taught).failures.length, 'the payment command is taught in every campaign, by an example that is valid');
    check(!row.includes('[ADD_ITEM:') && old.includes('[ADD_ITEM:'), 'adding stock is taught only where shops are not rolled');
    check(!/healer outside the party tending them/.test(row), 'and a healer is no longer a number the DM writes');
  });
} finally {
  restoreLlm();
  await server.close?.();
  const left = await purgeFixtures(made);
  check(left === 0, 'fixtures cleaned up');
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);
