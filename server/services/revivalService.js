/**
 * Bringing the dead back with a spell (Zach, 2026-12-21; 2024 PHB). Each spell
 * has a window after the death, a diamond it uses up and a state it returns the
 * dead in (REVIVALS). They work on the player character and on companions.
 *
 * Every cast runs through SPELL_CAST like any other, so turn order, silence,
 * hands, slots, Counterspell and the diamond are judged where every cast is.
 * What is judged here is whether the target can be brought back by it, before
 * anything is spent.
 *
 * Whether a companion casts Revivify on the player character is the companion's
 * choice, and the DM plays the companions: the player is never asked, and never
 * told it is possible. While somebody could still cast it, the DM is told so on
 * that companion's turn in the fight, or in the moment after a death outside
 * one, and either writes the cast or does not. What companions may do once that
 * minute is gone is slowRevivalService.js.
 *
 * The moment of death is session_config.death = { seq, round, hour } for the
 * player character, written by the turn they died in, and companions.death_stamp
 * for a companion. No stamp on the player means the death was not in play, and
 * nobody is asked. `asked` lists the companions who made their choice about
 * Revivify after a death outside a fight; they make it once.
 */
import { companionSlotMax } from './spellSlotService.js';
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { isPlayerRef } from '../utils/playerName.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { deadCharacter } from './characterDeathService.js';
import { isDeadCompanion, momentNow } from './companionDeathService.js';
import { PLAYER_ROLL_KEYS } from './combatLoopService.js';
import { ORDEAL_START, hasIncapacitatingCondition, reduceExhaustion, removeCondition, setOrdeal } from './conditionService.js';
import { returnNpcFromDeath } from './npcLifecycleService.js';
import { checkSpellComponents } from './spellComponentService.js';
import { checkSpellMaterial } from './spellMaterialService.js';
import { getSubclass } from './subclassService.js';

const YEAR = 365 * 24;
/**
 * The 2024 PHB's four, weakest first. `hours` is the window (Revivify's is a
 * minute, counted in rounds). `ordeal`: the -4 that eases with long rests.
 */
export const REVIVALS = [
  { name: 'Revivify', level: 3, hours: 0, late: 'more than a minute has passed since the death', full: false, ordeal: 0, cures: [] },
  { name: 'Raise Dead', level: 5, hours: 10 * 24, late: 'more than ten days have passed since the death', full: false, ordeal: ORDEAL_START, cures: ['poisoned'] },
  { name: 'Resurrection', level: 7, hours: 100 * YEAR, late: 'more than a century has passed since the death', full: true, ordeal: ORDEAL_START, cures: ['poisoned'] },
  { name: 'True Resurrection', level: 9, hours: 200 * YEAR, late: 'more than two centuries have passed since the death', full: true, ordeal: 0, cures: ['poisoned'] },
];
const [REVIVIFY] = REVIVALS;
/** One minute is ten rounds; the round of the death is the first of them. */
export const REVIVIFY_ROUNDS = 10;

export const revivalSpell = (name) => REVIVALS.find((r) => r.name.toLowerCase() === String(name || '').trim().toLowerCase()) || null;

export async function readCfg(sessionId) {
  return safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
}
export const writeCfg = (sessionId, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);

/** Record when the character died, once, and drop whatever dice they were being asked for. */
export async function noteDeath(sessionId, characterId) {
  const cfg = await readCfg(sessionId);
  cfg.death ??= await momentNow(sessionId, characterId);
  for (const key of [...PLAYER_ROLL_KEYS, 'pendingReactionOffer']) delete cfg[key];
  await writeCfg(sessionId, cfg);
}

/** Is it still soon enough after the death for this spell? */
async function inWindow(spell, death, sessionId, characterId) {
  // Dead before deaths were stamped: long enough ago for the shorter windows to be gone.
  if (!death || death.old) return spell.hours > 10 * 24;
  const now = await momentNow(sessionId, characterId);
  if (spell !== REVIVIFY) return now.hour - death.hour <= spell.hours;
  if (now.hour !== death.hour) return false;
  if (now.seq === null || now.seq !== death.seq || death.round == null) return now.seq === null || death.seq == null;
  return now.round - death.round < REVIVIFY_ROUNDS;
}

/**
 * Does this companion have the spell? A recorded spell list decides; the
 * subclass's always-prepared spells count besides. For a companion whose
 * spells were never recorded, the class's spell list does.
 */
export function knowsSpell(companion, spellName) {
  const wanted = spellName.toLowerCase();
  const level = Number(companion.companion_level) || 0;
  const known = safeParse(companion.spells_known, []);
  const names = (Array.isArray(known) ? known : []).map((s) => String(s?.name ?? s).toLowerCase());
  const granted = (getSubclass(companion.companion_class, companion.companion_subclass)?.features || [])
    .flatMap((f) => Object.entries(f.mechanics?.alwaysPreparedByLevel || {}))
    .some(([at, spells]) => Number(at) <= level && [].concat(spells).some((s) => String(s).toLowerCase() === wanted));
  if (granted || names.includes(wanted)) return true;
  return names.length === 0
    && (lookupSpell(spellName)?.classes || []).some((c) => c.toLowerCase() === String(companion.companion_class).toLowerCase());
}

/** The lowest slot of this level or higher the companion has left (`rested`: has at all), or null. */
export function slotFor(companion, from, { rested = false } = {}) {
  const max = companionSlotMax(companion);
  const used = rested ? {} : safeParse(companion.companion_spell_slots_used, {}) || {};
  for (let level = from; level <= 9; level++) {
    if ((Number(max[level]) || 0) > (Number(used[level]) || 0)) return level;
  }
  return null;
}

/** The companions still on their feet and able to act: their rows, with names. */
export async function standingCompanions(characterId) {
  const rows = await dbAll(
    `SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
      WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND COALESCE(c.companion_current_hp, 0) > 0 ORDER BY c.id`, [characterId]);
  const able = [];
  for (const c of rows) if (!(await hasIncapacitatingCondition('companion', c.id))) able.push(c);
  return able;
}

/** Of these companions, who has the words, hands and slot for the spell: [{ row, name, level }]. */
export async function castersOf(spell, companions, characterId, { rested = false } = {}) {
  const able = [];
  for (const c of companions) {
    const level = c.progression_type === 'class_based' && knowsSpell(c, spell.name) ? slotFor(c, spell.level, { rested }) : null;
    if (!level || !(await checkSpellComponents(characterId, spell.name, { casterKind: 'companion', casterId: c.id })).ok) continue;
    able.push({ row: c, name: c.name, level });
  }
  return able;
}

/**
 * The companions who could cast Revivify on the player character now:
 * [{ name, level }]. Empty when the character is alive, it is too late, or
 * nobody has what it takes.
 */
export async function possibleRevivers(sessionId, characterId) {
  const dead = await deadCharacter(characterId);
  const death = dead ? (await readCfg(sessionId)).death : null;
  if (!death || !(await inWindow(REVIVIFY, death, sessionId, characterId))) return [];
  if (!(await checkSpellMaterial(characterId, REVIVIFY.name)).ok) return [];
  const free = (await standingCompanions(characterId)).filter((c) => !(death.asked || []).includes(c.name));
  return (await castersOf(REVIVIFY, free, characterId)).map(({ name, level }) => ({ name, level }));
}

/** This companion has made their choice after a death outside a fight. */
export async function noteAsked(sessionId, name) {
  const cfg = await readCfg(sessionId);
  if (!cfg.death) return;
  cfg.death.asked = [...(cfg.death.asked || []), name];
  await writeCfg(sessionId, cfg);
}

const markerFor = ({ name, level }) => `[SPELL_CAST: Spell="${REVIVIFY.name}" Level=${level} Caster="${name}" Target="Player"]`;

/** What the DM is told when it plays a companion who could cast it. A choice, never an order. */
export function reviverCue(reviver, playerName) {
  return ` ${playerName} is DEAD, killed less than a minute ago. ${reviver.name} is able to cast Revivify: a touch that returns them to life with 1 HP, for a level ${reviver.level} slot and the party's diamond. ` +
    `Whether ${reviver.name} does it, does something else first, or does not do it at all is ${reviver.name}'s own choice: decide it from who they are and what is happening. ` +
    `If they cast it, emit ${markerFor(reviver)}; the engine says whether it works. Without that marker nothing is cast.`;
}

/** The DM's instruction for the moment after a death with no fight going on. */
export const afterDeathDirective = (reviver, playerName) =>
  `[SYSTEM — THE MOMENT AFTER A DEATH: You control ${reviver.name}: choose what ${reviver.name} does now.${reviverCue(reviver, playerName)} ` +
  `Write one to three sentences for ${reviver.name} only, then stop. This is the one chance: the minute passes after it. Do not act or speak for ${playerName}.]`;

/** A reply that tells of the cast but forgot its marker gets the marker; anything else is left alone. */
export function withRevivifyMarker(reply, reviver) {
  const text = String(reply || '');
  if (/\[SPELL_CAST\s*:/i.test(text) || !/\b(casts|is casting|speaks the words of) Revivify\b/i.test(text)) return text;
  return `${text} ${markerFor(reviver)}`;
}

/**
 * Who a revival spell is for: { kind, id, name, npcId, dead, stamp }. A name
 * finds the player character or one of their companions, the dead before the
 * living. With no name it is whoever is dead, if that is one person: { unclear }
 * when it is several. Null is somebody the engine keeps no death for.
 */
export async function revivalTarget(sessionId, characterId, name) {
  const pc = await dbGet('SELECT id, name, nickname, is_dead FROM characters WHERE id = ?', [characterId]);
  const hero = { kind: 'player', id: pc?.id, name: pc?.name || 'The player character', dead: !!pc?.is_dead, stamp: null };
  if (hero.dead && sessionId) hero.stamp = (await readCfg(sessionId)).death ?? await momentNow(sessionId, characterId); // no stamp yet: they died in the turn being played
  if (name && isPlayerRef(name, pc?.name, pc?.nickname)) return hero;
  const rows = await dbAll('SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? ORDER BY c.id DESC', [characterId]);
  const all = rows.map((c) => ({ kind: 'companion', id: Number(c.id), name: c.name, npcId: Number(c.npc_id), dead: isDeadCompanion(c), here: c.status === 'active', stamp: safeParse(c.death_stamp, null) }));
  if (name) {
    const called = all.filter((c) => c.name.toLowerCase() === String(name).trim().toLowerCase());
    return called.find((c) => c.dead) || called.find((c) => c.here) || null;
  }
  const dead = [hero, ...all].filter((t) => t.dead);
  return dead.length > 1 ? { unclear: dead.map((t) => t.name) } : dead[0] || null;
}

/** Why this spell cannot bring this target back, or null when it can. Asked before anything is spent. */
export async function revivalRefusal(spell, target, { sessionId, characterId, casterIsPlayer, casterName }) {
  if (target.unclear) return `several are dead (${target.unclear.join(', ')}); name one as Target`;
  if (!target.dead) return `${target.kind === 'player' ? 'the player character' : target.name} is not dead, and ${spell.name} only works on the dead`;
  if (casterIsPlayer ? await deadCharacter(characterId) : casterName?.toLowerCase() === target.name.toLowerCase()) return 'the dead cannot cast';
  if (!casterIsPlayer) {
    const caster = await dbGet(`SELECT c.companion_current_hp AS hp FROM companions c JOIN npcs n ON n.id = c.npc_id
      WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?)`, [characterId, casterName]);
    if (caster && !(caster.hp > 0)) return `${casterName} is at 0 Hit Points and cannot cast`;
  }
  if (target.stamp?.unwilling) return `${target.name}'s spirit has refused to return`;
  return await inWindow(spell, target.stamp, sessionId, characterId) ? null : spell.late;
}

const TABLES = { player: 'characters', companion: 'companions' };

/** The dead are attuned to nothing (2024 PHB, Rules Glossary, "Dead"). */
async function endAttunement(kind, id) {
  const res = safeParse((await dbGet(`SELECT class_resources_json AS r FROM ${TABLES[kind]} WHERE id = ?`, [id]))?.r, null);
  if (!res) return;
  if (res.attunement) res.attunement.items = [];
  if (res.artificer) {
    res.artificer.attunedExternal = [];
    for (const item of res.artificer.createdItems || []) item.attuned = false;
  }
  if (res.attunement || res.artificer) await dbRun(`UPDATE ${TABLES[kind]} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(res), id]);
}

/** A spirit that will not come back is not asked twice. */
export async function noteUnwilling(target) {
  await dbRun('UPDATE companions SET death_stamp = ? WHERE id = ?', [JSON.stringify({ ...target.stamp, unwilling: true }), target.id]);
}

/**
 * Back to life as the spell returns them. Conditions still running stay, except
 * what the spell cures; a death takes one level of Exhaustion with it (2024
 * PHB, Rules Glossary, "Dead").
 */
export async function returnToLife(sessionId, characterId, spell, target) {
  const { kind, id } = target;
  if (kind === 'player') {
    await dbRun(
      `UPDATE characters SET current_hp = ${spell.full ? 'max_hp' : '1'}, is_dead = 0, is_unconscious = 0,
              death_save_successes = 0, death_save_failures = 0, stable_recover_at = NULL
        WHERE id = ? AND is_dead = 1`, [id]);
  } else {
    await dbRun(
      `UPDATE companions SET companion_current_hp = ${spell.full ? 'companion_max_hp' : '1'}, status = 'active', dismissed_at = NULL,
              death_save_successes = 0, death_save_failures = 0, stable_recover_at = NULL, death_stamp = NULL
        WHERE id = ?`, [id]);
  }
  await reduceExhaustion(kind, id);
  for (const gone of ['unconscious', ...spell.cures]) await removeCondition(kind, id, gone);
  if (spell.ordeal) await setOrdeal(kind, id, spell.ordeal);
  await endAttunement(kind, id);
  if (kind === 'companion') {
    await returnNpcFromDeath(target.npcId, characterId, { cause: spell.name, sessionId });
    await (await import('./companionBodyService.js')).companionReturned(id);
  }
  if (kind !== 'player' || !sessionId) return;
  const cfg = await readCfg(sessionId);
  delete cfg.death;
  await writeCfg(sessionId, cfg);
}

/** What somebody comes back as, in plain words. */
export const returnedAs = (spell) => `${spell.full ? 'with all their HP' : 'with 1 HP'}${spell.ordeal ? `, and -${spell.ordeal} to every d20 roll, one less after each long rest` : ''}`;

export const spentText = (materialSpent) => (materialSpent?.spent || []).map((s) => `${s.quantity > 1 ? `${s.quantity}x ` : ''}${s.name}`).join(', ');

/** A revival cast's result in plain words: { line, note }, or null for any other cast. */
export function revivalResultText(r, playerName) {
  const spell = r?.type === 'spell_cast' && 'revived' in r ? revivalSpell(r.spell) : null;
  if (!spell) return null;
  const say = (line, note) => ({ line: `⚙ ${line}`, note: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${note}` });
  const whom = r.targetKind === 'companion' ? r.target : playerName;
  const spent = spentText(r.materialSpent);
  if (r.revived) {
    return say(`${r.caster} casts ${spell.name}: ${whom} returns to life ${returnedAs(spell)}.${spent ? ` Used up: ${spent}.` : ''}`,
      `${r.caster} cast ${spell.name}. ${whom} IS ALIVE AGAIN ${returnedAs(spell)}, conscious. The diamond is consumed.`);
  }
  if (r.unwilling) {
    return say(`${r.caster} casts ${spell.name}, and ${whom}'s spirit does not come back.${spent ? ` Used up: ${spent}.` : ''}`,
      `${spell.name} was cast and ${whom}'s spirit refused it. They stay dead, and no spell will ask them again.`);
  }
  const why = r.countered === 'pending' ? 'it is waiting on a save against Counterspell' : r.countered ? `${r.counterspeller || 'an enemy'} countered it` : r.reason;
  return say(`${spell.name} did not work: ${why}.`, `${spell.name} did not work: ${why}. ${whom ? `${whom} is as they were before.` : 'Nothing changed.'}`);
}
