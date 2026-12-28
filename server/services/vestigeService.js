/**
 * The Vestige Patron's vestige (arcana-subclasses; Zach, 2026-12-27): a dying god who walks
 * beside its warlock. Two things at once, and neither stands in for the other:
 *
 *   a person   an `npcs` row like a companion's, with a mind, a want and opinions of its own.
 *              The DM voices it, it is among the party's company (so it hears, remembers and
 *              is spoken to), and nobody but the player gave it its name.
 *   a body     the Vestige Companion block, in a fight as a combat_allies row of kind
 *              'vestige' that acts in the warlock's turn. The `vestiges` row carries its hit
 *              points and uses between fights.
 *
 * It obeys in a fight because every level the warlock gains gives it back a little of what it
 * was. The domain it was the god of is chosen once; the shape it wears can change each dawn.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { roll } from '../utils/rng.js';
import { deadCharacter } from './characterDeathService.js';
import { spellProfileFor } from './combatStatsService.js';
import { holder, readCfg, writeCfg, seqOf, low, near, openWindow, openNow, closeWindow, payWithSlot, reactionBlock, takeReaction, usedOf, setUsed, swapPlaces } from './arcanaSubclassService.js';

const no = (reason) => ({ success: false, reason });
const active = () => import('./activeSpellService.js');
const actors = () => import('./entityService.js');

/** What each shape strikes with and shrugs off, and what its Divine Power does. */
export const FORMS = Object.freeze({
  Celestial: { type: 'radiant', power: 'Healing Touch', spirit: 'Summon Celestial' },
  Fiend: { type: 'fire', power: 'Fiendish Swap', spirit: 'Summon Fiend' },
  Undead: { type: 'necrotic', power: 'Cursed Invocation', spirit: 'Summon Undead' },
});
const SCORES = { str: 1, dex: 14, con: 10, int: 15, wis: 15, cha: 16 };

/** Who it was, by what it was the god of. HOMEBREW personalities: the book gives none. */
const NATURES = {
  Life: { was: 'a god of birth, bread and mended bones', traits: ['patient with everybody but itself', 'counts the living in every room it enters'], mannerism: 'reaches toward hurts it can no longer close', wants: 'to be prayed to once more by somebody who is not in pain', fears: 'that what it healed would have healed without it', opinion: ['death', 'a debt that is always called in too early'], agenda: 'It lets the warlock think all of its strength comes back with theirs. In truth it is spending some of what returns on keeping one old worshipper\'s grave from being forgotten, and it wants to be taken there.' },
  Light: { was: 'a god of dawn, truth and the lamp in the window', traits: ['says what it sees, and is sorry afterward', 'vain about how it looks by firelight'], mannerism: 'turns its face to any flame', wants: 'one more temple lit in its name, however small', fears: 'the hour before morning', opinion: ['lies', 'a kind of darkness people build for themselves'], agenda: 'It knows the name of the one who first put out its altars and has not said so. It watches for them, and weighs whether its warlock is strong enough yet to be told.' },
  Trickery: { was: 'a god of masks, bargains and doors left open', traits: ['laughs a beat too late', 'never answers the question it was asked first'], mannerism: 'wears small borrowed gestures of whoever spoke last', wants: 'to be the best story anybody ever told', fears: 'being taken at its word', opinion: ['honest folk', 'excellent company, and easy to rob'], agenda: 'It has not died of being forgotten: it hid, and something is still looking for it. It is steering the warlock away from the place where it is owed for.' },
  War: { was: 'a god of shield walls and the promise made before battle', traits: ['blunt, and proud of it', 'remembers the name of every soldier who died calling on it'], mannerism: 'stands where it can see the door', wants: 'a cause worth being shouted in a charge', fears: 'that it only ever helped people kill each other', opinion: ['courage', 'the only prayer it ever truly answered'], agenda: 'It once broke an oath to its own faithful, and that is why it fell. It is measuring the warlock by the promises they keep, and will want one of them kept at a cost.' },
};

// ---------------------------------------------------------------------------
// Its record
// ---------------------------------------------------------------------------

/** Its printed block at this warlock's level. */
export function vestigeStats({ level, cha, pb, spellAttack, form }) {
  return { ac: 13 + cha, maxHp: 4 + 4 * level, hitDice: level, attackBonus: spellAttack, damageDice: `1d6+${3 + cha}`, damageType: FORMS[form].type, pb, abilities: SCORES, speed: 5, fly: 30, passivePerception: 12 };
}

/** The vestige of this character with everything the rest of the engine asks of it, or null. */
export async function vestigeOf(characterId) {
  const row = await dbGet('SELECT v.*, n.name, n.nickname FROM vestiges v JOIN npcs n ON n.id = v.npc_id WHERE v.character_id = ?', [characterId]);
  if (!row) return null;
  const f = await holder('player', characterId);
  if (!f?.has('vestige_companion')) return null;
  const spellAttack = spellProfileFor({ ability_scores: f.row.ability_scores, level: f.total }, f.className, f.subclass)?.attackBonus ?? f.pb + f.mods.cha;
  const stats = vestigeStats({ level: f.level, cha: f.mods.cha, pb: f.pb, spellAttack, form: row.form });
  return { ...row, id: Number(row.id), npcId: Number(row.npc_id), f, stats, used: safeParse(row.used_json, {}) || {}, mind: safeParse(row.mind_json, {}) || {}, hp: Math.min(Number(row.current_hp), stats.maxHp) };
}
const save = (id, set) => dbRun(`UPDATE vestiges SET ${Object.keys(set).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(set), id]);
const saveUsed = (v) => save(v.id, { used_json: JSON.stringify(v.used) });

/** It answers its warlock for the first time, by the name they remembered. */
export async function foundVestige({ characterId, name, appearance = null, form, domain }) {
  if (!FORMS[form] || !NATURES[domain]) throw new Error(`no such vestige: ${form} of ${domain}`);
  const called = String(name || '').trim().slice(0, 80);
  if (!called) throw new Error('a vestige needs a name');
  const n = NATURES[domain];
  const pc = await dbGet('SELECT id, name, race, languages FROM characters WHERE id = ?', [characterId]);
  const look = String(appearance || '').trim().slice(0, 500) || null;
  const languages = [].concat(safeParse(pc?.languages, pc?.languages) || 'Common').map((l) => l?.name || l).join(', ');
  const made = await dbRun(`INSERT INTO npcs (name, race, gender, age, occupation, stat_block, cr, ac, hp, speed, ability_scores, languages, distinguishing_marks, personality_trait_1, personality_trait_2, mannerism, motivation, fear, background_notes, relationship_to_party, campaign_availability, complexity_tier, hidden_agenda, agenda_status, what_they_want_from_pc)
    VALUES (?, ?, 'unspecified', 'ageless', ?, 'Vestige Companion', NULL, ?, ?, '5 ft., fly 30 ft. (hover)', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'vestige', 'vestige', 'significant', ?, 'hidden', ?)`,
  [called, `Vestige (${form})`, 'dying god', 13, 16, JSON.stringify(SCORES), languages, look, n.traits[0], n.traits[1], n.mannerism, n.wants, n.fears,
    `${called} was ${n.was}. Nearly everybody has forgotten it. ${pc?.name || 'Its warlock'} has not, and their pact keeps it in the world: what they become, it gets back.`,
    JSON.stringify({ type: 'past', description: n.agenda, stakes: 'its trust in its warlock', who_else_knows: [], tells: [n.mannerism], tells_shown: 0 }), `To grow strong, because its divinity returns with their power; and ${n.wants}.`]);
  const npcId = Number(made.lastInsertRowid);
  const f = await holder('player', characterId);
  const hp = 4 + 4 * (f?.level || 3);
  await dbRun("INSERT INTO vestiges (character_id, npc_id, domain, form, appearance, state, current_hp, mind_json) VALUES (?, ?, ?, ?, ?, 'manifested', ?, ?)",
    [characterId, npcId, domain, form, look, hp, JSON.stringify({ opinions: [{ about: n.opinion[0], thinks: n.opinion[1] }] })]);
  return { npcId, name: called };
}

/** A Warlock level gained: the four hit points it brings are there at once. */
export async function vestigeGrows(characterId) {
  const v = await vestigeOf(characterId);
  if (v && v.state !== 'gone') await save(v.id, { current_hp: Math.min(v.stats.maxHp, v.hp + 4) });
}

/** For presence(): it is here only while it wears a body. */
export async function vestigeInCompany(characterId) {
  const v = await dbGet("SELECT v.npc_id, n.name, n.nickname FROM vestiges v JOIN npcs n ON n.id = v.npc_id JOIN characters c ON c.id = v.character_id WHERE v.character_id = ? AND v.state = 'manifested' AND COALESCE(c.is_dead, 0) = 0", [characterId]);
  return v ? { npcId: Number(v.npc_id), name: v.name, nickname: v.nickname } : null;
}

// ---------------------------------------------------------------------------
// Its body in a fight
// ---------------------------------------------------------------------------

/** Its combat_allies row in this session, or null. */
export async function bodyOf(sessionId, characterId) {
  if (!sessionId) return null;
  return (await (await actors()).listActiveFriendlyActors(sessionId)).find((a) => a.kind === 'vestige' && Number(a.ownerId) === Number(characterId)) || null;
}
/** Give it a body in the session: once, at a fight's start or when it returns. */
export async function embody(sessionId, seq, characterId) {
  const v = await vestigeOf(characterId);
  if (!v || v.state !== 'manifested' || v.hp <= 0 || v.f.row.is_dead) return null;
  const here = await bodyOf(sessionId, characterId);
  if (here) return here;
  const made = await (await actors()).createFriendlyActor(sessionId, seq || 1, {
    kind: 'vestige', name: v.name, ownerKind: 'player', ownerId: characterId, ownerName: v.f.name, maxHp: v.stats.maxHp, currentHp: v.hp, ac: v.stats.ac, attackBonus: v.stats.attackBonus,
    damageDice: v.stats.damageDice, dexMod: 2, statsJson: { type: v.form, size: 'Small', abilities: SCORES }, expiresKind: 'owner_death',
    flags: { vestige: true, damageType: v.stats.damageType, resist: [v.stats.damageType], saveBonus: { all: v.stats.pb }, fly: true, reach: 5, range: 60, ...(v.form === 'Undead' ? { undead: true } : {}) },
  });
  return made.success ? made.ally : null;
}
/** entityService says what happened to the body; the vestige keeps the score. `before` is the hit points it had. */
export async function bodyChanged(ally) {
  if (ally.flags?.semblance && !(ally.tempHp > 0)) await endSemblance(ally);
  await dbRun('UPDATE vestiges SET current_hp = ?, state = CASE WHEN ? <= 0 THEN \'gone\' ELSE state END WHERE character_id = ?', [Math.max(0, ally.currentHp), ally.currentHp, ally.ownerId]);
  if (ally.currentHp > 0) return;
  const f = await holder('player', ally.ownerId);
  const { pushDmNotice } = await import('./enemySpellService.js');
  await pushDmNotice(ally.sessionId, `${ally.name} is reduced to 0 hit points and vanishes; anything it wore or carried falls where it was. It is not dead: a 1-minute ceremony brings it back.`);
  if (f?.has('vestige_recovery') && !(await usedOf('player', f.id, 'au_vestige_recovery')) && !(await reactionBlock(ally.sessionId, f.id))) {
    await openWindow(ally.sessionId, 'vestige_recovery', { ally: ally.id });
    await pushDmNotice(ally.sessionId, `${f.name} can refuse it: Vestige Recovery, a Reaction and a Pact Magic slot. Ask, and if they do write [SUBCLASS_USE: Feature="Vestige Recovery"].`);
  }
}

/**
 * May it act on its own account now? For summonService.attackGate: null when the order is
 * paid. An attack costs the warlock's Bonus Action, or one attack of their Attack action
 * (Use="attack"); with the warlock Incapacitated it acts for itself.
 */
export async function orderVestige(sessionId, seq, ally, { use = null, label = null } = {}) {
  const tls = await import('./turnLedgerService.js');
  const key = await tls.ledgerKeyForTarget('player', ally.ownerId);
  const turn = await tls.checkTurnIdentity(sessionId, seq, key);
  if (!turn.allowed) return `${ally.name} acts only during ${ally.ownerName}'s turn`;
  if (await deadCharacter(ally.ownerId)) { await vestigeUnbound(sessionId, ally.ownerId); return `${ally.name} is gone: its warlock is dead`; }
  const { hasIncapacitatingCondition } = await import('./conditionService.js');
  const helpless = await hasIncapacitatingCondition('player', ally.ownerId) || Number((await dbGet('SELECT current_hp AS hp FROM characters WHERE id = ?', [ally.ownerId]))?.hp) <= 0;
  if (helpless) {
    const stamp = await tls.currentSlotKey(sessionId, seq);
    if (stamp && ally.flags.actedAt === stamp && !anotherBlow(ally, stamp)) return `${ally.name} has acted this turn`;
    await setFlags(ally, { actedAt: stamp });
    return null;
  }
  // Semblance of Life: one order, and every attack the spirit's body has.
  const slot = await tls.currentSlotKey(sessionId, seq);
  if (slot && anotherBlow(ally, slot)) { await setFlags(ally, { ordered: { at: slot, left: ally.flags.ordered.left - 1 } }); return null; }
  const begin = async () => { if (slot && Number(ally.flags.attacks) > 1) await setFlags(ally, { ordered: { at: slot, left: Number(ally.flags.attacks) - 1 } }); };
  if (/attack/i.test(String(use || ''))) {
    const { extraAttackCount } = await import('./classFeatureService.js');
    const f = await holder('player', ally.ownerId);
    const budget = await tls.getBudget(sessionId, seq, key);
    if (!budget) { await begin(); return null; }
    const extraAttacks = extraAttackCount(f?.row.class, f?.row.level);
    const go = tls.attackBudgetDecision(budget, { extraAttacks });
    if (!go.allowed) return go.reason;
    await tls.recordAttack(sessionId, seq, key, { extraAttacks });
    await begin();
    return null;
  }
  const b = await tls.checkBonus(sessionId, seq, key);
  if (!b.allowed) return b.reason;
  await tls.spendBonus(sessionId, seq, key, label || `ordering ${ally.name} to attack`);
  await begin();
  return null;
}
const anotherBlow = (ally, slot) => ally.flags.ordered?.at === slot && ally.flags.ordered.left > 0;
async function setFlags(ally, more) {
  const flags = { ...ally.flags, ...more };
  for (const k of Object.keys(flags)) if (flags[k] === null) delete flags[k];
  await dbRun('UPDATE combat_allies SET flags_json = ? WHERE id = ?', [JSON.stringify(flags), ally.id]);
  ally.flags = flags;
}

/** Vestige Power: the type its warlock shares while it is within 30 feet. */
export async function sharedResistance(sessionId, characterId, type) {
  const v = await vestigeOf(characterId);
  if (!v || v.state !== 'manifested' || v.stats.damageType !== type) return null;
  const sid = sessionId || (await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [characterId]))?.id;
  const body = await bodyOf(sid, characterId);
  if (body && !(await near(sid, { kind: 'player', id: characterId }, { kind: 'ally', id: body.id }, 30))) return null;
  return 'Vestige Power';
}
/** Cursed Invocation: does this enemy strike at Disadvantage, against the warlock or the vestige? */
export async function cursedAgainst(sessionId, enemyId, target) {
  const c = (await readCfg(sessionId)).vestigeCurse;
  if (!c || Number(c.enemyId) !== Number(enemyId)) return false;
  return (target.type === 'player' && Number(target.id) === Number(c.by)) || (target.type === 'ally' && Number(target.id) === Number(c.ally));
}
/** A round of the warlock's has gone by: the curse is a minute long. */
export async function curseTick(sessionId, characterId) {
  const cfg = await readCfg(sessionId);
  if (!cfg.vestigeCurse || Number(cfg.vestigeCurse.by) !== Number(characterId)) return;
  cfg.vestigeCurse.rounds -= 1;
  if (cfg.vestigeCurse.rounds <= 0) delete cfg.vestigeCurse;
  await writeCfg(sessionId, cfg);
}

// ---------------------------------------------------------------------------
// Rests
// ---------------------------------------------------------------------------

export async function vestigeRest(characterId, type) {
  const v = await vestigeOf(characterId);
  if (!v) return [];
  const long = type === 'long';
  if (long || v.f.has('vestige_power')) delete v.used.power;
  const set = { used_json: JSON.stringify(v.used) };
  const out = [];
  if (long) {
    if (v.state !== 'gone') set.current_hp = v.stats.maxHp;
    set.dice_used = Math.max(0, Number(v.dice_used) - Math.max(1, Math.ceil(v.stats.hitDice / 2)));
    const r = await dbGet('SELECT class_resources_json FROM characters WHERE id = ?', [characterId]);
    const res = safeParse(r?.class_resources_json, {}) || {};
    res.vestigeForm = true;
    await dbRun('UPDATE characters SET class_resources_json = ? WHERE id = ?', [JSON.stringify(res), characterId]);
    out.push(`${v.name} may take a new shape this morning: Celestial, Fiend or Undead, and however you picture it.`);
  } else if (v.state === 'manifested' && v.hp < v.stats.maxHp) {
    // Its Hit Point Dice are its own, and its own to roll: as many as it needs.
    let hp = v.hp;
    let dice = 0;
    while (hp < v.stats.maxHp && Number(v.dice_used) + dice < v.stats.hitDice) { hp = Math.min(v.stats.maxHp, hp + roll(6, 1, { reason: `Hit Point Die: ${v.name}` }).total); dice += 1; }
    if (dice) { set.current_hp = hp; set.dice_used = Number(v.dice_used) + dice; out.push(`${v.name} regains ${hp - v.hp} hit points.`); }
  }
  await save(v.id, set);
  if (set.current_hp != null) await dbRun("UPDATE combat_allies SET current_hp = ? WHERE kind = 'vestige' AND owner_id = ? AND status = 'active'", [set.current_hp, characterId]);
  return out;
}

// ---------------------------------------------------------------------------
// [SUBCLASS_USE]
// ---------------------------------------------------------------------------

/** The Magic action, for a warlock in a fight. */
const magicAction = async (sessionId, f, label, dry) => (await active()).pay(sessionId, await seqOf(sessionId), { kind: 'player', id: f.id, name: f.name }, 'action', label, dry);
const ceremonyHours = 1 / 60;

export async function useVestige(context, f, key, asked, p) {
  const { sessionId } = context;
  const v = await vestigeOf(f.id);
  if (!v) return no('their vestige has no name yet: it is named on the level-up page');
  const seq = await seqOf(sessionId);
  const inFight = !!(seq && await (await import('./combatTurnService.js')).getTurnState(sessionId, seq).catch(() => null));
  const said = `${asked} ${low(p.Option)}`;
  if (key === 'vestige_recovery') return recover(context, v, seq);
  if (key === 'semblance_of_life') return semblance(context, v, seq);
  if (/divine power|cursed|swap|healing touch/.test(said)) return divinePower(context, v, seq, p);
  if (/dismiss|pocket|send away/.test(said)) {
    if (v.state !== 'manifested') return no(`${v.name} is not here to send away`);
    const cost = await magicAction(sessionId, f, `dismissing ${v.name}`, true);
    if (cost) return no(cost);
    await magicAction(sessionId, f, `dismissing ${v.name}`);
    const body = await bodyOf(sessionId, f.id);
    if (body) { if (body.flags.semblance) await endSemblance(body); await (await actors()).dismissFriendlyActor(body.id, 'dismissed'); }
    await save(v.id, { state: 'pocket' });
    return { success: true, line: `⚙ ${v.name} folds out of the world.`, fact: `${v.name} is in its pocket dimension, unhurt and out of reach; what it carried lies where it stood` };
  }
  if (/return|reappear|recall|call back/.test(said)) {
    if (v.state !== 'pocket') return no(v.state === 'gone' ? `${v.name} was reduced to 0 hit points: only the 1-minute ceremony brings it back` : `${v.name} is here already`);
    const cost = await magicAction(sessionId, f, `calling ${v.name}`, true);
    if (cost) return no(cost);
    await magicAction(sessionId, f, `calling ${v.name}`);
    await save(v.id, { state: 'manifested' });
    if (inFight) await embody(sessionId, seq, f.id);
    return { success: true, line: `⚙ ${v.name} steps back into the world.`, fact: `${v.name} appears within 30 feet of ${f.name}` };
  }
  if (/ceremony|manifest|bring back/.test(said)) {
    if (v.state !== 'gone') return no(`${v.name} is not lost`);
    if (inFight) return no('the ceremony takes a minute, and there is a fight on');
    await save(v.id, { state: 'manifested', current_hp: v.stats.maxHp });
    const cfg = await readCfg(sessionId); cfg.elapsedHours = (Number(cfg.elapsedHours) || 0) + ceremonyHours; await writeCfg(sessionId, cfg);
    return { success: true, line: `⚙ A minute's ceremony, and ${v.name} is whole beside you.`, fact: `${v.name} is manifested within 5 feet of ${f.name}, at full hit points` };
  }
  if (/form|shape|appear/.test(said)) {
    const form = Object.keys(FORMS).find((x) => said.includes(low(x)));
    const res = safeParse(f.row.class_resources_json, {}) || {};
    if (!res.vestigeForm) return no('it changes its shape when a long rest ends, once');
    if (!form) return no('Option= must name the new form: "new form: Celestial", Fiend or Undead');
    delete res.vestigeForm;
    await dbRun('UPDATE characters SET class_resources_json = ? WHERE id = ?', [JSON.stringify(res), f.id]);
    const look = String(p.Target || '').trim().slice(0, 500) || v.appearance;
    await save(v.id, { form, appearance: look, state: 'manifested', ...(v.state === 'gone' ? { current_hp: v.stats.maxHp } : {}) });
    await dbRun('UPDATE npcs SET race = ?, distinguishing_marks = ? WHERE id = ?', [`Vestige (${form})`, look, v.npcId]);
    const body = await bodyOf(sessionId, f.id);
    if (body) { await (await actors()).dismissFriendlyActor(body.id, 'new form'); await embody(sessionId, seq, f.id); }
    // The sheet's own record of what it is; the domain is never touched.
    const choices = { ...f.choices, vestige_form: form };
    await dbRun('UPDATE characters SET subclass_choices_json = ? WHERE id = ?', [JSON.stringify(choices), f.id]);
    return { success: true, line: `⚙ ${v.name} wears a new shape: ${form}.`, fact: `${v.name} is a ${form} now${look ? `: ${look}` : ''}. It is the same person` };
  }
  return no('Option= must be dismiss, return, ceremony or new form; an attack is [ATTACK: Attacker="' + v.name + '" Target="…"]');
}

async function divinePower(context, v, seq, p) {
  const { sessionId } = context;
  const { f } = v;
  if (v.state !== 'manifested') return no(`${v.name} is not here`);
  if (v.used.power) return no(`Divine Power is spent until ${f.has('vestige_power') ? 'a short or long rest' : 'a long rest'}`);
  const body = await embody(sessionId, seq, f.id);
  const me = { kind: 'player', id: f.id, name: f.name };
  const it = body ? { kind: 'ally', id: body.id, name: v.name } : null;
  if (seq) {
    // Its own Bonus Action, in its warlock's turn: the book lets the order cost the warlock nothing beyond what an action would.
    const { checkTurnIdentity, ledgerKeyForPlayer, currentSlotKey } = await import('./turnLedgerService.js');
    const turn = await checkTurnIdentity(sessionId, seq, await ledgerKeyForPlayer(f.id));
    if (!turn.allowed) return no(`${v.name} acts only during ${f.name}'s turn`);
    const stamp = await currentSlotKey(sessionId, seq);
    if (stamp && body?.flags.bonusAt === stamp) return no(`${v.name} has taken its Bonus Action this turn`);
    if (body && stamp) await setFlags(body, { bonusAt: stamp });
  }
  const spend = async () => { v.used.power = 1; await saveUsed(v); };
  if (v.form === 'Fiend') {
    if (body && !(await near(sessionId, me, it, 60))) return no(`${v.name} is more than 60 feet away`);
    if (body) await swapPlaces(sessionId, seq, me, it);
    await spend();
    return { success: true, line: `⚙ Fiendish Swap: you stand where ${v.name} stood, and it where you did.`, fact: `${f.name} and ${v.name} have teleported into each other's places` };
  }
  const who = p.Target ? await (await active()).whoIs(context, seq, p.Target) : null;
  if (v.form === 'Undead') {
    if (who?.kind !== 'enemy') return no('Target= must be a creature in the fight, within 30 feet of the vestige');
    if (!(await near(sessionId, it, who, 30))) return no(`${who.name} is more than 30 feet from ${v.name}`);
    await spend();
    const cfg = await readCfg(sessionId);
    cfg.vestigeCurse = { enemyId: who.id, name: who.name, by: f.id, ally: body?.id ?? null, rounds: 10 };
    await writeCfg(sessionId, cfg);
    return { success: true, line: `⚙ Cursed Invocation: ${who.name} cannot strike straight at you or ${v.name}.`, fact: `${who.name} is cursed for 1 minute: Disadvantage on attack rolls against ${f.name} and ${v.name}` };
  }
  if (!who || (it && who.kind === 'ally' && Number(who.id) === Number(it.id))) return no('Target= must be another creature it touches');
  if (!(await near(sessionId, it || me, who, 5 + 30))) return no(`${who.name} is out of ${v.name}'s reach this turn`);
  await spend();
  const amount = roll(8, 2, { reason: `Healing Touch: ${v.name}` }).total + f.mods.cha;
  const got = who.kind === 'ally' ? (await (await actors()).healFriendlyActor(who.id, amount))?.healed || 0
    : who.kind === 'enemy' ? (await (await import('./enemySpellService.js')).healEnemy(sessionId, seq, who.name, amount)).applied || 0
      : await (await import('./spellCastService.js')).applyHealing({ kind: who.kind, id: who.id, name: who.name }, amount, 'Healing Touch', { by: v.name, over: false });
  let ended = null;
  if (who.kind !== 'ally') {
    const { getConditions, removeCondition } = await import('./conditionService.js');
    const has = await getConditions(who.kind, who.id);
    ended = [low(p.Option).match(/blinded|deafened|poisoned/)?.[0], 'blinded', 'poisoned', 'deafened'].find((c) => c && has.includes(c)) || null;
    if (ended) await removeCondition(who.kind, who.id, ended);
  }
  return { success: true, line: `⚙ Healing Touch: ${who.kind === 'player' ? 'you regain' : `${who.name} regains`} ${got} hit points${ended ? `, and ${who.kind === 'player' ? 'are' : 'is'} no longer ${ended}` : ''}.` };
}

async function recover(context, v, seq) {
  const { sessionId } = context;
  const { f } = v;
  if (await usedOf('player', f.id, 'au_vestige_recovery')) return no('Vestige Recovery is spent until a long rest');
  const w = openNow(await readCfg(sessionId), 'vestige_recovery');
  if (!w) return no(`it answers the moment ${v.name} drops to 0 hit points`);
  const barred = await reactionBlock(sessionId, f.id);
  if (barred) return no(barred);
  const { pactSlotsForWarlockLevel } = await import('./spellbookService.js');
  const at = pactSlotsForWarlockLevel(f.level)?.level || 5;
  const paid = await payWithSlot(f, at, at);
  if (paid.reason) return no('no Pact Magic slot is left');
  await takeReaction(sessionId, f.id);
  await setUsed('player', f.id, 'au_vestige_recovery', 1);
  await closeWindow(sessionId, 'vestige_recovery');
  await save(v.id, { state: 'manifested', current_hp: v.stats.maxHp });
  await dbRun("UPDATE combat_allies SET status = 'active', current_hp = max_hp WHERE id = ? AND kind = 'vestige'", [w.ally]);
  if (seq && !(await bodyOf(sessionId, f.id))) await embody(sessionId, seq, f.id);
  return { success: true, line: `⚙ Vestige Recovery: ${v.name} does not fall. It is whole again.`, fact: `${v.name} is at its hit point maximum and teleports to an empty space ${f.name} can see within 30 feet of where it was` };
}

async function semblance(context, v, seq) {
  const { sessionId } = context;
  const { f } = v;
  if (await usedOf('player', f.id, 'au_semblance')) return no('Semblance of Life is spent until a long rest');
  if (v.state !== 'manifested') return no(`${v.name} is not here`);
  const { spiritBlock } = await import('./summonService.js');
  const L = Math.min(9, Math.floor(f.level / 2));
  const block = spiritBlock(FORMS[v.form].spirit, L);
  if (!block) return no(`the engine holds no ${v.form === 'Fiend' ? 'Fiendish' : v.form} Spirit block, so it cannot become one yet: ${FORMS[v.form].spirit} is not in the game's spirits`);
  const body = await embody(sessionId, seq, f.id);
  if (!body) return no(`${v.name} has no body to change`);
  if (!(await near(sessionId, { kind: 'player', id: f.id }, { kind: 'ally', id: body.id }, 90))) return no(`${v.name} is more than 90 feet away`);
  const cost = await magicAction(sessionId, f, 'Semblance of Life', true);
  if (cost) return no(cost);
  await magicAction(sessionId, f, 'Semblance of Life');
  await setUsed('player', f.id, 'au_semblance', 1);
  await dbRun('UPDATE combat_allies SET temp_hp = ?, armor_class = ?, damage_dice = ? WHERE id = ?', [block.hp, block.ac, block.dice, body.id]);
  await setFlags(body, { semblance: { minutes: 60 }, attacks: Math.max(1, Math.floor(L / 2)), ranged: !!block.ranged });
  return { success: true, line: `⚙ Semblance of Life: for an hour ${v.name} is something like what it was.`, fact: `${v.name} has the ${v.form} Spirit's body (spell level ${L}) with ${block.hp} temporary hit points and up to ${Math.max(1, Math.floor(L / 2))} attacks when ordered. It is the same person, keeps Divine Power and its own hit points, and is itself again after an hour or when those are gone` };
}
async function endSemblance(ally) {
  const v = await vestigeOf(ally.ownerId);
  if (!v) return;
  await dbRun('UPDATE combat_allies SET armor_class = ?, damage_dice = ?, temp_hp = 0 WHERE id = ?', [v.stats.ac, v.stats.damageDice, ally.id]);
  await setFlags(ally, { semblance: null, attacks: null, ranged: null });
}
/** Minutes have gone by for this body: Semblance of Life lasts an hour. */
export async function semblancePasses(ally, minutes) {
  if (!ally.flags?.semblance) return;
  const left = ally.flags.semblance.minutes - minutes;
  if (left <= 0) await endSemblance(ally); else await setFlags(ally, { semblance: { minutes: left } });
}
/** Its warlock is dead, and the pact with them: the body goes. */
export async function vestigeUnbound(sessionId, characterId) {
  const body = await bodyOf(sessionId, characterId);
  if (body) await (await actors()).dismissFriendlyActor(body.id, 'its warlock is dead');
}

// ---------------------------------------------------------------------------
// Its mind
// ---------------------------------------------------------------------------

/** [VESTIGE_MIND: About="…" Thinks="…"]: it has made up its mind about something, and will remember. */
registerHandler('VESTIGE_MIND', async (parsed, context) => {
  if (!context?.characterId) return null;
  const v = await vestigeOf(context.characterId);
  const about = String(parsed?.About || '').trim().slice(0, 120);
  const thinks = String(parsed?.Thinks || '').trim().slice(0, 240);
  if (!v || !about || !thinks) return { type: 'vestige_mind', success: false, reason: !v ? 'there is no vestige' : 'it needs About= and Thinks=' };
  const opinions = [...(v.mind.opinions || []).filter((o) => low(o.about) !== low(about)), { about, thinks }].slice(-12);
  await save(v.id, { mind_json: JSON.stringify({ ...v.mind, opinions }) });
  return { type: 'vestige_mind', success: true, about, thinks };
});

/** DM-only: who it is. Goes where the companions' blocks go. */
export async function vestigePrompt(characterId) {
  const v = await vestigeOf(characterId);
  if (!v) return '';
  const n = await dbGet('SELECT * FROM npcs WHERE id = ?', [v.npcId]);
  const { buildAgendaPromptBlock } = await import('./npcComplexityService.js');
  const agenda = buildAgendaPromptBlock(n, characterId);
  return ['', '', `THE VESTIGE AT THE PLAYER'S SIDE: ${v.name}`,
    `${n.background_notes} It is a person, voiced by you, with its own mind; never background, never a pet, never a tool that waits to be used.`,
    `  Shape now: a Small ${v.form}${v.appearance ? `. As the player pictures it: ${v.appearance}` : ''}. It always bears something supernatural, floats more than it walks (Speed 5, Fly 30, hover), and has almost no strength in its hands.`,
    `  Mind: Intelligence 15, Wisdom 15, Charisma 16: sharper than most people it meets. It speaks every language the player speaks.`,
    `  Character: ${[n.personality_trait_1, n.personality_trait_2].filter(Boolean).join('; ')}. Habit: ${n.mannerism}. Wants: ${n.motivation}. Fears: ${n.fear}.`,
    ...((v.mind.opinions || []).length ? [`  What it thinks: ${v.mind.opinions.map((o) => `${o.about}: ${o.thinks}`).join('; ')}.`] : []),
    `  The pact is between two who need each other: the player's growth gives it back its divinity, and it lends them power. In a fight it obeys them for that reason. Out of one it argues, notices, asks, refuses a small thing, speaks up when it has cause to.`,
    `  What it was the god of (${v.domain}) never changes, whatever shape it wears.`,
    ...(agenda ? [agenda] : []),
    '  When something changes its mind, write [VESTIGE_MIND: About="<who or what>" Thinks="<what it holds now, in a few words>"]: it will remember. Let it speak in most scenes it is in, a line or two, and let it be wrong sometimes.',
  ].join('\n');
}

/** The live line: where it is and how it stands. */
export async function vestigeLine(characterId) {
  const v = await vestigeOf(characterId);
  if (!v) return null;
  if (v.state === 'gone') return `${v.name} (the vestige) is NOT here: reduced to 0 hit points. It cannot speak or act until a 1-minute ceremony outside a fight: [SUBCLASS_USE: Feature="Vestige Companion" Option="ceremony"].`;
  if (v.state === 'pocket') return `${v.name} (the vestige) is NOT here: dismissed to its pocket dimension. A Magic action brings it back: [SUBCLASS_USE: Feature="Vestige Companion" Option="return"].`;
  return `${v.name} (the vestige, ${v.form}) is here: hit points ${v.hp}/${v.stats.maxHp}; Divine Power (${FORMS[v.form].power}) ${v.used.power ? 'spent' : 'ready'}. A dying god with a mind of its own, voiced by you.${(v.mind.opinions || []).length ? ` Of late it holds: ${v.mind.opinions.slice(-3).map((o) => `${o.about}: ${o.thinks}`).join('; ')}.` : ''}`;
}

export const VESTIGE_HOW = [
  'The vestige in a fight acts in the player\'s turn. It moves and reacts on its own, and Dodges unless ordered: an order costs the player\'s Bonus Action. Its strike: [ATTACK: Attacker="<its name>" Target="…"]; with Use="attack" the player gives up one of their own attacks for it instead.',
  'Its Divine Power: [SUBCLASS_USE: Feature="Divine Power" Target="…"]. To send it away, call it back, bring it back after a fall or change its shape after a long rest: [SUBCLASS_USE: Feature="Vestige Companion" Option="dismiss|return|ceremony|new form: Celestial, Fiend or Undead" Target="<how it looks now>"].',
];

export default { FORMS, foundVestige, vestigeOf, embody, useVestige, vestigePrompt, vestigeLine };
