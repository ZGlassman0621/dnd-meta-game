// arcana-items-creatures (Zach 2026-12-27): the creatures of Arcana Unleashed, Chapter 6, that the
// supplied pages cover: four school Archmages, the Taisus and Venger.
import { check, dbAll, dbGet, fight, finish, group, hero, safeParse, svc, withDice } from './helpers/reviewFight.js';

const { ARCANA_CREATURES } = await import('../server/data/arcanaCreatures.js');
const { BESTIARY_ENTRIES } = await import('../server/data/bestiaryData.js');
const { lookupSpell } = await import('../server/data/spellCatalog.js');
const { MONSTERS, BESTIARY_KEYS } = await svc('campaignBuilder/catalogs');
const { bestiaryDigestLine, lookupBestiaryFull, conditionImmunityMatch, damageAdjustmentFor } = await svc('bestiaryLookupService');
const { assignEncounter, catalogFromEntries } = await svc('dungeonContentService');
const E = await svc('enemyEconomyService');
for (const s of ['combatMarkerService', 'spellCastService']) await svc(s);
const PRINTED = {
  'abjurer archmage': [198, 16, '15', 13000, 18], 'conjurer archmage': [225, 16, '15', 13000, 18], 'diviner archmage': [176, 16, '15', 13000, 18],
  'enchanter archmage': [214, 16, '15', 13000, 18], taisus: [310, 18, '19', 22000, 21], venger: [202, 19, '17', 18000, 19],
};
const average = (dice) => dice.split(/(?=[+-])/).reduce((s, t) => { const m = /(\d+)d(\d+)/.exec(t); return s + (m ? m[1] * (Number(m[2]) + 1) / 2 : Number(t)); }, 0);
const mod = (x) => Math.floor((x - 10) / 2);

await group('The blocks, against the page', async () => {
  check(Object.keys(ARCANA_CREATURES).sort().join() === Object.keys(PRINTED).sort().join(), 'the six the pages cover, and no others');
  for (const [key, [hp, ac, cr, xp, dc]] of Object.entries(PRINTED)) {
    const e = BESTIARY_ENTRIES[key];
    check(e.hp === hp && e.ac === ac && e.cr === cr && e.xp === xp && e.spellcasting.dc === dc, `${e.name}: ${hp} HP, AC ${ac}, CR ${cr}, DC ${dc}`);
    check(Math.floor(average(e.hitDice)) === hp, `its Hit Dice average ${hp}`);
    const [, n, s] = /(\d+)d(\d+)/.exec(e.hitDice);
    check(Number(e.hitDice.split('+')[1]) === n * mod(e.abilities.con) && s === { Medium: '8', Huge: '12' }[e.size], 'Hit Dice of its size, with its Constitution');
    const pb = Number(cr) >= 17 ? 6 : 5;
    check(Object.entries(e.saves).every(([a, v]) => v === mod(e.abilities[a]) + pb), 'each save is the ability and the proficiency');
    const cast = { Intelligence: 'int', Charisma: 'cha' }[e.spellcasting.ability];
    check(dc === 8 + pb + mod(e.abilities[cast]), 'the DC is its casting ability\'s');
    check(e.spellcasting.daily.flatMap((g) => g.spells).every((x) => lookupSpell(x)), 'every spell is in the spell list');
    check((await lookupBestiaryFull(e.name)).name === e.name && !e.provisional && Array.isArray(e.actions), 'found by name');
  }
  const swings = [['abjurer archmage', 0, 27], ['conjurer archmage', 0, 27], ['diviner archmage', 0, 24], ['enchanter archmage', 0, 21], ['taisus', 0, 20], ['taisus', 1, 16], ['venger', 0, 14], ['venger', 1, 10]];
  check(swings.every(([k, i, avg]) => Math.floor(average(BESTIARY_ENTRIES[k].actions[1].damage[i].dice)) === avg), 'every attack\'s dice average what the page prints');
  check(BESTIARY_ENTRIES.archmage.cr === '12' && BESTIARY_ENTRIES.archmage.hp === 99, 'the Archmage of the Monster Manual stands beside them, untouched');
});

await group('Venger\'s Booming Censure is marked as not settled', async () => {
  const v = BESTIARY_ENTRIES.venger;
  check(v.unconfirmed?.length === 1 && /4d6/.test(v.unconfirmed[0]) && /photograph/.test(v.unconfirmed[0]), v.unconfirmed?.[0]);
  check(average(v.legendaryActions[0].damage[0].dice) === 14, 'the dice encoded average the 14 that is readable');
  check(Object.values(BESTIARY_ENTRIES).filter((e) => e.unconfirmed).length === 1, 'and nothing else is in doubt');
});

await group('Who is dealt', async () => {
  const pooled = (k) => MONSTERS.some((m) => m.key === k);
  check(['abjurer archmage', 'conjurer archmage', 'diviner archmage', 'enchanter archmage', 'taisus'].every(pooled), 'the Archmages and the Taisus are in the pools');
  check(!pooled('venger') && BESTIARY_KEYS.includes('venger'), 'Venger is one person: an adventure can name him, no room is filled with him');
  const catalog = catalogFromEntries(BESTIARY_ENTRIES);
  const room = assignEncounter({ key: 'r', encounterBudgetXp: 40000 }, { catalog, pickFn: (l) => l[0] });
  check(room.monsters[0].key === 'taisus' && !room.monsters.some((m) => m.key === 'venger'), 'the richest room there is holds a Taisus and no Venger');
  check(assignEncounter({ key: 'r', encounterBudgetXp: 12999 }, { catalog, pickFn: (l) => l[0] }).monsters.every((m) => !ARCANA_CREATURES[m.key]), 'and none of them where the budget is too small');
});

await group('What the DM is told', async () => {
  const a = bestiaryDigestLine(BESTIARY_ENTRIES['abjurer archmage']);
  check(/Banishing Blast \(Recharge 6\) \(Each creature/.test(a) && /2\/day: Fireball \(level 7\)/.test(a) && /3\/day, as a reaction: Counterspell/.test(a), 'a new book: the powers are told in full, the spells with their counts');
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
finish();
