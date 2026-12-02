// speciesTraitService.js — the species traits the engine counts and applies
// (species-trait-mechanics, 2026-12-02).
//
// Source: docs/pm/species-2024-rebuild/phb-species-pp186-197-transcription-
// 2026-11-24.md (2024 PHB pp. 186–197). The species outside that book
// (half-orc, warforged, the variants) go by their registry text.
//
// Which traits an actor has is derived from species, variant and Mixed
// Ancestry picks. What is stored:
//   - use counts: species_uses_json.traits on characters (migration 127) and
//     companions (migration 128), next to the species free casts;
//   - running states (Celestial Revelation, Draconic Flight, Stonecunning):
//     session_config.speciesStates["player:<id>" | "companion:<id>"].
//
// The engine never rolls for the player: Breath Weapon damage and Healing
// Hands wait on the player's dice through pendingSpellEffect, and a Halfling's
// natural 1 waits on the player's reroll (pendingLuck). Companions roll here.
import { resolveSpecies } from './speciesService.js';
import { parseSpeciesChoices } from './speciesChoicesService.js';
import { parseSpeciesUses, ancestryFeatNames } from './speciesMagicService.js';
import { FIENDISH_LEGACIES } from '../data/species/base2024.js';
import { dragonTypeByKey, DRAGON_TYPES } from '../../client/src/data/speciesChoices.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { dbGet, dbAll, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll, rollD20 } from '../utils/rng.js';
import { isPlayerRef } from '../utils/playerName.js';

const lower = (v) => String(v || '').trim().toLowerCase();
export const proficiencyBonus = (level) => 2 + Math.floor((Math.max(1, Number(level) || 1) - 1) / 4);
const abilityModOf = (scores, ab) => {
  const s = typeof scores === 'string' ? safeParse(scores, {}) : (scores || {});
  const v = Number(s?.[ab]);
  return Number.isFinite(v) ? Math.floor((v - 10) / 2) : 0;
};
const MINUTE_TURNS = 10;

// ---------------------------------------------------------------------------
// Which traits an actor has (pure)
// ---------------------------------------------------------------------------

function mixedRecord(row) {
  const parsed = safeParse(row?.mixed_ancestry_json, null);
  return parsed && Array.isArray(parsed.traits) && parsed.traits.length ? parsed : null;
}

const traitName = (text) => String(text || '').split(' - ')[0].trim();

/** Trait names (lower case) the actor has. */
export function speciesTraitNames(row) {
  const mixed = mixedRecord(row);
  if (mixed) return new Set(mixed.traits.map((t) => lower(t?.trait)));
  const resolved = resolveSpecies(row?.race, row?.subrace || null);
  if (!resolved) return new Set();
  const traits = resolved.variant?.traits || resolved.entry.traits || [];
  return new Set(traits.map((t) => lower(traitName(t))));
}

export const hasSpeciesTrait = (row, name) => speciesTraitNames(row).has(lower(name));

/** Warforged Integrated Protection: +1 Armor Class. */
export const speciesAcBonus = (row) => (hasSpeciesTrait(row, 'Integrated Protection') ? 1 : 0);

/** The dragon ancestry: the stored pick, or the colour an old row's
 *  species/subrace string names ("Red Dragonborn"). Null when unknown. */
export function dragonAncestryFor(row) {
  const choices = parseSpeciesChoices(row?.species_choices_json) || {};
  const picked = dragonTypeByKey(choices.draconic_ancestry);
  if (picked) return picked;
  const text = `${lower(row?.subrace)} ${lower(row?.race)}`;
  return DRAGON_TYPES.find((d) => new RegExp(`\\b${d.key}\\b`).test(text)) || null;
}

/** Damage types the species resists (lower case). */
export function speciesResistancesFor(row) {
  const names = speciesTraitNames(row);
  const out = new Set();
  const mixed = mixedRecord(row);
  if (mixed) {
    if (names.has('celestial resistance')) { out.add('necrotic'); out.add('radiant'); }
    if (names.has('dwarven resilience')) out.add('poison');
    if (names.has('fiendish legacy')) {
      const pick = (parseSpeciesChoices(row?.species_choices_json) || {}).fiendish_legacy;
      const legacy = FIENDISH_LEGACIES.find((l) => l.key === pick);
      if (legacy) out.add(legacy.resistance);
    }
  } else {
    const resolved = resolveSpecies(row?.race, row?.subrace || null);
    const grants = resolved?.variant?.grants || resolved?.entry?.grants || {};
    for (const r of grants.resistances || []) out.add(lower(r));
  }
  if (names.has('damage resistance')) {
    const dragon = dragonAncestryFor(row);
    if (dragon) out.add(lower(dragon.damage));
  }
  return [...out];
}

/** Advantage a species gives on a saving throw. `vs` is the condition the
 *  save is to avoid or end, when the caller knows it. */
export function speciesSaveEffects(row, { name, vs = null } = {}) {
  const names = speciesTraitNames(row);
  const ability = lower(name).slice(0, 3);
  const against = lower(vs);
  const reasons = [];
  if (names.has('gnomish cunning') && ['int', 'wis', 'cha'].includes(ability)) reasons.push('Gnomish Cunning');
  if (against === 'frightened' && names.has('brave')) reasons.push('Brave');
  if (against === 'charmed' && names.has('fey ancestry')) reasons.push('Fey Ancestry');
  if (against === 'poisoned' || against === 'poison') {
    if (names.has('dwarven resilience')) reasons.push('Dwarven Resilience');
    if (names.has('constructed resilience')) reasons.push('Constructed Resilience');
  }
  return { advantage: reasons.length > 0, reasons };
}

/** Advantage a species gives on an ability or skill check. */
export function speciesCheckEffects(row, { kind, name } = {}) {
  const names = speciesTraitNames(row);
  const skill = lower(name);
  const reasons = [];
  if (kind === 'skill' && names.has('incisive sense') && (skill === 'investigation' || skill === 'insight')) reasons.push('Incisive Sense');
  return { advantage: reasons.length > 0, reasons };
}

// ---------------------------------------------------------------------------
// Use pools
// ---------------------------------------------------------------------------

const POOLS = [
  { key: 'breath_weapon', trait: 'Breath Weapon', perPb: true, reset: 'long' },
  { key: 'healing_hands', trait: 'Healing Hands', max: 1, reset: 'long' },
  { key: 'celestial_revelation', trait: 'Celestial Revelation', max: 1, reset: 'long', minLevel: 3 },
  { key: 'draconic_flight', trait: 'Draconic Flight', max: 1, reset: 'long', minLevel: 5 },
  { key: 'stonecunning', trait: 'Stonecunning', perPb: true, reset: 'long' },
  { key: 'relentless_endurance', trait: 'Relentless Endurance', max: 1, reset: 'long' },
  { key: 'forceful_presence', trait: 'Forceful Presence', max: 1, reset: 'short' },
];

const holdsFeat = (row, name) => (row?.ancestry_feat_names || []).includes(name);

/** The row with the names of the ancestry feats it holds, which change some
 *  trait counts and durations. */
export async function withAncestryFeats(row, kind = 'player') {
  return row ? { ...row, ancestry_feat_names: await ancestryFeatNames(row.id, kind) } : row;
}

/** [{ key, trait, max, used, left, reset, minLevel, locked }] */
export function speciesPoolsFor(row) {
  const names = speciesTraitNames(row);
  const level = Number(row?.level) || 1;
  const uses = parseSpeciesUses(row?.species_uses_json);
  return POOLS.filter((p) => names.has(lower(p.trait))).map((p) => {
    const extra = p.key === 'stonecunning' && holdsFeat(row, 'Tremor Adept') ? 1 : 0;
    const max = (p.perPb ? proficiencyBonus(level) : p.max) + extra;
    const used = Math.min(max, Math.max(0, Number(uses.traits?.[p.key]) || 0));
    return { key: p.key, trait: p.trait, max, used, left: max - used, reset: p.reset, minLevel: p.minLevel || 1, locked: level < (p.minLevel || 1) };
  });
}

// ---------------------------------------------------------------------------
// Actors
// ---------------------------------------------------------------------------

/** A character or companion row in one shape: race, subrace, level, picks,
 *  uses, ability scores, name. */
export async function loadSpeciesActor(kind, id) {
  if (!id) return null;
  if (kind === 'player') {
    const row = await dbGet('SELECT * FROM characters WHERE id = ?', [id]);
    return row ? withAncestryFeats({ ...row, kind: 'player' }) : null;
  }
  if (kind !== 'companion') return null;
  const row = await dbGet(
    'SELECT c.*, n.race AS npc_race, n.name AS npc_name, n.nickname AS npc_nickname FROM companions c LEFT JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?',
    [id]
  );
  return row ? withAncestryFeats(companionSpeciesRow(row), 'companion') : null;
}

/** Pure: a companions row joined to its npc (npc_race) as a species actor. */
export function companionSpeciesRow(row) {
  // Party creation stores the npc race as "<subrace> <race>"; the species is the race.
  let race = row.npc_race ?? row.race ?? null;
  const sub = String(row.subrace || '').trim();
  if (race && sub && String(race).toLowerCase().startsWith(`${sub.toLowerCase()} `)) race = String(race).slice(sub.length + 1);
  return {
    kind: 'companion',
    id: row.id,
    name: row.npc_nickname || row.npc_name || row.name || row.nickname || 'Companion',
    race,
    subrace: row.subrace ?? null,
    level: Number(row.companion_level) || 1,
    class: row.companion_class || null,
    ability_scores: row.companion_ability_scores,
    species_choices_json: row.species_choices_json ?? null,
    species_uses_json: row.species_uses_json ?? null,
    mixed_ancestry_json: null,
    ancestry_feat_names: row.ancestry_feat_names,
    feats: row.companion_feats ?? row.feats ?? null,
  };
}

const tableFor = (kind) => (kind === 'companion' ? 'companions' : 'characters');

async function setPoolUsed(actor, key, used) {
  const row = await dbGet(`SELECT species_uses_json FROM ${tableFor(actor.kind)} WHERE id = ?`, [actor.id]);
  const uses = parseSpeciesUses(row?.species_uses_json);
  uses.traits = { ...(uses.traits || {}), [key]: used };
  const json = JSON.stringify(uses);
  await dbRun(`UPDATE ${tableFor(actor.kind)} SET species_uses_json = ? WHERE id = ?`, [json, actor.id]);
  actor.species_uses_json = json;
}

/** Why this pool cannot be spent, or null. */
function poolRefusal(actor, key) {
  const pool = speciesPoolsFor(actor).find((p) => p.key === key);
  const label = POOLS.find((p) => p.key === key)?.trait || key;
  if (!pool) return `${actor.name || 'that character'} does not have ${label}`;
  if (pool.locked) return `${label} opens at character level ${pool.minLevel}`;
  if (pool.left <= 0) return `no uses of ${label} left (${pool.max}/${pool.max} spent) — they return on a ${pool.reset === 'short' ? 'short or long' : 'long'} rest`;
  return null;
}

async function spendPool(actor, key) {
  const pool = speciesPoolsFor(actor).find((p) => p.key === key);
  await setPoolUsed(actor, key, pool.used + 1);
  return { left: pool.left - 1, max: pool.max };
}

/** Relentless Endurance: the drop to 0 HP becomes 1 HP, once per long rest.
 *  Returns true when it fired (the use is spent here; the caller writes HP). */
export async function tryRelentlessEndurance(kind, id) {
  try {
    const actor = await loadSpeciesActor(kind, id);
    if (!actor || poolRefusal(actor, 'relentless_endurance')) return false;
    await spendPool(actor, 'relentless_endurance');
    return true;
  } catch (e) {
    console.error('[speciesTrait] Relentless Endurance check failed:', e.message);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Running states (session_config.speciesStates)
// ---------------------------------------------------------------------------

async function readCfg(sessionId) {
  const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return safeParse(s?.session_config, {}) || {};
}

async function writeCfg(sessionId, cfg) {
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

const actorKeyOf = (actor) => `${actor.kind}:${actor.id}`;
const hoursOf = (cfg) => Number(cfg?.elapsedHours) || 0;

/** The state if it is still running: any hour of game time ends it. */
export function activeState(cfg, actorKey, name) {
  const state = cfg?.speciesStates?.[actorKey]?.[name];
  if (!state || state.turnsLeft <= 0 || state.startHours !== hoursOf(cfg)) return null;
  return state;
}

function putState(cfg, actorKey, name, state) {
  cfg.speciesStates = cfg.speciesStates || {};
  cfg.speciesStates[actorKey] = { ...(cfg.speciesStates[actorKey] || {}), [name]: { ...state, startHours: hoursOf(cfg) } };
}

function dropState(cfg, actorKey, name) {
  if (cfg?.speciesStates?.[actorKey]) delete cfg.speciesStates[actorKey][name];
}

/** A rest ends the actor's running states. */
export async function endSpeciesStates(sessionId, kind, id) {
  if (!sessionId) return;
  const cfg = await readCfg(sessionId);
  if (cfg.speciesStates?.[`${kind}:${id}`]) {
    delete cfg.speciesStates[`${kind}:${id}`];
    await writeCfg(sessionId, cfg);
  }
}

/** A fight ending ends the 1-minute states (Celestial Revelation). */
export async function endMinuteStates(sessionId) {
  const cfg = await readCfg(sessionId);
  let changed = false;
  for (const states of Object.values(cfg.speciesStates || {})) {
    if (states.revelation) { delete states.revelation; changed = true; }
  }
  if (changed) await writeCfg(sessionId, cfg);
}

// ---------------------------------------------------------------------------
// Combat helpers
// ---------------------------------------------------------------------------

async function combatContext(sessionId, actor) {
  const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
  const { currentSlotKey, ledgerKeyForPlayer, ledgerKeyForCompanion } = await import('./turnLedgerService.js');
  const seq = await getCurrentEncounterSeq(sessionId);
  const ledgerKey = actor.kind === 'player'
    ? await ledgerKeyForPlayer(actor.id)
    : await ledgerKeyForCompanion(await dbGet('SELECT * FROM companions WHERE id = ?', [actor.id]));
  const slot = seq ? await currentSlotKey(sessionId, seq) : null;
  return { seq, slot, ledgerKey };
}

async function distanceToEnemy(sessionId, seq, ledgerKey, enemyName) {
  try {
    const { distanceBetween, keyForEnemyName } = await import('./movementService.js');
    const key = await keyForEnemyName(sessionId, seq, enemyName);
    const d = key ? await distanceBetween(sessionId, seq, ledgerKey, key) : null;
    const feet = d && typeof d === 'object' ? d.feet : d;
    return Number.isFinite(feet) ? feet : null;
  } catch { return null; }
}

async function distanceToCompanion(sessionId, seq, ledgerKey, companionId) {
  try {
    const { distanceBetween } = await import('./movementService.js');
    const { ledgerKeyForCompanion } = await import('./turnLedgerService.js');
    const c = await dbGet('SELECT * FROM companions WHERE id = ?', [companionId]);
    const d = await distanceBetween(sessionId, seq, ledgerKey, await ledgerKeyForCompanion(c));
    const feet = d && typeof d === 'object' ? d.feet : d;
    return Number.isFinite(feet) ? feet : null;
  } catch { return null; }
}

async function activeEnemies(sessionId, seq) {
  return seq ? dbAll(`SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' ORDER BY id`, [sessionId, seq]) : [];
}

async function chargeBonus(sessionId, actor, label) {
  const { seq, slot, ledgerKey } = await combatContext(sessionId, actor);
  if (!slot) return { seq, ledgerKey, charge: async () => {} };
  const { checkTurnIdentity, checkBonus, spendBonus } = await import('./turnLedgerService.js');
  const identity = await checkTurnIdentity(sessionId, seq, ledgerKey);
  if (!identity.allowed) return { error: `${identity.reason} ${identity.remedy}` };
  const bonus = await checkBonus(sessionId, seq, ledgerKey);
  if (!bonus.allowed) return { error: `${bonus.reason} ${bonus.remedy}` };
  return { seq, ledgerKey, charge: () => spendBonus(sessionId, seq, ledgerKey, label) };
}

const refuse = (trait, reason) => ({ type: 'species_trait', trait, success: false, reason, line: `⚙ ${trait} did not happen: ${reason}.`, systemNote: `[SPECIES TRAIT — system fact: ${trait} was refused: ${reason}. It did not happen; do not narrate it.]` });

const done = (trait, line, note, extra = {}) => ({ type: 'species_trait', trait, success: true, line: `⚙ ${line}`, systemNote: `[SPECIES TRAIT — system fact: ${note}]`, ...extra });

async function pendDice(sessionId, pending) {
  const cfg = await readCfg(sessionId);
  if (cfg.pendingSpellEffect) return false;
  cfg.pendingSpellEffect = { ...pending, species: true, postedAt: Date.now() };
  await writeCfg(sessionId, cfg);
  return true;
}

const names = (value) => String(value || '').split(/[,;]| and /i).map((s) => s.trim()).filter(Boolean);

/** 'player' | companion | enemy | null for one name. */
async function findCreature(sessionId, characterId, seq, name) {
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [characterId]);
  if (isPlayerRef(name, pc?.name) || lower(name) === lower(pc?.nickname) || ['self', 'me'].includes(lower(name))) {
    return { kind: 'player', id: characterId, name: pc?.nickname || pc?.name || 'Player' };
  }
  const { findCompanionIdByName } = await import('./conditionService.js');
  const compId = await findCompanionIdByName(characterId, name).catch(() => null);
  if (compId) return { kind: 'companion', id: compId, name };
  if (seq) {
    const { findActiveEnemy } = await import('./enemyCombatService.js');
    const enemy = await findActiveEnemy(sessionId, seq, name);
    if (enemy) return { kind: 'enemy', id: enemy.id, name: enemy.name, row: enemy };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Breath Weapon
// ---------------------------------------------------------------------------

export function breathDiceCount(level) {
  const l = Number(level) || 1;
  return l >= 17 ? 4 : l >= 11 ? 3 : l >= 5 ? 2 : 1;
}

export const breathSaveDc = (row) => 8 + abilityModOf(row?.ability_scores, 'con') + proficiencyBonus(row?.level);

async function useBreathWeapon(sessionId, characterId, actor, opts) {
  const T = 'Breath Weapon';
  const refusal = poolRefusal(actor, 'breath_weapon');
  if (refusal) return refuse(T, refusal);
  const dragon = dragonAncestryFor(actor);
  if (!dragon) return refuse(T, `${actor.name} has no dragon ancestry recorded, so the damage type is unknown`);
  const shape = /line/i.test(opts.shape || '') ? 'line' : /cone/i.test(opts.shape || '') ? 'cone' : null;
  if (!shape) return refuse(T, 'choose the shape: Shape="cone" (15 ft) or Shape="line" (30 ft)');
  const reach = shape === 'cone' ? 15 : 30;
  const { seq, slot, ledgerKey } = await combatContext(sessionId, actor);
  const dc = breathSaveDc(actor);
  const diceText = `${breathDiceCount(actor.level)}d10`;
  const type = lower(dragon.damage);

  const targets = [];
  if (slot) {
    for (const n of names(opts.targets)) {
      const c = await findCreature(sessionId, characterId, seq, n);
      if (!c) return refuse(T, `no creature named "${n}" in this fight`);
      if (c.kind === actor.kind && c.id === actor.id) continue;
      if (c.kind === 'player') return refuse(T, 'the engine will not catch the player in a companion\'s breath — aim it elsewhere');
      const feet = c.kind === 'enemy' ? await distanceToEnemy(sessionId, seq, ledgerKey, c.name) : await distanceToCompanion(sessionId, seq, ledgerKey, c.id);
      if (feet != null && feet > reach) return refuse(T, `${c.name} is ${feet} ft away; the ${shape} reaches ${reach} ft`);
      targets.push(c);
    }
    if (!targets.length) return refuse(T, 'name the creatures in the area: Targets="<name>, <name>"');
  }
  if (actor.kind === 'player' && slot && (await readCfg(sessionId)).pendingSpellEffect) {
    return refuse(T, 'another damage roll is still waiting on the player');
  }

  // Breath Weapon replaces one attack of the Attack action.
  if (slot) {
    const { checkTurnIdentity, getBudget, attackBudgetDecision, recordAttack } = await import('./turnLedgerService.js');
    const { extraAttackCount } = await import('./classFeatureService.js');
    const identity = await checkTurnIdentity(sessionId, seq, ledgerKey);
    if (!identity.allowed) return refuse(T, `${identity.reason} ${identity.remedy}`);
    const attackOpts = { extraAttacks: extraAttackCount(actor.class, actor.level) };
    const decision = attackBudgetDecision((await getBudget(sessionId, seq, ledgerKey)) || {}, attackOpts);
    if (!decision.allowed) return refuse(T, `${decision.reason} ${decision.remedy}`);
    await recordAttack(sessionId, seq, ledgerKey, attackOpts);
  }
  const spent = await spendPool(actor, 'breath_weapon');
  const left = `${spent.left}/${spent.max} left`;
  const area = shape === 'cone' ? '15-ft cone' : '30-ft line';

  if (!slot) {
    return done(T, `${actor.name} uses Breath Weapon (${area}, ${diceText} ${type}). ${left}.`,
      `${actor.name} breathes a ${area} of ${type}. Creatures in it make a Dexterity save (DC ${dc}); ${diceText} damage, half on a success. No fight is running, so nothing is tracked in HP. Narrate it.`);
  }

  const { rollEnemySave, rollCompanionSave, damageToCompanion } = await import('./enemySpellService.js');
  const saved = [];
  for (const t of targets) {
    const save = t.kind === 'enemy'
      ? await rollEnemySave(sessionId, seq, t.row, 'dex', dc, T)
      : await rollCompanionSave(sessionId, characterId, t.name, 'dex', dc, T);
    saved.push({ kind: t.kind, id: t.id, name: t.name, saveSuccess: !!save.success });
  }
  const saveText = saved.map((s) => `${s.name} ${s.saveSuccess ? 'saves' : 'fails'}`).join(', ');

  if (actor.kind === 'player') {
    await pendDice(sessionId, { spell: T, kind: 'damage', spec: diceText, damageType: type, damageOnSave: 'half', magical: false, targets: saved, encounterSeq: seq });
    return done(T, `Breath Weapon (${area}, ${type}): ${saveText}. ${left}.`,
      `the player breathes a ${area} of ${type}. Dexterity saves: ${saveText}. The damage waits on the player's ${diceText}. Narrate the breath, then STOP — do not name a damage number.`,
      { awaitingDamage: true });
  }

  const r = roll(10, breathDiceCount(actor.level), { reason: 'companion Breath Weapon' });
  const hits = [];
  for (const s of saved) {
    const amount = s.saveSuccess ? Math.floor(r.total / 2) : r.total;
    if (s.kind === 'enemy') {
      const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
      const res = await applyPartyDamageToEnemy(sessionId, seq, s.name, amount, characterId, { damageType: type });
      hits.push(`${s.name} takes ${res?.damageDealt ?? 0}${res?.killed ? ' and dies' : ''}`);
    } else {
      const res = await damageToCompanion(sessionId, seq, s.id, amount, { type });
      hits.push(`${s.name} takes ${res.applied}`);
    }
  }
  const text = `${actor.name}'s Breath Weapon (${area}, ${r.total} ${type}): ${saveText}; ${hits.join(', ')}`;
  return done(T, `${text}. ${left}.`, `${text}. Narrate it.`);
}

// ---------------------------------------------------------------------------
// Healing Hands
// ---------------------------------------------------------------------------

async function useHealingHands(sessionId, characterId, actor, opts) {
  const T = 'Healing Hands';
  const refusal = poolRefusal(actor, 'healing_hands');
  if (refusal) return refuse(T, refusal);
  const { seq, slot, ledgerKey } = await combatContext(sessionId, actor);
  const wanted = names(opts.targets)[0] || (actor.kind === 'player' ? 'self' : actor.name);
  const target = await findCreature(sessionId, characterId, seq, wanted);
  if (!target || target.kind === 'enemy') return refuse(T, `"${wanted}" is not the player or a companion`);
  const pb = proficiencyBonus(actor.level);
  if (actor.kind === 'player' && (await readCfg(sessionId)).pendingSpellEffect) {
    return refuse(T, 'another roll is still waiting on the player');
  }
  if (slot) {
    // A Magic action.
    const { checkSpellEconomy, spendSpellEconomy, checkTurnIdentity } = await import('./turnLedgerService.js');
    const identity = await checkTurnIdentity(sessionId, seq, ledgerKey);
    if (!identity.allowed) return refuse(T, `${identity.reason} ${identity.remedy}`);
    const ok = await checkSpellEconomy(sessionId, seq, ledgerKey, { castTime: 'action', level: 0 });
    if (!ok.allowed) return refuse(T, `${ok.reason} ${ok.remedy || ''}`.trim());
    await spendSpellEconomy(sessionId, seq, ledgerKey, { castTime: 'action', level: 0, spellName: T });
  }
  await spendPool(actor, 'healing_hands');
  if (actor.kind === 'player') {
    await pendDice(sessionId, { spell: T, kind: 'healing', spec: `${pb}d4`, targets: [{ kind: target.kind, id: target.id, name: target.name }], encounterSeq: seq });
    return done(T, `Healing Hands on ${target.kind === 'player' ? 'yourself' : target.name}.`,
      `the player lays Healing Hands on ${target.name}. The healing waits on the player's ${pb}d4. Narrate the touch, then STOP — do not name a number.`,
      { awaitingDamage: true });
  }
  const r = roll(4, pb, { reason: 'companion Healing Hands' });
  const { applyHealing } = await import('./spellCastService.js');
  const healed = await applyHealing(target, r.total, T);
  const text = `${actor.name}'s Healing Hands restores ${healed} HP to ${target.name} (${pb}d4 = ${r.total})`;
  return done(T, `${text}.`, `${text}. Narrate it.`);
}

// ---------------------------------------------------------------------------
// Celestial Revelation, Draconic Flight, Stonecunning, Forceful Presence
// ---------------------------------------------------------------------------

const FORMS = [
  { key: 'wings', name: 'Heavenly Wings', re: /wing/i, damageType: 'radiant' },
  { key: 'radiance', name: 'Inner Radiance', re: /radian/i, damageType: 'radiant' },
  { key: 'shroud', name: 'Necrotic Shroud', re: /shroud|necrotic/i, damageType: 'necrotic' },
];

async function flySpeedOf(sessionId, actor) {
  const { speedFor } = await import('./movementService.js');
  return speedFor(sessionId, actor.kind, actor.id);
}

async function useRevelation(sessionId, characterId, actor, opts) {
  const T = 'Celestial Revelation';
  const refusal = poolRefusal(actor, 'celestial_revelation');
  if (refusal) return refuse(T, refusal);
  const form = FORMS.find((f) => f.re.test(opts.form || ''));
  if (!form) return refuse(T, 'choose the form: Form="Heavenly Wings", "Inner Radiance" or "Necrotic Shroud"');
  const economy = await chargeBonus(sessionId, actor, T);
  if (economy.error) return refuse(T, economy.error);
  await economy.charge();
  await spendPool(actor, 'celestial_revelation');
  const pb = proficiencyBonus(actor.level);
  const minutes = form.key === 'radiance' && holdsFeat(actor, 'Inner Radiance Expanded') ? 2 : 1;
  const state = { form: form.key, damageType: form.damageType, turnsLeft: MINUTE_TURNS * minutes, usedSlot: null };
  const extra = [`once on each of its turns a hit or damaging spell deals ${pb} extra ${form.damageType} damage (engine-applied)`];
  if (form.key === 'wings') extra.push(`Fly Speed ${await flySpeedOf(sessionId, actor)} ft`);
  if (form.key === 'radiance') extra.push(`sheds bright light 10 ft and dim light 10 ft more; at the end of each of its turns creatures within 10 ft take ${pb} radiant damage`);

  if (form.key === 'shroud') {
    const dc = 8 + abilityModOf(actor.ability_scores, 'cha') + pb;
    const enemies = await activeEnemies(sessionId, economy.seq);
    const listed = names(opts.targets).map(lower);
    const frightened = [];
    const results = [];
    const { rollEnemySave } = await import('./enemySpellService.js');
    const { addCondition } = await import('./conditionService.js');
    for (const enemy of economy.ledgerKey ? enemies : []) {
      const feet = await distanceToEnemy(sessionId, economy.seq, economy.ledgerKey, enemy.name);
      const inRange = feet != null ? feet <= 10 : listed.includes(lower(enemy.name));
      if (!inRange) continue;
      const save = await rollEnemySave(sessionId, economy.seq, enemy, 'cha', dc, T);
      results.push(`${enemy.name} ${save.success ? 'saves' : 'is Frightened'}`);
      if (!save.success) {
        const applied = await addCondition('enemy', enemy.id, 'frightened').catch(() => null);
        if (applied?.success) frightened.push(enemy.id);
      }
    }
    // Frightened until the end of the user's NEXT turn: this turn's end, then one more.
    state.frightened = frightened;
    state.frightenEndsIn = 2;
    extra.push(results.length ? `Charisma saves (DC ${dc}): ${results.join(', ')} — Frightened until the end of ${actor.name}'s next turn` : 'no enemy within 10 ft to frighten');
  }

  const cfg = await readCfg(sessionId);
  putState(cfg, actorKeyOf(actor), 'revelation', state);
  await writeCfg(sessionId, cfg);
  const text = `${actor.name} takes the ${form.name} form for ${minutes === 1 ? '1 minute' : `${minutes} minutes`}: ${extra.join('; ')}`;
  return done(T, `${text}.`, `${text}. Narrate it.`);
}

async function useInnerRadiance(sessionId, characterId, actor, opts) {
  // Only for a fight with no positions, where the engine cannot see who is close.
  const T = 'Inner Radiance';
  const cfg = await readCfg(sessionId);
  const state = activeState(cfg, actorKeyOf(actor), 'revelation');
  if (state?.form !== 'radiance') return refuse(T, `${actor.name} is not in the Inner Radiance form`);
  const { seq, slot } = await combatContext(sessionId, actor);
  if (state.radiatedSlot === slot) return refuse(T, 'the radiance has already burned this turn');
  const pb = proficiencyBonus(actor.level);
  const hits = [];
  const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  for (const n of names(opts.targets)) {
    const res = await applyPartyDamageToEnemy(sessionId, seq, n, pb, characterId, { damageType: 'radiant' });
    if (res) hits.push(`${res.enemyName} takes ${res.damageDealt}${res.killed ? ' and dies' : ''}`);
  }
  if (!hits.length) return refuse(T, 'name the creatures within 10 ft: Targets="<name>, <name>"');
  const fresh = await readCfg(sessionId);
  putState(fresh, actorKeyOf(actor), 'revelation', { ...state, radiatedSlot: slot });
  await writeCfg(sessionId, fresh);
  return done(T, `Inner Radiance: ${hits.join(', ')}.`, `Inner Radiance burns: ${hits.join(', ')}. Narrate it.`);
}

async function useDraconicFlight(sessionId, characterId, actor, opts) {
  const T = 'Draconic Flight';
  const cfg = await readCfg(sessionId);
  if (opts.end) {
    if (!activeState(cfg, actorKeyOf(actor), 'flight')) return refuse(T, `${actor.name} has no wings out`);
    dropState(cfg, actorKeyOf(actor), 'flight');
    await writeCfg(sessionId, cfg);
    return done(T, `${actor.name} retracts the spectral wings.`, `${actor.name}'s wings are gone; no Fly Speed. Narrate it.`);
  }
  const refusal = poolRefusal(actor, 'draconic_flight');
  if (refusal) return refuse(T, refusal);
  const economy = await chargeBonus(sessionId, actor, T);
  if (economy.error) return refuse(T, economy.error);
  await economy.charge();
  await spendPool(actor, 'draconic_flight');
  const speed = await flySpeedOf(sessionId, actor);
  const fresh = await readCfg(sessionId);
  putState(fresh, actorKeyOf(actor), 'flight', { turnsLeft: MINUTE_TURNS * 10, speed });
  await writeCfg(sessionId, fresh);
  const text = `${actor.name} sprouts spectral wings: Fly Speed ${speed} ft for 10 minutes`;
  return done(T, `${text}.`, `${text}, until retracted or Incapacitated. Narrate it.`);
}

async function useStonecunning(sessionId, characterId, actor) {
  const T = 'Stonecunning';
  const refusal = poolRefusal(actor, 'stonecunning');
  if (refusal) return refuse(T, refusal);
  const economy = await chargeBonus(sessionId, actor, T);
  if (economy.error) return refuse(T, economy.error);
  await economy.charge();
  const spent = await spendPool(actor, 'stonecunning');
  const cfg = await readCfg(sessionId);
  putState(cfg, actorKeyOf(actor), 'stonecunning', { turnsLeft: MINUTE_TURNS * 10 });
  await writeCfg(sessionId, cfg);
  const text = `${actor.name} gains Tremorsense 60 ft through stone for 10 minutes`;
  return done(T, `${text}. ${spent.left}/${spent.max} left.`,
    `${text}: while touching stone, ${actor.name} detects the position of anything moving on or touching connected stone within 60 ft, seen or not. Tell the player what that reveals.`);
}

async function useForcefulPresence(sessionId, characterId, actor) {
  const T = 'Forceful Presence';
  const refusal = poolRefusal(actor, 'forceful_presence');
  if (refusal) return refuse(T, refusal);
  await spendPool(actor, 'forceful_presence');
  const cfg = await readCfg(sessionId);
  cfg.forcefulPresence = { ...(cfg.forcefulPresence || {}), [actorKeyOf(actor)]: true };
  await writeCfg(sessionId, cfg);
  return done(T, `Forceful Presence: advantage on your next Intimidation or Persuasion check.`,
    `${actor.name} has advantage on their next Charisma (Intimidation) or Charisma (Persuasion) check. Ask for that roll with [ROLL_REQUEST].`);
}

/** Forceful Presence, spent by the next Intimidation or Persuasion check. */
export async function consumeForcefulPresence(sessionId, kind, id, name) {
  if (!sessionId || !['intimidation', 'persuasion'].includes(lower(name))) return false;
  const cfg = await readCfg(sessionId);
  const key = `${kind}:${id}`;
  if (!cfg.forcefulPresence?.[key]) return false;
  delete cfg.forcefulPresence[key];
  await writeCfg(sessionId, cfg);
  return true;
}

const ACTIONS = [
  { re: /breath/i, run: useBreathWeapon, trait: 'Breath Weapon' },
  { re: /healing hands/i, run: useHealingHands, trait: 'Healing Hands' },
  { re: /inner radiance/i, run: useInnerRadiance, trait: 'Inner Radiance' },
  { re: /revelation/i, run: useRevelation, trait: 'Celestial Revelation' },
  { re: /flight|wings/i, run: useDraconicFlight, trait: 'Draconic Flight' },
  { re: /stonecunning|tremorsense/i, run: useStonecunning, trait: 'Stonecunning' },
  { re: /forceful presence/i, run: useForcefulPresence, trait: 'Forceful Presence' },
];

/** Use a species trait. opts: { trait, user, targets, shape, form, end } */
export async function useSpeciesTrait(sessionId, characterId, opts = {}) {
  const action = ACTIONS.find((a) => a.re.test(opts.trait || ''));
  if (!action) return refuse(String(opts.trait || 'species trait'), 'the engine has no species trait by that name');
  let actor;
  const pc = await loadSpeciesActor('player', characterId);
  if (!pc) return refuse(action.trait, 'unknown character');
  if (!opts.user || isPlayerRef(opts.user, pc.name) || lower(opts.user) === lower(pc.nickname)) {
    actor = { ...pc, name: pc.nickname || pc.name || 'Player' };
  } else {
    const { findCompanionIdByName } = await import('./conditionService.js');
    const compId = await findCompanionIdByName(characterId, opts.user).catch(() => null);
    actor = compId ? await loadSpeciesActor('companion', compId) : null;
    if (!actor) return refuse(action.trait, `no active companion named "${opts.user}"`);
  }
  if (!opts.end) {
    const { hasIncapacitatingCondition } = await import('./conditionService.js');
    if (await hasIncapacitatingCondition(actor.kind, actor.id)) return refuse(action.trait, `${actor.name} is incapacitated`);
  }
  return action.run(sessionId, characterId, actor, opts);
}

registerMarkerHandler('SPECIES_TRAIT', async (parsed, context) => {
  if (!context?.sessionId || !context?.characterId) return null;
  return useSpeciesTrait(context.sessionId, context.characterId, {
    trait: parsed?.Trait, user: parsed?.User, targets: parsed?.Targets,
    shape: parsed?.Shape, form: parsed?.Form, end: parsed?.End,
  });
});

// ---------------------------------------------------------------------------
// Celestial Revelation's extra damage, and the turn boundary
// ---------------------------------------------------------------------------

/**
 * The extra damage a Revelation owes this hit: Proficiency Bonus, once on
 * each of the user's own turns. Claims the turn's use. Returns
 * { amount, damageType } or null.
 */
export async function claimRevelationDamage(sessionId, seq, kind, id) {
  try {
    const cfg = await readCfg(sessionId);
    const key = `${kind}:${id}`;
    const state = activeState(cfg, key, 'revelation');
    if (!state) return null;
    const actor = await loadSpeciesActor(kind, id);
    const { slot, ledgerKey } = await combatContext(sessionId, actor);
    if (slot) {
      const { checkTurnIdentity } = await import('./turnLedgerService.js');
      if (!(await checkTurnIdentity(sessionId, seq, ledgerKey)).allowed) return null;
      if (state.usedSlot === slot) return null;
    }
    const fresh = await readCfg(sessionId);
    putState(fresh, key, 'revelation', { ...state, usedSlot: slot });
    await writeCfg(sessionId, fresh);
    return { amount: proficiencyBonus(actor.level), damageType: state.damageType };
  } catch (e) {
    console.error('[speciesTrait] Revelation damage failed:', e.message);
    return null;
  }
}

/**
 * A turn passed from `outgoing` to `incoming` (party targets as
 * { kind, id, name }). End of the outgoing turn: Inner Radiance burns and a
 * Necrotic Shroud's fear lapses. Start of the incoming turn: states count
 * down; Draconic Flight ends if the flyer is Incapacitated.
 */
export async function speciesTurnBoundary(sessionId, seq, outgoing, incoming) {
  const notices = [];
  const pcId = (await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]))?.character_id;
  if (outgoing && (outgoing.kind === 'player' || outgoing.kind === 'companion')) {
    const key = `${outgoing.kind}:${outgoing.id}`;
    const cfg = await readCfg(sessionId);
    const state = activeState(cfg, key, 'revelation');
    if (state) {
      const actor = await loadSpeciesActor(outgoing.kind, outgoing.id);
      if (state.form === 'radiance') notices.push(...await radiate(sessionId, seq, pcId, actor));
      if (state.form === 'shroud' && state.frightenEndsIn > 0) {
        const next = state.frightenEndsIn - 1;
        if (next === 0 && state.frightened?.length) {
          const { removeCondition } = await import('./conditionService.js');
          for (const enemyId of state.frightened) await removeCondition('enemy', enemyId, 'frightened').catch(() => null);
          notices.push(`The fear from ${actor.name}'s Necrotic Shroud has passed.`);
        }
        const fresh = await readCfg(sessionId);
        const live = activeState(fresh, key, 'revelation');
        if (live) {
          putState(fresh, key, 'revelation', { ...live, frightenEndsIn: next, frightened: next === 0 ? [] : live.frightened });
          await writeCfg(sessionId, fresh);
        }
      }
    }
  }
  if (incoming && (incoming.kind === 'player' || incoming.kind === 'companion')) {
    const key = `${incoming.kind}:${incoming.id}`;
    const cfg = await readCfg(sessionId);
    const states = cfg.speciesStates?.[key];
    if (states) {
      const { hasIncapacitatingCondition } = await import('./conditionService.js');
      if (states.flight && await hasIncapacitatingCondition(incoming.kind, incoming.id)) {
        delete states.flight;
        notices.push(`${incoming.name} is Incapacitated: the spectral wings are gone.`);
      }
      for (const [name, state] of Object.entries(states)) {
        state.turnsLeft -= 1;
        if (state.turnsLeft <= 0) {
          delete states[name];
          notices.push(`${incoming.name}'s ${name === 'revelation' ? 'Celestial Revelation' : name === 'flight' ? 'Draconic Flight' : 'Stonecunning'} has ended.`);
        }
      }
      await writeCfg(sessionId, cfg);
    }
  }
  if (notices.length) {
    const { pushDmNotice } = await import('./enemySpellService.js');
    for (const n of notices) await pushDmNotice(sessionId, n);
  }
  return notices;
}

async function radiate(sessionId, seq, characterId, actor) {
  const { slot, ledgerKey } = await combatContext(sessionId, actor);
  const pb = proficiencyBonus(actor.level);
  const hits = [];
  let blind = false;
  const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  for (const enemy of await activeEnemies(sessionId, seq)) {
    const feet = await distanceToEnemy(sessionId, seq, ledgerKey, enemy.name);
    if (feet == null) { blind = true; continue; }
    if (feet > 10) continue;
    const res = await applyPartyDamageToEnemy(sessionId, seq, enemy.name, pb, characterId, { damageType: 'radiant' });
    hits.push(`${enemy.name} ${res?.damageDealt ?? 0}${res?.killed ? ' (dies)' : ''}`);
  }
  // "Each creature within 10 feet" includes allies.
  const party = [{ kind: 'player', id: characterId }, ...(await dbAll(`SELECT id FROM companions WHERE recruited_by_character_id = ? AND status = 'active'`, [characterId])).map((c) => ({ kind: 'companion', id: c.id }))];
  const { damageToPc, damageToCompanion } = await import('./enemySpellService.js');
  for (const ally of party) {
    if (ally.kind === actor.kind && ally.id === actor.id) continue;
    let feet;
    if (ally.kind === 'companion') feet = await distanceToCompanion(sessionId, seq, ledgerKey, ally.id);
    else {
      try {
        const { distanceBetween } = await import('./movementService.js');
        const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
        const d = await distanceBetween(sessionId, seq, ledgerKey, await ledgerKeyForPlayer(ally.id));
        feet = d && typeof d === 'object' ? d.feet : d;
      } catch { feet = null; }
    }
    if (!Number.isFinite(feet) || feet > 10) continue;
    const res = ally.kind === 'player'
      ? await damageToPc(sessionId, seq, ally.id, pb, { type: 'radiant' })
      : await damageToCompanion(sessionId, seq, ally.id, pb, { type: 'radiant' });
    const who = (await loadSpeciesActor(ally.kind, ally.id))?.name || 'ally';
    hits.push(`${who} ${res.applied}`);
  }
  const out = [];
  if (hits.length) out.push(`${actor.name}'s Inner Radiance burns at the end of the turn: ${hits.join(', ')} radiant damage (engine-applied).`);
  if (blind && slot) out.push(`${actor.name}'s Inner Radiance: positions are unknown here. On ${actor.name}'s turn, name the creatures within 10 ft with [SPECIES_TRAIT: Trait="Inner Radiance" User="${actor.name}" Targets="<names>"].`);
  return out;
}

// ---------------------------------------------------------------------------
// Halfling Luck
// ---------------------------------------------------------------------------

export const hasHalflingLuck = (row) => hasSpeciesTrait(row, 'Luck');

/** An engine-rolled d20 for a companion: a 1 is rerolled and the new roll stands. */
export function luckyDie(row, die, reason = 'Halfling Luck reroll') {
  return die === 1 && hasHalflingLuck(row) ? rollD20(reason) : die;
}

const PAIR_RE = /^(\d{1,2})(?:\s*(?:and|,|\+)\s*(\d{1,2}))?\s*$/;
const isD20 = (n) => Number.isInteger(n) && n >= 1 && n <= 20;

function numberList(action) {
  const text = String(action || '').trim();
  if (!/^\d{1,2}(?:(?:\s*(?:,|\+|and)\s*|\s+)\d{1,2})*$/i.test(text)) return null;
  return text.match(/\d{1,2}/g).map(Number);
}

/** Is a fight running with the player up? */
async function isPlayersTurn(sessionId) {
  const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
  const { getTurnState } = await import('./combatTurnService.js');
  const { isPlayerEntry } = await import('./combatLoopService.js');
  const seq = await getCurrentEncounterSeq(sessionId);
  if (!seq) return false;
  const st = await getTurnState(sessionId, seq).catch(() => null);
  return !!(st && isPlayerEntry(st.currentTurn));
}

/** Which of the player's d20s the next message answers. */
async function currentD20Ask(sessionId, cfg) {
  if (cfg.pendingRoll) return cfg.pendingRoll.bank === 'perception' ? 'bank' : 'check';
  if (cfg.pendingInitiative) return 'initiative';
  if (cfg.pendingConcentration) return 'concentration';
  if (cfg.pendingDeathSave) return 'death_save';
  const { pendingPlayerRolls } = await import('./combatLoopService.js');
  const waiting = await pendingPlayerRolls(sessionId);
  if (cfg.pendingAttack && !cfg.pendingDamage) return 'attack';
  if (waiting.length) return null;
  if (cfg.pendingColdSaves) return 'cold';
  if (!cfg.pendingHitDice && await isPlayersTurn(sessionId).catch(() => false)) return 'attack';
  return null;
}

/** The d20s in this message for that ask, plus any text to keep. */
function readD20s(ask, cfg, { action, checkRoll, checkRoll2, attackRoll }) {
  if (ask === 'bank' || ask === 'cold') {
    const nums = numberList(action);
    if (!nums || !nums.every(isD20)) return null;
    if (ask === 'bank' && nums.length !== (cfg.pendingRoll.count || 3)) return null;
    return { dice: nums, rest: '' };
  }
  if (ask === 'initiative') {
    const structured = isD20(checkRoll) ? checkRoll : isD20(attackRoll) ? attackRoll : null;
    if (structured != null) return { dice: [structured], rest: '' };
    const m = String(action || '').trim().match(/^(\d{1,2})\b([\s\S]*)$/);
    return m && isD20(Number(m[1])) ? { dice: [Number(m[1])], rest: m[2] } : null;
  }
  const structured = ask === 'check' ? checkRoll : ask === 'attack' ? attackRoll : (isD20(checkRoll) ? checkRoll : attackRoll);
  if (isD20(structured)) {
    return { dice: ask === 'check' && isD20(checkRoll2) ? [structured, checkRoll2] : [structured], rest: '' };
  }
  const m = String(action || '').trim().match(PAIR_RE);
  if (!m) return null;
  const dice = [Number(m[1]), ...(m[2] ? [Number(m[2])] : [])];
  return dice.every(isD20) ? { dice, rest: '' } : null;
}

export function luckPrompt(pending) {
  const n = pending.ones.length;
  return `🎲 Luck: you rolled ${n === 1 ? 'a 1' : `${n} 1s`}. You may reroll ${n === 1 ? 'that d20 and send the new number' : `those ${n} d20s and send the ${n} new numbers`} — the new roll stands — or type keep to keep ${n === 1 ? 'the 1' : 'the 1s'}.`;
}

const KEEP_ANSWER = /^\s*keep(\s+(it|(the\s+)?1s?))?\s*[.!]?\s*$/i;

/**
 * Halfling Luck, ahead of every roll the player reports in a session. A
 * natural 1 is held: the player may reroll it, and the next numbers replace
 * it, or answer "keep" and the 1 stands. Returns:
 *   null                         — nothing to do
 *   { hold: true, prompt }       — ask for the reroll; resolve nothing
 *   { hold: false, line, action, damage } — resolve with these inputs instead
 *                                  (the structured d20 fields are dropped)
 */
export async function gatePlayerLuck(sessionId, characterId, inputs) {
  const actor = await loadSpeciesActor('player', characterId);
  if (!actor || !hasHalflingLuck(actor)) return null;
  const cfg = await readCfg(sessionId);
  const ask = await currentD20Ask(sessionId, cfg);
  if (cfg.pendingLuck && cfg.pendingLuck.ask !== ask) {
    delete cfg.pendingLuck;
    await writeCfg(sessionId, cfg);
  }
  if (!ask) return null;
  const waiting = cfg.pendingLuck;
  if (waiting) {
    const kept = KEEP_ANSWER.test(String(inputs.action || ''));
    const structured = [inputs.checkRoll, inputs.checkRoll2, inputs.attackRoll].filter(isD20);
    const nums = kept ? [] : structured.length ? structured : numberList(inputs.action);
    if (!kept && (!nums || nums.length !== waiting.ones.length || !nums.every(isD20))) {
      return numberList(inputs.action) ? { hold: true, prompt: luckPrompt(waiting) } : null;
    }
    const dice = [...waiting.dice];
    if (!kept) waiting.ones.forEach((at, i) => { dice[at] = nums[i]; });
    delete cfg.pendingLuck;
    if (!kept) cfg.luckRerolls = [...(cfg.luckRerolls || []), { ask, rolled: waiting.dice, used: dice, at: Date.now() }].slice(-20);
    await writeCfg(sessionId, cfg);
    const action = ask === 'bank' || ask === 'cold' ? dice.join(' ')
      : ask === 'initiative' ? `${dice[0]}${waiting.rest || ''}`
        : dice.join(' and ');
    if (!kept) await recordLuck(sessionId, actor, ask, waiting.dice, dice);
    const line = kept
      ? `⚙ Luck: you kept the ${waiting.ones.length === 1 ? '1' : '1s'}.`
      : `⚙ Luck: you rerolled the 1 — ${nums.join(', ')} ${nums.length === 1 ? 'is' : 'are'} used.`;
    return { hold: false, action, damage: waiting.damage ?? null, line };
  }
  const read = readD20s(ask, cfg, inputs);
  if (!read) return null;
  const ones = read.dice.map((d, i) => (d === 1 ? i : -1)).filter((i) => i >= 0);
  if (!ones.length) return null;
  cfg.pendingLuck = { ask, dice: read.dice, ones, rest: read.rest, damage: Number.isInteger(inputs.damage) ? inputs.damage : null, postedAt: Date.now() };
  await writeCfg(sessionId, cfg);
  return { hold: true, prompt: luckPrompt(cfg.pendingLuck) };
}

async function recordLuck(sessionId, actor, ask, rolled, used) {
  try {
    const { logRoll } = await import('./rollRequestService.js');
    await logRoll({
      sessionId, campaignId: actor.campaign_id ?? null, characterId: actor.id,
      actorType: 'pc', actorName: actor.name || 'Player', checkKind: 'luck_reroll', checkName: `Halfling Luck (${ask})`,
      modifier: 0, dice: used, takenDie: null, total: null, outcome: 'rerolled', source: 'reported',
      context: `first roll ${rolled.join(', ')}`,
    });
  } catch (e) { console.error('[speciesTrait] luck record failed:', e.message); }
}

// ---------------------------------------------------------------------------
// The DM prompt
// ---------------------------------------------------------------------------

/** Mixed Ancestry Drow lineage: 120 ft only with the Darkvision power. */
export function mixedDarkvisionFor(row) {
  const mixed = mixedRecord(row);
  if (!mixed) return null;
  const power = mixed.traits.find((t) => lower(t?.trait) === 'darkvision');
  if (!power) return 0;
  const drow = mixed.traits.some((t) => lower(t?.trait) === 'elven lineage') && (parseSpeciesChoices(row?.species_choices_json) || {}).elven_lineage === 'drow';
  if (drow) return 120;
  if (power.form === 'darkvision60') return 60;
  return ['dwarf', 'orc'].includes(lower(power.species)) ? 120 : 60;
}

/** What the DM needs to know and may write, for one party member. */
export function formatSpeciesTraitLine(row, { user = null } = {}) {
  const parts = [];
  const resist = speciesResistancesFor(row);
  if (resist.length) parts.push(`resistance to ${resist.join(', ')} (engine-applied to typed damage)`);
  const names = speciesTraitNames(row);
  const saves = [];
  if (names.has('gnomish cunning')) saves.push('advantage on INT, WIS and CHA saves');
  if (names.has('brave')) saves.push('advantage against Frightened');
  if (names.has('fey ancestry')) saves.push('advantage against Charmed');
  if (names.has('dwarven resilience') || names.has('constructed resilience')) saves.push('advantage against Poisoned');
  if (saves.length) parts.push(`${saves.join(', ')} (engine-applied; add Against="<condition>" to a save ROLL_REQUEST so it can)`);
  if (names.has('luck')) parts.push('Luck: a natural 1 on a d20 may be rerolled (the engine handles it)');
  const darkvision = mixedDarkvisionFor(row);
  if (darkvision != null) parts.push(darkvision ? `Darkvision ${darkvision} ft` : 'no Darkvision');
  const pools = speciesPoolsFor(row).filter((p) => !p.locked);
  const who = user ? ` User="${user}"` : '';
  const how = {
    breath_weapon: () => `[SPECIES_TRAIT: Trait="Breath Weapon"${who} Shape="cone|line" Targets="<creatures in the area>"] (replaces one attack; ${breathDiceCount(row.level)}d10 ${lower(dragonAncestryFor(row)?.damage || '?')}, DEX save DC ${breathSaveDc(row)})`,
    healing_hands: () => `[SPECIES_TRAIT: Trait="Healing Hands"${who} Targets="<who is touched>"] (Magic action, ${proficiencyBonus(row.level)}d4)`,
    celestial_revelation: () => `[SPECIES_TRAIT: Trait="Celestial Revelation"${who} Form="Heavenly Wings|Inner Radiance|Necrotic Shroud"] (Bonus Action)`,
    draconic_flight: () => `[SPECIES_TRAIT: Trait="Draconic Flight"${who}] (Bonus Action; add End="true" to retract)`,
    stonecunning: () => `[SPECIES_TRAIT: Trait="Stonecunning"${who}] (Bonus Action, only while on or touching stone)`,
    forceful_presence: () => `[SPECIES_TRAIT: Trait="Forceful Presence"${who}]`,
  };
  for (const p of pools) {
    if (how[p.key]) parts.push(`${p.trait} ${p.max} per ${p.reset === 'short' ? 'short' : 'long'} rest: ${how[p.key]()}`);
    else parts.push(`${p.trait} (engine-applied)`);
  }
  return parts.length ? `Species traits: ${parts.join('; ')}.` : '';
}

/** Uses left and running states for the whole party, refreshed each turn. */
export async function speciesStatusLines(sessionId, characterId) {
  const cfg = await readCfg(sessionId);
  const party = [await loadSpeciesActor('player', characterId)];
  for (const c of await dbAll(`SELECT id FROM companions WHERE recruited_by_character_id = ? AND status = 'active'`, [characterId])) {
    party.push(await loadSpeciesActor('companion', c.id));
  }
  const out = [];
  for (const actor of party.filter(Boolean)) {
    const bits = speciesPoolsFor(actor).filter((p) => !p.locked).map((p) => `${p.trait} ${p.left}/${p.max}`);
    const key = actorKeyOf(actor);
    const rev = activeState(cfg, key, 'revelation');
    if (rev) bits.push(`ACTIVE ${FORMS.find((f) => f.key === rev.form)?.name} (extra ${rev.damageType} damage once per turn${rev.form === 'wings' ? ', can fly' : ''})`);
    const flight = activeState(cfg, key, 'flight');
    if (flight) bits.push(`ACTIVE spectral wings (Fly Speed ${flight.speed} ft)`);
    if (activeState(cfg, key, 'stonecunning')) bits.push('ACTIVE Tremorsense 60 ft through stone — use it when deciding what they detect');
    if (bits.length) out.push(`${actor.kind === 'player' ? 'Player' : actor.name} species traits: ${bits.join('; ')}.`);
  }
  return out;
}

const DIRECTIVES = [
  { pool: 'breath_weapon', re: /\bbreath(e|es|ing)?\b.*\b(weapon|fire|acid|lightning|frost|cold|poison|on|at)\b|\bbreath weapon\b/i, text: 'The player is using their Breath Weapon. Write [SPECIES_TRAIT: Trait="Breath Weapon" Shape="cone or line" Targets="<creatures caught>"] now; do not roll saves or damage yourself.' },
  { pool: 'healing_hands', re: /\bhealing hands\b/i, text: 'The player is using Healing Hands. Write [SPECIES_TRAIT: Trait="Healing Hands" Targets="<who they touch>"] now; the player rolls the healing.' },
  { pool: 'celestial_revelation', re: /\b(celestial revelation|heavenly wings|inner radiance|necrotic shroud)\b/i, text: 'The player is using Celestial Revelation. Write [SPECIES_TRAIT: Trait="Celestial Revelation" Form="<the form they named>"] now.' },
  { pool: 'draconic_flight', re: /\b(draconic flight|spectral wings|sprout (my )?wings|retract (my )?wings)\b/i, text: 'The player is using Draconic Flight. Write [SPECIES_TRAIT: Trait="Draconic Flight"] now (add End="true" if they are retracting the wings).' },
  { pool: 'stonecunning', re: /\b(stonecunning|tremorsense)\b/i, text: 'The player is using Stonecunning. If they are on or touching stone, write [SPECIES_TRAIT: Trait="Stonecunning"] now.' },
  { pool: 'forceful_presence', re: /\bforceful presence\b/i, text: 'The player is using Forceful Presence. Write [SPECIES_TRAIT: Trait="Forceful Presence"] before the roll.' },
];

/** The directive for species traits the player names in this action. */
export function speciesActionDirective(row, action) {
  const have = new Set(speciesPoolsFor(row).map((p) => p.key));
  const lines = DIRECTIVES.filter((d) => have.has(d.pool) && d.re.test(String(action || ''))).map((d) => d.text);
  return lines.length ? `\n\n[SPECIES TRAIT — system note: ${lines.join(' ')}]` : '';
}
