// arcana-items-creatures (Zach 2026-12-27): the nineteen creatures of Arcana Unleashed, Chapter 6,
// and the Living Spells made from any other spell.
import { check, companion, dbAll, dbGet, dbRun, fight, finish, group, hero, safeParse, svc, withDice, withFaces } from './helpers/reviewFight.js';

const { ARCANA_CREATURES, livingSpell } = await import('../server/data/arcanaCreatures.js');
const { BESTIARY_ENTRIES } = await import('../server/data/bestiaryData.js');
const { lookupSpell, SPELL_CATALOG } = await import('../server/data/spellCatalog.js');
const { MONSTERS, BESTIARY_KEYS } = await svc('campaignBuilder/catalogs');
const { bestiaryDigestLine, lookupBestiaryFull, conditionImmunityMatch, damageAdjustmentFor } = await svc('bestiaryLookupService');
const { assignEncounter, catalogFromEntries } = await svc('dungeonContentService');
const E = await svc('enemyEconomyService');
for (const s of ['combatMarkerService', 'spellCastService']) await svc(s);
const PRINTED = {
  'abjurer archmage': [198, 16, '15', 13000, 18], 'conjurer archmage': [225, 16, '15', 13000, 18], 'diviner archmage': [176, 16, '15', 13000, 18],
  'enchanter archmage': [214, 16, '15', 13000, 18], 'evoker archmage': [214, 16, '15', 13000, 18], 'illusionist archmage': [220, 16, '15', 13000, 18],
  'necromancer archmage': [225, 16, '15', 13000, 18], 'transmuter archmage': [220, 16, '15', 13000, 18], baelnorn: [255, 18, '18', 20000, 19],
  darkenbeast: [60, 15, '4', 1100], 'groundling grunt': [45, 14, '1', 200], 'groundling stalker': [52, 15, '2', 450], 'groundling slayer': [58, 15, '3', 700],
  'living thunderwave': [30, 15, '1', 200, 13], 'living vitriolic sphere': [76, 15, '5', 1800, 15], 'living cone of cold': [105, 15, '7', 2900, 16], spellguard: [105, 20, '5', 1800],
  taisus: [310, 18, '19', 22000, 21], venger: [202, 19, '17', 18000, 19],
};
const average = (dice) => dice.split(/(?=[+-])/).reduce((s, t) => { const m = /(\d+)d(\d+)/.exec(t); return s + (m ? m[1] * (Number(m[2]) + 1) / 2 : Number(t)); }, 0);
const mod = (x) => Math.floor((x - 10) / 2);

await group('The blocks, against the page', async () => {
  check(Object.keys(ARCANA_CREATURES).sort().join() === Object.keys(PRINTED).sort().join(), 'the nineteen of the chapter, and no others');
  for (const [key, [hp, ac, cr, xp, dc]] of Object.entries(PRINTED)) {
    const e = BESTIARY_ENTRIES[key];
    check(e.hp === hp && e.ac === ac && e.cr === cr && e.xp === xp && e.spellcasting?.dc === dc, `${e.name}: ${hp} HP, AC ${ac}, CR ${cr}${dc ? `, DC ${dc}` : ''}`);
    check(Math.floor(average(e.hitDice)) === hp, `its Hit Dice average ${hp}`);
    const [, n, s] = /(\d+)d(\d+)/.exec(e.hitDice);
    check(Number(e.hitDice.split('+')[1]) === n * mod(e.abilities.con) && s === { Medium: '8', 'Medium or Small': '8', Large: '10', Huge: '12' }[e.size], 'Hit Dice of its size, with its Constitution');
    const pb = Math.max(2, 1 + Math.ceil(Number(cr) / 4));
    check(Object.entries(e.saves).every(([a, v]) => v === mod(e.abilities[a]) + pb), 'each save is the ability and the proficiency');
    if (!dc) { check(!e.spellcasting && !e.provisional && (await lookupBestiaryFull(e.name)).name === e.name, 'no spells of its own, found by name'); continue; }
    if (e.livingSpell) { check(dc === 8 + pb + mod(e.abilities.con) && e.spellcasting.attackBonus === e.actions.find((a) => a.name === 'Magical Strike').attackBonus && lookupSpell(e.livingSpell), 'its DC, its attack bonus and its spell'); continue; }
    const cast = { Intelligence: 'int', Charisma: 'cha' }[e.spellcasting.ability];
    check(dc === 8 + pb + mod(e.abilities[cast]), 'the DC is its casting ability\'s');
    check(e.spellcasting.daily.flatMap((g) => g.spells).every((x) => lookupSpell(x)), 'every spell is in the spell list');
    check((await lookupBestiaryFull(e.name)).name === e.name && !e.provisional && Array.isArray(e.actions), 'found by name');
  }
  const swings = [['abjurer archmage', 0, 27], ['conjurer archmage', 0, 27], ['diviner archmage', 0, 24], ['enchanter archmage', 0, 21], ['taisus', 0, 20], ['taisus', 1, 16], ['venger', 0, 14], ['venger', 1, 10],
    ['evoker archmage', 0, 27], ['illusionist archmage', 0, 21], ['necromancer archmage', 0, 21], ['transmuter archmage', 0, 27], ['baelnorn', 0, 31], ['darkenbeast', 0, 12], ['groundling grunt', 0, 7, 0],
    ['groundling stalker', 0, 12, 0], ['groundling slayer', 0, 12], ['living thunderwave', 0, 6, 0], ['living vitriolic sphere', 0, 21], ['living cone of cold', 0, 27], ['spellguard', 0, 8], ['spellguard', 1, 7],
    ['baelnorn', 0, 10, 2], ['groundling grunt', 0, 7, 1], ['groundling stalker', 0, 14, 1], ['groundling slayer', 0, 5, 2], ['groundling slayer', 1, 7, 2], ['spellguard', 0, 14, 2]];
  check(swings.every(([k, i, avg, at = 1]) => Math.floor(average(BESTIARY_ENTRIES[k].actions[at].damage[i].dice)) === avg), 'every attack\'s dice average what the page prints');
  check(BESTIARY_ENTRIES.archmage.cr === '12' && BESTIARY_ENTRIES.archmage.hp === 99, 'the Archmage of the Monster Manual stands beside them, untouched');
});

await group('What the pages settle, and what they do not', async () => {
  const censure = BESTIARY_ENTRIES.venger.legendaryActions[0].damage[0];
  check(!BESTIARY_ENTRIES.venger.unconfirmed && censure.dice === '4d6' && censure.type === 'Psychic', 'Booming Censure is 4d6 Psychic (Zach, 2026-12-27)');
  check(['groundling grunt', 'groundling stalker', 'groundling slayer'].every((k) => BESTIARY_ENTRIES[k].saves.con === 4), 'the Slayer\'s Constitution save is +4, like the other two (Zach, 2026-12-28)');
  check(Object.values(BESTIARY_ENTRIES).every((e) => !e.unconfirmed), 'nothing is left in doubt');
  const sk = BESTIARY_ENTRIES['illusionist archmage'].skills;
  check(!('history' in sk) && sk.arcana === 15 && sk.stealth === 8 && BESTIARY_ENTRIES['evoker archmage'].skills.history === 10, 'the Illusionist\'s page lists no History');
  check(BESTIARY_ENTRIES.darkenbeast.origins.length === 6, 'the six origins of a darkenbeast');
});

await group('Who is dealt', async () => {
  const pooled = (k) => MONSTERS.some((m) => m.key === k);
  check(['abjurer archmage', 'conjurer archmage', 'diviner archmage', 'enchanter archmage', 'evoker archmage', 'illusionist archmage', 'necromancer archmage', 'transmuter archmage', 'taisus', 'darkenbeast', 'groundling grunt', 'groundling stalker', 'groundling slayer',
    'living thunderwave', 'living vitriolic sphere', 'living cone of cold', 'spellguard'].every(pooled), 'the kinds are in the pools');
  check(!pooled('baelnorn') && BESTIARY_KEYS.includes('baelnorn') && /714 DR/.test(BESTIARY_ENTRIES.baelnorn.placed), 'a Baelnorn is placed by hand, whatever the year: no pool backdates the ruin of Myth Drannor');
  check(!pooled('venger') && BESTIARY_KEYS.includes('venger'), 'Venger is one person: an adventure can name him, no room is filled with him');
  const catalog = catalogFromEntries(BESTIARY_ENTRIES);
  const room = assignEncounter({ key: 'r', encounterBudgetXp: 40000 }, { catalog, pickFn: (l) => l[0] });
  check(room.monsters[0].key === 'taisus' && !room.monsters.some((m) => ['venger', 'baelnorn'].includes(m.key)), 'the richest room there is holds a Taisus and no Venger');
  check(assignEncounter({ key: 'r', encounterBudgetXp: 199 }, { catalog, pickFn: (l) => l[0] }).monsters.every((m) => !ARCANA_CREATURES[m.key]), 'and none of them where the budget is too small');
});

await group('What the DM is told', async () => {
  const a = bestiaryDigestLine(BESTIARY_ENTRIES['abjurer archmage']);
  check(/Banishing Blast \(Recharge 6\) \(Each creature/.test(a) && /2\/day: Fireball \(level 7\)/.test(a) && /3\/day, as a reaction: Counterspell/.test(a), 'a new book: the powers are told in full, the spells with their counts');
  const ev = bestiaryDigestLine(BESTIARY_ENTRIES['evoker archmage']);
  check(/recharge 5–6 \(the engine rolls it at the start of its turn\), 2 castings in the one action: Fireball, Ice Storm, Lightning Bolt/.test(ev), 'the Barrage, and who rolls for it');
  const b = bestiaryDigestLine(BESTIARY_ENTRIES.baelnorn);
  check(/once between its turns, as a legendary action: Fear/.test(b) && /never that city's ruins/.test(b) && /22,000 XP/.test(b), 'the Baelnorn, with its glance, its lair and its era');
  check(/also 2d6 Poison/.test(bestiaryDigestLine(BESTIARY_ENTRIES['groundling slayer'])) && /also 3d6 Fire/.test(bestiaryDigestLine(BESTIARY_ENTRIES.venger)), 'a second kind of damage is told, since the engine rolls the first');
  check(/Via="Darkenbeast"/.test(bestiaryDigestLine(BESTIARY_ENTRIES.darkenbeast)), 'how a stored spell is let go');
  const lich = bestiaryDigestLine(BESTIARY_ENTRIES.archmage);
  check(/Traits: Magic Resistance\./.test(lich) && /attack \+9; spells/.test(lich), 'an older block reads as it did');
});

await group('In a fight: initiative, immunities, resistance', async () => {
  const f = await hero({ level: 18, hp: 300, maxHp: 300 });
  const r = await withDice(0.5, () => f.mark('COMBAT_START', { Enemies: 'Taisus, Venger, Abjurer Archmage' }));
  const st = safeParse((await dbGet('SELECT turn_order_json FROM combat_turn_state WHERE session_id = ? ORDER BY encounter_seq DESC', [f.sessionId]))?.turn_order_json, null) || r.turnOrder || [];
  const bonus = Object.fromEntries(st.map((x) => [x.name, x.modifier]));
  check(bonus.Taisus === 10 && bonus.Venger === 17 && bonus['Abjurer Archmage'] === 8, `the printed initiative: ${JSON.stringify(bonus)}`);
  const row = await dbGet("SELECT * FROM combat_enemies WHERE session_id = ? AND name = 'Venger'", [f.sessionId]);
  check(row.max_hp === 202 && row.armor_class === 19 && row.attack_bonus === 11, 'the block fills his numbers');
  check(damageAdjustmentFor(BESTIARY_ENTRIES.venger, 'fire').resistant && damageAdjustmentFor(BESTIARY_ENTRIES['abjurer archmage'], 'psychic').immune && conditionImmunityMatch(BESTIARY_ENTRIES.taisus.conditionImmunities, 'exhaustion_2'), 'and what they shrug off is shrugged off');
  const { legendaryMax } = await svc('legendaryResistanceService');
  check(legendaryMax({ stats_json: JSON.stringify(BESTIARY_ENTRIES.taisus) }) === 4 && legendaryMax({ stats_json: JSON.stringify(BESTIARY_ENTRIES.venger) }) === 3, 'four Legendary Resistances, and three');
});

await group('Their spells are counted by the day, with no slot', async () => {
  const f = await hero({ level: 18, hp: 400, maxHp: 400 });
  const g = await fight(f, [{ name: 'Enchanter Archmage', hp: 214, stats: BESTIARY_ENTRIES['enchanter archmage'] }], { first: 'enemy' });
  const foe = g.foes[0];
  const cast = (Spell, more = {}) => f.mark('ENEMY_CAST', { Enemy: 'Enchanter Archmage', Spell, Target: 'Player', ...more });
  const round = async () => { await f.setCfg({ pendingRoll: null, pendingEnemySpell: null, pendingSaves: null }); await g.next(); await g.next(); };
  const one = await cast('Fireball', { Level: '3' });
  check(one.success && one.level === 7 && one.dc === 18, `Fireball at level 7, whatever was written: ${one.reason || one.dc}`);
  await round();
  check((await cast('Fireball')).success, 'a second');
  await round();
  const third = await cast('Fireball');
  check(third.success === false && /no use of Fireball left today/.test(third.reason), third.reason);
  const hold = await cast('Hold Person');
  check(hold.success, `a refused cast cost it nothing, and Duplicitous Magic is a bonus action: ${hold.reason || 'cast'}`);
  const geas = await E.castEnemySpell(f.sessionId, g.seq, foe.key, foe.id, 'Enchanter Archmage', 'Modify Memory', 5);
  check(!geas.error, 'so the action is still there');
  await round();
  check((await E.castEnemySpell(f.sessionId, g.seq, foe.key, foe.id, 'Enchanter Archmage', 'Sleep', 1)).usesLeft === 0, 'Charm Person, Hold Person and Sleep share the two');
  await round();
  check(/no use of Charm Person/.test((await E.castEnemySpell(f.sessionId, g.seq, foe.key, foe.id, 'Enchanter Archmage', 'Charm Person', 1)).error || ''), 'and then there are none');
  const slots = await E.getEnemySlots(foe.id);
  check(Object.keys(slots).every((k) => k.startsWith('day:')), JSON.stringify(slots));
  check((await E.restoreEnemySlot(foe.id, 7)).restored === false, 'a countered use of the day is gone: only a slot comes back');
  check((await E.castEnemySpell(f.sessionId, g.seq, foe.key, foe.id, 'Enchanter Archmage', 'Detect Magic', 1)).usesLeft === null, 'at will is without end');
});
await group('Two of a kind keep their own counts', async () => {
  const f = await hero({ level: 18 });
  await withDice(0.5, () => f.mark('COMBAT_START', { Enemies: 'Diviner Archmage, Diviner Archmage' }));
  const rows = await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? ORDER BY id', [f.sessionId]);
  check(rows.length === 2 && rows.every((r) => r.max_hp === 176), rows.map((r) => r.name).join(', '));
  const day = await E.dailySpell(rows[1].name, 'Scrying');
  check(day?.n === 2, 'the second is known for what it is');
  await E.spendDaily(rows[1].id, day); await E.spendDaily(rows[1].id, day);
  check(!(await E.spendDaily(rows[1].id, day)).ok && (await E.spendDaily(rows[0].id, day)).ok, 'and what one has spent the other has not');
});
await group('Counterspell or Shield, three a day between them', async () => {
  const f = await hero({ level: 18 });
  const g = await fight(f, [{ name: 'Diviner Archmage', hp: 176, stats: BESTIARY_ENTRIES['diviner archmage'] }]);
  const foe = g.foes[0];
  const { fireEnemyCounter } = await svc('enemySpellService');
  const counter = { deferred: true, enemyId: foe.id, enemyName: 'Diviner Archmage', level: 3 };
  await E.spendDaily(foe.id, await E.dailySpell('Diviner Archmage', 'Shield'));
  check((await E.castEnemySpell(f.sessionId, g.seq, foe.key, foe.id, 'Diviner Archmage', 'Counterspell', 3, { reaction: true, deferSlot: true })).usesLeft === 2, 'held ready, it costs nothing yet');
  check((await fireEnemyCounter(f.sessionId, g.seq, counter)).fired, 'it fires');
  await E.spendDaily(foe.id, await E.dailySpell('Diviner Archmage', 'Shield'));
  const spent = await fireEnemyCounter(f.sessionId, g.seq, counter);
  check(!spent.fired, `and the fourth does not: ${spent.reason}`);
});
const T = await svc('creatureTraitService');
const PA = await svc('partyAttackService');
const { rollEnemySave } = await svc('enemySpellService');
const { addCondition } = await svc('conditionService');
const { hasReactionAvailable } = await svc('reactionService');
const block = (k, more = {}) => ({ name: BESTIARY_ENTRIES[k].name, hp: BESTIARY_ENTRIES[k].hp, ac: BESTIARY_ENTRIES[k].ac, stats: BESTIARY_ENTRIES[k], ...more });
const clear = (f) => f.setCfg({ pendingRoll: null, pendingEnemySpell: null, pendingSaves: null, pendingEnemySpellEffect: null });
const notices = async (f) => ((await f.cfg()).pendingDmNotices || []).join(' | ');

await group('Magic Resistance: two dice against magic, one against a shove, for every creature that has it', async () => {
  const f = await hero({ level: 10, cls: 'Wizard', scores: { int: 18 } });
  const g = await fight(f, [block('evoker archmage'), block('archmage'), { name: 'Bandit', hp: 11 }]);
  const save = async (i, what, opts) => rollEnemySave(f.sessionId, g.seq, await g.foes[i].row(), 'wis', 15, what, opts);
  const two = await withFaces([[3, 20], [17, 20]], () => save(0, 'Hold Person'));
  check(two.dice.length === 2 && two.takenDie === 17 && two.success, 'an Evoker takes the better of 3 and 17');
  check((await withFaces([[3, 20], [17, 20]], () => save(1, 'Hold Person'))).takenDie === 17, 'and so does the Archmage of the Monster Manual, who has had the trait all along');
  check((await withFaces([[3, 20], [17, 20]], () => save(2, 'Hold Person'))).dice.length === 1, 'a Bandit has no such luck');
  check((await withFaces([[3, 20], [17, 20]], () => save(0, 'a shove'))).dice.length === 1, 'a shove is not magic');
  check((await withFaces([[3, 20], [17, 20]], () => save(0, 'Counter of my own', { magical: true }))).dice.length === 2, 'magic that is no spell of the list is still magic');
  check((await withFaces([[3, 20], [17, 20]], () => save(0, 'Hold Person', { disadvantage: true }))).dice.length === 1, 'with Disadvantage too, one plain die');
  const { resolveSpellSave } = await svc('spellCastService');
  const cast = (n) => f.pc().then((row) => resolveSpellSave({ sessionId: f.sessionId, casterCharacterId: f.characterId, casterKind: 'player', casterRow: row, spellName: 'Fireball', targetName: n }));
  const party = await withFaces([[2, 20], [19, 20]], () => cast('Evoker Archmage'));
  check(party.dice.length === 2 && party.takenDie === 19, 'the party\'s own spells meet it as well');
  check((await withFaces([[2, 20], [19, 20]], () => cast('Bandit'))).dice.length === 1, 'and a Bandit does not');
  const { saveOf } = await svc('activeSpellService');
  const friend = async (stats, how) => withFaces([[3, 20], [17, 20]], () => saveOf(f.ctx, g.seq, { name: 'Hold Person', dc: 15, caster: { kind: 'enemy' } }, { kind: 'ally', id: 1, name: 'Sprite', row: { statsJson: JSON.stringify(stats) } }, 'wis', how));
  const charmed = { abilities: { wis: 10 }, traits: BESTIARY_ENTRIES['evoker archmage'].traits };
  check((await friend(charmed)).takenDie === 17 && (await friend({ abilities: { wis: 10 } })).takenDie === 3, 'a summoned friend with the trait has it too');
  check((await friend(charmed, { disadvantage: true })).takenDie === 3 && (await friend({ abilities: { wis: 10 } }, { advantage: true })).takenDie === 17, 'and Advantage and Disadvantage count for it as for anybody');
  check((await withFaces([[17, 20], [3, 20]], () => saveOf(f.ctx, g.seq, { name: 'Hold Person', dc: 15, caster: { kind: 'enemy' } }, { kind: 'ally', id: 1, name: 'Sprite', row: { statsJson: '{}' } }, 'wis', { disadvantage: true }))).takenDie === 3, 'the worse of two, under Disadvantage');
  check(T.resistsMagic(BESTIARY_ENTRIES.spellguard) && !T.resistsMagic(BESTIARY_ENTRIES.goblin || {}) && !T.resistsMagic(null), 'the Spellguard\'s kind counts, and no block is no trait');
});

await group('A Spellguard: spell attacks have Disadvantage against it', async () => {
  const f = await hero({ level: 5 });
  const g = await fight(f, [block('spellguard'), block('evoker archmage')]);
  const mode = async (i, profile) => PA.computeAttackMode('player', f.characterId, await g.foes[i].row(), {}, f.sessionId, profile);
  const m = await mode(0, { spellAttack: true });
  check(m.mode === 'disadvantage' && m.reasons.includes('Superior Magic Resistance'), 'a spell attack');
  const arrow = await mode(0, { rangeType: 'melee' });
  check(!arrow.reasons.includes('Superior Magic Resistance') && arrow.mode === null, 'a sword is a sword');
  check((await mode(1, { spellAttack: true })).mode === null, 'plain Magic Resistance does nothing about attacks');
});

/** The hero swings, and reports both rolls. */
async function swing(f, target, die, damage) {
  await f.setCfg({ pendingAttack: null, pendingDamage: null });
  await dbRun("UPDATE combat_turn_state SET turn_budget_json = '{}' WHERE session_id = ?", [f.sessionId]); // as many swings as the test wants
  const { getCurrentEncounterSeq, findActiveEnemy } = await svc('enemyCombatService');
  const enemy = await findActiveEnemy(f.sessionId, await getCurrentEncounterSeq(f.sessionId), target);
  const p = await PA.createPcPendingAttack(f.sessionId, f.characterId, await f.pc(), enemy, {});
  if (!(await PA.getPendingAttack(f.sessionId))) throw new Error(JSON.stringify(p));
  const first = await PA.resolveReportedAttack(f.sessionId, f.characterId, [die], null);
  if (!first.awaitingDamage) return first;
  return { ...await PA.resolveReportedDamage(f.sessionId, f.characterId, damage), told: first };
}
const { partyAttackSaid } = await svc('tableVoice');
/** On to this one's next turn. */
const turnOf = async (g, name = 'Tamsin') => { do await g.next(); while ((await g.turn()).currentTurn.name !== name); };

await group('A Groundling goes to ground', async () => {
  const f = await hero({ level: 5 });
  const c = await companion(f, 'Bram');
  const g = await fight(f, [block('groundling grunt', { hp: 200 })]);
  const foe = g.foes[0];
  const hp = async () => (await foe.row()).current_hp;
  const one = await swing(f, 'Groundling Grunt', 15, 8);
  const whole = one.damage;
  check(one.damageDealt === Math.floor(whole / 2) && await hp() === 200 - Math.floor(whole / 2), `the first blow does half, rounded down: ${whole} becomes ${one.damageDealt}`);
  check(/drops flat to the ground, and half the blow goes over it/.test(partyAttackSaid(one)), partyAttackSaid(one));
  check(/Go to Ground/.test(await PA.formatAttackOutcomeBlock([one])) , 'the DM is told why');
  check(!(await hasReactionAvailable(f.sessionId, g.seq, 'Groundling Grunt')), 'its Reaction is gone');
  const two = await swing(f, 'Groundling Grunt', 15, 8);
  check(two.damageDealt === two.damage && !two.traitLines, 'so the second does all of it');
  await turnOf(g);
  check(await hasReactionAvailable(f.sessionId, g.seq, 'Groundling Grunt'), 'a round later it has it back');
  const miss = await swing(f, 'Groundling Grunt', 2, 0);
  check(!miss.hit && await hasReactionAvailable(f.sessionId, g.seq, 'Groundling Grunt'), 'a miss costs it nothing');
  const { applyPartyDamageToEnemy } = await svc('enemyCombatService');
  const burst = await applyPartyDamageToEnemy(f.sessionId, g.seq, 'Groundling Grunt', 20, f.characterId, { damageType: 'fire', magical: true });
  check(burst.damageDealt === 20 && await hasReactionAvailable(f.sessionId, g.seq, 'Groundling Grunt'), 'a Fireball is not an attack: nothing is halved');
  const venom = await applyPartyDamageToEnemy(f.sessionId, g.seq, 'Groundling Grunt', 21, f.characterId, { damageType: 'poison', attack: true });
  check(venom.damageDealt === 5 && venom.damageAdjustment === 'resistant + Go to Ground', `halved, and then its resistance to Poison: 21, 10, ${venom.damageDealt}`);
  await turnOf(g);
  const rest = await applyPartyDamageToEnemy(f.sessionId, g.seq, 'Groundling Grunt', 7, f.characterId, { damageType: 'radiant', magical: true, halve: true });
  check(rest.damageDealt === 3, 'what else the same blow carries is halved with it, and costs no second Reaction');
  await turnOf(g, 'Bram');
  const before = await hp();
  const his = await withDice(0.7, async () => PA.resolveCompanionAttack(f.sessionId, f.characterId, { ...await c.row(), name: 'Bram' }, await foe.row()));
  check(his.hit && before - await hp() === Math.floor(his.damage / 2), `a companion's blow is met the same way: ${his.damage}, ${before - await hp()}`);
  await turnOf(g);
  await addCondition('enemy', foe.id, 'paralyzed');
  const helpless = await swing(f, 'Groundling Grunt', 15, 8);
  check(helpless.damageDealt === helpless.damage, 'and it can do nothing of the sort while it is Paralyzed');
});

await group('A Spellguard beside the one who is hit', async () => {
  const f = await hero({ level: 5 });
  const g = await fight(f, [{ name: 'Mage', hp: 60 }, block('spellguard')]);
  const ready = () => hasReactionAvailable(f.sessionId, g.seq, 'Spellguard');
  const round = () => turnOf(g);
  const wide = await withFaces([[3, 20]], () => swing(f, 'Mage', 15, 8));
  check(!wide.hit && wide.takenDie === 3 && (await g.foes[0].row()).current_hp === 60, 'it rolls a 3, and puts it in place of the 15 that hit');
  check(/^You miss Mage\. Spellguard throws out a hand beside Mage, and the blow that was sure to land goes wide\.$/.test(partyAttackSaid(wide)), partyAttackSaid(wide));
  check(!(await ready()), 'for its Reaction');
  const next = await swing(f, 'Mage', 15, 8);
  check(next.hit && next.takenDie === 15, 'the next blow is not looked into');
  await round();
  const poor = await withFaces([[18, 20]], () => swing(f, 'Mage', 15, 8));
  check(poor.hit && poor.takenDie === 15 && /it is not enough/.test(partyAttackSaid(poor.told)) && !(await ready()), 'an 18 is no help to it: the 15 stands, and the Reaction is spent');
  await round();
  const crit = await withFaces([[14, 20]], () => swing(f, 'Mage', 20, 8));
  check(crit.hit && crit.critical === null && /not where it would have/.test(partyAttackSaid(crit.told)), 'a 14 for a natural 20: a hit, and no critical one');
  await round();
  const down = await withFaces([[1, 20]], () => swing(f, 'Spellguard', 19, 8));
  check(down.hit && await ready(), 'it does not do this for itself');
  await addCondition('enemy', g.foes[1].id, 'blinded');
  check((await withFaces([[1, 20]], () => swing(f, 'Mage', 15, 8))).hit && await ready(), 'nor for a blow it cannot see');
  await dbRun("UPDATE combat_enemies SET active_conditions = '[]' WHERE id = ?", [g.foes[1].id]);
  await addCondition('player', f.characterId, 'invisible');
  check(await T.defensiveDivination(f.sessionId, g.seq, await g.foes[0].row(), { attacker: { kind: 'player', id: f.characterId } }) === null && await ready(), 'whether it is blind or the attacker is unseen');
  await dbRun("UPDATE characters SET active_conditions = '[]' WHERE id = ?", [f.characterId]).catch(() => {});
  const saved = await withFaces([[2, 20], [19, 20]], async () => rollEnemySave(f.sessionId, g.seq, await g.foes[0].row(), 'wis', 14, 'Hold Person'));
  check(saved.success && saved.takenDie === 19 && /turn Hold Person aside from Mage/.test(await notices(f)), 'a failed save against a spell is looked into too');
  check(!(await withFaces([[2, 20], [19, 20]], async () => rollEnemySave(f.sessionId, g.seq, await g.foes[0].row(), 'wis', 14, 'Hold Person'))).success, 'once a round');
  await round();
  check(!(await withFaces([[2, 20], [4, 20]], async () => rollEnemySave(f.sessionId, g.seq, await g.foes[0].row(), 'wis', 14, 'Hold Person'))).success && !(await ready()), 'and a poor roll leaves the failure standing');
  await round();
  check(!(await withFaces([[2, 20], [19, 20]], async () => rollEnemySave(f.sessionId, g.seq, await g.foes[0].row(), 'str', 14, 'a shove'))).success && await ready(), 'a shove is none of its business');
  await f.mark('ZONES', { Zones: 'hall,yard', Edges: 'hall-yard:20', Places: 'Mage:hall,Spellguard:yard,Tamsin:hall' });
  check((await withFaces([[1, 20]], () => swing(f, 'Mage', 15, 8))).hit && await ready(), 'from 20 feet away it can only watch');
});
await group('A summoned friend\'s blow is met the same way', async () => {
  const f = await hero({ level: 5 });
  const g = await fight(f, [{ name: 'Mage', hp: 60 }, block('spellguard'), block('groundling grunt', { hp: 60 })]);
  const { resolveAllyAttack } = await svc('allyCombatService');
  const wolf = { id: 1, name: 'Wolf', attackBonus: 5, damageDice: '1d8+3', flags: {} };
  const at = async (i, faces) => withFaces(faces, async () => resolveAllyAttack(f.sessionId, g.seq, wolf, await g.foes[i].row(), f.characterId));
  const turned = await at(0, [[15, 20], [2, 20]]);
  check(turned.success && !turned.hit && turned.takenDie === 2 && /goes wide/.test(partyAttackSaid(turned, { isPlayer: false })), turned.reason || partyAttackSaid(turned, { isPlayer: false }));
  const flat = await at(2, [[15, 20], [8, 8]]);
  check(flat.hit && flat.damage === 11 && flat.damageApplied === 5 && /half the blow/.test(partyAttackSaid(flat, { isPlayer: false })), partyAttackSaid(flat, { isPlayer: false }));
});

await group('Marshal Undead', async () => {
  const f = await hero({ level: 10 });
  const g = await fight(f, [block('necromancer archmage'), { name: 'Skeleton', stats: BESTIARY_ENTRIES.skeleton }, { name: 'Bandit' }]);
  const by = async (i) => T.marshalledBy(f.sessionId, g.seq, await g.foes[i].row());
  check(await by(1) === 'Necromancer Archmage' && await by(2) === null && await by(0) === null, 'the Skeleton is driven on, the Bandit and the Necromancer are not');
  check((await withFaces([[3, 20], [17, 20]], async () => rollEnemySave(f.sessionId, g.seq, await g.foes[1].row(), 'str', 12, 'a shove'))).takenDie === 17, 'two dice on any save, magic or not');
  const { resolveEnemyAttack } = await svc('enemyCombatService');
  const attack = async (n) => resolveEnemyAttack(f.sessionId, g.seq, n, { type: 'player', id: f.characterId, name: 'Player', armorClass: 12 }, { noReactionOffer: true });
  while ((await g.turn()).currentTurn.name !== 'Skeleton') await g.next();
  const s = await attack('Skeleton');
  check(s.attackMode === 'advantage', `and on its attacks: ${s.reason || s.attackMode}`);
  await g.next();
  const b = await attack('Bandit');
  check(b.attackRoll > 0 && b.attackMode == null, 'the Bandit swings as he did');
  await f.mark('ZONES', { Zones: 'hall,far', Edges: 'hall-far:90', Places: 'Necromancer Archmage:hall,Skeleton:far' });
  check(await by(1) === null, 'not from more than 60 feet');
  await f.mark('ZONES', { Zones: 'hall,far', Edges: 'hall-far:60', Places: 'Necromancer Archmage:hall,Skeleton:far' });
  check(await by(1) === 'Necromancer Archmage', 'at 60 still');
  await addCondition('enemy', g.foes[0].id, 'stunned');
  check(await by(1) === null, 'and not while he is Stunned');
});

await group('Spell Mimicry, and the d6 that brings it back', async () => {
  const f = await hero({ level: 9, hp: 300, maxHp: 300 });
  const g = await fight(f, [block('living thunderwave')], { first: 'enemy' });
  const cast = (more = {}) => f.mark('ENEMY_CAST', { Enemy: 'Living Thunderwave', Spell: 'Thunderwave', Target: 'Player', ...more });
  const one = await cast();
  check(one.success && one.dc === 13 && one.level === 1 && one.targets?.[0]?.pending, `a Constitution save at DC 13 is asked of the player: ${one.reason || ''}`);
  await clear(f); await g.next();
  await withFaces([[4, 6]], () => g.next());
  check(/has not recharged/.test(await notices(f)), await notices(f));
  const no = await cast();
  check(no.success === false && /5 or more on the d6/.test(no.reason), no.reason);
  await g.next();
  await withFaces([[5, 6]], () => g.next());
  check(/Thunderwave has recharged/.test(await notices(f)), 'a 5 brings it back');
  check((await cast()).success, 'and it goes off again');
  await clear(f);
  await addCondition('enemy', g.foes[0].id, 'silenced').catch(() => null);
  await g.next(); await withFaces([[6, 6]], () => g.next());
  check((await cast()).success, 'it speaks no words: nothing gags it');
  await clear(f); await g.next();
  const quiet = await T.rechargeAtTurnStart(f.sessionId, { kind: 'player', id: f.characterId });
  check(quiet.length === 0, 'and nobody rolls for the player');
});
await group('Nothing counters a Living Spell; an Archmage can be countered', async () => {
  const f = await hero({ level: 9, cls: 'Wizard', hp: 300, maxHp: 300, scores: { int: 18 }, known_spells: '["Counterspell"]', skills: '["Arcana"]' });
  const g = await fight(f, [block('living vitriolic sphere'), block('evoker archmage')], { first: 'enemy' });
  const a = await f.mark('ENEMY_CAST', { Enemy: 'Living Vitriolic Sphere', Spell: 'Vitriolic Sphere', Target: 'Player' });
  check(a.success && !a.held, 'the sphere simply bursts');
  await clear(f); await g.next();
  const b = await f.mark('ENEMY_CAST', { Enemy: 'Evoker Archmage', Spell: 'Fireball', Target: 'Player' });
  check(b.held === true, `the Archmage's Fireball waits on the player's Counterspell: ${b.reason || b.reactionOffer || 'not held'}`);
});

await group('Evocation Barrage: two castings, one action, one recharge', async () => {
  const f = await hero({ level: 18, hp: 900, maxHp: 900 });
  const g = await fight(f, [block('evoker archmage')], { first: 'enemy' });
  const cast = async (Spell) => { const r = await f.mark('ENEMY_CAST', { Enemy: 'Evoker Archmage', Spell, Target: 'Player' }); await clear(f); return r; };
  check((await cast('Fireball')).success && (await cast('Lightning Bolt')).success, 'a Fireball and a Lightning Bolt in the one turn');
  const third = await cast('Ice Storm');
  check(third.success === false && /not back yet/.test(third.reason), third.reason);
  const { castEnemySpell } = E;
  const spare = await castEnemySpell(f.sessionId, g.seq, g.foes[0].key, g.foes[0].id, 'Evoker Archmage', 'Shatter', 3);
  check(/already used its action/.test(spare.error || ''), 'and the action is spent');
  await g.next(); await withFaces([[2, 6]], () => g.next());
  check((await cast('Fireball')).success === false, 'a 2 on the d6: not this turn');
  const sh = await cast('Shatter');
  check(sh.success && sh.level === 3, 'Shatter at level 3 is always there, and the refusal had cost nothing');
  await g.next(); await withFaces([[6, 6]], () => g.next());
  check((await cast('Fireball')).success, 'a 6: again');
  await g.next(); await withFaces([[1, 6]], () => g.next());
  const late = await cast('Fireball');
  check(late.success === false && /belong to one action/.test(late.reason), `the half it did not use is not kept for later: ${late.reason}`);
  await g.next(); await withFaces([[5, 6]], () => g.next());
  check((await cast('Ice Storm')).success && (await cast('Ice Storm')).success, 'the same spell twice is a combination too');
});

await group('A Baelnorn\'s glance: a legendary action, once between its turns', async () => {
  const f = await hero({ level: 18, hp: 300, maxHp: 300 });
  const g = await fight(f, [block('baelnorn')]);
  const glance = () => f.mark('ENEMY_CAST', { Enemy: 'Baelnorn', Spell: 'Fear', Target: 'Player' });
  const one = await glance();
  check(one.success && one.dc === 19, `Fear, off its turn, at DC 19: ${one.reason || 'cast'}`);
  await clear(f);
  const two = await glance();
  check(two.success === false && /comes back at the start of its turn/.test(two.reason), two.reason);
  await g.next(); await g.next();
  check((await glance()).success, 'after its turn it can again');
  check(!/recharged/.test(await notices(f)), 'and no die was rolled or told for it');
  const { fireEnemyCounter } = await svc('enemySpellService');
  await dbRun("UPDATE combat_turn_state SET reactions_used_json = '{}' WHERE session_id = ?", [f.sessionId]);
  check((await fireEnemyCounter(f.sessionId, g.seq, { deferred: true, enemyId: g.foes[0].id, enemyName: 'Baelnorn', level: 3 })).fired, 'its Counterspell has no count');
});

await group('A spell let go through a Darkenbeast', async () => {
  const f = await hero({ level: 9, hp: 300, maxHp: 300 });
  const g = await fight(f, [block('illusionist archmage'), block('darkenbeast'), { name: 'Bandit' }], { first: 'enemy' });
  const cast = (more) => f.mark('ENEMY_CAST', { Enemy: 'Illusionist Archmage', Spell: 'Fireball', Target: 'Player', Via: 'Darkenbeast', ...more });
  const refused = async (more, why) => { const r = await cast(more); check(r.success === false && why.test(r.reason), r.reason); };
  await refused({ Via: 'Hound' }, /no Hound in this fight/);
  await refused({ Via: 'Bandit' }, /no spell stored/);
  await refused({ Enemy: 'Darkenbeast' }, /its creator casts it/);
  await refused({ Spell: 'Disintegrate' }, /level 5 or lower/);
  await refused({ Level: '6' }, /level 5 or lower/);
  await refused({ Spell: 'Misty Step' }, /cast as an action/);
  await refused({ Spell: 'Fire Ballad' }, /not in the spell list/);
  await f.mark('ZONES', { Zones: 'hall,far', Edges: 'hall-far:40', Places: 'Illusionist Archmage:hall,Darkenbeast:far' });
  await refused({}, /40 feet from Darkenbeast/);
  await f.mark('ZONES', { Zones: 'hall,far', Edges: 'hall-far:30', Places: 'Illusionist Archmage:hall,Darkenbeast:far' });
  check((await g.foes[1].row()).status === 'active', 'none of that hurt it');
  await addCondition('enemy', g.foes[0].id, 'restrained');
  const r = await cast({});
  check(r.success && r.dc === 18 && r.level === 3 && r.targets?.[0]?.pending, `the Illusionist, who has no Fireball, casts one at DC 18: ${r.reason || 'cast'}`);
  const beast = await g.foes[1].row();
  check(beast.status === 'dead' && beast.current_hp === 0 && /Purple flame/.test(r.line || ''), r.line);
  check(Object.keys(await E.getEnemySlots(g.foes[0].id)).length === 0, 'it cost no use of the day');
  await clear(f);
  check(/already used its action/.test((await E.castEnemySpell(f.sessionId, g.seq, g.foes[0].key, g.foes[0].id, 'Illusionist Archmage', 'Invisibility', 2)).error || ''), 'but it was the action');
  await refused({}, /no Darkenbeast in this fight/);
});
await group('Countered, or held for the player\'s answer: the Darkenbeast is dead all the same', async () => {
  for (const armed of [true, false]) {
    const f = await hero({ level: 9, cls: 'Wizard', hp: 300, maxHp: 300, scores: { int: 18 }, known_spells: '["Counterspell"]', skills: '["Arcana"]' });
    const g = await fight(f, [block('transmuter archmage'), block('darkenbeast')], { first: 'enemy' });
    if (armed) (await svc('enemySpellService')).armPartyCounter(f.ctx, { counterspeller: 'Tamsin', dc: 40 });
    const r = await withDice(0.5, () => f.mark('ENEMY_CAST', { Enemy: 'Transmuter Archmage', Spell: 'Fireball', Target: 'Player', Via: 'Darkenbeast' }));
    check(armed ? r.countered === true : r.held === true, armed ? 'countered: the spell comes to nothing' : 'held for the answer');
    check((await g.foes[1].row()).status === 'dead' && /Purple flame/.test(r.line || '') && /died giving up the spell/.test(await notices(f)), 'the magic has left it');
  }
});

await group('A Living Spell of any other spell', async () => {
  for (const s of ['Thunderwave', 'Vitriolic Sphere', 'Cone of Cold']) check(livingSpell(s) === ARCANA_CREATURES[`living ${s.toLowerCase()}`], `${s} is the printed one`);
  const ball = livingSpell('fireball');
  const strike = ball.actions.find((a) => a.name === 'Magical Strike');
  const mim = ball.actions.find((a) => a.kind === 'save');
  check(ball.name === 'Living Fireball' && ball.cr === '5' && ball.hp === 76 && ball.immunities.join() === 'Fire' && strike.damage[0].type === 'Fire' && strike.damage[0].dice === '5d6+4' && mim.saveDc === 15 && mim.saveAbility === 'dex' && ball.spellcasting.daily[0].spells[0] === 'Fireball', 'the book\'s own example: Fireball on the Vitriolic Sphere');
  check(ARCANA_CREATURES['living vitriolic sphere'].immunities.join() === 'Acid', 'and the printed one is not changed by it');
  let made = 0; const wrong = [];
  for (const [k, s] of Object.entries(SPELL_CATALOG)) {
    const l = livingSpell(k);
    const may = s.classes.includes('Wizard') && ['Conjuration', 'Evocation'].includes(s.school) && s.level >= 1 && s.level <= 5;
    if (l.refuse) { if (!/deals no damage|not on the Wizard|is Conjuration or Evocation|level 1 to 5/.test(l.refuse)) wrong.push(k); continue; }
    made += 1;
    const like = ARCANA_CREATURES[s.level <= 2 ? 'living thunderwave' : s.level <= 4 ? 'living vitriolic sphere' : 'living cone of cold'];
    const found = await lookupBestiaryFull(l.name);
    const day = await E.dailySpell(l.name, k);
    const hits = l.actions.find((a) => a.name === 'Magical Strike');
    if (!may || l.hp !== like.hp || l.xp !== like.xp || !l.immunities.length || !l.immunities.includes(hits.damage[0].type) || found?.name !== l.name || day?.level !== s.level || !day.mimic || day.recharge !== 5
      || (s.save ? l.actions.at(-1).saveDc !== like.spellcasting.dc : l.spellcasting.attackBonus !== like.spellcasting.attackBonus) || !bestiaryDigestLine(l)) wrong.push(k);
  }
  check(!wrong.length && made > 40, `${made} spells of the list make one, each found by its name${wrong.length ? `; wrong: ${wrong.join(', ')}` : ''}`);
  check(livingSpell('Ice Storm').immunities.join() === 'Bludgeoning,Cold' && livingSpell('Ice Storm', { strike: 'cold' }).actions[1].damage[0].type === 'Cold', 'two kinds of damage: immune to both, striking with the one chosen');
  check(livingSpell('Chromatic Orb').immunities.length === 6 && livingSpell('Ice Knife').immunities.join() === 'Piercing,Cold', 'and those whose kinds the spell list records only in part');
  const no = { 'Misty Step': /deals no damage/, Fear: /Illusion/, Disintegrate: /Transmutation|level/, 'Fire Bolt': /cantrip/, 'Chain Lightning': /level 6/, 'Cure Wounds': /not on the Wizard/, Nonsense: /no spell called/, '': /no spell called/ };
  for (const [k, why] of Object.entries(no)) check(why.test(livingSpell(k).refuse || ''), livingSpell(k).refuse);
  check(await lookupBestiaryFull('Living Misty Step') === null && await lookupBestiaryFull('Living Room') === null, 'what cannot be is not found');
  check((await lookupBestiaryFull('Living Fireball 2')).name === 'Living Fireball' && (await lookupBestiaryFull('living melf’s acid arrow')).cr === '1', 'numbered, or with a curly apostrophe');
  const f = await hero({ level: 9, hp: 300, maxHp: 300 });
  await withDice(0.5, () => f.mark('COMBAT_START', { Enemies: 'Living Fireball' }));
  const row = await dbGet('SELECT * FROM combat_enemies WHERE session_id = ?', [f.sessionId]);
  check(row.max_hp === 76 && row.armor_class === 15 && row.attack_bonus === 7 && damageAdjustmentFor(safeParse(row.stats_json, {}), 'fire').immune, 'and it can be fought: 76 HP, AC 15, +7, untouched by fire');
});
finish();
