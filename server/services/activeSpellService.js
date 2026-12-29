/**
 * Spells that go on doing things after they are cast (arcana-spells-feats, 2026-12-27).
 *
 * session_config.activeSpells holds one entry for each running spell that has more to
 * it than a condition: { id, spell, name, level, caster {kind,id,name,key}, dc, mod,
 * targets, data, minutesLeft, concentration, seq }. A round is a tenth of a minute, so
 * one count serves the fight and the road.
 *
 *   beforeSpell   refusals and special targets, before anything is spent
 *   afterSpell    what the cast itself leaves behind
 *   [SPELL_EFFECT] what the caster does with it later: a drain, a wave, a gaze
 *   spellTurnBoundary / passSpellTime / endCasterSpells   the clock and the end
 *
 * The player's dice are asked for (playerReactionDiceService, kind spell_followup) and
 * never rolled; everybody else's are the engine's.
 */
import { dbGet, dbRun, dbAll } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { isPlayerRef } from '../utils/playerName.js';
import { lookupSpell, isConcentrationSpell } from '../data/spellCatalog.js';
import { registerHandler } from './markerPipeline.js';
import { damageAfterSave } from './combatHouseRules.js';
import { getConditions, addCondition, removeCondition, exhaustionLevel, findCompanionIdByName } from './conditionService.js';

const KEY = 'activeSpells';
const ROUND = 0.1; // minutes
const no = (reason) => ({ type: 'spell_effect', success: false, house: true, reason });
const keyOf = (s) => String(s || '').trim().toLowerCase();
const same = (a, b) => a.kind === b.kind && Number(a.id) === Number(b.id);
const list = (s) => String(s || '').split(',').map((t) => t.trim()).filter(Boolean);
const names = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

const readCfg = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
const writeCfg = (sessionId, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
const tell = async (sessionId, text) => (await import('./enemySpellService.js')).pushDmNotice(sessionId, text);

export async function runningSpells(sessionId) {
  const l = sessionId ? (await readCfg(sessionId))[KEY] : null;
  return Array.isArray(l) ? l : [];
}
async function changeSpells(sessionId, fn) {
  const cfg = await readCfg(sessionId);
  const next = fn(Array.isArray(cfg[KEY]) ? cfg[KEY] : []);
  if (next.length) cfg[KEY] = next; else delete cfg[KEY];
  await writeCfg(sessionId, cfg);
}
const saveSpell = (sessionId, a) => changeSpells(sessionId, (l) => l.map((x) => (x.id === a.id ? a : x)));

/** The session somebody is playing in: conditions and hit points know the person, not the table. */
async function sessionOf(kind, id) {
  if (kind === 'enemy') return (await dbGet('SELECT session_id FROM combat_enemies WHERE id = ?', [id]))?.session_id ?? null;
  const pc = kind === 'companion' ? (await dbGet('SELECT recruited_by_character_id AS c FROM companions WHERE id = ?', [id]))?.c : id;
  return pc == null ? null : (await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [pc]))?.id ?? null;
}
/** Running spells of this name that rest on somebody. */
async function restingOn(kind, id, spell, sessionId = null) {
  const sid = sessionId ?? await sessionOf(kind, id);
  return (await runningSpells(sid)).filter((a) => a.spell === spell && (a.targets || []).some((t) => same(t, { kind, id })));
}

// ---------------------------------------------------------------------------
// Who is who
// ---------------------------------------------------------------------------

export async function whoIs(context, seq, name) {
  const pc = await dbGet('SELECT id, name, nickname FROM characters WHERE id = ?', [context.characterId]);
  if (!name || isPlayerRef(String(name), pc?.name, pc?.nickname)) return pc && { kind: 'player', id: pc.id, name: pc.name };
  const comp = await findCompanionIdByName(context.characterId, String(name)).catch(() => null);
  if (comp) return { kind: 'companion', id: comp, name: String(name) };
  if (!context.sessionId) return null;
  const { findActiveEnemy } = await import('./enemyCombatService.js');
  const enemy = seq ? await findActiveEnemy(context.sessionId, seq, name) : null;
  if (enemy) return { kind: 'enemy', id: enemy.id, name: enemy.name, row: enemy };
  const { findActiveAlly } = await import('./allyCombatService.js');
  const ally = await findActiveAlly(context.sessionId, name);
  return ally ? { kind: 'ally', id: ally.id, name: ally.name, row: ally } : null;
}
async function turnKey(sessionId, seq, who) {
  const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
  const { combatFallbackId } = await import('./worldIdService.js');
  return who.kind === 'enemy' ? combatFallbackId(sessionId, seq, who.id) : who.kind === 'ally' ? `ally:${who.id}` : ledgerKeyForTarget(who.kind, who.id);
}
const seqOf = async (sessionId) => (await import('./enemyCombatService.js')).getCurrentEncounterSeq(sessionId).catch(() => null);
const turnStamp = async (sessionId, seq) => (seq ? (await import('./turnLedgerService.js')).currentSlotKey(sessionId, seq) : null);
export async function feetBetween(sessionId, seq, a, b) {
  if (!seq) return null;
  const { distanceBetween } = await import('./movementService.js');
  return (await distanceBetween(sessionId, seq, await turnKey(sessionId, seq, a), await turnKey(sessionId, seq, b)).catch(() => null))?.feet ?? null;
}
async function hpOf(who) {
  if (who.kind === 'player') return Number((await dbGet('SELECT current_hp AS hp FROM characters WHERE id = ?', [who.id]))?.hp) || 0;
  if (who.kind === 'companion') return Number((await dbGet('SELECT companion_current_hp AS hp FROM companions WHERE id = ?', [who.id]))?.hp) || 0;
  return Number((await dbGet(`SELECT current_hp AS hp FROM ${who.kind === 'ally' ? 'combat_allies' : 'combat_enemies'} WHERE id = ?`, [who.id]))?.hp) || 0;
}
async function kindOfCreature(who) {
  if (who.kind === 'player') return (await dbGet('SELECT race FROM characters WHERE id = ?', [who.id]))?.race ? 'humanoid' : '';
  if (who.kind === 'companion') return 'humanoid';
  const row = await dbGet(`SELECT name, stats_json FROM ${who.kind === 'ally' ? 'combat_allies' : 'combat_enemies'} WHERE id = ?`, [who.id]);
  const type = safeParse(row?.stats_json, null)?.type;
  if (type) return String(type?.type || type).toLowerCase();
  const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
  return String((await lookupBestiaryFull(row?.name).catch(() => null))?.type || '').toLowerCase();
}

// ---------------------------------------------------------------------------
// What a running spell does to the rest of the engine
// ---------------------------------------------------------------------------

const METAL = ['paralyzed', 'petrified', 'poisoned'];
/** Iron Body against a new condition: { name, source } when it cannot land, else null. */
export async function spellImmunity(kind, id, key, current = []) {
  const tiring = /^exhaustion/.test(key);
  if (!tiring && !METAL.includes(key)) return null;
  if (tiring && exhaustionLevel([key]) <= exhaustionLevel(current)) return null;
  const [on] = await restingOn(kind, id, 'iron body');
  return on ? { name: on.targets.find((t) => same(t, { kind, id })).name, source: 'Iron Body' } : null;
}

/** Invulnerability, and Iron Body against poison: is this damage nothing? */
export async function spellTurnsDamage(kind, id, damageType = null, sessionId = null) {
  if ((await restingOn(kind, id, 'invulnerability', sessionId)).length) return 'Invulnerability';
  return keyOf(damageType) === 'poison' && (await restingOn(kind, id, 'iron body', sessionId)).length ? 'Iron Body' : null;
}
/** Iron Body's Resistance to this type. */
export async function spellResists(kind, id, damageType, sessionId = null) {
  return /^(bludgeoning|fire|piercing|slashing)$/i.test(String(damageType || '')) && (await restingOn(kind, id, 'iron body', sessionId)).length ? 'Iron Body' : null;
}

/** Aura of Evasion: does it cover this one now? */
export async function auraOfEvasion(kind, id, sessionId = null) {
  if (!['player', 'companion', 'enemy'].includes(kind)) return false;
  const sid = sessionId ?? await sessionOf(kind, id);
  for (const a of (await runningSpells(sid)).filter((x) => x.spell === 'aura of evasion')) {
    if ((a.caster.kind === 'enemy') !== (kind === 'enemy')) continue;
    const { hasIncapacitatingCondition } = await import('./conditionService.js');
    if (await hasIncapacitatingCondition(kind, id)) return false;
    if (same(a.caster, { kind, id })) return true;
    const feet = await feetBetween(sid, await seqOf(sid), a.caster, { kind, id });
    if (feet == null || feet <= 30) return true;
  }
  return false;
}
/** Damage after a save, Aura of Evasion counted: none on a success, half on a failure. */
export async function evadedDamage(who, ability, onSave, total, save, sessionId = null) {
  if (keyOf(ability).slice(0, 3) !== 'dex' || (onSave || 'half') !== 'half' || !(await auraOfEvasion(who.kind, who.id, sessionId))) return damageAfterSave(total, save, onSave || 'half');
  return save?.success ? 0 : Math.floor(total / 2);
}

/** Speed as running spells and feats leave it. */
export async function spellSpeed(sessionId, kind, id, speed) {
  if (!(speed > 0)) return speed;
  const conds = await getConditions(kind, id).catch(() => []);
  const { featSpeed } = await import('./magicFeatService.js');
  let out = speed + await featSpeed(sessionId, kind, id) + await (await import('./arcanaSubclassService.js')).stoneSpeed(kind, id);
  for (const a of await runningSpells(sessionId)) if (a.spell === 'distorted distance' && (a.data.fast || []).some((t) => same(t, { kind, id }))) out += 20;
  if (conds.includes('hobbled')) out = Math.floor(out / 2);
  return conds.includes('wracked') ? Math.min(10, out) : out;
}
/** Ground that is hard going for this one: Grave Ground for the caster's enemies, a stretched floor for its victim. */
export async function hardGround(sessionId, who) {
  for (const a of await runningSpells(sessionId)) {
    if (a.spell === 'distorted distance' && (a.data.slow || []).some((t) => same(t, who))) return a.name;
  }
  return null;
}

/** Zone of Amicability: the lowest a d20 counts for when this one tries to win somebody over. */
export async function influenceFloor(sessionId, kind, id, check) {
  if (!/persuasion|deception|intimidation|performance|animal handling/i.test(String(check || ''))) return 0;
  return (await runningSpells(sessionId)).some((a) => a.spell === 'zone of amicability' && same(a.caster, { kind, id })) ? 10 : 0;
}

/** Dueling Ground: a duelist who falls is Stable and outside. Null when no duel holds them. */
export async function duelCatch(kind, id) {
  const sid = await sessionOf(kind, id);
  const [a] = await restingOn(kind, id, 'dueling ground', sid);
  if (!a) return null;
  const me = a.targets.find((t) => same(t, { kind, id }));
  a.targets = a.targets.filter((t) => !same(t, me));
  await saveSpell(sid, a);
  const seq = await seqOf(sid);
  if (seq) {
    const { readZones, nearestUnoccupiedZone, positionOf, teleportActor } = await import('./movementService.js');
    const key = await turnKey(sid, seq, me);
    const zones = await readZones(sid, seq).catch(() => null);
    const here = zones?.zones?.length ? positionOf(zones, key) : null;
    const out = here && nearestUnoccupiedZone({ ...zones, zones: zones.zones.filter((z) => keyOf(z) !== keyOf(here)) }, here, key);
    if (out) await teleportActor(sid, key, out, { encounterSeq: seq });
  }
  const left = a.targets.map((t) => t.name);
  await tell(sid, `${me.name} fell in the dueling ground: they are at 0 hit points, Unconscious and STABLE, and lie just outside it. No death saves are owed.${left.length === 1 ? ` ${left[0]} is the last one standing, and a crown of runes shows above them for a moment.` : ''}`);
  if (left.length <= 1) await endSpell(sid, a);
  if (kind === 'player') await dbRun('UPDATE characters SET death_save_successes = 3, death_save_failures = 0, is_unconscious = 1 WHERE id = ?', [id]);
  else if (kind === 'companion') await dbRun('UPDATE companions SET death_save_successes = 3, death_save_failures = 0 WHERE id = ?', [id]);
  if (kind !== 'enemy') {
    const { startStableRecovery } = await import('./healersKitService.js');
    await startStableRecovery({ kind, id, sessionId: sid });
  }
  return { stable: true, name: me.name, spell: a.name };
}

/** Somebody asleep in a Catnap was hurt: they wake. */
export async function wokenByHurt(kind, id) {
  const sid = await sessionOf(kind, id);
  for (const a of await restingOn(kind, id, 'catnap', sid)) await wake(sid, a, { kind, id });
}
async function wake(sessionId, a, who) {
  a.targets = a.targets.filter((t) => !same(t, who));
  await saveSpell(sessionId, a);
  await removeCondition(who.kind, who.id, 'unconscious').catch(() => null);
  if (!a.targets.length) await changeSpells(sessionId, (l) => l.filter((x) => x.id !== a.id));
}

/** An enemy died: a lantern near enough catches a piece of its soul. */
export async function lanternCatches(sessionId, seq, enemy) {
  for (const a of (await runningSpells(sessionId)).filter((x) => x.spell === 'spirit lantern')) {
    if (a.caster.kind === 'enemy' || (a.data.fragments || 0) >= a.mod) continue;
    if (((await feetBetween(sessionId, seq, a.caster, { kind: 'enemy', id: enemy.id })) ?? 0) > 60) continue;
    a.data.fragments = (a.data.fragments || 0) + 1;
    await saveSpell(sessionId, a);
    await tell(sessionId, `A fragment of ${enemy.name}'s soul drifts into ${a.caster.name}'s lantern: it holds ${a.data.fragments}.`);
  }
}

// ---------------------------------------------------------------------------
// Harm: a save or none, dice asked of the player, everybody else's rolled
// ---------------------------------------------------------------------------

const FULL = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const rollDice = (dice) => String(dice).split('+').reduce((n, t) => { const m = /^(\d+)d(\d+)$/.exec(t.trim()); return n + (m ? roll(Number(m[2]), Number(m[1]), { reason: 'spell effect' }).total : Number(t) || 0); }, 0);

/** One target's saving throw against a running spell. The player's own is posted, and comes back as { pending }. */
export async function saveOf(context, seq, a, who, ability, { harm = null, disadvantage = false, advantage = false, condition = null, fells = false } = {}) {
  const ess = await import('./enemySpellService.js');
  if (who.kind === 'enemy') {
    const row = await dbGet('SELECT * FROM combat_enemies WHERE id = ?', [who.id]);
    return ess.rollEnemySave(context.sessionId, seq, row, ability, a.dc, a.name, { casterKind: a.caster.kind, disadvantage, advantage, condition, magical: true });
  }
  if (who.kind === 'companion') return ess.rollCompanionSave(context.sessionId, context.characterId, who.name, ability, a.dc, a.name, { disadvantage, advantage });
  if (who.kind === 'ally') {
    const more = who.row?.flags?.saveBonus || {};
    const mod = Math.floor(((Number(safeParse(who.row?.statsJson, {})?.abilities?.[ability]) || 10) - 10) / 2) + (Number(more[ability] ?? more.all) || 0);
    const { resistsMagic } = await import('./creatureTraitService.js');
    const edge = !!(advantage || resistsMagic(safeParse(who.row?.statsJson, {}))) !== !!disadvantage;
    const dice = Array.from({ length: edge ? 2 : 1 }, () => roll(20, 1, { reason: `save: ${who.name}` }).total);
    const die = disadvantage ? Math.min(...dice) : Math.max(...dice);
    return { success: die !== 1 && (die === 20 || die + mod >= a.dc), takenDie: die };
  }
  await ess.postPendingSave(context.sessionId, who.id, FULL[ability], a.dc, 'pendingEnemySpellEffect', {
    spell: a.name, encounterSeq: seq, target: { kind: 'player', id: who.id, name: who.name }, caster: a.caster, spec: harm?.dice || null,
    damageType: harm?.type || null, damageOnSave: harm?.onSave || null, later: { active: a.id, condition: condition || null, ...(fells ? { fells: true } : {}) } },
  'save', { advantage: disadvantage && !advantage ? 'disadvantage' : advantage && !disadvantage ? 'advantage' : null });
  return { pending: true };
}

/**
 * Harm everybody named. `opts`: dice, type, ability (null = no save), onSave ('half'|'none'),
 * flat, drain (the caster regains half), condition + rounds, disadvantage(who), advantage(who).
 */
export async function harm(context, seq, a, targets, opts) {
  const saved = [];
  const said = [];
  for (const who of targets) {
    const save = opts.ability ? await saveOf(context, seq, a, who, opts.ability, { harm: opts, condition: opts.condition, disadvantage: opts.disadvantage?.(who), advantage: opts.advantage?.(who) }) : { success: false };
    if (save.pending) { said.push(`${who.name} must save`); continue; }
    saved.push({ kind: who.kind, id: who.id, name: who.name, success: !!save.success, takenDie: save.takenDie ?? null });
    if (!save.success && opts.condition) await land(context.sessionId, seq, a, who, opts);
    if (opts.ability) said.push(`${who.name} ${save.success ? 'makes' : 'fails'} the save`);
  }
  const ask = { spell: a.name, activeId: a.id, caster: a.caster, seq, characterId: context.characterId, targets: saved, type: opts.type, onSave: opts.onSave || 'half', ability: opts.ability || null, flat: opts.flat || 0, drain: !!opts.drain, parts: opts.parts || null, then: opts.then || null };
  if (!opts.dice || !saved.length) return { line: said.join('; '), waiting: false };
  if (a.caster.kind === 'player') {
    const { postReactionDie } = await import('./playerReactionDiceService.js');
    const all = saved.map((t) => t.name);
    await postReactionDie(context.sessionId, { kind: 'spell_followup', encounterSeq: seq, characterId: context.characterId, label: a.name, dice: opts.dice, targetName: names(all), data: ask,
      prompt: `🎲 Roll ${opts.dice} for ${a.name}${all.length ? ` (${names(all)})` : ''} and send the total${opts.flat ? `. I add ${opts.flat} after` : ''}.` });
    return { line: said.join('; '), waiting: true };
  }
  const done = await settleSpellDice(context.sessionId, ask, rollDice(opts.dice));
  return { line: [said.join('; '), done.line].filter(Boolean).join('. '), waiting: false, done };
}

/** The condition a later save lands, with the row that carries its repeat and its end. */
async function land(sessionId, seq, a, who, { condition, rounds = null, ability }) {
  if (!['player', 'companion', 'enemy'].includes(who.kind)) return null;
  const ess = await import('./enemySpellService.js');
  return ess.applySpellCondition(sessionId, seq, who, a.name, a.caster, { condition, saveAbility: ability, saveDc: a.dc, rounds });
}

/** The dice of a running spell are on the table: hurt, heal, mend. */
export async function settleSpellDice(sessionId, ask, rolled) {
  const total = rolled + (Number(ask.flat) || 0);
  const said = [];
  if (ask.then === 'temp') { await giveTemp(ask.targets[0], total); return { line: `⚙ ${ask.spell}: ${ask.targets[0].name} gains ${total} temporary hit points.`, math: `${ask.spell}: rolled ${rolled}`, applied: total }; }
  if (ask.then === 'heal') {
    const got = await mend(sessionId, ask.seq, ask.targets[0], total, ask.spell, ask.caster?.name);
    return { line: `⚙ ${ask.spell}: ${ask.targets[0].name} regains ${got} hit points.`, math: `${ask.spell}: rolled ${rolled}${ask.flat ? ` + ${ask.flat}` : ''} = ${total}`, applied: got };
  }
  let dealt = 0;
  for (const t of ask.targets) {
    const amount = ask.ability ? await evadedDamage(t, ask.ability, ask.onSave, total, t, sessionId) : total;
    const got = await hurt(sessionId, ask, t, amount);
    dealt += got.applied;
    said.push(`${t.name} takes ${got.applied}${ask.type ? ` ${ask.type}` : ''} damage${got.killed ? ' and dies' : ''}`);
  }
  if (ask.drain && dealt > 0) {
    const back = await mend(sessionId, ask.seq, ask.caster, Math.floor(dealt / 2), ask.spell, ask.caster.name);
    if (back) said.push(`${ask.caster.name} regains ${back} hit points`);
  }
  return { line: `⚙ ${ask.spell}: ${said.join('; ')}.`, math: `${ask.spell}: rolled ${rolled}${ask.flat ? ` + ${ask.flat}` : ''} = ${total}`, applied: dealt };
}
export async function hurt(sessionId, ask, t, amount) {
  if (!(amount > 0)) return { applied: 0 };
  if (t.kind === 'ally') { const { applyDamageToAlly } = await import('./entityService.js'); const r = await applyDamageToAlly(t.id, amount, { damageType: ask.type }); return { applied: r?.damageDealt || 0, killed: !!r?.killed }; }
  const { damageToTarget } = await import('./enemySpellService.js');
  const r = await damageToTarget(sessionId, ask.seq, t, amount, { type: ask.type, attacker: ask.caster, spell: ask.spell, sessionCharacterId: ask.characterId });
  return { applied: r.applied || 0, killed: !!r.killed };
}
async function mend(sessionId, seq, who, amount, spell, by) {
  if (!(amount > 0)) return 0;
  if (who.kind === 'enemy') return (await (await import('./enemySpellService.js')).healEnemy(sessionId, seq, who.name, amount)).applied || 0;
  if (who.kind === 'ally') return (await (await import('./entityService.js')).healFriendlyActor(who.id, amount))?.healed || 0;
  return (await import('./spellCastService.js')).applyHealing(who, amount, spell, { by, over: false });
}
/** Temporary hit points never stack: the higher stands. An enemy has no such column, so its own are raised past the maximum. */
export async function giveTemp(who, n) {
  if (!(n > 0)) return;
  if (who.kind === 'player') await (await import('./characterHpService.js')).gainTempHp(who.id, n);
  else if (who.kind === 'companion') await dbRun('UPDATE companions SET companion_temp_hp = MAX(COALESCE(companion_temp_hp, 0), ?) WHERE id = ?', [n, who.id]);
  else if (who.kind === 'ally') await dbRun('UPDATE combat_allies SET temp_hp = MAX(COALESCE(temp_hp, 0), ?) WHERE id = ?', [n, who.id]);
  else await dbRun('UPDATE combat_enemies SET current_hp = MAX(current_hp, MIN(current_hp, max_hp) + ?) WHERE id = ?', [n, who.id]);
}

// ---------------------------------------------------------------------------
// Before the cast: refusals that spend nothing, and targets the save does not touch
// ---------------------------------------------------------------------------

/**
 * { refuse } or { targets, others, skipTargets, plan }. `targets` are the names the cast
 * goes on with; `plan` is handed back to afterSpell.
 */
export async function beforeSpell(context, { spell, level, targets }) {
  const key = keyOf(spell);
  const info = lookupSpell(spell);
  if (!info) return { targets };
  const seq = context.sessionId ? await seqOf(context.sessionId) : null;
  let aimed = [...targets];
  let others = [];
  // Detonate is planted in the first creature named; the rest stand in the burst.
  if (key === 'detonate') others = aimed.splice(1);
  const cap = info.targets ? info.targets.max + (info.targets.perSlot || 0) * Math.max(0, level - info.level) : null;
  if (cap && aimed.length > cap) return { refuse: `${spell} at level ${level} reaches at most ${cap} creature${cap === 1 ? '' : 's'}, not ${aimed.length}`, remedy: 'Name fewer targets, or cast it with a higher slot where the spell allows more.' };
  const plan = { others, choice: context.choice || null };
  if (key === 'dueling ground' && aimed.length < 2) return { refuse: 'Dueling Ground needs two willing duelists named', remedy: 'Targets="<one>, <the other>".' };
  if (key === 'catnap' || key === 'iron body') {
    for (const n of aimed) {
      const who = await whoIs(context, seq, n);
      if (who?.kind === 'enemy') return { refuse: `${who.name} is not willing, and ${spell} works only on a willing creature` };
      if (key === 'catnap' && who && ['player', 'companion'].includes(who.kind) && await usedOf(who, 'catnap')) return { refuse: `${who.name} has had a Catnap since their last Long Rest and cannot be affected again until the next` };
    }
    if (key === 'catnap' && !aimed.length) return { refuse: 'Catnap needs the sleepers named' };
  }
  if (key === 'negative energy flood' && aimed.length) {
    const who = await whoIs(context, seq, aimed[0]);
    if (who && /undead/.test(await kindOfCreature(who))) return { targets: aimed, others, skipTargets: true, plan: { ...plan, undead: who } };
    if (who) plan.humanoid = /humanoid/.test(await kindOfCreature(who)) ? who.name : null;
  }
  if (key === 'power word pain' && aimed.length) {
    const who = await whoIs(context, seq, aimed[0]);
    if (who) plan.pain = { who, charmed: await hpOf(who) <= 100 };
  }
  if (key === 'wail of the banshee' && aimed.length) {
    plan.die = []; plan.deaf = [];
    const rest = [];
    for (const n of aimed) {
      const who = await whoIs(context, seq, n);
      if (!who) { rest.push(n); continue; }
      if (who.kind !== 'ally' && (await getConditions(who.kind, who.id)).includes('deafened')) plan.deaf.push(who.name);
      else if (await hpOf(who) <= 50) plan.die.push(who);
      else rest.push(n);
    }
    return { targets: rest, others, skipTargets: !rest.length, plan };
  }
  return { targets: aimed, others, plan };
}

const usedOf = async (who, key) => Number((await (await import('./classFeatureService.js')).getClassResources(who.kind, who.id))?.resources?.used?.[key]) || 0;
async function markUsed(who, key) {
  const { countFeatUse } = await import('./magicFeatService.js');
  await countFeatUse(who.kind, who.id, key);
}

// ---------------------------------------------------------------------------
// After the cast
// ---------------------------------------------------------------------------

const RUNS = new Set(['aura of evasion', 'catnap', 'distorted distance', 'dueling ground', 'enervation', 'grave ground', 'hindsight', 'illusory dragon', 'invulnerability',
  'iron body', 'lightning ring', 'spirit lantern', 'transfix', 'vision of elapsing eons', 'waves of exhaustion', 'zone of amicability']);
const ENDS_ON_SAVE = new Set(['enervation', 'fractured awareness']);
const DRAGON_BREATH = ['acid', 'cold', 'fire', 'lightning', 'necrotic', 'poison'];
const minutesOf = (info) => { const m = /(\d+)\s*(minute|hour)/i.exec(info?.duration || ''); return m ? Number(m[1]) * (/hour/i.test(m[2]) ? 60 : 1) : 1; };

/** The caster's numbers for this spell: their class's, or a feat's own ability when it gave the spell. */
async function ownProfile(caster, row, spell) {
  const { partySpellProfile } = await import('./enemySpellService.js');
  return (await import('./magicFeatService.js')).featSpellProfile(caster.kind, caster.id, spell, partySpellProfile(caster.kind, row));
}

async function start(context, seq, { spell, level, caster, casterRow, targets = [], data = {}, dc = null, mod = null }) {
  const info = lookupSpell(spell);
  const prof = caster.kind === 'enemy' ? null : await ownProfile(caster, casterRow, spell);
  const a = { id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, spell: keyOf(spell), name: String(spell), level, caster, dc: dc ?? prof?.saveDc ?? 10, mod: mod ?? prof?.modifier ?? 0,
    targets: targets.map((t) => ({ kind: t.kind, id: t.id, name: t.name })), data, minutesLeft: minutesOf(info), concentration: isConcentrationSpell(spell), seq };
  // The same caster's same spell is one spell, cast again.
  await changeSpells(context.sessionId, (l) => [...l.filter((x) => !(x.spell === a.spell && same(x.caster, caster))), a]);
  return a;
}

/** Something a magic item keeps doing (arcanaItemService): in the same list, on the same clock. */
export async function startItem(sessionId, seq, { key, name, caster, dc = 10, minutes = 1, targets = [], data = {} }) {
  if (!sessionId) return null;
  const a = { id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, spell: key, name, level: 0, caster, dc, mod: 0, targets: targets.map((t) => ({ kind: t.kind, id: t.id, name: t.name })), data, minutesLeft: minutes, concentration: false, seq };
  await changeSpells(sessionId, (l) => [...l.filter((x) => !(x.spell === a.spell && same(x.caster, caster))), a]);
  return a;
}

/** What the cast leaves behind. Returns { line, fact } or null. */
export async function afterSpell(context, { spell, level, caster, casterRow, targets = [], plan = {}, choice = null, res = {}, dc = null, mod = null }) {
  const key = keyOf(spell);
  if (!context.sessionId || lookupSpell(spell)?.source !== 'Arcana Unleashed (2026)') return null;
  const seq = await seqOf(context.sessionId);
  const people = [];
  for (const n of targets) { const w = await whoIs(context, seq, n); if (w) people.push(w); }
  const missed = res.spellSave?.success || (res.targets?.length === 1 && res.targets[0].save?.success);
  const base = { spell, level, caster, casterRow, dc, mod };
  const said = [];

  if (ENDS_ON_SAVE.has(key) && missed) { await dropConcentration(context.sessionId, seq, caster, spell); return null; }
  if (key === 'detonate') {
    const others = [];
    for (const n of plan.others || []) { const w = await whoIs(context, seq, n); if (w) others.push(w); }
    if (!others.length) return null;
    const a = await start(context, seq, { ...base, targets: others, data: { burst: true, seed: people[0] ? { kind: people[0].kind, id: people[0].id, name: people[0].name } : null } });
    // The player's first dice settle whether the seed killed; the burst waits for them.
    if (caster.kind === 'player') return { line: `The burst will reach ${names(others.map((o) => o.name))}.`, fact: `the burst reaches ${names(others.map((o) => o.name))} once the first damage is settled` };
    return burst(context, seq, a);
  }
  if (key === "mordenkainen's lucubration") return lucubrate(context, caster, level, choice);
  if (key === 'negative energy flood') {
    if (plan.undead) {
      const ask = { spell, caster, seq, targets: [plan.undead].map(({ kind, id, name }) => ({ kind, id, name })), then: 'temp' };
      return askOrRoll(context, seq, caster, spell, '3d10', ask, `the temporary hit points ${plan.undead.name} gains`);
    }
    if (plan.humanoid) await start(context, seq, { ...base, targets: people, data: { victim: plan.humanoid } });
    const dead = (res.effect?.killed || res.targets?.some((t) => t.killed)) ? plan.humanoid : null;
    if (dead) return raiseSoon(context.sessionId, dead);
    return null;
  }
  if (key === 'power word pain') {
    if (!plan.pain?.charmed || (caster.kind !== 'player' && await hpOf(plan.pain.who) <= 0)) return null;
    const ess = await import('./enemySpellService.js');
    const { who } = plan.pain;
    const prof = caster.kind === 'enemy' ? { saveDc: dc } : await ownProfile(caster, casterRow, spell);
    const got = await ess.applySpellCondition(context.sessionId, seq, who, spell, caster, { condition: 'charmed', saveAbility: 'con', saveDc: prof?.saveDc ?? 10 });
    return got?.addCondition?.success ? { line: `${who.name} is wracked with pain and Charmed.`, fact: `${who.name} is Charmed and wracked: Speed 10 feet at most, Disadvantage on D20 Tests other than Constitution saves, and a Constitution save before any spell` } : null;
  }
  if (key === 'wail of the banshee') {
    for (const w of plan.die || []) { const r = await slay(context, seq, w, spell, caster); said.push(r); }
    if (plan.deaf?.length) said.push(`${names(plan.deaf)} cannot hear it and ${plan.deaf.length === 1 ? 'is' : 'are'} unharmed`);
    return said.length ? { line: `${said.join('; ')}.` } : null;
  }
  if (key === 'wither and bloom') return bloom(context, seq, { ...base, choice });
  if (!RUNS.has(key)) return null;

  const self = { kind: caster.kind, id: caster.id, name: caster.name };
  if (key === 'iron body') {
    const who = people[0] || self;
    const a = await start(context, seq, { ...base, targets: [who] });
    const gone = [];
    for (const c of METAL) if ((await getConditions(who.kind, who.id)).includes(c)) { await removeCondition(who.kind, who.id, c); gone.push(c); }
    return { line: `${who.name}'s body turns to living metal${gone.length ? `, and is no longer ${names(gone)}` : ''}.`, fact: `${a.name} holds on ${who.name}` };
  }
  if (key === 'invulnerability') { await start(context, seq, { ...base, targets: [self] }); return { line: `Nothing can hurt ${caster.name} while the spell holds.` }; }
  if (key === 'catnap') {
    const sleepers = people.filter((p) => ['player', 'companion'].includes(p.kind));
    if (!sleepers.length) return null;
    await start(context, seq, { ...base, targets: sleepers });
    for (const s of sleepers) { await addCondition(s.kind, s.id, 'unconscious'); await markUsed(s, 'catnap'); }
    return { line: `${names(sleepers.map((s) => s.name))} ${sleepers.length === 1 ? 'falls' : 'fall'} asleep.`, fact: `${names(sleepers.map((s) => s.name))} sleep for 10 minutes. When the ten minutes have gone by undisturbed, write [SPELL_EFFECT: Spell="Catnap" Effect="finish"]: the clock moves and they have a Short Rest` };
  }
  if (key === 'dueling ground') { await start(context, seq, { ...base, targets: people }); return { line: `The ground is marked for ${names(people.map((p) => p.name))}.`, fact: 'anybody who falls there is Stable and outside the ring; if anyone else steps in, write [SPELL_EFFECT: Spell="Dueling Ground" Effect="end"]' }; }
  if (key === 'illusory dragon') {
    const type = DRAGON_BREATH.find((t) => new RegExp(t, 'i').test(String(choice || ''))) || null;
    await start(context, seq, { ...base, targets: people, data: { type } });
    return { line: 'A huge dragon of shadow unfolds.', fact: `it cannot be harmed; its breath is ${type || 'of a type the caster has not chosen yet (acid, cold, fire, lightning, necrotic or poison): ask, and name it in Choice='}` };
  }
  if (key === 'distorted distance') {
    const stamp = await turnStamp(context.sessionId, seq);
    const quick = [];
    for (const n of list(choice)) { const w = await whoIs(context, seq, n); if (w) quick.push(w); }
    const stretched = people.filter((p) => { const i = people.indexOf(p); const s = res.spellSaves?.[i] || (people.length === 1 ? res.spellSave : null) || res.targets?.[i]?.save; return s && !s.success; });
    const a = await start(context, seq, { ...base, data: { fast: await quicken(context.sessionId, seq, quick), slow: stretched.map(({ kind, id, name }) => ({ kind, id, name })), done: { stamp, who: [...people, ...quick].map((p) => p.name) } } });
    return a.data.fast.length ? { line: `The way is short for ${names(quick.map((q) => q.name))}.`, fact: `${names(quick.map((q) => q.name))}: 20 more feet of Speed until the end of their next turn` } : null;
  }
  if (key === 'hindsight') { await start(context, seq, { ...base }); return look(context, choice); }
  const seen = key === 'transfix' ? { resisted: people.filter(() => missed).map((p) => p.name) } : key === 'spirit lantern' ? { fragments: 0 } : key === 'waves of exhaustion' ? { given: [] } : {};
  await start(context, seq, { ...base, targets: ['enervation', 'transfix', 'vision of elapsing eons'].includes(key) && !missed ? people : [], data: seen });
  return null;
}

/** Ask the player, or roll for anybody else. */
async function askOrRoll(context, seq, caster, spell, dice, ask, what) {
  const full = { characterId: context.characterId, seq, ...ask };
  if (caster.kind !== 'player') { const r = await settleSpellDice(context.sessionId, full, rollDice(dice)); return { line: r.line.replace(/^⚙ /, '') }; }
  const { postReactionDie } = await import('./playerReactionDiceService.js');
  await postReactionDie(context.sessionId, { kind: 'spell_followup', encounterSeq: null, characterId: context.characterId, label: spell, dice, targetName: ask.targets?.[0]?.name, data: full, prompt: `🎲 Roll ${dice} for ${spell}: ${what}. Send the total${ask.flat ? `, and I add ${ask.flat} after` : ''}.` });
  return { fact: `the player rolls ${dice} for ${what}; the engine has asked` };
}

async function lucubrate(context, caster, level, choice) {
  if (caster.kind === 'enemy') return null;
  const top = level >= 8 ? 4 : level >= 6 ? 3 : 2;
  const { restoreSpellSlot } = await import('./spellCastService.js');
  const isPc = caster.kind === 'player';
  const asked = (String(choice || '').match(/\d/g) || []).map(Number).filter((n) => n >= 1 && n <= top);
  const back = [];
  const tryLevel = async (n) => { const r = await restoreSpellSlot(context.characterId, caster.name, isPc, isPc ? null : caster.id, n); if (r.restored) back.push(n); return !!r.restored; };
  for (const n of asked) if (back.length < 2) await tryLevel(n);
  for (let n = top; n >= 1 && back.length < 2 && !asked.length; n--) while (back.length < 2 && await tryLevel(n)) { /* the same level again */ }
  return { line: back.length ? `${caster.name} recovers ${back.length === 1 ? `a level ${back[0]} spell slot` : `spell slots of level ${back.join(' and ')}`}.` : `${caster.name} had no spent slot of level ${top} or lower to recover.` };
}

/** Wither and Bloom's living half: Hit Point Dice spent, the caster's modifier once. */
async function bloom(context, seq, { spell, level, caster, casterRow, choice, mod }) {
  if (!choice) return null;
  const want = Number(/(\d+)\s*$/.exec(String(choice))?.[1]) || null;
  const who = await whoIs(context, seq, String(choice).replace(/[\s,:x]*\d+\s*$/, ''));
  if (!who || !['player', 'companion'].includes(who.kind)) return { fact: `nobody called ${choice} can spend a Hit Point Die here` };
  const most = 1 + Math.max(0, level - 2);
  const dice = await spendDice(who, Math.min(want || most, most));
  if (!dice.length) return { line: `${who.name} has no Hit Point Dice left to spend.` };
  const flat = Math.max(0, mod ?? (await ownProfile(caster, casterRow, spell))?.modifier ?? 0);
  // The one healed rolls their own dice.
  return askOrRoll(context, seq, who, spell, sumOf(dice), { spell, caster, targets: [{ kind: who.kind, id: who.id, name: who.name }], flat, then: 'heal' }, `the Hit Point Dice ${who.kind === 'player' ? 'you spend' : `${who.name} spends`}`);
}
/** Spend up to n Hit Point Dice; the dice spent, largest first. */
export async function spendDice(who, n) {
  const { spendOneHitDie, spendCompanionHitDie } = await import('./restTimeService.js');
  const out = [];
  for (let i = 0; i < n; i++) { const d = who.kind === 'player' ? await spendOneHitDie(who.id) : await spendCompanionHitDie(who.id); if (!d) break; out.push(d); }
  return out;
}
/** ['d8','d8','d6'] → "2d8+1d6" */
export const sumOf = (dice) => [...new Set(dice)].map((d) => `${dice.filter((x) => x === d).length}${d}`).join('+');

async function slay(context, seq, who, spell, caster) {
  if (who.kind !== 'ally' && await duelCatch(who.kind, who.id)) {
    if (who.kind === 'player') await dbRun('UPDATE characters SET current_hp = 0 WHERE id = ?', [who.id]);
    else if (who.kind === 'companion') await dbRun('UPDATE companions SET companion_current_hp = 0 WHERE id = ?', [who.id]);
    else await dbRun("UPDATE combat_enemies SET current_hp = 0, status = 'settled', out_reason = 'unconscious' WHERE id = ?", [who.id]);
    return `${who.name} falls, and the dueling ground keeps them alive`;
  }
  if (who.kind === 'enemy') {
    const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
    await applyPartyDamageToEnemy(context.sessionId, seq, who.name, await hpOf(who), caster.kind === 'enemy' ? null : context.characterId, { attacker: caster });
  } else if (who.kind === 'ally') await (await import('./entityService.js')).applyDamageToAlly(who.id, 99999);
  else if (who.kind === 'companion') {
    await dbRun('UPDATE companions SET companion_current_hp = 0, death_save_failures = 3 WHERE id = ?', [who.id]);
    await (await import('./companionDeathService.js')).stampCompanionDeath(who.id, { cause: spell });
  } else await dbRun('UPDATE characters SET current_hp = 0, is_unconscious = 1, death_save_failures = 3, is_dead = 1 WHERE id = ?', [who.id]);
  return `${who.name} dies at the sound of ${spell}`;
}

const shorter = async (sessionId, seq, who) => { const { getTurnState } = await import('./combatTurnService.js'); const st = seq ? await getTurnState(sessionId, seq) : null; return st?.currentTurn?.key === await turnKey(sessionId, seq, who) ? 2 : 1; };
/** "Until the end of its next turn": counted at the end of its own turns. */
async function quicken(sessionId, seq, people) {
  const out = [];
  for (const p of people) out.push({ kind: p.kind, id: p.id, name: p.name, turns: seq ? await shorter(sessionId, seq, p) : 1 });
  return out;
}

async function raiseSoon(sessionId, name) {
  const [a] = (await runningSpells(sessionId)).filter((x) => x.spell === 'negative energy flood');
  if (!a) return null;
  a.data.rise = name; a.minutesLeft = 1440;
  await saveSpell(sessionId, a);
  return { line: `Something of the spell stays in ${name}'s body.`, fact: `${name} rises as a zombie at the start of ${a.caster.name}'s next turn; the engine brings it` };
}
async function rise(sessionId, characterId, a, seq) {
  const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
  const { bestiaryNumbers, createFriendlyActor } = await import('./entityService.js');
  const n = bestiaryNumbers(await lookupBestiaryFull('Zombie'));
  const name = a.data.rise;
  await changeSpells(sessionId, (l) => l.filter((x) => x.id !== a.id));
  if (!n || a.caster.kind === 'enemy') return tell(sessionId, `${name} rises as a zombie and obeys ${a.caster.name}.`);
  const made = await createFriendlyActor(sessionId, seq || 1, { kind: 'horde', name: `Zombie (${name})`, ownerKind: a.caster.kind, ownerId: a.caster.id, ownerName: a.caster.name, maxHp: n.hp, ac: n.ac, dexMod: n.dexMod, statsJson: n.statsJson, attackBonus: n.attackBonus, damageDice: n.damageDice, flags: { spell: a.name }, expiresKind: 'hour', expiresValue: 24 });
  if (made.success) {
    const { extraHp } = await (await import('./arcanaSubclassService.js')).summonGifts(a.caster.kind, a.caster.id, 'Negative Energy Flood', { undead: true });
    if (extraHp) await dbRun('UPDATE combat_allies SET max_hp = max_hp + ?, current_hp = current_hp + ? WHERE id = ?', [extraHp, extraHp, made.ally.id]);
  }
  if (made.success && seq) await (await import('./allyCombatService.js')).joinAlliesToFight(sessionId, seq, [made.ally]);
  return tell(sessionId, `${name} rises as a zombie. It follows ${a.caster.name}'s spoken orders for 24 hours, and its own nature after that.`);
}

// ---------------------------------------------------------------------------
// Detonate's burst, once the seed has done its work
// ---------------------------------------------------------------------------

async function burst(context, seq, a) {
  await changeSpells(context.sessionId, (l) => l.filter((x) => x.id !== a.id));
  const dead = a.data.seed ? await hpOf(a.data.seed) <= 0 : false;
  const targets = [];
  for (const t of a.targets) { const w = await whoIs(context, seq, t.name); if (w) targets.push(w); }
  const r = await harm(context, seq, a, targets, { dice: '10d10', type: 'fire', ability: 'dex', onSave: 'half', disadvantage: () => dead });
  return { line: `It bursts. ${r.line}`, fact: `the burst: ${r.line}. Loose nonmagical things within 60 feet take the damage too, and burn if they can` };
}
/** The player's reported spell damage has landed: what hangs on it follows. */
export async function afterSpellDamage(sessionId, characterId, pending, outcomes) {
  const key = keyOf(pending.spell);
  const mine = (await runningSpells(sessionId)).filter((a) => a.spell === key && a.caster.kind === 'player');
  if (!mine.length) return null;
  const context = { sessionId, characterId };
  if (key === 'detonate' && mine[0].data.burst) return burst(context, pending.encounterSeq, mine[0]);
  if (key === 'negative energy flood') return outcomes.some((o) => o.killed) ? raiseSoon(sessionId, mine[0].data.victim) : (await changeSpells(sessionId, (l) => l.filter((x) => x.id !== mine[0].id || x.data.rise)), null);
  return null;
}

// ---------------------------------------------------------------------------
// Later: [SPELL_EFFECT]
// ---------------------------------------------------------------------------

/** Pay for it, or say why it cannot be done. `dry` only looks. */
export async function pay(sessionId, seq, who, cost, label, dry = false) {
  if (!seq || !cost) return null;
  const tls = await import('./turnLedgerService.js');
  const key = await turnKey(sessionId, seq, who);
  const turn = await tls.checkTurnIdentity(sessionId, seq, key);
  if (!turn.allowed) return turn.reason;
  if (cost === 'bonus') {
    const b = await tls.checkBonus(sessionId, seq, key);
    if (!b.allowed) return b.reason;
    if (!dry) await tls.spendBonus(sessionId, seq, key, label);
    return null;
  }
  const r = await tls.takeAction(sessionId, seq, key, label, { dry });
  return r.allowed ? null : r.reason;
}
/** Once a turn for each creature: those still free of it this turn. */
async function freshThisTurn(sessionId, seq, a, people) {
  const stamp = await turnStamp(sessionId, seq);
  const done = stamp && a.data.done?.stamp === stamp ? a.data.done.who : [];
  const fresh = people.filter((p) => !done.includes(p.name));
  if (stamp) { a.data.done = { stamp, who: [...done, ...fresh.map((p) => p.name)] }; await saveSpell(sessionId, a); }
  return fresh;
}

const LATER = {
  enervation: { drain: { cost: 'bonus', async run(x) {
    const t = x.a.targets[0];
    if (!t || await hpOf(t) <= 0) return no('nobody is held by it any more');
    if (await outOfReach(x, t)) { await endSpell(x.sessionId, x.a); return no(`${t.name} is out of the spell's reach, and it has ended`); }
    return harm(x, x.seq, x.a, [t], { dice: '2d8', type: 'necrotic', drain: true });
  } } },
  'grave ground': { grasp: { many: true, async run(x) {
    const foes = await freshThisTurn(x.sessionId, x.seq, x.a, x.people);
    if (!foes.length) return no('each creature there has already faced the hands this turn');
    const up = Math.max(0, x.a.level - 5);
    return harm(x, x.seq, x.a, foes, { dice: `${6 + up}d6`, type: 'necrotic', ability: 'str', onSave: 'none', condition: 'withered' });
  } } },
  'lightning ring': {
    storm: { many: true, async run(x) {
      const foes = await freshThisTurn(x.sessionId, x.seq, x.a, x.people);
      if (!foes.length) return no('each creature there has already saved against the ring this turn');
      return harm(x, x.seq, x.a, foes, { dice: '3d6+3d6', type: 'lightning', ability: 'con', onSave: 'half', condition: 'deafened', rounds: 10 });
    } },
    bolt: { cost: 'action', many: true, run: (x) => harm(x, x.seq, x.a, x.people, { dice: '6d6', type: 'lightning', ability: 'dex', onSave: 'half' }) },
  },
  'illusory dragon': {
    breath: { cost: 'bonus', async run(x) {
      const type = x.a.data.type || DRAGON_BREATH.find((t) => new RegExp(t, 'i').test(String(x.choice || '')));
      if (!type) return no('the breath has no damage type yet: ask the caster to choose acid, cold, fire, lightning, necrotic or poison, and name it in Choice=');
      if (!x.a.data.type) { x.a.data.type = type; await saveSpell(x.sessionId, x.a); }
      if (!x.people.length) return { line: 'the dragon moves, and breathes on nobody' };
      return harm(x, x.seq, x.a, x.people, { dice: '6d6', type, ability: 'int', onSave: 'half', advantage: (w) => (x.a.data.knows || []).includes(w.name) });
    } },
    // Whoever ends a turn out of the dragon's sight saves again.
    steady: { many: true, async run(x) {
      const said = [];
      for (const w of x.people) {
        const row = await effectRow(x.sessionId, w, x.a.spell);
        if (!row) { said.push(`${w.name} is not frightened of it`); continue; }
        const s = await saveOf(x, x.seq, x.a, w, 'wis', { advantage: (x.a.data.knows || []).includes(w.name) });
        if (s.pending) { said.push(`${w.name} must save`); continue; }
        if (s.success) await clearRow(row);
        said.push(`${w.name} ${s.success ? 'shakes off the dread' : 'is still Frightened'}`);
      }
      return { line: said.join('; ') };
    } },
    study: { many: true, async run(x) {
      const { rollForNpc } = await import('./rollRequestService.js');
      const said = [];
      for (const w of x.people) {
        if (w.kind === 'player') return no('the player rolls their own: write [ROLL_REQUEST: Skill=Investigation] for them');
        const why = await pay(x.sessionId, x.seq, w, 'action', 'Study');
        if (why) return no(why);
        const { illusionDisadvantage } = await import('./magicFeatService.js');
        const r = await rollForNpc({ sessionId: x.sessionId, characterId: x.characterId, actorName: w.name, kind: 'skill', name: 'Investigation', dc: x.a.dc, advantage: await illusionDisadvantage(x.a.caster.kind, x.a.caster.id) });
        const sees = /success/.test(r?.outcome || '');
        if (sees) { x.a.data.knows = [...(x.a.data.knows || []), w.name]; await saveSpell(x.sessionId, x.a); }
        said.push(`${w.name} ${sees ? 'sees through the dragon' : 'takes it for real'}`);
      }
      return { line: said.join('; ') };
    } },
  },
  'spirit lantern': {
    drain: { cost: 'bonus', async run(x) { return spendSoul(x, 60) || harm(x, x.seq, await soul(x), x.people.slice(0, 1), { dice: '4d8', flat: x.a.mod, type: 'necrotic', ability: 'con', onSave: 'half' }); } },
    mend: { cost: 'bonus', async run(x) {
      const [t] = x.people;
      if (!/undead/.test(await kindOfCreature(t))) return no(`${t.name} is not Undead, and the lantern mends only the Undead`);
      const bad = spendSoul(x); if (bad) return bad;
      await soul(x);
      return askOrRoll(x, x.seq, x.a.caster, x.a.name, '4d8', { spell: x.a.name, caster: x.a.caster, targets: [{ kind: t.kind, id: t.id, name: t.name }], flat: x.a.mod, then: 'heal' }, `the hit points ${t.name} regains`);
    } },
    ward: { cost: 'bonus', async run(x) {
      const [t] = x.people;
      if (t.kind === 'ally') return no('the engine keeps no ward on a summoned creature: choose a person');
      const bad = spendSoul(x); if (bad) return bad;
      const a = await soul(x);
      await addCondition(t.kind, t.id, 'warded');
      a.data.wards = [...(a.data.wards || []), { kind: t.kind, id: t.id, name: t.name }];
      await saveSpell(x.sessionId, a);
      return { line: `A pale light closes around ${t.name}: attacks on them have Disadvantage until ${a.caster.name}'s next turn` };
    } },
  },
  transfix: {
    gaze: { cost: 'action', async run(x) {
      const [t] = x.people;
      if ((x.a.data.resisted || []).includes(t.name)) return no(`${t.name} has already resisted this casting and cannot be the target of it again`);
      const s = await saveOf(x, x.seq, x.a, t, 'cha', { condition: 'charmed' });
      if (s.pending) return { line: `${t.name} must save` };
      if (s.success) { x.a.data.resisted = [...(x.a.data.resisted || []), t.name]; await saveSpell(x.sessionId, x.a); return { line: `${t.name} looks away in time` }; }
      await land(x.sessionId, x.seq, x.a, t, { condition: 'charmed', ability: 'cha' });
      x.a.targets = [...x.a.targets.filter((o) => !same(o, t)), { kind: t.kind, id: t.id, name: t.name }];
      await saveSpell(x.sessionId, x.a);
      return { line: `${t.name} is Charmed` };
    } },
    // Before stepping into ground that would hurt it, the charmed creature saves again.
    balk: { many: true, async run(x) {
      const [t] = x.people;
      const row = await effectRow(x.sessionId, t, x.a.spell);
      if (!row) return no(`${t.name} is not held by it`);
      const s = await saveOf(x, x.seq, x.a, t, 'cha');
      if (s.pending) return { line: `${t.name} must save` };
      if (s.success) { await clearRow(row); x.a.targets = x.a.targets.filter((o) => !same(o, t)); x.a.data.resisted = [...(x.a.data.resisted || []), t.name]; await saveSpell(x.sessionId, x.a); }
      return { line: s.success ? `${t.name} comes to and stops short` : `${t.name} walks on into it` };
    } },
  },
  'vision of elapsing eons': { shake: { async run(x) {
    const by = await whoIs(x, x.seq, x.by);
    const t = x.people[0] || x.a.targets[0];
    if (!by) return no(`nobody called ${x.by} is here to do it`);
    if (((await feetBetween(x.sessionId, x.seq, by, t)) ?? 0) > 5) return no(`${by.name} has to be within 5 feet of ${t.name}`);
    const why = await pay(x.sessionId, x.seq, by, 'action', `shaking ${t.name} free`);
    if (why) return no(why);
    const row = await effectRow(x.sessionId, t, x.a.spell);
    if (row) await clearRow(row);
    await endSpell(x.sessionId, x.a);
    return { line: `${by.name} shakes ${t.name} free of the vision` };
  } } },
  'waves of exhaustion': { wave: { cost: 'action', many: true, async run(x) {
    const said = [];
    for (const w of x.people) {
      const s = await saveOf(x, x.seq, x.a, w, 'con', { condition: 'exhaustion' });
      if (s.pending) { said.push(`${w.name} must save`); continue; }
      if (s.success) { said.push(`${w.name} shrugs it off`); continue; }
      said.push(await weary(x.sessionId, x.a, w) ? `${w.name} is wearier by a level` : `${w.name} can be brought no lower by this`);
    }
    return { line: said.join('; ') };
  } } },
  'distorted distance': {
    elongate: { many: true, async run(x) {
      const t = await freshThisTurn(x.sessionId, x.seq, x.a, x.people);
      if (!t.length) return no('each of them has already had an effect of this spell this turn');
      const r = await harm(x, x.seq, x.a, t, { dice: '2d10', type: 'psychic', ability: 'int', onSave: 'none' });
      return r;
    } },
    shorten: { many: true, async run(x) {
      const t = await freshThisTurn(x.sessionId, x.seq, x.a, x.people);
      if (!t.length) return no('each of them has already had an effect of this spell this turn');
      x.a.data.fast = [...(x.a.data.fast || []).filter((f) => !t.some((p) => same(p, f))), ...await quicken(x.sessionId, x.seq, t)];
      await saveSpell(x.sessionId, x.a);
      return { line: `${names(t.map((p) => p.name))}: 20 more feet of Speed until the end of their next turn` };
    } },
  },
  catnap: {
    wake: { async run(x) {
      const by = await whoIs(x, x.seq, x.by);
      const [t] = x.people;
      if (!by || !t) return no('By= is who does the shaking, Target= who is asleep');
      const why = await pay(x.sessionId, x.seq, by, 'action', `waking ${t.name}`);
      if (why) return no(why);
      await wake(x.sessionId, x.a, t);
      return { line: `${by.name} shakes ${t.name} awake` };
    } },
    finish: { async run(x) {
      if (x.seq && (await (await import('./combatTurnService.js')).getTurnState(x.sessionId, x.seq))) return no('a fight is on: ten minutes do not pass in it');
      const { advanceMinutesForSession } = await import('./restTimeService.js');
      const who = x.a.targets.map((t) => t.name);
      await advanceMinutesForSession({ sessionId: x.sessionId, characterId: x.characterId, minutes: Math.max(1, Math.ceil(x.a.minutesLeft)), reason: 'catnap' });
      return { line: `${names(who)} ${who.length === 1 ? 'wakes' : 'wake'} rested, as after a Short Rest` };
    } },
  },
  hindsight: { look: { run: (x) => look(x, x.choice) } },
};
function spendSoul(x) { return (x.a.data.fragments || 0) > 0 ? null : no('the lantern holds no soul fragment'); }
async function soul(x) { x.a.data.fragments -= 1; await saveSpell(x.sessionId, x.a); return x.a; }
async function outOfReach(x, t) {
  const feet = await feetBetween(x.sessionId, x.seq, x.a.caster, t);
  const cover = t.kind === 'enemy' ? (await dbGet('SELECT cover FROM combat_enemies WHERE id = ?', [t.id]))?.cover : null;
  return (feet != null && feet > 60) || cover === 'full';
}
const effectRow = (sessionId, who, spell) => dbGet('SELECT * FROM spell_effects WHERE session_id = ? AND target_kind = ? AND target_id = ? AND spell = ? ORDER BY id DESC LIMIT 1', [sessionId, who.kind, who.id, spell]);
async function clearRow(row) {
  const { clearSpellRow } = await import('./enemySpellService.js');
  await clearSpellRow(row);
}
/** Waves of Exhaustion: one level, never past four; the spell's end takes it back. */
async function weary(sessionId, a, who) {
  if (!['player', 'companion', 'enemy'].includes(who.kind)) return false;
  const now = exhaustionLevel(await getConditions(who.kind, who.id));
  if (now >= 4) return false;
  const got = await addCondition(who.kind, who.id, `exhaustion_${now + 1}`);
  if (got?.success === false) return false;
  a.data.given = [...(a.data.given || []), { kind: who.kind, id: who.id, name: who.name }];
  await saveSpell(sessionId, a);
  return true;
}
/** The player's own save against a running spell's later effect has come in. */
export async function settlePlayerSave(sessionId, effect, success) {
  if (effect.later?.fells && !success) { await (await import('./conditionService.js')).addCondition('player', effect.target.id, 'prone').catch(() => null); return 'prone'; }
  const a = (await runningSpells(sessionId)).find((x) => x.id === effect.later?.active);
  if (!a || success) return null;
  if (effect.later.condition === 'exhaustion') { await weary(sessionId, a, effect.target); return 'exhaustion'; }
  if (a.spell === 'distorted distance') { a.data.slow = [...(a.data.slow || []), { kind: 'player', id: effect.target.id, name: effect.target.name }]; await saveSpell(sessionId, a); }
  if (a.spell === 'transfix') { a.targets = [...a.targets.filter((t) => !same(t, effect.target)), effect.target]; await saveSpell(sessionId, a); }
  return null;
}

registerHandler('SPELL_EFFECT', async (parsed, context) => {
  if (!context?.sessionId || !context?.characterId) return null;
  const sessionId = context.sessionId;
  const seq = await seqOf(sessionId);
  const all = (await runningSpells(sessionId)).filter((a) => a.spell === keyOf(parsed?.Spell));
  const by = parsed?.Caster ? await whoIs(context, seq, parsed.Caster) : null;
  const a = by ? all.find((x) => same(x.caster, by)) : all.find((x) => x.caster.kind === 'player') || all[0];
  if (!a) return no(`${parsed?.Spell || 'that spell'} is not running`);
  const effect = keyOf(parsed?.Effect);
  if (effect === 'end') { await endSpell(sessionId, a); return { type: 'spell_effect', success: true, house: true, line: `${a.name} ends.` }; }
  const table = LATER[a.spell] || {};
  const does = table[effect];
  if (!does) return no(`${a.name} has no effect called "${parsed?.Effect || ''}"${Object.keys(table).length ? `: it is ${Object.keys(table).join(', ')} or end` : ''}`);
  const people = [];
  for (const n of [...new Set([...list(parsed?.Target), ...list(parsed?.Targets)])]) {
    const w = await whoIs(context, seq, n);
    if (!w) return no(`nobody called ${n} is here`);
    people.push(w);
  }
  if (!people.length && (does.many || ['drain', 'mend', 'ward', 'gaze'].includes(effect)) && a.spell !== 'enervation') return no('Target= or Targets= names who it falls on');
  if (does.cost) {
    const { hasIncapacitatingCondition } = await import('./conditionService.js');
    if (['player', 'companion', 'enemy'].includes(a.caster.kind) && await hasIncapacitatingCondition(a.caster.kind, a.caster.id)) return no(`${a.caster.name} is incapacitated and cannot take actions`);
    const why = await pay(sessionId, seq, a.caster, does.cost, a.name, true);
    if (why) return no(why);
  }
  const x = { sessionId, characterId: context.characterId, seq, a, people, choice: parsed?.Choice || null, by: parsed?.By || null };
  const r = await does.run(x);
  if (r?.success === false) return r;
  if (does.cost) await pay(sessionId, seq, a.caster, does.cost, a.name);
  const line = String(r?.line || '').replace(/^⚙ /, '').replace(/\.$/, '');
  return { type: 'spell_effect', success: true, house: true, spell: a.name, effect, waiting: !!r?.waiting, line: line ? `${a.name}: ${line}.` : null, fact: r?.fact || `${a.name}: ${line || 'the player is rolling the damage; do not state a number'}.` };
});

// ---------------------------------------------------------------------------
// The clock, and the end
// ---------------------------------------------------------------------------

async function dropConcentration(sessionId, seq, caster, spell) {
  const c = await import('./concentrationService.js');
  if (caster.kind === 'player') { if (keyOf(await c.getConcentration(caster.id)) === keyOf(spell)) await c.breakConcentration(caster.id, 'spell ended'); }
  else if (caster.kind === 'companion') { if (keyOf(await c.getCompanionConcentration(caster.id)) === keyOf(spell)) await c.breakCompanionConcentration(caster.id, 'spell ended'); }
  else if (keyOf(await c.getEnemyConcentration(sessionId, seq, caster.id)) === keyOf(spell)) await c.breakEnemyConcentration(sessionId, seq, caster.id, 'spell ended');
}
async function cleanUp(sessionId, a) {
  const { reduceExhaustion } = await import('./conditionService.js');
  for (const g of a.data?.given || []) await reduceExhaustion(g.kind, g.id);
  for (const w of a.data?.wards || []) await removeCondition(w.kind, w.id, 'warded').catch(() => null);
  if (a.spell === 'catnap') for (const t of a.targets) await removeCondition(t.kind, t.id, 'unconscious').catch(() => null);
  if (a.spell.startsWith('item:')) await (await import('./arcanaItemService.js')).itemRunEnds(sessionId, a);
}
/** End one running spell, its concentration and whatever it laid on anybody. */
export async function endSpell(sessionId, a) {
  await changeSpells(sessionId, (l) => l.filter((x) => x.id !== a.id));
  await cleanUp(sessionId, a);
  if (a.concentration) await dropConcentration(sessionId, a.seq, a.caster, a.name);
}
/** The caster's concentration is gone. */
export async function endCasterSpells(kind, id, sessionId = null) {
  const sid = sessionId ?? await sessionOf(kind, id);
  for (const a of (await runningSpells(sid)).filter((x) => x.concentration && same(x.caster, { kind, id }))) {
    await changeSpells(sid, (l) => l.filter((x) => x.id !== a.id));
    await cleanUp(sid, a);
  }
}
async function ranOut(sessionId, characterId, a) {
  const sleepers = a.spell === 'catnap' ? a.targets : [];
  await endSpell(sessionId, a);
  await tell(sessionId, `${a.name} has run its course and ends.`);
  if (!sleepers.length) return;
  const { applyRest } = await import('./restTimeService.js');
  for (const s of sleepers) await applyRest({ sessionId, characterId, type: 'short', actor: s.kind === 'player' ? 'Player' : s.name, counted: true });
}
/** Minutes have gone by on the session's clock. */
export async function passSpellTime(sessionId, characterId, minutes) {
  if (!sessionId || !(minutes > 0)) return;
  await (await import('./summonService.js')).passSummonTime(sessionId, minutes);
  const spells = await runningSpells(sessionId);
  if (!spells.length) return;
  await changeSpells(sessionId, (l) => l.map((a) => ({ ...a, minutesLeft: a.minutesLeft - minutes })));
  for (const a of spells) if (a.minutesLeft - minutes <= 0.0001) await ranOut(sessionId, characterId, a);
}
/** The fight is over: what lasts a minute at most is over with it, and the dead who were to rise do so. */
export async function spellsAfterFight(sessionId, characterId) {
  for (const a of await runningSpells(sessionId)) {
    if (a.data.rise) await rise(sessionId, characterId, a, null);
    else if (a.minutesLeft <= 1 || a.caster.kind === 'enemy') await endSpell(sessionId, a);
  }
}

/** Start and end of turns: what the spells do by themselves. */
export async function spellTurnBoundary(sessionId, seq, from, to, characterId) {
  const context = { sessionId, characterId };
  if (from) {
    for (const a of await runningSpells(sessionId)) {
      let changed = false;
      if (a.data.fast) { const next = a.data.fast.map((t) => (same(t, from) ? { ...t, turns: t.turns - 1 } : t)).filter((t) => t.turns > 0); changed ||= JSON.stringify(next) !== JSON.stringify(a.data.fast); a.data.fast = next; }
      if ((a.data.slow || []).some((t) => same(t, from))) { a.data.slow = a.data.slow.filter((t) => !same(t, from)); changed = true; }
      const mine = same(a.caster, from);
      if (mine) { a.minutesLeft = Math.round((a.minutesLeft - ROUND) * 100) / 100; changed = true; }
      if (changed) await saveSpell(sessionId, a);
      if (mine && a.minutesLeft <= 0.0001) { await ranOut(sessionId, characterId, a); continue; }
      if (mine && a.spell === 'enervation' && a.targets[0] && await outOfReach({ ...context, seq, a }, a.targets[0])) { await endSpell(sessionId, a); await tell(sessionId, `${a.targets[0].name} is out of reach of ${a.name}, and it ends.`); continue; }
      // Transfix: a turn ended within 5 feet of the one it stares at.
      if (a.spell === 'transfix' && a.targets.some((t) => same(t, from)) && await effectRow(sessionId, from, 'transfix') && ((await feetBetween(sessionId, seq, a.caster, from)) ?? 0) <= 5) {
        const r = await harm(context, seq, a, [from], { dice: `${4 + Math.max(0, a.level - 7)}d8`, type: 'psychic' });
        if (r.line) await tell(sessionId, r.line.replace(/^⚙ /, ''));
      }
    }
  }
  if (to) {
    for (const a of await runningSpells(sessionId)) {
      if (!same(a.caster, to)) continue;
      if (a.data.wards?.length) { for (const w of a.data.wards) await removeCondition(w.kind, w.id, 'warded').catch(() => null); a.data.wards = []; await saveSpell(sessionId, a); }
      if (a.data.rise) await rise(sessionId, characterId, a, seq);
    }
    // Festering Blast eats at whoever it poisoned, at the start of each of their turns.
    const rot = await effectRow(sessionId, to, 'festering blast');
    if (rot && rot.encounter_seq === seq) {
      const casterKind = rot.caster_kind;
      const a = { id: null, name: 'Festering Blast', spell: 'festering blast', dc: rot.save_dc, caster: { kind: casterKind, key: rot.caster_key, name: rot.caster_name, id: casterKind === 'player' ? characterId : null } };
      const r = await harm(context, seq, a, [to], { dice: '2d10', type: 'poison' });
      if (r.line) await tell(sessionId, r.line.replace(/^⚙ /, ''));
    }
  }
}

/** Power Word Pain: the save before a spell. Null when there is none to make; else { success, pending? }. */
export async function painBeforeCasting(context, who, spell) {
  if (!context.sessionId || !(await getConditions(who.kind, who.id)).includes('wracked')) return null;
  const row = await effectRow(context.sessionId, who, 'power word pain');
  if (!row) return null;
  if (who.kind === 'player') return { player: true, dc: row.save_dc };
  const seq = await seqOf(context.sessionId);
  return saveOf(context, seq, { dc: row.save_dc, name: spell, caster: { kind: row.caster_kind } }, who, 'con');
}

// ---------------------------------------------------------------------------
// Hindsight: only what is on record, only what could be seen
// ---------------------------------------------------------------------------

const TEN_YEARS = 10 * 365;
const dayOf = (day, year) => (Number(year) || 0) * 365 + (Number(day) || 0);
async function look(context, choice) {
  const pc = await dbGet('SELECT campaign_id, current_location FROM characters WHERE id = ?', [context.characterId]);
  const place = String(pc?.current_location || '').trim();
  const seen = [];
  if (pc?.campaign_id != null && place) {
    const { getClock } = await import('./scheduleService.js');
    const now = await getClock(pc.campaign_id);
    const today = dayOf(now.dayOfYear, now.year);
    const here = keyOf(place);
    const within = (r) => r.y == null || (today - dayOf(r.d, r.y) <= TEN_YEARS && today >= dayOf(r.d, r.y));
    // A plot nobody has seen is not a sight: public events only.
    for (const e of await dbAll("SELECT title, description, affected_locations FROM world_events WHERE campaign_id = ? AND COALESCE(visibility, 'public') = 'public' ORDER BY id DESC", [pc.campaign_id])) {
      if ((safeParse(e.affected_locations, []) || []).some((l) => keyOf(l?.name ?? l) === here)) seen.push(`${e.title}${e.description ? `: ${e.description}` : ''}`);
    }
    for (const r of await dbAll('SELECT f.session_id, f.encounter_seq, s.game_start_day AS d, s.game_start_year AS y FROM fight_records f JOIN chapter_places p ON p.id = f.place_id LEFT JOIN dm_sessions s ON s.id = f.session_id WHERE f.campaign_id = ? AND LOWER(p.name) = ?', [pc.campaign_id, here])) {
      const dead = (await dbAll('SELECT enemy_name AS n FROM combat_death_events WHERE session_id = ? AND encounter_seq = ?', [r.session_id, r.encounter_seq])).map((x) => x.n);
      if (within(r)) seen.push(`a fight${dead.length ? `, in which ${names(dead)} died` : ''}`);
    }
    for (const r of await dbAll("SELECT c.fact, s.game_start_day AS d, s.game_start_year AS y FROM canon_facts c LEFT JOIN dm_sessions s ON s.id = c.source_session_id WHERE c.campaign_id = ? AND c.is_active = 1 AND c.category <> 'promise' AND LOWER(c.fact) LIKE '%' || ? || '%' ORDER BY c.id DESC LIMIT 20", [pc.campaign_id, here])) if (within(r)) seen.push(String(r.fact));
  }
  const what = seen.length ? `On record at ${place}: ${seen.map((s, i) => `(${i + 1}) ${s}`).join(' ')}` : `Nothing is on record at ${place || 'this place'} in the last ten years`;
  return { line: 'The years unwind around the caster.', fact: `HINDSIGHT shows only what happened within 500 feet over the past 10 years, and only what eyes could have seen: no thoughts, no unspoken names, nothing hidden from sight. ${what}. Show the ordinary days between as ordinary; invent no event that is not on this record.${choice ? ` They look for: ${choice}.` : ''}` };
}

/** What the cast itself has to say, for the spells whose cast asks something. */
const HOW_TO_CAST = {
  'battle familiar': 'Choice="<brute, flyer or stalker> <celestial, fey or fiend> <the animal>"',
  'catnap': 'Targets="<the willing sleepers>"',
  'detonate': 'Targets="<the one it is planted in>, <everyone within the burst>"',
  'distorted distance': 'Targets="<those slowed>" Choice="<those hurried>"',
  'dueling ground': 'Targets="<one>, <the other>"',
  'hindsight': 'Choice="<what the caster looks for>"',
  'illusory dragon': 'Choice="<its breath: acid, cold, fire, lightning, necrotic or poison>"',
  "mordenkainen's lucubration": 'Choice="<the levels of the two slots, like 2 and 1>"',
  'summon dinosaur': 'Choice="<ankylosaurus, triceratops or tyrannosaurus>"',
  'summon plant': 'Choice="<fungus, tree or vine>"',
  'wither and bloom': 'Choice="<who spends Hit Point Dice to heal> <how many>"',
};
export async function castingNotes(characterId) {
  const pc = await dbGet('SELECT known_spells, prepared_spells FROM characters WHERE id = ?', [characterId]);
  const { featMagicFor } = await import('./magicFeatService.js');
  const others = await dbAll("SELECT spells_known AS k, cantrips AS p FROM companions WHERE recruited_by_character_id = ? AND status = 'active'", [characterId]).catch(() => []);
  const told = [pc?.known_spells, pc?.prepared_spells, ...others.flatMap((c) => [c.k, c.p])].flatMap((l) => safeParse(l, []) || []).map((s) => keyOf(typeof s === 'string' ? s : s?.name));
  const has = new Set([...told, ...((await featMagicFor(characterId).catch(() => null))?.spells || []).map((s) => keyOf(s.name))]);
  const rows = Object.entries(HOW_TO_CAST).filter(([k]) => has.has(k));
  return rows.length ? `\n[HOW TO CAST: what these spells need on the SPELL_CAST. Where the player has not said, ask before the cast.\n${rows.map(([k, v]) => `- ${k}: ${v}`).join('\n')}]\n` : '';
}

/** The DM's reminder of what is running, and how to use it. '' when nothing is. */
export async function runningSpellsBlock(sessionId) {
  const spells = (await runningSpells(sessionId)).filter((a) => !a.data.burst);
  if (!spells.length) return '';
  const rows = spells.map((a) => {
    const table = LATER[a.spell] || {};
    const uses = Object.entries(table).map(([k, v]) => `${k}${v.cost ? ` (${v.cost === 'bonus' ? 'Bonus Action' : 'Magic action'})` : ''}`);
    const extra = a.data.fragments != null ? `, ${a.data.fragments} soul fragment${a.data.fragments === 1 ? '' : 's'}` : '';
    return `- ${a.name}, cast by ${a.caster.name}${a.targets.length ? ` on ${names(a.targets.map((t) => t.name))}` : ''}${extra}.${uses.length ? ` Effect= ${uses.join(', ')}, or end.` : ''}`;
  });
  return `\n[RUNNING SPELLS: system facts. The engine keeps these. When one is used, write [SPELL_EFFECT: Spell="..." Caster="..." Effect="..." Targets="..."]; it rolls the saves and asks for the dice. Never decide a save or damage yourself.\n${rows.join('\n')}]\n`;
}

export default { beforeSpell, afterSpell, afterSpellDamage, settleSpellDice, spellTurnBoundary, passSpellTime, spellsAfterFight, endCasterSpells, runningSpells, runningSpellsBlock };
