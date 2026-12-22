// tests/martial-feats-playable.test.js — manual-playable stages 1, 2 and 4:
// the feat data, the picker, both save routes (the closed back door), the
// sheet and the DM prompt. Test characters are invented.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-martial-play-')));
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
const svc = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);
const { initDatabase, dbGet, dbRun } = await svc('server/database.js');
await initDatabase();
const { default: CATALOG, MARTIAL_FEATS } = await svc('client/src/data/featCatalog.js');
const { MARTIAL_FEAT_DATA, FEATURES } = await svc('server/data/martialFeatMechanics.js');
const { getFeatEffect } = await svc('server/data/featRegistry.js');
const { getXPToNextLevel } = await svc('server/config/levelProgression.js');
const { mountClient } = await svc('tests/helpers/clientHarness.js');

let passed = 0; let failed = 0;
const J = JSON.stringify;
const eq = (a, b, msg) => { try { assert.deepStrictEqual(a, b); passed++; } catch { failed++; console.error(`FAIL: ${msg} | got ${J(a)}, want ${J(b)}`); } };
const ok = (c, msg) => eq(!!c, true, msg);
async function group(name, fn) { console.log(`== ${name}`); try { await fn(); } catch (e) { failed++; console.error(`FAIL: ${name} threw: ${e.stack}`); } }

await group('Data: 53 general feats, every feature classified', async () => {
  const all = Object.values(MARTIAL_FEATS);
  eq([all.length, all.filter((f) => f.group === 'weapon').length, all.filter((f) => f.group === 'weapon_pair').length], [53, 37, 16], '37 weapon feats and 16 styles');
  ok(all.every((f) => f.category === 'General' && f.minLevel === 4 && f.abilityIncrease.choice.length), 'General, level 4, a +1');
  for (const [key, f] of MARTIAL_FEAT_DATA) {
    eq(Object.keys(FEATURES[key]).sort(), f.features.map((x) => x.split(':')[0]).sort(), `${f.name}: every feature is classified`);
    ok(getFeatEffect(f.name), `${f.name} is in the registry`);
    for (const [n, x] of Object.entries(FEATURES[key])) ok(['engine', 'part', 'dm'].includes(x.run) && (x.run === 'engine' || x.dm), `${n}: nothing is left silent`);
  }
  ok(!/homebrew|nardo|manual of|source/i.test(J(MARTIAL_FEATS)), 'the player reads no source or ruleset name');
});

const app = express();
app.use(express.json());
app.use('/api/character', (await svc('server/routes/character.js')).default);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
async function req(method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : J(body) });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const SC = { str: 15, dex: 12, con: 12, int: 10, wis: 12, cha: 10 };
async function at(name, cls, level, scores = SC, extra = {}) {
  const id = (await req('POST', '/api/character', { name, class: cls, race: 'human' })).json.id;
  await dbRun(`UPDATE characters SET level = ?, experience = ?, max_hp = 28, current_hp = 28, ability_scores = ?, class_levels = ?, creation_phase = 'active' WHERE id = ?`,
    [level, getXPToNextLevel(level) || 0, J(scores), J([{ class: cls, level, subclass: null }]), id]);
  for (const [k, v] of Object.entries(extra)) await dbRun(`UPDATE characters SET ${k} = ? WHERE id = ?`, [v, id]);
  return id;
}
const up = (id, cls, feat, ability, more = {}) => req('POST', `/api/character/level-up/${id}`, { selectedClass: cls, hpRoll: 'average', ...more, asiChoice: { type: 'feat', feat, featName: CATALOG[feat]?.name || feat, featAbilityChoice: ability } });
const row = (id) => dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const holds = async (id, key) => JSON.parse((await row(id)).feats || '[]').some((f) => f.key === key);

await group('Level-up route', async () => {
  const f = await at('Orrin Vale', 'Fighter', 3);
  eq((await up(f, 'Fighter', 'longsword_mastery', 'cha')).status, 400, 'an ability the feat does not offer');
  const good = await up(f, 'Fighter', 'longsword_mastery', 'str');
  eq([good.status, JSON.parse((await row(f)).ability_scores).str, await holds(f, 'longsword_mastery')], [200, 16, true], `a fighter takes it: +1 Strength ${good.json?.error || ''}`);
  const w = await at('Mirel Ash', 'Wizard', 3);
  const no = await up(w, 'Wizard', 'anvil_of_thunder_style', 'str');
  eq([no.status, (await row(w)).level], [400, 3], 'a wizard without the weapon proficiencies is refused, and nothing changes');
  const low = await at('Low Fen', 'Fighter', 2);
  await up(low, 'Fighter', 'longsword_mastery', 'str', { subclass: 'Champion' });
  eq(await holds(low, 'longsword_mastery'), false, 'not at level 3');
  eq((await up(await at('Odd Fen', 'Fighter', 3), 'Fighter', 'made_up_feat', 'str')).status, 400, 'a feat on no list');
});

await group('Update and create routes: the back door is shut for every feat', async () => {
  const w = await at('Sela Wren', 'Wizard', 4);
  const put = (id, feats) => req('PUT', `/api/character/${id}`, { feats: J(feats) });
  const LSM = { key: 'longsword_mastery', name: 'Longsword Mastery', abilityChoice: 'str' };
  const ANVIL = { key: 'anvil_of_thunder_style', name: MARTIAL_FEAT_DATA.get('anvil_of_thunder_style').name, abilityChoice: 'str' };
  eq([(await put(w, [ANVIL])).status, await holds(w, 'anvil_of_thunder_style')], [400, false], 'no training');
  const l3 = await at('Early Fen', 'Fighter', 3);
  eq([(await put(l3, [LSM])).status, await holds(l3, 'longsword_mastery')], [400, false], 'nor below level 4');
  eq((await put(w, [ANVIL.name])).status, 400, 'nor as a bare name');
  eq((await put(w, [{ key: 'great_weapon_master', name: 'Great Weapon Master', abilityChoice: 'dex' }])).status, 400, 'a book feat with a wrong ability');
  eq((await put(w, [{ key: 'boon_of_fate', name: 'Boon of Fate' }])).status, 400, 'an epic boon at level 4');
  const f = await at('Dorn Hale', 'Fighter', 4);
  eq([(await put(f, [LSM])).status, await holds(f, 'longsword_mastery')], [200, true], 'met prerequisites are accepted');
  eq((await put(f, [LSM])).status, 200, 'saving what is already held is not judged again');
  eq((await req('POST', '/api/character', { name: 'New Fen', class: 'Wizard', race: 'human', level: 1, feats: J([LSM]) })).status, 400, 'nor on create');
});

await group('The picker on the page', async () => {
  const open = async (cls, level = 3) => {
    const id = await at(`Pick ${cls}${level}`, cls, level);
    const character = await row(id);
    const page = await mountClient('components/LevelUpPage.jsx', { character, onLevelUp() {}, onBack() {} }, async (c) => (await req(c.method, c.path, c.body)).json);
    const tile = await page.until(() => [...page.document.querySelectorAll('.class-option.existing')].find((b) => b.textContent.includes(cls)));
    tile?.click();
    if (await page.until(() => page.button('Take a Feat') || page.button('Feat'))) (page.button('Take a Feat') || page.button('Feat')).click();
    const opt = await page.until(() => page.document.querySelector('option[value="longsword_mastery"]'));
    return { page, opt, id };
  };
  const f = await open('Fighter');
  ok(f.opt && !f.opt.disabled, 'a fighter reaching level 4 is offered Longsword Mastery');
  if (f.opt) {
    f.page.type(f.opt.closest('select'), 'longsword_mastery');
    ok(await f.page.sees('Hand and a Half'), 'and reads what it does');
  } else console.error(f.page.text().slice(0, 600));
  f.page.close();
  const w = await open('Wizard');
  const anvil = w.page.document.querySelector('option[value="anvil_of_thunder_style"]');
  ok(anvil?.disabled && /requires proficiency/.test(anvil.textContent), `a wizard sees the pair style closed, and why (${anvil?.textContent})`);
  w.page.close();
});

await group('The sheet and the quick reference', async () => {
  const id = await at('Hessa Dunmore', 'Fighter', 5, SC, { feats: J([{ key: 'greatclub_mastery', name: 'Greatclub Mastery', abilityChoice: 'str' }, { key: 'maul_mastery', name: 'Maul Mastery', uses: { used: 1, reset: 'short' } }]), equipment: J({ mainHand: { name: 'Greatclub' } }), armor_class: 11 });
  const answer = async (c) => (/^\/api\/character\/\d+$/.test(c.path) ? (await req('GET', c.path)).json : { status: 404, body: {} });
  const character = (await req('GET', `/api/character/${id}`)).json;
  eq([character.feat_combat.ac, character.feat_combat.mainHand.damage], [12, '1d8+1d8+2 bludgeoning'], 'the server states AC and damage');
  const plain = (await req('GET', `/api/character/${await at('Plain Fen', 'Fighter', 5)}`)).json;
  ok(!('feat_combat' in plain), 'nothing is added for anybody else');
  const sheet = await mountClient('components/CharacterSheet.jsx', { character, onBack() {} }, answer);
  await sheet.until(() => sheet.$('.vital-value.large'));
  ok([...sheet.document.querySelectorAll('.vital-stat')].some((e) => e.textContent === 'Armor Class12'), 'AC 12 on the sheet');
  await sheet.click('Features');
  ok(await sheet.sees('Wooden Whallop'), 'the feat and its features are listed');
  ok(await sheet.sees('2 of 3 uses left until a short or long rest'), 'with the uses left');
  ok(!/homebrew|nardo|manual of martial/i.test(sheet.text()), 'no source named');
  await sheet.click('Equipment');
  ok(await sheet.sees('1d8+1d8+2 bludgeoning'), 'the damage the fight uses');
  sheet.close();
  const quick = await mountClient('components/QuickReferencePanel.jsx', { character, onClose() {}, spellSlots: null }, answer);
  ok(await quick.sees('1d8+1d8+2 bludgeoning') && await quick.sees('AC: 12'), 'quick reference: damage and AC');
  const tab = await quick.until(() => ['Abilities', 'Features', 'Traits', 'Skills'].map((l) => quick.button(l)).find(Boolean));
  tab?.click();
  ok(await quick.sees('Tested Timber'), 'and the feat text');
  quick.close();
});

await group('The DM prompt', async () => {
  const { createDMSystemPrompt } = await svc('server/services/dmPromptBuilder.js');
  const c = await row(await at('Tam Reeve', 'Fighter', 5, SC, { feats: J([{ key: 'longsword_mastery', name: 'Longsword Mastery' }, { key: 'maul_mastery', name: 'Maul Mastery' }]), equipment: J({ mainHand: { name: 'Longsword' } }) }));
  const text = createDMSystemPrompt(c, {}, null);
  ok(/FEAT EFFECTS/.test(text) && text.includes('Hand and a Half'), 'the feat effects are there');
  ok(text.includes('Use="Sword of the Body"') && text.includes('Maul Mastery: 3/3 uses left'), 'with how each is marked and the uses left');
  ok(!/Nardo|Manual of Martial/i.test(text), 'and no ruleset name');
});

server.close();
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);
