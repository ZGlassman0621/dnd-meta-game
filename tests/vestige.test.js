// tests/vestige.test.js — the Vestige Patron's vestige: a dying god who is a person and a body.
//
//   (a) level 3 through the real route: a name, a form, a domain, and refused without them
//   (b) the person: company, prompt, opinions, a new shape and the same mind
//   (c) the body: its block, what an order costs, its Divine Power in each form
//   (d) falling, Vestige Recovery, the ceremony, the pocket, rests, growing, its warlock's death
//   (e) the other seven through the level-up route
//   (f) reactions to an enemy's blow: Instinctive Charm, Harvest Undead, Masterful Shots
//   (h) the pages: the level-up page used by hand over the real routes, the spellbook in a hand
//   (i) the DM is told of the vestige when a session starts, and it is there in play
//   (g) buying the four components where they are sold, and casting with one
import express from 'express';
import { atTheTable, check, dbAll, dbGet, dbRun, fight, finish, group, hero, safeParse, svc, withDice, withFaces } from './helpers/reviewFight.js';
import characterRouter from '../server/routes/character.js';
import spellsRouter from '../server/routes/spells.js';
import subclassesRouter from '../server/routes/subclasses.js';
import { mountClient } from './helpers/clientHarness.js';

await svc('combatMarkerService'); await svc('spellCastService'); await svc('arcanaSubclassService');
const V = await svc('vestigeService');
const S = await svc('arcanaSubclassService');
const ents = await svc('entityService');
const pas = await svc('partyAttackService');
const E = await svc('enemyCombatService');
const O = await svc('reactionOfferService');
const cond = await svc('conditionService');
const J = JSON.stringify;
const SLOTS = J({ 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 });

const app = express(); app.use(express.json()); app.use('/c', characterRouter); app.use('/api/character', characterRouter); app.use('/api/spells', spellsRouter); app.use('/api/subclasses', subclassesRouter);
const server = app.listen(0); await new Promise((r) => server.once('listening', r));
const levelUp = async (f, body) => { await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE id = ?", [f.sessionId]); const r = await fetch(`http://127.0.0.1:${server.address().port}/c/level-up/${f.characterId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ rollValue: 4, ...body }) }); await dbRun("UPDATE dm_sessions SET status = 'active' WHERE id = ?", [f.sessionId]); return { status: r.status, body: await r.json() }; };
const info = async (f) => { await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE id = ?", [f.sessionId]); return (await fetch(`http://127.0.0.1:${server.address().port}/c/level-up-info/${f.characterId}`)).json(); };
const atTwo = (cls, more = {}) => hero({ cls, level: 2, hp: 18, maxHp: 18, class_levels: J([{ class: cls, level: 2, subclass: null }]), experience: 999999, scores: { int: 16, wis: 16, cha: 16 }, spell_slots: J({ 1: 3 }), known_cantrips: '[]', known_spells: '[]', prepared_spells: '[]', skills: '[]', subclass: null, ...more });
/** A warlock with a vestige, made as the route makes it. */
const warlock = async ({ level = 6, form = 'Undead', domain = 'War', name = 'Oshenna', ...more } = {}) => {
  const f = await hero({ cls: 'Warlock', level, hp: 40, maxHp: 40, subclass: 'Vestige Patron', scores: { cha: 18 }, spell_slots: J({ 5: 2 }), spell_slots_used: '{}', languages: J(['Common', 'Dwarvish']),
    subclass_choices_json: J({ vestige_form: form, vestige_domain: domain }), known_spells: '["Hex"]', prepared_spells: '["Hex"]', ...more });
  f.vestige = await V.foundVestige({ characterId: f.characterId, name, form, domain, appearance: 'a crow made of smoke' });
  return f;
};
const use = (f, feature, more = {}) => f.mark('SUBCLASS_USE', { Feature: feature, ...more });
const row = (f) => dbGet('SELECT * FROM vestiges WHERE character_id = ?', [f.characterId]);
const mine = async (f, g) => { for (let i = 0; i < 12; i++) { await g.next(); if ((await g.turn())?.currentTurn?.type === 'player') return; } };

await group('(a) taken at level 3, with a name only the player can give', async () => {
  const f = await atTwo('Warlock');
  const page = await info(f);
  const opt = page.classOptions?.find((o) => o.class === 'Warlock');
  const view = opt?.subclassOptions?.find((s) => s.name === 'Vestige Patron');
  check(!!view && view.choices.map((q) => q.key).join() === 'vestige_form,vestige_domain', `the page offers it and asks for a form and a domain (${J(view)?.slice(0, 120)})`);
  const answers = { vestige_form: 'Fiend', vestige_domain: 'Light' };
  const base = { selectedClass: 'Warlock', subclass: 'Vestige Patron', subclass_choices: answers };
  let r = await levelUp(f, base);
  check(r.status === 422 && /name/.test(r.body.error), `no name, no level (${r.status} ${r.body.error})`);
  r = await levelUp(f, { ...base, vestigeName: 'Ithrel', subclass_choices: { vestige_form: 'Fiend' } });
  check(r.status === 422 && (await f.pc()).level === 2 && !(await row(f)), `no domain, no level, no vestige (${r.body.error})`);
  r = await levelUp(f, { ...base, vestigeName: 'Ithrel', vestigeAppearance: 'a lantern with wings' });
  check(r.status === 200 && (await f.pc()).level === 3, `with both it is done (${r.status} ${r.body.error || ''})`);
  const v = await V.vestigeOf(f.characterId);
  check(v?.name === 'Ithrel' && v.form === 'Fiend' && v.domain === 'Light' && v.stats.maxHp === 16 && v.hp === 16, `Ithrel, 4 + 4 for each level: 16 hit points (${v?.hp}/${v?.stats.maxHp})`);
  check(v.stats.ac === 13 + 3 && v.stats.attackBonus === 5 && v.stats.damageDice === '1d6+6' && v.stats.damageType === 'fire', `its block: AC 16, the spell attack, 1d6 + 3 + Charisma fire (${J(v.stats)})`);
  const { subclassSheetView } = await svc('subclassChoiceService');
  const sheet = J(subclassSheetView('warlock', 'Vestige Patron', (await f.pc()).subclass_choices_json));
  check(/Faerie Fire|Burning Hands/.test(sheet) && !/Shield of Faith/.test(sheet), 'Light\'s domain spells are on the sheet, War\'s are not');
  await f.set('experience', 999999);
  r = await levelUp(f, { selectedClass: 'Warlock', asiChoice: { type: 'asi', increases: { cha: 2 } } });
  const four = await V.vestigeOf(f.characterId);
  check(r.status === 200 ? four.stats.maxHp === 20 && four.hp === 20 : false, `a level more: four hit points more, at once (${r.status} ${r.body.error || ''} ${four.hp})`);
  check((await dbAll('SELECT id FROM vestiges WHERE character_id = ?', [f.characterId])).length === 1, 'and still one vestige');
});

await group('(b) a person', async () => {
  const f = await warlock();
  const v = await V.vestigeOf(f.characterId);
  const n = await dbGet('SELECT * FROM npcs WHERE id = ?', [v.npcId]);
  check(n.name === 'Oshenna' && /Dwarvish/.test(n.languages) && !!n.motivation && !!n.fear && !!n.hidden_agenda, 'its own record: languages of the warlock, a want, a fear, an agenda');
  const { presence } = await svc('campaignKnowledgeService');
  const cols = (await dbAll('PRAGMA table_info(campaign_chapters)')).filter((c) => c.name !== 'id' && (['campaign_id', 'character_id', 'number', 'status'].includes(c.name) || (c.notnull && c.dflt_value == null)));
  await dbRun(`INSERT INTO campaign_chapters (${cols.map((c) => c.name).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => ({ campaign_id: f.campaignId, character_id: f.characterId, number: 1, status: 'current' })[c.name] ?? (/INT/i.test(c.type) ? 1 : '{}')));
  const here = await presence(f.campaignId);
  check(here.company.some((c) => c.name === 'Oshenna') && here.ids.includes(v.npcId), `among the company: it hears and is spoken to (${J(here.company)})`);
  let p = await V.vestigePrompt(f.characterId);
  check(/voiced by you/.test(p) && /Intelligence 15, Wisdom 15, Charisma 16/.test(p) && /crow made of smoke/.test(p) && /never background/.test(p), 'the DM is told who it is');
  check(!/arcana unleashed|homebrew/i.test(p), 'and no source');
  await f.mark('VESTIGE_MIND', { About: 'the miller', Thinks: 'he prayed once and meant it' });
  await f.mark('VESTIGE_MIND', { About: 'the miller', Thinks: 'he lied about it' });
  p = await V.vestigePrompt(f.characterId);
  check(/the miller: he lied about it/.test(p) && !/meant it/.test(p), 'it changes its mind and remembers');
  check((await f.mark('VESTIGE_MIND', { About: '', Thinks: '' }))?.success === false, 'nothing is held about nobody');
  check(/Oshenna \(the vestige, Undead\) is here/.test(await V.vestigeLine(f.characterId)), 'the live line has it');
  // A new shape at dawn, the same person.
  check((await use(f, 'Vestige Companion', { Option: 'new form: Celestial' }))?.success === false, 'not before a long rest');
  await S.subclassRest(f.characterId, 'long');
  const r = await use(f, 'Vestige Companion', { Option: 'new form: Celestial', Target: 'a girl of glass' });
  const w = await V.vestigeOf(f.characterId);
  check(r?.success && w.form === 'Celestial' && w.domain === 'War' && w.npcId === v.npcId && w.mind.opinions.some((o) => o.about === 'the miller'), `Celestial now, still War's, still remembering (${r?.reason})`);
  check((await use(f, 'Vestige Companion', { Option: 'new form: Fiend' }))?.success === false, 'once a long rest');
  const none = await hero({ cls: 'Warlock', level: 6, subclass: 'Fiend Patron' });
  check(await V.vestigePrompt(none.characterId) === '' && await V.vestigeInCompany(none.characterId) === null, 'another patron, no vestige');
});

await group('(c) a body in a fight', async () => {
  const f = await warlock();
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 200 });
  const body = await V.embody(f.sessionId, g.seq, f.characterId);
  check(body?.kind === 'vestige' && body.maxHp === 28 && body.armorClass === 17, `it stands in the fight (${J({ hp: body?.maxHp, ac: body?.armorClass })})`);
  check((await V.embody(f.sessionId, g.seq, f.characterId)).id === body.id, 'once');
  // Ordered: the warlock's Bonus Action.
  let r = await withFaces([[15, 20], [4, 6]], () => f.mark('ATTACK', { Attacker: 'Oshenna', Target: 'Bandit 1' }));
  check(r?.success !== false && (await g.foes[0].row()).current_hp === 200 - (4 + 7), `Vestige's Strike: 1d6 + 3 + Charisma, the engine's dice (${200 - (await g.foes[0].row()).current_hp}, ${r?.reason || r?.error})`);
  r = await f.mark('ATTACK', { Attacker: 'Oshenna', Target: 'Bandit 1' });
  check(r?.success === false, `one Bonus Action, one order (${r?.reason})`);
  r = await withFaces([[15, 20], [4, 6]], () => f.mark('ATTACK', { Attacker: 'Oshenna', Target: 'Bandit 1', Use: 'attack' }));
  check(r?.success !== false, `or an attack of the warlock's own (${r?.reason})`);
  await g.next();
  r = await f.mark('ATTACK', { Attacker: 'Oshenna', Target: 'Bandit 1' });
  check(r?.success === false, 'only in the warlock\'s turn');
  // Undead: the curse.
  await mine(f, g);
  r = await use(f, 'Divine Power', { Target: 'Bandit 2' });
  check(r?.success, `Cursed Invocation (${r?.reason})`);
  check(await V.cursedAgainst(f.sessionId, g.foes[1].id, { type: 'player', id: f.characterId }) && await V.cursedAgainst(f.sessionId, g.foes[1].id, { type: 'ally', id: body.id }), 'Disadvantage against both of them');
  check(!(await V.cursedAgainst(f.sessionId, g.foes[0].id, { type: 'player', id: f.characterId })), 'for that one enemy only');
  for (let i = 0; i < 10; i++) await mine(f, g);
  check(!(await V.cursedAgainst(f.sessionId, g.foes[1].id, { type: 'player', id: f.characterId })), 'for a minute');
  check((await use(f, 'Divine Power', { Target: 'Bandit 2' }))?.success === false, 'spent until a rest');
  await S.subclassRest(f.characterId, 'short');
  check(!(await V.vestigeOf(f.characterId)).used.power, 'from level 6 a short rest is enough');
  const young = await warlock({ level: 5 });
  await dbRun("UPDATE vestiges SET used_json = '{\"power\":1}' WHERE character_id = ?", [young.characterId]);
  await S.subclassRest(young.characterId, 'short');
  check(!!(await V.vestigeOf(young.characterId)).used.power, 'before it, not');
  // Vestige Power's resistance, for this form's type and no other.
  check(await V.sharedResistance(f.sessionId, f.characterId, 'necrotic') === 'Vestige Power' && !(await V.sharedResistance(f.sessionId, f.characterId, 'fire')), 'the warlock resists what it strikes with');
  check(await V.sharedResistance(young.sessionId, young.characterId, 'necrotic') === 'Vestige Power' ? !(await S.holds('player', young.characterId, 'vestige_power')) : true, 'level 5 has no Vestige Power yet');

  const c = await warlock({ form: 'Celestial', domain: 'Life', name: 'Maroth' });
  const gc = await fight(c, ['Bandit 1'], { hp: 200 });
  await V.embody(c.sessionId, gc.seq, c.characterId);
  await c.set('current_hp', 10); await cond.addCondition('player', c.characterId, 'poisoned');
  r = await withFaces([[5, 8], [6, 8]], () => use(c, 'Divine Power', { Target: 'Player' }));
  check(r?.success && (await c.pc()).current_hp === 10 + 11 + 4 && !(await cond.getConditions('player', c.characterId)).includes('poisoned'), `Healing Touch: 2d8 + Charisma and a condition gone (${(await c.pc()).current_hp}, ${r?.reason})`);
  const d = await warlock({ form: 'Fiend', name: 'Azk' });
  const gd = await fight(d, ['Bandit 1']);
  await V.embody(d.sessionId, gd.seq, d.characterId);
  r = await use(d, 'Divine Power', {});
  check(r?.success && /stand where Azk stood/.test(r.line), `Fiendish Swap (${r?.reason})`);
});

await group('(d) falling and coming back', async () => {
  const f = await warlock({ level: 10 });
  const g = await fight(f, ['Bandit 1'], { hp: 200 });
  let body = await V.embody(f.sessionId, g.seq, f.characterId);
  check(body.maxHp === 44, `44 hit points at 10 (${body.maxHp})`);
  await ents.applyDamageToAlly(body.id, 10, { damageType: 'slashing' });
  check((await V.vestigeOf(f.characterId)).hp === 34, 'the wound is on its own record');
  await ents.applyDamageToAlly(body.id, 10, { damageType: 'necrotic' });
  check((await V.vestigeOf(f.characterId)).hp === 29, 'it resists its own type');
  await ents.applyDamageToAlly(body.id, 100, { damageType: 'slashing' });
  check((await row(f)).state === 'gone', 'at 0 it vanishes, and is not dead');
  check(await V.vestigeInCompany(f.characterId) === null && /NOT here/.test(await V.vestigeLine(f.characterId)), 'nobody hears it now');
  let r = await use(f, 'Vestige Recovery');
  check(r?.success && (await V.vestigeOf(f.characterId)).hp === 44 && safeParse((await f.pc()).spell_slots_used, {})['5'] === 1, `Vestige Recovery: a Pact slot and the Reaction (${r?.reason})`);
  body = await V.bodyOf(f.sessionId, f.characterId);
  check(!!body, 'on its feet in the fight');
  await ents.applyDamageToAlly(body.id, 100, { damageType: 'slashing' });
  check((await use(f, 'Vestige Recovery'))?.success === false, 'once a long rest');
  check((await use(f, 'Vestige Companion', { Option: 'ceremony' }))?.success === false, 'no ceremony in a fight');
  await g.over();
  r = await use(f, 'Vestige Companion', { Option: 'ceremony' });
  check(r?.success && (await V.vestigeOf(f.characterId)).hp === 44, `a minute's ceremony brings it back whole (${r?.reason})`);
  r = await use(f, 'Vestige Companion', { Option: 'dismiss' });
  check(r?.success && (await row(f)).state === 'pocket' && await V.vestigeInCompany(f.characterId) === null, 'sent away');
  r = await use(f, 'Vestige Companion', { Option: 'return' });
  check(r?.success && (await V.vestigeInCompany(f.characterId))?.name === 'Oshenna', 'and called back');

  // Its Hit Point Dice at a short rest, all of it at a long one.
  await dbRun('UPDATE vestiges SET current_hp = 40 WHERE character_id = ?', [f.characterId]);
  await withDice(0, () => S.subclassRest(f.characterId, 'short'));
  check((await row(f)).current_hp === 44 && (await row(f)).dice_used === 4, `four dice of 1, its own (${(await row(f)).current_hp}, ${(await row(f)).dice_used})`);
  await dbRun('UPDATE vestiges SET current_hp = 5 WHERE character_id = ?', [f.characterId]);
  await S.subclassRest(f.characterId, 'long');
  check((await row(f)).current_hp === 44, 'a long rest makes it whole');

  // Semblance of Life: the Undead form has a spirit in the game, the others say why not.
  const s = await warlock({ level: 14 });
  const gs = await fight(s, ['Bandit 1'], { hp: 200 });
  await V.embody(s.sessionId, gs.seq, s.characterId);
  r = await use(s, 'Semblance of Life');
  body = await V.bodyOf(s.sessionId, s.characterId);
  check(r?.success && body.tempHp > 0 && body.flags.attacks === 3, `an Undead Spirit at level 7: temporary hit points and three attacks (${body?.tempHp}, ${body?.flags.attacks}, ${r?.reason})`);
  await ents.applyDamageToAlly(body.id, body.tempHp + 1, { damageType: 'slashing' });
  body = await V.bodyOf(s.sessionId, s.characterId);
  check(!body.flags.semblance && body.armorClass === 17, 'when those are gone it is itself again');
  const x = await warlock({ level: 14, form: 'Fiend' });
  await fight(x, ['Bandit 1']);
  r = await use(x, 'Semblance of Life');
  check(r?.success === false && /not in the game/.test(r.reason) && !(safeParse((await x.pc()).class_resources_json, {}).used || {}).au_semblance, 'a Fiend is told the spirit is missing, and spends nothing');

  // Its warlock dies.
  await s.set('current_hp', 0); await s.set('is_dead', 1);
  await gs.next(); await gs.next();
  check(!(await V.bodyOf(s.sessionId, s.characterId)) && await V.vestigeInCompany(s.characterId) === null, 'with its warlock dead it is gone');
});

await group('(e) the other seven, by the level-up route', async () => {
  const seven = [
    ['Cleric', 'Arcana Domain', { student_of_arcana_skill: 'Arcana', student_of_arcana_cantrips: ['Fire Bolt', 'Mage Hand'] }, { skill: 'Arcana', cantrip: 'Fire Bolt' }],
    ['Fighter', 'Arcane Archer', { arcane_archer_lore_cantrip: 'Druidcraft', arcane_archer_lore_skills: ['Arcana', 'Nature'], arcane_shot_options: ['Banishing Shot', 'Shadow Shot'] }, { skill: 'Nature', cantrip: 'Druidcraft' }],
    ['Monk', 'Warrior of the Mystic Arts', null, {}],
    ['Wizard', 'Conjurer', null, { savant: ['Misty Step', 'Fog Cloud'] }],
    ['Wizard', 'Enchanter', { enchanting_conversationalist_skill: 'Persuasion' }, { skill: 'Persuasion', savant: ['Charm Person', 'Hold Person'] }],
    ['Wizard', 'Necromancer', null, { savant: ['Ray of Sickness', 'False Life'] }],
    ['Wizard', 'Transmuter', null, { savant: ['Feather Fall', 'Enlarge/Reduce'] }],
  ];
  for (const [cls, sub, answers, gives] of seven) {
    const f = await atTwo(cls, cls === 'Wizard' ? { known_spells: J(['Shield', 'Sleep']), prepared_spells: J(['Shield']) } : {});
    const view = (await info(f)).classOptions?.find((o) => o.class === cls)?.subclassOptions?.find((s) => s.name === sub);
    check(!!view, `${sub} is offered at level 3`);
    const body = { selectedClass: cls, subclass: sub };
    if (view?.newCantrips) body.newCantrips = ['Fire Bolt', 'Light'].slice(0, view.newCantrips);
    if (answers) {
      const bare = await levelUp(f, body);
      check(bare.status === 422 && (await f.pc()).level === 2, `${sub}: its choices are not skipped (${bare.status} ${bare.body.error})`);
      body.subclass_choices = answers;
    }
    if (gives.savant) {
      const wrong = await levelUp(f, { ...body, savantSpells: ['Fireball', gives.savant[0]] });
      check(wrong.status === 400 && (await f.pc()).level === 2, `${sub}: a Savant spell of another school or level is refused (${wrong.status})`);
      body.savantSpells = gives.savant;
    }
    const r = await levelUp(f, body);
    const pc = await f.pc();
    check(r.status === 200 && pc.subclass === sub && pc.level === 3, `${sub} taken (${r.status} ${r.body.error || ''})`);
    if (gives.skill) check(new RegExp(gives.skill, 'i').test(pc.skills), `${sub}: proficient in ${gives.skill} (${pc.skills})`);
    if (gives.cantrip) check(new RegExp(gives.cantrip, 'i').test(pc.known_cantrips), `${sub}: knows ${gives.cantrip} (${pc.known_cantrips})`);
    if (gives.savant) check(gives.savant.every((s) => pc.known_spells.includes(s)), `${sub}: ${gives.savant} are in the book (${pc.known_spells})`);
    if (answers) check(Object.keys(answers).every((k) => J(safeParse(pc.subclass_choices_json, {})[k]) === J(answers[k])), `${sub}: the choices are kept`);
  }
});

await group('(f) answers to a blow', async () => {
  const strike = async (f, g, faces) => { await g.next(); return withFaces(faces, async () => E.resolveEnemyAttack(f.sessionId, g.seq, 'Bandit 1', { type: 'player', id: f.characterId, name: 'Tamsin', armorClass: Number((await f.pc()).armor_class) }, {})); };
  const answer = async (f, text) => { const offer = await O.getOffer(f.sessionId); const a = O.parseOfferAnswer(text, offer); return a ? O.resolveOffer(f.sessionId, a) : null; };
  const ench = { cls: 'Wizard', subclass: 'Enchanter', level: 10, scores: { int: 18 }, hp: 50, maxHp: 50, spell_slots: SLOTS, spell_slots_used: '{}', equipment: { offHand: null } };
  // The save fails: the blow misses and falls on the other.
  const f = await hero(ench);
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 60 });
  await strike(f, g, [[16, 20]]);
  const q = O.offerPrompt(await O.getOffer(f.sessionId));
  check(/instinctive charm/i.test(q) && !/\bDC\b/.test(q), `asked, and no DC said (${q})`);
  const done = await withFaces([[2, 20], [5, 6]], () => answer(f, 'instinctive charm, bandit 2'));
  check((await f.pc()).current_hp === 50 && (await g.foes[1].row()).current_hp < 60, `turned onto Bandit 2 (${done?.lines?.join(' ')})`);
  check(safeParse((await f.pc()).class_resources_json, {}).used.au_instinctive === 1, 'once a long rest');
  await g.next(); await g.next();
  await strike(f, g, [[16, 20], [3, 6]]);
  check(!(await O.getOffer(f.sessionId)), 'not offered again');
  // The save holds: the blow lands.
  const h = await hero(ench);
  const gh = await fight(h, ['Bandit 1', 'Bandit 2'], { hp: 60 });
  await strike(h, gh, [[16, 20]]);
  await withFaces([[20, 20], [5, 6]], () => answer(h, 'instinctive charm'));
  check((await h.pc()).current_hp < 50 && (await gh.foes[1].row()).current_hp === 60, 'a made save: the blow comes on');

  // Harvest Undead: Bloodied by the blow.
  const n = await hero({ cls: 'Wizard', subclass: 'Necromancer', level: 10, scores: { int: 18 }, hp: 26, maxHp: 50, spell_slots: SLOTS, spell_slots_used: '{}', equipment: { offHand: { name: 'Spellbook' } } });
  const gn = await fight(n, ['Bandit 1'], { hp: 60 });
  const z = (await ents.createFriendlyActor(n.sessionId, gn.seq, { kind: 'horde', name: 'Old Marl', ownerKind: 'player', ownerId: n.characterId, ownerName: 'Tamsin', maxHp: 15, currentHp: 15, ac: 8, attackBonus: 3, damageDice: '1d6+1', dexMod: 0, statsJson: { type: 'undead', size: 'Medium' }, expiresKind: 'none', flags: { spell: 'Animate Dead' } })).ally;
  await strike(n, gn, [[16, 20], [5, 6]]);
  const after = (await n.pc()).current_hp;
  check(after <= 25 && /harvest undead/i.test(O.offerPrompt(await O.getOffer(n.sessionId)) || ''), `Bloodied, and asked (${after}, ${O.offerPrompt(await O.getOffer(n.sessionId))})`);
  await answer(n, 'harvest undead');
  check((await n.pc()).current_hp === after + 10 && (await ents.getFriendlyActor(z.id)).status !== 'active', 'the undead falls, and ten hit points come back');

  // Masterful Shots: an attack that misses.
  const a = await hero({ cls: 'Fighter', subclass: 'Arcane Archer', level: 18, scores: { dex: 18, int: 14 }, hp: 50, maxHp: 50, equipment: { mainHand: { name: 'Longbow' } }, items: [{ name: 'Arrow', quantity: 20 }] });
  const ga = await fight(a, ['Bandit 1'], { hp: 60 });
  const miss = await strike(a, ga, [[2, 20]]);
  check(miss.hit === false && /Masterful Shots/.test(miss.opening || J(miss)), `a miss opens it (${J(miss).slice(0, 200)})`);
  const shot = await use(a, 'Masterful Shots');
  check(shot?.success && !!(await a.cfg()).pendingAttack, `the player shoots back (${shot?.reason})`);
  await pas.resolveReportedAttack(a.sessionId, a.characterId, [15]);
  await pas.resolveReportedDamage(a.sessionId, a.characterId, 6);
  check((await ga.foes[0].row()).current_hp < 60, 'and hits');
  check((await use(a, 'Masterful Shots'))?.success === false, 'one Reaction, one shot');

  // A shield of Concentration: the player's proficiency is in it.
  const { subclassConcentration } = S;
  const t = await hero({ cls: 'Wizard', subclass: 'Transmuter', level: 6, concentrating_on: 'Alter Self', class_resources_json: J({ used: {}, alterSelf: 'weapons' }) });
  check((await subclassConcentration('player', t.characterId, 'Alter Self'))?.advantage === true, 'Natural Weapons steady it');
});

await group('(g) bought where they are sold', async () => {
  const { generateInventory } = await import('../server/data/merchantLootTables.js');
  const { stockLimits } = await import('../server/services/campaignBuilder/serviceRules.js');
  const { post } = await atTheTable().then((t) => t.server);
  const want = { jeweler: { 'Tiny Hourglass': 500, 'Polished Scale': 600 }, tailor: { 'Silk Flag': 100 }, blacksmith: { 'Piece of Adamantine': 500 } };
  const f = await hero({ cls: 'Bard', level: 9, items: [{ name: 'Component Pouch', quantity: 1 }], spell_slots: SLOTS, spell_slots_used: '{}', gold_gp: 2000, gold_sp: 0, gold_cp: 0, scores: { cha: 18 } });
  for (const [type, things] of Object.entries(want)) {
    for (let i = 0; i < 5; i++) {
      const shelf = generateInventory(type, 'modest', 3, stockLimits('town', type));
      for (const [name, gp] of Object.entries(things)) check(shelf.filter((x) => x.name === name && x.price_gp === gp).length === 1, `${type}: one ${name} at ${gp} gp`);
      if (i === 0) {
        const shop = Number((await dbRun("INSERT INTO merchant_inventories (campaign_id, merchant_name, merchant_type, location, prosperity, inventory, gold_gp, last_restocked) VALUES (?, ?, ?, 'Here', 'modest', ?, 500, ?)", [f.campaignId, `TEST ${type}`, type, J(shelf), new Date().toISOString()])).lastInsertRowid);
        for (const [name, gp] of Object.entries(things)) {
          const before = Number((await f.pc()).gold_gp);
          const r = await post(`/api/dm-session/${f.sessionId}/merchant-transaction`, { merchantId: shop, merchantName: `TEST ${type}`, bought: [{ name, quantity: 1, price_gp: gp, price_sp: 0, price_cp: 0 }], sold: [] });
          const pc = await f.pc();
          check(r.status === 200 && pc.inventory.includes(name) && before - Number(pc.gold_gp) > 0, `${name} bought for ${before - Number(pc.gold_gp)} gp (${r.status} ${J(r.body).slice(0, 140)})`);
        }
      }
    }
  }
});

await group('(h) by hand, on the pages', async () => {
  const net = async ({ method, path, body }) => { const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: J(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const f = await atTwo('Warlock');
  let done = null;
  const open = async (f2, cls) => {
    await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE id = ?", [f2.sessionId]); // levels are taken between sessions
    const page = await mountClient('components/LevelUpPage.jsx', { character: await f2.pc(), onLevelUp: (c) => { done = c; }, onBack: () => {} }, net);
    (await page.until(() => [...page.document.querySelectorAll('.class-option.existing')].find((x) => x.textContent.includes(cls)))).click();
    return page;
  };
  const tick = async (page, name) => { const l = await page.until(() => [...page.document.querySelectorAll('.subclass-option')].find((x) => x.querySelector('b')?.textContent === name)); if (!l) throw new Error(`no ${name} on the page`); l.querySelector('input').click(); await new Promise((r) => setTimeout(r, 30)); };
  const take = async (page, name) => { const s = await page.until(() => [...page.document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === name))); page.type(s, name); };
  const told = (page) => { page.type('.roll-row input', '4'); page.type('#subclass-story', 'It answered when nobody else did.'); };
  const field = (page, label) => [...page.document.querySelectorAll('.vestige-naming label')].find((l) => l.textContent.includes(label))?.querySelector('input, textarea');
  let page = await open(f, 'Warlock');
  await take(page, 'Vestige Patron'); told(page);
  check(await page.sees('Its name'), 'the page asks for its name');
  await tick(page, 'Undead'); await tick(page, 'Trickery');
  const onward = () => page.button('Choose Spells') || page.button('Review Level Up');
  check(onward()?.disabled === true, 'and does not go on without it');
  page.type(field(page, 'Its name'), 'Vell'); page.type(field(page, 'What it looks like'), 'a mask with nobody behind it');
  check(await page.until(() => onward()?.disabled === false), 'with it, it does');
  onward().click();
  const finishUp = async (p) => {
    for (let i = 0; i < 12 && !done; i++) {
      const b = [...p.document.querySelectorAll('button')].find((x) => !x.disabled && /^(Choose Spells|Review Level Up|Become level)/i.test(x.textContent.trim().replace(/^[^A-Za-z]+/, '')));
      if (b) b.click(); else p.document.querySelector('.spell-option-row')?.click();
      await new Promise((r) => setTimeout(r, 120));
    }
  };
  await finishUp(page);
  const v = await V.vestigeOf(f.characterId);
  check((await f.pc()).level === 3 && v?.name === 'Vell' && v.form === 'Undead' && v.domain === 'Trickery' && v.appearance === 'a mask with nobody behind it', `the level is taken and Vell is there (${(await f.pc()).level}, ${v?.name}, ${page.text().slice(0, 300)})`);
  page.close();

  // A wizard's two free spells, and the spellbook in a hand on the sheet.
  done = null;
  const w = await atTwo('Wizard', { known_spells: J(['Shield', 'Sleep']), prepared_spells: J(['Shield']), equipment: null });
  page = await open(w, 'Wizard');
  await take(page, 'Necromancer'); told(page);
  check(await page.sees('Necromancy Savant 0 of 2'), 'the page offers the two free Necromancy spells');
  await tick(page, 'Ray Of Sickness').catch(() => tick(page, 'Ray of Sickness')); await tick(page, 'False Life');
  await finishUp(page);
  check((await w.pc()).subclass === 'Necromancer' && /False Life/.test((await w.pc()).known_spells), `Necromancer, with them in the book (${(await w.pc()).known_spells}, ${page.text().slice(0, 200)})`);
  page.close();
  const sheet = await mountClient('components/CharacterSheet.jsx', { character: await w.pc(), onBack: () => {}, onCharacterUpdated: () => {} }, net);
  const tab = await sheet.until(() => [...sheet.document.querySelectorAll('button')].find((b) => /equip/i.test(b.textContent)));
  if (tab) tab.click();
  const hand = await sheet.until(() => [...sheet.document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'Spellbook')));
  check(!!hand, 'the off hand can hold the spellbook');
  if (hand) { sheet.type(hand, 'Spellbook'); await sheet.until(() => sheet.sent('PUT', '/api/character/').length); await new Promise((r) => setTimeout(r, 200)); }
  check(S.holdsSpellbook(await w.pc()), 'and then the engine knows it is held');
  sheet.close();
  void done;
});

await group('(i) the DM is told, and it is there in play', async () => {
  const { llm, server: s, play } = await atTheTable();
  const f = await warlock({ name: 'Quillon', domain: 'Trickery' });
  await dbRun('DELETE FROM dm_sessions WHERE id = ?', [f.sessionId]);
  llm.reply('Rain on the road. "Slower," says Quillon, "somebody is counting our steps."');
  const start = await s.post('/api/dm-session/start', { characterId: f.characterId });
  check(start.status === 200, `a session starts (${start.status} ${start.body?.error || ''})`);
  const sent = () => J(llm.calls.map((c) => c.body || c));
  check(/THE VESTIGE AT THE PLAYER'S SIDE: Quillon/.test(sent()), 'the DM is told who walks beside the player');
  f.sessionId = start.body.sessionId;
  llm.reply('Quillon tilts what passes for its head. [VESTIGE_MIND: About="the road" Thinks="it has been walked by the dead"]');
  const r = await play(f, 'I ask Quillon what it hears.');
  check(!!r?.narrative && !/VESTIGE_MIND|\[/.test(r.narrative), `the player reads the telling and no marker (${r?.narrative || J(r).slice(0, 200)})`);
  check(/Quillon \(the vestige, Undead\) is here/.test(sent()), 'the turn carries where it is and how it stands');
  check((await V.vestigeOf(f.characterId)).mind.opinions.some((o) => o.about === 'the road'), 'and what it made of the road is kept');
  llm.reply('It folds away like a letter. [SUBCLASS_USE: Feature="Vestige Companion" Option="dismiss"]');
  const gone = await play(f, 'I send Quillon away for now.');
  check((await row(f)).state === 'pocket' && /folds out of the world/.test(J(gone)), `sent away in play, and the player is told (${J(gone.mechanicalLines || gone).slice(0, 200)})`);
});

await group('(j) deleted with its warlock', async () => {
  const f = await warlock({ name: 'Quillon', domain: 'Trickery' });
  const { npc_id } = await row(f);
  const other = await warlock({ name: 'Another', domain: 'Trickery' });
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api/character/${f.characterId}`, { method: 'DELETE' });
  check(r.status === 200, `the warlock is deleted (${r.status})`);
  check(!(await dbGet('SELECT id FROM npcs WHERE id = ?', [npc_id])) && !(await dbGet('SELECT id FROM vestiges WHERE character_id = ?', [f.characterId])), 'and the vestige with them, record and person');
  check(!!(await row(other))?.npc_id, "another warlock's vestige is untouched");
});

server.closeAllConnections?.(); server.close();
for (const table of ['vestiges']) await dbRun(`DELETE FROM ${table}`);
finish();
