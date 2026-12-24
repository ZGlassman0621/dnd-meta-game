// combat-systems-review, C: a reaction with a choice or a roll in it stops the fight and asks
// (Q29); "does a 19 hit?" (Q11, Q12, Q30); Counterspell's free Arcana roll.
import { atTheTable, check, dbRun, fight, finish, group, hero, safeParse, svc, withDice, withFaces } from './helpers/reviewFight.js';

await svc('combatMarkerService'); await svc('spellCastService');
const O = await svc('reactionOfferService');
const E = await svc('enemyCombatService');
const H = await svc('hitReactionService');
const { hasReactionAvailable } = await svc('reactionService');

const WIZ = { class: 'Wizard', level: 7, armor_class: 12, spell_slots: '{"1":4,"2":3,"3":3,"4":1}', spell_slots_used: '{}', scores: { int: 18, dex: 14 }, max_hp: 40, current_hp: 40, equipment: '{}' };
const hit = async (f, g, d20 = 15) => {
  await g.next();
  const r = await withFaces([[d20, 20]], () => E.resolveEnemyAttack(f.sessionId, g.seq, 'Bandit 1', { type: 'player', id: f.characterId, name: 'Tamsin', armorClass: Number((await_pc(f)).armor_class) }, {}));
  return r;
};
let pcRow = null; const await_pc = () => pcRow;
const strike = async (f, g, d20) => { pcRow = await f.pc(); return hit(f, g, d20); };
const answer = async (f, text) => { const offer = await O.getOffer(f.sessionId); const a = O.parseOfferAnswer(text, offer); return a ? O.resolveOffer(f.sessionId, a) : null; };
const hp = async (f) => (await f.pc()).current_hp;

await group('Shield: "does a 19 hit?"', async () => {
  const f = await hero({ ...WIZ, known_spells: '["Shield"]' });
  const g = await fight(f, ['Bandit 1']);
  const r = await strike(f, g, 10);
  const q = O.offerPrompt(await O.getOffer(f.sessionId));
  check(r.held && /Does a 14 hit\?/.test(q) && !/\bAC\b|armor class/i.test(q), 'the attack\'s own total, and nothing else');
  check(/Reply "shield" or "pass"\./.test(q), 'with what to answer');
  const done = await answer(f, 'Shield!');
  check(done.results[0].result.hit === false && await hp(f) === 40, '14 against 12 + 5: turned');
  check(safeParse((await f.pc()).spell_slots_used, {})['1'] === 1 && !(await hasReactionAvailable(f.sessionId, g.seq, 'Tamsin')), 'the slot and the reaction are spent');
  check(!/⚙/.test(done.lines.join('')), 'said at the table');
  const p = await hero({ ...WIZ, known_spells: '["Shield"]' });
  const gp = await fight(p, ['Bandit 1']);
  await strike(p, gp, 10);
  await withDice(0.5, () => answer(p, 'pass'));
  check(await hp(p) < 40 && !safeParse((await p.pc()).spell_slots_used, {})['1'], 'passed: it lands and nothing is spent');
  const c = await hero({ ...WIZ, known_spells: '["Shield"]' });
  const gc = await fight(c, ['Bandit 1']);
  await strike(c, gc, 20);
  check(/critical hit/.test(O.offerPrompt(await O.getOffer(c.sessionId))) && /will not turn/.test(O.offerPrompt(await O.getOffer(c.sessionId))), 'a critical hit says so');
});

await group('No roll, but a choice: Uncanny Dodge and its kin', async () => {
  const f = await hero({ class: 'Rogue', level: 5, armor_class: 12, max_hp: 30, current_hp: 30 });
  const g = await fight(f, ['Bandit 1']);
  await strike(f, g, 15);
  check(/Uncanny Dodge, to take half/.test(O.offerPrompt(await O.getOffer(f.sessionId))), 'the player decides whether this hit is worth it');
  await withFaces([[5, 6]], () => answer(f, 'uncanny dodge'));
  check(await hp(f) === 28, '5 becomes 2');
  const low = await hero({ class: 'Rogue', level: 4, armor_class: 12 });
  const gl = await fight(low, ['Bandit 1']);
  await strike(low, gl, 15);
  check(!(await O.getOffer(low.sessionId)), 'nobody is asked about what they do not have');
  const w = await hero({ class: 'Cleric', subclass: 'Light Domain', level: 3, armor_class: 12, scores: { wis: 16 }, max_hp: 30, current_hp: 30 });
  const gw = await fight(w, ['Bandit 1']);
  await strike(w, gw, 15);
  const done = await withFaces([[2, 20]], () => answer(w, 'warding flare'));
  check(done?.results[0].result.hit === false && safeParse((await w.pc()).class_resources_json, {}).used.wardingFlare === 1, 'Warding Flare makes the attacker roll again and take the worse');
});

await group('An answer with a die in it: the player rolls it', async () => {
  const f = await hero({ class: 'Monk', level: 3, armor_class: 12, scores: { dex: 16 }, max_hp: 30, current_hp: 30 });
  const g = await fight(f, ['Bandit 1']);
  await strike(f, g, 15);
  const first = await answer(f, 'deflect');
  check(first.stillAsking && /Roll 1d10 for Deflect Attacks/.test(O.offerPrompt(await O.getOffer(f.sessionId))), 'Deflect Attacks asks for the d10');
  check(O.parseOfferAnswer('14', await O.getOffer(f.sessionId)) === null, 'a number the die cannot show is not taken');
  const done = await withFaces([[6, 6]], () => answer(f, '1'));
  check(done.results[0].result.damage === 0 && await hp(f) === 30, '1 + 3 + 3 takes the 6 away');
});

await group('Several at once, in one question', async () => {
  const f = await hero({ ...WIZ, class: 'Rogue', level: 5, known_spells: '["Shield"]' });
  const g = await fight(f, ['Bandit 1']);
  await strike(f, g, 10);
  const q = O.offerPrompt(await O.getOffer(f.sessionId));
  check(/Reply "shield", "uncanny dodge" or "pass"\./.test(q), 'every answer they hold');
  check(H.chosen('yes', (await O.getOffer(f.sessionId)).options) === null, 'a bare yes does not say which');
});

await group('The blow has landed: a rebuke', async () => {
  const f = await hero({ ...WIZ, class: 'Warlock', known_spells: '["Hellish Rebuke"]' });
  const g = await fight(f, ['Bandit 1'], { hp: 40 });
  await withFaces([[15, 20], [4, 6]], async () => { pcRow = await f.pc(); await g.next(); await E.resolveEnemyAttack(f.sessionId, g.seq, 'Bandit 1', { type: 'player', id: f.characterId, name: 'Tamsin', armorClass: 12 }, {}); });
  const offer = await O.getOffer(f.sessionId);
  check(offer?.kind === 'harm' && /Hellish Rebuke/.test(O.offerPrompt(offer)), 'asked after the damage, by the engine itself');
  const done = await answer(f, 'hellish rebuke');
  check(/SPELL_CAST: Spell="Hellish Rebuke"/.test(done.replay), 'the spell runs through the ordinary cast, which pays for it');
  const b = await hero({ class: 'Barbarian', subclass: 'Path of the Berserker', level: 10, armor_class: 12, max_hp: 60, current_hp: 60 });
  const gb = await fight(b, ['Bandit 1'], { hp: 40 });
  pcRow = await b.pc();
  await strike(b, gb, 15);
  const rb = await answer(b, 'retaliation');
  check(/OPPORTUNITY_ATTACK: Attacker="Player" Target="Bandit 1"/.test(rb?.replay || ''), 'Retaliation is a blow of the player\'s own, on their own dice');
});

await group('Counterspell: a free Arcana roll first', async () => {
  const MAGE = { name: 'Mage', type: 'Humanoid', cr: '6', abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 } };
  const start = async () => {
    const f = await hero({ ...WIZ, known_spells: '["Counterspell"]', skills: '["Arcana"]' });
    const g = await fight(f, [{ name: 'Mage', stats: MAGE, hp: 40 }]);
    await g.next();
    const offer = await O.maybeOfferCounterspell(f.sessionId, g.seq, f.characterId, { enemyName: 'Mage', enemyKey: g.foes[0].key, spell: 'Shatter', castLevel: 2, resolveOpts: { targets: ['Tamsin'], dc: 14, sessionCharacterId: f.characterId } });
    return { f, g, offer };
  };
  const { f, g, offer } = await start();
  check(offer && !/Shatter/.test(offer.prompt) && /roll for Arcana first, free/.test(offer.prompt) && !/\bDC\b|\b17\b/.test(offer.prompt), 'the spell is not named, and neither is the number to beat');
  const placed = await answer(f, '11');
  check(placed.stillAsking && /Mage is casting Shatter/.test(O.offerPrompt(await O.getOffer(f.sessionId))), '11 + 7 beats 15 + 2: it is named');
  check(await hasReactionAvailable(f.sessionId, g.seq, 'Tamsin'), 'and the reaction is still there');
  check(O.parseOfferAnswer('20', await O.getOffer(f.sessionId)) === null, 'one roll');
  const two = await start();
  await answer(two.f, '9');
  const blind = O.offerPrompt(await O.getOffer(two.f.sessionId));
  check(!/Shatter/.test(blind) && /cannot place/.test(blind) && /"counter" or "pass"/.test(blind), '9 + 7 does not: blind, or pass');
  const fail = await withFaces([[1, 20]], () => answer(two.f, 'counter'));
  check(/comes to nothing/.test(fail.lines[0]) && !/Shatter/.test(fail.lines[0]) && await hp(two.f) === 40, 'countered blind, and still not named');
  check(safeParse((await two.f.pc()).spell_slots_used, {})['3'] === 1, 'now the slot is spent');
});

await group('At the table', async () => {
  const t = await atTheTable();
  const f = await hero({ ...WIZ, class: 'Rogue', level: 5 });
  await fight(f, ['Bandit 1'], { hp: 30 });
  t.llm.reply('Bandit 1 comes in low. [ENEMY_ATTACK: Enemy="Bandit 1" Target="Player"]');
  let r = await withFaces([[15, 20]], () => t.play(f, 'I end my turn.', { combatIntent: 'end_turn' }));
  check(/⚡ Reaction: Bandit 1 strikes at you\. Does a 19 hit\?/.test(r.narrative), 'the fight stops and asks');
  t.llm.reply('You twist with the blow.');
  r = await withFaces([[4, 6]], () => t.play(f, 'uncanny dodge'));
  check(/for 2 damage/.test(r.narrative) && (await f.pc()).current_hp === 38, 'and goes on from the answer');
  check((r.turnState?.turnOrder || []).length === 2 && !/⚙/.test(r.narrative), 'back to the player');
  void dbRun;
});

finish();
