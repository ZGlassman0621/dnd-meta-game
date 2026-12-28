/**
 * Spell Cast Service (Combat Pipeline #3 + combat-real B4/B5).
 * Server-side spell slot tracking. AI emits SPELL_CAST; server validates
 * and decrements.
 *
 * B4 (v1.0.191): Caster="Lyra" routes the cast through the companion's
 * own slots (companion_spell_slots_used, max from levelProgression —
 * the same math the companion endpoints use) and companion
 * concentration. Class_based companions only.
 *
 * B5: Target="Goblin" on a save-based spell (spellCatalog SPELL_SAVES)
 * rolls the ENEMY's saving throw server-side against the caster's real
 * spell save DC (8 + proficiency + casting modifier, from the sheet).
 * The outcome is stashed with the roll outcomes so the DM narrates it
 * as fact next turn; enemy conditions apply (paralyzed auto-fails a
 * DEX save; restrained rolls it at disadvantage).
 *
 * Mechanics hooks, Family 5 (2026-11-09, STAGED from cached mirror
 * copies — not verified live, not pushed): one post-cast hook in
 * castSpell (PC) and one in castCompanionSpell (companion), after slot
 * spend and cast confirmation. Life healing (Disciple of Life,
 * Blessed Healer, Supreme Healing; Preserve Life pool surfaced for
 * the markers family) and Wild Magic Surge (d20 trigger, d100 table,
 * Tides of Chaos / Controlled Chaos / Tamed Surge) dispatch by
 * feature key via featuresAtLevel. See NOTES.md / HANDOFF.md in the
 * f5 staging folder. The PC rule holds for healing too (D3): a PC's
 * reported total is the player's — Disciple/Supreme arrive as pending
 * instructions, never silently added; Blessed Healer's fixed self-heal
 * is system-applied (it is not a reported total) and stated.
 */
import { playerSlotMax, companionSlotMax } from './spellSlotService.js';
import { isPlayerRef } from '../utils/playerName.js';
import { playerSaid } from '../utils/playerSaid.js';
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll, rollD20 } from '../utils/rng.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { lookupSpell, isConcentrationSpell, spellSaveAbility, spellEffectSpec } from '../data/spellCatalog.js';
import { spellProfileFor } from './combatStatsService.js';
import { castBeyondSlots } from './lifeHouseRules.js';
import { coverBonus } from './battlefieldService.js';
import { findCompanionIdByName, conditionRollEffects, hasIncapacitatingCondition, charmerFor, banePenalty } from './conditionService.js';
import { findActiveEnemy, getCurrentEncounterSeq, applyPartyDamageToEnemy } from './enemyCombatService.js';
import { lookupBestiary } from './bestiaryService.js';
import { damageAdjustmentFor } from './bestiaryLookupService.js';
import { checkSpellMaterial, spendSpellMaterial } from './spellMaterialService.js';
import { checkSpellComponents } from './spellComponentService.js';
import { currentItemCast } from './itemCastContext.js';
import { crScaledModifier } from './rollRequestService.js';
import { isDeadCompanion } from './companionDeathService.js';
// Family 5: Life pure math + Wild Magic trigger/table live in
// subclassService / wildMagicService. NOTE (cached-mirror gap): the
// task names featuresForActor / hasSubclassFeature / featureByKey /
// subclassPoolMaxima from subclassService.js, but NONE of those four
// exists in the cached mirror (see BASELINE-MANIFEST.json) — this
// family dispatches by feature key through featuresAtLevel + the Life
// pure-math helpers, via the locals below. When the pools/saves
// families land those helpers, the coordinator should re-point the
// locals at them; call sites and return shapes stay the same.
import {
  featuresAtLevel,
  lifeDiscipleBonus,
  lifeBlessedHealerBonus,
  lifeHealingDiceMaxed,
  lifePreserveLifePool,
  featuresForActor, hasSubclassFeature, featureByKey } from './subclassService.js';
import { rollWildMagicSurge, applySurgeRow, surgeDice, surgeRowForRange } from './wildMagicService.js';
import { saveMade, damageAfterSave } from './combatHouseRules.js';

const ABILITY_FULL = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

/**
 * The enemy's save modifier. Step 1 (v1.0.194): the COMBAT_START
 * snapshot (combat_enemies.stats_json) carries the full 2024 block —
 * its printed save modifier when the creature has one, else the raw
 * ability modifier from its scores. Only block-less legacy enemies
 * fall back to the old estimate: DEX from the bestiary's dex_mod when
 * known, everything else the creature's challenge proficiency minus
 * 2, floored at 0.
 */
export async function enemySaveModifier(enemy, ability) {
  const snap = safeParse(enemy?.stats_json, null);
  if (snap?.abilities) {
    if (snap.saves && snap.saves[ability] != null) return snap.saves[ability];
    const score = snap.abilities[ability];
    if (score != null) return Math.floor((score - 10) / 2);
  }
  const entry = await lookupBestiary(enemy.name).catch(() => null);
  if (ability === 'dex' && entry?.dex_mod != null) return entry.dex_mod;
  const cr = Number(entry?.challenge_rating) || 1;
  return Math.max(0, crScaledModifier(cr) - 2);
}

/** Roll an active enemy's save against a caster's spell. Returns the
 *  outcome object, or null when the spell has no save / no such enemy. */
/** A spell a feat gave is cast with the ability chosen for it (magicFeatService). */
const featProfile = async (kind, id, spell, base) => (await import('./magicFeatService.js')).featSpellProfile(kind, id, spell, base);
const liftedFor = async (kind, id, spell, level, free) => (await import('./magicFeatService.js')).castExemption(kind, id, spell, level, { free });

export async function resolveSpellSave({ sessionId, casterCharacterId, casterKind, casterRow, spellName, targetName }) {
  const saveAbility = spellSaveAbility(spellName);
  if (!saveAbility || !sessionId || !targetName || !casterRow) return null;
  const seq = await getCurrentEncounterSeq(sessionId);
  if (!seq) return null;
  const enemy = await findActiveEnemy(sessionId, seq, targetName);
  if (!enemy) return null;
  const className = casterKind === 'player' ? casterRow.class : casterRow.companion_class;
  const actorShape = casterKind === 'player'
    ? { ability_scores: casterRow.ability_scores, level: casterRow.level }
    : { ability_scores: casterRow.companion_ability_scores, level: casterRow.companion_level };
  // class-audit gap 1: pass the subclass so a magus / warden / scholar
  // casting subclass resolves its ability (DC and attack bonus).
  const subclassName = casterKind === 'player' ? casterRow.subclass : casterRow.companion_subclass;
  const profile = await featProfile(casterKind, casterRow.id, spellName, spellProfileFor(actorShape, className, subclassName));
  if (!profile) return null;
  const dc = profile.saveDc;
  const item = currentItemCast();
  const itemEdge = !!(item?.disadvantage && await item.disadvantage(enemy.name));
  // Cover adds to a Dexterity save; Sacred Flame ignores it.
  const behind = saveAbility === 'dex' && !/sacred flame/i.test(spellName) ? coverBonus(enemy.cover) : 0;
  const modifier = await enemySaveModifier(enemy, saveAbility) + behind;
  const conds = safeParse(enemy.active_conditions, []);
  const fx = conditionRollEffects(Array.isArray(conds) ? conds : [], 'save', ABILITY_FULL[saveAbility]);

    // Family 6 (D9 / save marks): caster-imposed save disadvantage
    // (Eldritch Strike, Magical Ambush, Corona of Light, Diminish
    // Defiance, Enfeeble the Unholy, Brand of the Sapping Scar). Only
    // when the caster is the party — all six marks are "against a spell
    // YOU cast". Marks never break a save (best-effort try/catch).
    let subclassDisadvantage = itemEdge;
    let subclassMarks = itemEdge ? [item.item] : [];
    try {
      const { targetSaveMarksActive, saveDisadvantageFromMarks } = await import('./conditionService.js');
      const marks = await targetSaveMarksActive({ kind: 'enemy', id: enemy.id, sessionId, encounterSeq: seq });
      const spec = spellEffectSpec(spellName, { slotLevel: 0, casterLevel: 1 });
      const res = saveDisadvantageFromMarks(marks, {
        isSpellSave: true,
        spellDamageType: spec?.damageType || null,
        casterClass: className,
      });
      subclassDisadvantage = itemEdge || res.disadvantage;
      subclassMarks = [...subclassMarks, ...(res.sources || [])];
    } catch { /* marks never break a save */ }
    // class-audit gap 8: Hound of Ill Omen — the creature the caster's
    // hound hunts saves with disadvantage against the caster's spells
    // while the hound is within 5 ft of it.
    try {
      const { houndSaveDisadvantage } = await import('./allyCombatService.js');
      const casterId = casterRow?.id;
      if (casterId && await houndSaveDisadvantage(sessionId, seq, casterKind, casterId, enemy.name)) {
        subclassDisadvantage = true;
        subclassMarks = [...subclassMarks, 'Hound of Ill Omen'];
      }
    } catch { /* the hound never breaks a save */ }
    // Focused Strike: open to this caster's magic until their next turn.
    if (casterRow?.id && await (await import('./arcanaSubclassService.js')).focusedStrikeOn(sessionId, enemy.id, casterKind, casterRow.id)) subclassDisadvantage = true;

  // Combat item 3, Tier 3: a dodging enemy rolls DEX saves with
  // advantage (advantage + disadvantage cancel to a straight roll,
  // like every other source in the algebra).
  let saveAdvantage = false;
  if (saveAbility === 'dex') {
    try {
      const { getEntry } = await import('./actionStateService.js');
      const { combatFallbackId } = await import('./worldIdService.js');
      const saveEntry = await getEntry(sessionId, seq, combatFallbackId(sessionId, seq, enemy.id));
      saveAdvantage = !!saveEntry.dodge;
    } catch { /* best-effort */ }
  }
  // Its own traits: Magic Resistance, Marshal Undead.
  const traits = await import('./creatureTraitService.js');
  if (await traits.saveEdge(sessionId, seq, enemy, { magical: true })) saveAdvantage = true;
  let dice = [];
  let takenDie = null;
  let autoFail = false;
  if (fx.autoFail) {
    autoFail = true;
  } else if ((fx.disadvantage || subclassDisadvantage) && !saveAdvantage) {
    dice = [rollD20(`spell save: ${enemy.name}`), rollD20(`spell save: ${enemy.name}`)];
    takenDie = Math.min(...dice);
  } else if (saveAdvantage && !(fx.disadvantage || subclassDisadvantage)) {
    dice = [rollD20(`spell save: ${enemy.name}`), rollD20(`spell save: ${enemy.name}`)];
    takenDie = Math.max(...dice);
  } else {
    dice = [rollD20(`spell save: ${enemy.name}`)];
    takenDie = dice[0];
  }
  // 2024 exhaustion: the target's penalty folds into the save total.
  const penalty = (fx.penalty || 0) + banePenalty(Array.isArray(conds) ? conds : []);
  let total = autoFail ? null : takenDie + modifier + penalty;
  let success = !autoFail && saveMade(takenDie, total, dc);
  const guard = !success && !autoFail ? await traits.defensiveDivination(sessionId, seq, enemy) : null;
  if (guard && saveMade(guard.die, guard.die + modifier + penalty, dc)) {
    takenDie = guard.die; total = guard.die + modifier + penalty; success = true;
    await (await import('./enemySpellService.js')).pushDmNotice(sessionId, `${guard.by} used its Reaction to turn ${spellName} aside from ${enemy.name}, who saved after all.`);
  }
  const { shrugsOff } = await import('./legendaryResistanceService.js');
  const legendary = !success && await shrugsOff(sessionId, seq, enemy, { spell: spellName, condition: lookupSpell(spellName)?.appliesCondition || null });
  if (legendary) success = true;

  const outcome = {
    actorKind: 'enemy', actor: enemy.name, kind: 'save',
    label: `${spellName} save`, check: `${spellName} save`, name: ABILITY_FULL[saveAbility],
    dc, dice, takenDie, modifier, penalty, total,
    outcome: success ? 'success' : 'failure', autoFail, spellSave: true, source: 'system'
  };
  // Stash with the roll outcomes (same session_config channel the
  // resolver uses) so the DM gets it as a fact at the next turn.
  try {
    const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
    const cfg = safeParse(s?.session_config, {}) || {};
    const prior = Array.isArray(cfg.recentRolls) ? cfg.recentRolls : [];
    cfg.recentRolls = [...prior, outcome].slice(-5);
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  } catch { /* best-effort */ }
  try {
    await dbRun(
      `INSERT INTO roll_log (character_id, session_id, actor_kind, actor_name, kind, label, dc,
                             dice, taken_die, modifier, total, outcome, source)
       VALUES (?, ?, 'enemy', ?, 'save', ?, ?, ?, ?, ?, ?, ?, 'system')`,
      [casterCharacterId ?? null, sessionId, enemy.name, `${spellName} save`, dc,
       JSON.stringify(dice), takenDie, modifier + penalty, total, success ? 'success' : 'failure']
    );
  } catch { /* audit trail only */ }
  return { enemy: enemy.name, ability: saveAbility, dc, dice, takenDie, modifier, penalty, total, success, autoFail, ...(legendary ? { legendary } : {}) };
}

async function maybeSpellSave(opts, casterKind, casterRow, spellName) {
  if (!opts.target) return null;
  return await resolveSpellSave({
    sessionId: opts.sessionId, casterCharacterId: opts.characterId,
    casterKind, casterRow, spellName, targetName: opts.target
  }).catch(() => null);
}

/** ------------------------------------------------------------------
 *  Spell damage & healing (spell-damage build, 2026-10-21).
 *  The catalog now owns each spell's dice (spellEffectSpec). The PC's
 *  damage/healing waits as a PENDING effect — Zach's rule: the DM
 *  states what to roll, the player rolls real dice and reports one
 *  final total, the system applies it (full / half / none per the
 *  saves it already rolled). Companions resolve immediately with
 *  system-rolled dice, like every other companion roll.
 *  ------------------------------------------------------------------ */

async function readSessionCfg(sessionId) {
  const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return { row: s, cfg: safeParse(s?.session_config, {}) || {} };
}
async function writeSessionCfg(sessionId, cfg) {
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

/**
 * F5 surfacing — the Wild Magic offer record. A PC offer is a question
 * the DM must ask and the player must answer on a LATER turn, so the
 * offer has to outlive the cast: { casterKind, casterId, casterName,
 * spellName, slotLevel, forced, postedAt }. The WILD_MAGIC_REPORT
 * handler reads it (and only it — no offer, no report accepted) and
 * clears it when the player reports. Best-effort: a lost offer can be
 * re-offered by the next slotted cast.
 */
async function recordWildMagicOffer(sessionId, offer) {
  if (!sessionId || !offer) return;
  try {
    const { cfg } = await readSessionCfg(sessionId);
    cfg.pendingWildMagicOffer = offer;
    await writeSessionCfg(sessionId, cfg);
  } catch { /* best-effort */ }
}

export async function getPendingSpellEffect(sessionId) {
  if (!sessionId) return null;
  try {
    const { cfg } = await readSessionCfg(sessionId);
    return cfg.pendingSpellEffect || null;
  } catch { return null; }
}

export async function stashSpellEffectOutcome(sessionId, outcome) {
  if (!sessionId || !outcome) return;
  try {
    const { cfg } = await readSessionCfg(sessionId);
    const prior = Array.isArray(cfg.recentSpellEffects) ? cfg.recentSpellEffects : [];
    cfg.recentSpellEffects = [...prior, outcome].slice(-5);
    await writeSessionCfg(sessionId, cfg);
  } catch { /* best-effort */ }
}

export function formatSpellEffectBlock(outcomes) {
  if (!Array.isArray(outcomes) || outcomes.length === 0) return '';
  const lines = outcomes.map(o => {
    if (o.pending) {
      return `${o.spell} — ${o.kind} PENDING: the player rolls ${o.spec}${o.damageType ? ` (${o.damageType})` : ''} and reports one total. The system applies it — do not invent or apply the number yourself.${o.life?.instruction ? ` ${o.life.instruction}` : ''}`;
    }
    // F5 surfacing: a Wild Magic offer or triggered row, stashed by
    // stashPostCastHookOutcomes. The offer instruction is verbatim
    // from the hook — it names the WILD_MAGIC_REPORT marker the DM
    // emits when the player reports the roll.
    if (o.kind === 'wild_magic') {
      if (o.offered) return `${o.spell} — ${o.instruction || 'Wild Magic Surge: you can roll a d20 — on a 20, roll on the Wild Magic Surge table.'}`;
      if (o.row) {
        const detail = (o.applied || []).join('; ') || o.row.effect || '';
        const pending = (o.pendingSteps || []).length ? ` Pending: ${(o.pendingSteps || []).join('; ')}.` : '';
        const random = o.randomSpell ? ` Random Spell cast: ${o.randomSpell}.` : '';
        const notes = (o.notes || []).length ? ` ${(o.notes || []).join(' ')}` : '';
        return `${o.spell} — Wild Magic Surge TRIGGERED (d20 ${o.d20}, d100 ${o.d100}): ${o.row.name} (${o.row.range})${detail ? ` — ${detail}` : ''}.${pending}${random}${notes}`;
      }
      return `${o.spell} — Wild Magic Surge: no surge.`;
    }
    // F5 surfacing: the Preserve Life pool — the one Life fact no
    // pending/effect line states (Disciple / Blessed Healer /
    // Supreme Healing ride those lines already).
    if (o.kind === 'life') {
      return `${o.spell} — Life Domain: Preserve Life pool ${o.preserveLifePool} HP (5 × cleric level; spent by the Preserve Life marker, one Channel Divinity use).`;
    }
    if (o.kind === 'healing') {
      const lifeNote = o.life?.discipleBonus
        ? ` (includes Disciple of Life +${o.life.discipleBonus}${o.life.diceMaxed ? '; Supreme Healing: dice maxed' : ''})`
        : (o.life?.diceMaxed ? ' (Supreme Healing: dice maxed)' : '');
      const blessedNote = o.blessedHealer ? ' (Blessed Healer self-heal)' : '';
      return `${o.spell} — ${o.target} healed ${o.applied} HP${o.total !== o.applied ? ` (rolled ${o.total}; capped at max)` : ''}.${lifeNote}${blessedNote}`;
    }
    if (o.kind === 'condition') {
      if (o.cleared) return `${o.spell} — ${o.target} is no longer ${o.condition} (save made).`;
      return `${o.spell} — ${o.target} is ${o.condition}${o.saveSuccess === false ? ' (save failed)' : ''}${o.repeatSave ? ' — repeats the save at end of turn' : ''}.`;
    }
    const saveNote = o.saveSuccess === true ? ' (save made)' : o.saveSuccess === false ? ' (save failed)' : '';
    const radiant = o.revelation ? ` Celestial Revelation adds ${o.revelation.dealt} ${o.revelation.damageType} damage.` : '';
    return `${o.spell} — ${o.target} takes ${o.applied} damage${saveNote}${o.killed ? ` — ${o.target} is DEAD` : ''}.${!o.killed && o.wound ? ` ${o.target} is still up, and looks ${o.wound}.` : ''}${radiant} (Reported roll: ${o.total}.)`;
  });
  return `\n\n[SPELL EFFECT — system facts from the spell engine. Narrate exactly these outcomes; do not re-judge saves, damage, or healing.]\n${lines.join('\n')}`;
}

/** Who a healing spell lands on: nobody named = the caster themself. */
async function resolveHealTarget(characterId, targetName, selfTarget) {
  if (!targetName) return selfTarget;
  const wanted = String(targetName).trim().toLowerCase();
  if (wanted === 'player' || wanted === 'pc' || wanted === 'self') {
    const c = await dbGet('SELECT name FROM characters WHERE id = ?', [characterId]);
    return { kind: 'player', id: characterId, name: c?.name || 'Player' };
  }
  const c = await dbGet('SELECT name FROM characters WHERE id = ?', [characterId]);
  if (c && wanted === String(c.name).toLowerCase()) return { kind: 'player', id: characterId, name: c.name };
  const compId = await findCompanionIdByName(characterId, targetName);
  if (compId) return { kind: 'companion', id: compId, name: targetName };
  // MERGE FIX (2026-11-09): a named ally stored as a characters row
  // (another PC's row, an NPC ally) is a valid heal target too. The
  // pre-existing resolver only matched the caster and the caster's
  // companions, so a Life cleric healing a named ally by name got no
  // pending effect at all (spellcast group 2 exposed it). Precedence
  // is unchanged — caster first, then companions, then any characters
  // row by exact (case-insensitive) name.
  const other = await dbGet('SELECT id, name FROM characters WHERE LOWER(name) = LOWER(?)', [targetName]);
  if (other) return { kind: 'player', id: other.id, name: other.name };
  return null;
}

export async function applyHealing(target, amount, spellName, { by = null, over = true } = {}) {
  if (!target || amount <= 0) return 0;
  // "All your hit points back" fills the wound and spills nothing over (HB-OVERHEAL).
  const spills = over && amount < 9999;
  if (target.kind === 'player') {
    const { applyHpChange } = await import('./characterHpService.js');
    const res = await applyHpChange(target.id, amount, `healing: ${spellName}`, { over: spills });
    if (res?.roseAboveZero) await noteHealer(target, by);
    if (res && typeof res.currentHp === 'number' && typeof res.previousHp === 'number') {
      return Math.max(0, res.currentHp - res.previousHp);
    }
    return amount;
  }
  // Healing does nothing for the dead, as with the player character (applyHpChange).
  const row = await dbGet('SELECT status, death_save_failures FROM companions WHERE id = ?', [target.id]);
  if (!row || isDeadCompanion(row)) return 0;
  const { healCompanion } = await import('./lifeHouseRules.js');
  const got = await healCompanion(target.id, amount);
  if (got.rose) await noteHealer(target, by);
  return got.applied;
}

/** Somebody fallen is back on their feet: an enemy with wits remembers who did it (Q9). */
async function noteHealer(target, by) {
  if (!by) return;
  try {
    const pcId = target.kind === 'player' ? target.id : (await dbGet('SELECT recruited_by_character_id AS pc FROM companions WHERE id = ?', [target.id]))?.pc;
    const t = await dbGet("SELECT t.session_id AS sid, t.encounter_seq AS seq FROM combat_turn_state t JOIN dm_sessions s ON s.id = t.session_id WHERE s.character_id = ? AND s.status = 'active' ORDER BY t.encounter_seq DESC LIMIT 1", [pcId]);
    if (t) await (await import('./combatFactsService.js')).noteRevival(t.sid, t.seq, by);
  } catch (e) { console.error('[spells] the healer was not noted (non-fatal):', e.message); }
}

// ---------------------------------------------------------------------------
// Mechanics hooks, Family 5 — Life healing + Wild Magic.
// ---------------------------------------------------------------------------

/** { className, subclassName, level } for a PC row or a companion row. */
function actorSubclass(row, isCompanion) {
  if (!row) return { className: '', subclassName: '', level: 0 };
  if (isCompanion) {
    return {
      className: row.companion_class || '',
      subclassName: row.companion_subclass || '',
      level: Number(row.companion_level) || 0,
    };
  }
  return {
    className: row.class || '',
    subclassName: row.subclass || '',
    level: Number(row.level) || 0,
  };
}

/** Feature-key check via the subclassService contract (D6). */
function hasSubclassFeatureKey(actor, key) {
  // MERGE (2026-11-09): delegates to the subclassService contract, which
  // reads class_levels (D6) — the staged local checked the primary class
  // only. Call sites pass { className, subclassName, level } and gain
  // multiclass reads for free.
  return hasSubclassFeature(actor, key);
}

function isOtherTarget(targetName, casterName) {
  if (!targetName) return false; // no target named = the caster themself
  const t = String(targetName).trim().toLowerCase();
  if (t === 'player' || t === 'pc' || t === 'self') return false;
  if (casterName && t === String(casterName).trim().toLowerCase()) return false;
  return true;
}

/**
 * Pure Life Domain healing adjustments for one slotted healing cast.
 * `targetName` (single) or `targetNames` (array) names the heal target(s);
 * Blessed Healer fires only when at least one target is someone other
 * than the caster. Returns { isLife, discipleBonus, blessedHealerBonus,
 * diceMaxed, instruction } — `instruction` is the pending-block text
 * for a PC (D3: the rule holds for healing too).
 */
export function lifeHealingForCast({ className, subclassName, level, slotLevel, targetName, targetNames, casterName } = {}) {
  const slot = Math.trunc(Number(slotLevel) || 0);
  const feats = featuresAtLevel(className, subclassName, level);
  const keys = new Set((feats || []).map((f) => f.key));
  const isLife = String(className || '').toLowerCase() === 'cleric' && keys.has('disciple_of_life');
  if (!isLife || slot < 1) {
    return { isLife: false, discipleBonus: 0, blessedHealerBonus: 0, diceMaxed: false, instruction: null };
  }
  const discipleBonus = lifeDiscipleBonus(slot);
  const diceMaxed = lifeHealingDiceMaxed({ className, subclassName, level });
  const names = Array.isArray(targetNames) && targetNames.length ? targetNames : (targetName ? [targetName] : []);
  const healsOther = names.some((t) => isOtherTarget(t, casterName));
  const blessedHealerBonus = keys.has('blessed_healer') && healsOther ? lifeBlessedHealerBonus(slot) : 0;
  const parts = [`Disciple of Life: add ${discipleBonus} to the healing total (2 + slot level ${slot}).`];
  if (diceMaxed) parts.push('Supreme Healing: the healing dice are maxed — report the maxed total, do not roll.');
  if (blessedHealerBonus > 0) parts.push(`Blessed Healer: you regain ${blessedHealerBonus} HP yourself (applied by the system).`);
  return { isLife, discipleBonus, blessedHealerBonus, diceMaxed, instruction: parts.join(' ') };
}

/** Preserve Life pool maximum (5 × cleric level), or 0 when the
 *  feature is absent. The pool is SPENT by a C marker (markers
 *  family — see HANDOFF.md); this family only surfaces the maximum. */
export function preserveLifePoolFor({ className, subclassName, level } = {}) {
  if (!hasSubclassFeatureKey({ className, subclassName, level }, 'preserve_life')) return 0;
  return lifePreserveLifePool(level);
}

/** Maxed-dice total for a healing spec (Supreme Healing): every die
 *  at its highest face, plus the flat modifier. */
export function maxedHealingTotal(spec, flat) {
  let diceMax = 0;
  if (Array.isArray(spec?.terms)) {
    for (const t of spec.terms) diceMax += (Number(t.sides) || 0) * (Number(t.count) || 0);
  } else {
    diceMax = (Number(spec?.sides) || 0) * (Number(spec?.count) || 0);
  }
  return Math.max(0, diceMax + (Number(flat) || 0));
}

/**
 * Blessed Healer self-heal + Preserve Life pool surfacing, once per
 * cast (not per target). Runs inside runPostCastHooks, after the
 * spell's own effects. The self-heal is a fixed amount, not a
 * reported total, so the system applies it and states it.
 */
async function runLifeHook({ sessionId, characterId, casterKind, casterRow, casterName, spellName, slotLevel, isPc, opts }) {
  const actor = actorSubclass(casterRow, !isPc);
  const names = opts.targets?.length ? opts.targets : (opts.target ? [opts.target] : []);
  const spec = spellEffectSpec(spellName, { slotLevel });
  if (!spec || spec.kind !== 'healing') {
    // Preserve Life pool is still surfaced for Life clerics even on a
    // non-healing cast — the marker reads it, the cast does not spend it.
    const pool = preserveLifePoolFor(actor);
    return pool > 0 ? { isLife: true, discipleBonus: 0, blessedHealerBonus: 0, blessedHealerApplied: 0, preserveLifePool: pool, diceMaxed: false } : null;
  }
  const life = lifeHealingForCast({ ...actor, slotLevel, targetNames: names, casterName: casterName || casterRow?.name });
  const pool = preserveLifePoolFor(actor);
  if (!life.isLife && pool <= 0) return null;
  const out = {
    isLife: life.isLife,
    discipleBonus: life.discipleBonus,
    blessedHealerBonus: life.blessedHealerBonus,
    blessedHealerApplied: 0,
    preserveLifePool: pool,
    diceMaxed: life.diceMaxed,
  };
  if (life.isLife && life.blessedHealerBonus > 0) {
    const self = isPc
      ? { kind: 'player', id: characterId, name: casterRow?.name || 'Player' }
      : { kind: 'companion', id: casterRow?.id, name: casterName };
    try {
      const applied = await applyHealing(self, life.blessedHealerBonus, `${spellName} (Blessed Healer)`);
      out.blessedHealerApplied = applied;
      if (sessionId) {
        await stashSpellEffectOutcome(sessionId, {
          spell: spellName, kind: 'healing', caster: casterName || casterRow?.name || 'Player',
          target: self.name, total: life.blessedHealerBonus, applied, blessedHealer: true,
        });
      }
    } catch { /* self-heal is best-effort; the cast already succeeded */ }
  }
  return out;
}

/** Once-per-turn Wild Magic gate: a turn-ledger budget entry
 *  (`wildMagicRolled`) on the current slot. No turn order = no slot =
 *  no gate (documented best-effort, not a silent refusal). Marks the
 *  gate when the hook fires — the offer itself is the once-per-turn
 *  opportunity, so a second slotted cast on the same turn does not
 *  re-offer. Returns { gated, alreadyUsed }. */
async function wildMagicGate(sessionId, encounterSeq, actorKey) {
  try {
    const tl = await import('./turnLedgerService.js');
    const slot = await tl.currentSlotKey(sessionId, encounterSeq);
    if (!slot) return { gated: false, alreadyUsed: false };
    const ledger = await tl.readLedger(sessionId, encounterSeq);
    const budget = tl.budgetIn(ledger, slot, actorKey);
    if (budget.wildMagicRolled) return { gated: true, alreadyUsed: true };
    await tl.updateBudgetForSlot(sessionId, encounterSeq, slot, actorKey, { wildMagicRolled: true });
    return { gated: true, alreadyUsed: false };
  } catch {
    return { gated: false, alreadyUsed: false };
  }
}

/**
 * Wild Magic post-cast trigger. `opts` may carry:
 * - d20Roll (PC-reported d20; unset for a PC = OFFER, nothing rolls),
 * - d100Roll / tableChoiceIndex / tamedSurgeRow (table-roll options),
 * - tidesOfChaos: true (forced table roll — the Tides contrast case),
 * - skipWildMagic: true (Random Spell inner cast — never re-triggers),
 * - targetZone / canSee / position / returnPosition (row inputs).
 * Returns null when the caster is not a Wild Magic sorcerer, the
 * spell used no slot, or the hook is skipped; otherwise the
 * rollWildMagicSurge result plus `surge` (the applied row) and
 * `castResult` (Random Spell inner cast, if any). Never throws.
 */
export async function runWildMagicHook({ sessionId, characterId, casterKind, casterRow, casterName, spellName, slotLevel, isPc, opts = {} }) {
  try {
    if (opts.skipWildMagic) return null;
    const lvl = Math.trunc(Number(slotLevel) || 0);
    if (lvl < 1) return null; // trigger needs a Sorcerer spell cast WITH a slot
    const actor = {
      ...actorSubclass(casterRow, !isPc),
      kind: casterKind || (isPc ? 'player' : 'companion'),
      id: isPc ? characterId : casterRow?.id,
      name: casterName || casterRow?.name,
      isPc: !!isPc,
    };
    if (String(actor.className || '').toLowerCase() !== 'sorcerer') return null;
    if (!hasSubclassFeatureKey(actor, 'wild_magic_surge')) return null;
    const encounterSeq = opts.encounterSeq ?? (sessionId ? await getCurrentEncounterSeq(sessionId).catch(() => null) : null);
    // Actor key for the ledger gate: world id when available, else the
    // player:/companion: fallback (same keys movement positions use).
    let actorKey = null;
    try {
      const tl = await import('./turnLedgerService.js');
      actorKey = isPc
        ? await tl.ledgerKeyForPlayer(characterId)
        : await tl.ledgerKeyForCompanion(casterRow);
    } catch { actorKey = actor.kind === 'companion' ? `companion:${casterRow?.id}` : `player:${characterId}`; }
    // A reported roll answers an offer already made: the offer itself
    // marked the once-per-turn gate, so the report must not re-hit it
    // (it would read alreadyUsed and refuse its own answer).
    const gate = opts.reportingOffer
      ? { gated: true, alreadyUsed: false }
      : (encounterSeq && sessionId ? await wildMagicGate(sessionId, encounterSeq, actorKey) : { gated: false, alreadyUsed: false });
    if (gate.alreadyUsed) return { triggered: false, offered: false, forced: false, d20: null, d100: null, row: null, reason: 'once_per_turn' };

    // class-audit gap 8 (Tamed Surge, Wild Magic 18): a row the sorcerer
    // chose replaces the roll — the surge happens with that effect.
    let tamedForced = false;
    if (!opts.tamedSurgeRow && !opts.reportingOffer) {
      try {
        const { consumePendingTamedSurge } = await import('./subclassMarkerService.js');
        const chosen = await consumePendingTamedSurge(actor.kind, actor.id);
        if (chosen?.range) { opts = { ...opts, tamedSurgeRow: chosen.range }; tamedForced = true; }
      } catch { /* no choice — the normal surge path */ }
    }

    // Tides of Chaos: forced. The spent flag may come from opts or
    // from session_config (set by the markers family when Tides is
    // spent); a forced roll restores Tides, so the flag clears.
    let cfg = null;
    let tidesSpent = !!opts.tidesOfChaos;
    if (sessionId && !tidesSpent) {
      try {
        ({ cfg } = await readSessionCfg(sessionId));
        tidesSpent = !!cfg.tidesOfChaosSpent;
      } catch { /* no session config — not forced */ }
    }
    // class-audit gap 8: the TIDES_OF_CHAOS marker records the spend in
    // class resources (tidesOfChaos.used), not session_config — read both.
    if (!tidesSpent) {
      try {
        const { isTidesOfChaosSpent } = await import('./subclassMarkerService.js');
        tidesSpent = await isTidesOfChaosSpent(actor.kind, actor.id);
      } catch { /* not spent */ }
    }
    if (tidesSpent && isPc && opts.d100Roll == null && opts.d100Rolls == null && !opts.tamedSurgeRow && !opts.settledRow) {
      const chaosNote = hasSubclassFeatureKey(actor, 'controlled_chaos')
        ? ' (Controlled Chaos: roll two d100s and choose either).'
        : '';
      const instruction = hasSubclassFeatureKey(actor, 'controlled_chaos')
        ? `Tides of Chaos: you automatically roll on the Wild Magic Surge table — ask the player to roll two d100s and report both, then emit [WILD_MAGIC_REPORT: D100=<first> D100Second=<second> Choice=<1 or 2>]${chaosNote}`
        : `Tides of Chaos: you automatically roll on the Wild Magic Surge table — ask the player to roll a d100 and report it, then emit [WILD_MAGIC_REPORT: D100=<roll>]${chaosNote}`;
      await recordWildMagicOffer(sessionId, {
        casterKind, casterId: characterId, casterName: casterName || casterRow?.name,
        spellName, slotLevel: lvl, forced: true, postedAt: Date.now(),
      });
      return {
        triggered: false, offered: true, forced: true, d20: null, d100: null, row: null,
        instruction,
      };
    }
    /** Every die of the player's is asked for (GQ11, Zach 2026-12-26): the offer waits, and nothing is rolled for them. */
    const ask = async (offer, instruction) => {
      await recordWildMagicOffer(sessionId, {
        casterKind, casterId: characterId, casterName: casterName || casterRow?.name,
        spellName, slotLevel: lvl, forced: tidesSpent, again: !!opts.rollAgain, postedAt: Date.now(), ...offer,
      });
      return { triggered: false, offered: true, forced: tidesSpent, d20: offer.d20 ?? null, d100: offer.d100 ?? null, row: null, instruction };
    };
    if (isPc && (Number(opts.d20Roll) === 20 || opts.rollAgain) && opts.d100Roll == null && opts.d100Rolls == null && !opts.tamedSurgeRow && !opts.settledRow) {
      return await ask({ d20: opts.rollAgain ? null : 20 }, `Wild Magic Surge: ${opts.rollAgain ? 'the table is rolled again' : 'the d20 came up 20'}. Ask the player to roll a d100, then emit [WILD_MAGIC_REPORT: D100=<roll>].`);
    }
    const roll = opts.settledRow ? { triggered: true, offered: false, forced: tidesSpent, d20: opts.d20Roll ?? null, d100: opts.settledD100 ?? null, row: opts.settledRow } : rollWildMagicSurge(actor, {
      d20Roll: opts.d20Roll ?? null,
      d100Roll: opts.d100Roll ?? null,
      d100Rolls: opts.d100Rolls ?? null,
      tableChoiceIndex: opts.tableChoiceIndex,
      tamedSurgeRow: opts.tamedSurgeRow,
      forced: tidesSpent || tamedForced || !!opts.rollAgain,
      alreadyRolledThisTurn: false,
    });
    if (roll.offered) {
      await recordWildMagicOffer(sessionId, {
        casterKind, casterId: characterId, casterName: casterName || casterRow?.name,
        spellName, slotLevel: lvl, forced: false, postedAt: Date.now(),
      });
      return {
        ...roll,
        instruction: 'Wild Magic Surge: you can roll a d20 — on a 20, roll on the Wild Magic Surge table. Ask the player to roll a d20 and report it, then emit [WILD_MAGIC_REPORT: D20=<roll>] (once per turn). If it is a 20, ask for a d100 as well and emit [WILD_MAGIC_REPORT: D20=20 D100=<roll>].',
      };
    }
    if (!roll.triggered || !roll.row) return roll;
    const targets = opts.targets?.length ? opts.targets : (opts.target ? [opts.target] : []);
    const dice = opts.surgeDice || [];
    if (isPc) {
      const wants = surgeDice(roll.row, { creatures: targets.length, dice });
      if (dice.length < wants.length) {
        const left = wants.slice(dice.length);
        const spec = [...new Set(left)].map((sides) => `${left.filter((d) => d === sides).length}d${sides}`).join(' and ');
        return await ask({ d20: roll.d20, d100: roll.d100, row: roll.row.range, dice, targets },
          `Wild Magic Surge, ${roll.row.name}: ${roll.row.effect} Ask the player to roll ${spec} for it, then emit [WILD_MAGIC_REPORT: Dice="<every die on its own, with commas>"]. Say no result before they have rolled.`);
      }
    }
    if (!cfg && sessionId) {
      try { ({ cfg } = await readSessionCfg(sessionId)); } catch { cfg = {}; }
    }
    if (tidesSpent && cfg) cfg.tidesOfChaosSpent = false; // the auto-roll restores Tides of Chaos
    if (tidesSpent) {
      try {
        const { restoreTidesOfChaos } = await import('./subclassMarkerService.js');
        await restoreTidesOfChaos(actor.kind, actor.id, 'wild magic surge'); // class-audit gap 8: one state
      } catch { /* best-effort */ }
    }
    const surge = await applySurgeRow(actor, roll.row, {
      sessionConfig: cfg || {},
      sessionId: sessionId || null,
      encounterSeq,
      characterId,
      targets,
      dice,
      targetZone: opts.targetZone || null,
      canSee: opts.canSee,
      position: opts.position || null,
      returnPosition: opts.returnPosition || null,
      rng: opts.rng,
    });
    if (cfg && sessionId) {
      try { await writeSessionCfg(sessionId, cfg); } catch { /* surge state write is best-effort */ }
    }
    const out = { ...roll, surge };
    // Random Spell (57–60): the surge spell is cast by the system
    // through this same cast path — no slot spent (skipSlotSpend),
    // no concentration if normally required, and never re-triggering.
    if (surge.cast && !opts.skipWildMagic) {
      const innerOpts = {
        ...opts,
        sessionId: sessionId || null,
        target: surge.cast.target || undefined,
        targets: undefined,
        skipWildMagic: true,
        skipSlotSpend: true,
        skipMaterials: true,
        concentrationBypass: true,
      };
      try {
        out.castResult = isPc
          ? await castSpell(characterId, surge.cast.spell, surge.cast.level, innerOpts)
          : await castCompanionSpell(characterId, casterName, surge.cast.spell, surge.cast.level, innerOpts);
      } catch (e) {
        out.castResult = { success: false, reason: `random_spell_cast_failed: ${e.message}` };
      }
    }
    return out;
  } catch (e) {
    return { triggered: false, offered: false, forced: false, d20: null, d100: null, row: null, reason: `wild_magic_hook_failed: ${e.message}` };
  }
}

/**
 * The Family 5 post-cast hook (one call site per cast path).
 * Runs the Life hook (Blessed Healer self-heal + Preserve Life pool)
 * and the Wild Magic hook. Returns { life, wildMagic } (each null
 * when it does not apply). Never throws.
 */
export async function runPostCastHooks(args) {
  if (currentItemCast()) return { life: null, wildMagic: null }; // an item's cast used no slot of theirs
  const out = { life: null, wildMagic: null };
  try { out.life = await runLifeHook(args); } catch { /* best-effort */ }
  try { out.wildMagic = await runWildMagicHook(args); } catch { /* best-effort */ }
  return out;
}

/**
 * F5 surfacing — stash the post-cast hook results where the DM's next
 * turn reads them: session_config.recentSpellEffects, rendered once by
 * the SPELL EFFECT injection (dmSession) through formatSpellEffectBlock.
 * Only facts nothing else states are stashed here: the Wild Magic
 * offer / triggered row (no other line renders them) and the Preserve
 * Life pool (the cast return's life is otherwise unread). Disciple of
 * Life, Blessed Healer, and Supreme Healing already ride the pending /
 * effect outcome lines — they are NOT repeated here. Never throws;
 * surfacing never breaks a cast.
 */
async function stashPostCastHookOutcomes(sessionId, spellName, casterName, postCast) {
  if (!sessionId || !postCast) return;
  try {
    const wm = postCast.wildMagic;
    if (wm && (wm.offered || wm.triggered)) {
      await stashSpellEffectOutcome(sessionId, {
        spell: spellName, kind: 'wild_magic', caster: casterName || 'Player',
        offered: !!wm.offered, forced: !!wm.forced,
        instruction: wm.instruction || null,
        d20: wm.d20 ?? null, d100: wm.d100 ?? null,
        row: wm.row ? { range: wm.row.range, name: wm.row.name, effect: wm.row.effect } : null,
        applied: wm.surge?.applied || [],
        pendingSteps: (wm.surge?.pending || []).map((p) => p.step || p.reason || String(p)),
        notes: wm.surge?.notes || [],
        randomSpell: wm.castResult?.spell || wm.surge?.cast?.spell || null,
      });
    }
    const life = postCast.life;
    if (life && (life.preserveLifePool || 0) > 0) {
      await stashSpellEffectOutcome(sessionId, {
        spell: spellName, kind: 'life', caster: casterName || 'Player',
        preserveLifePool: life.preserveLifePool,
      });
    }
  } catch { /* best-effort */ }
}

function effectNumbers(spec, casterProfile) {
  if (spec?.flat) {
    const mod = spec.addCastingMod ? (casterProfile?.modifier || 0) : 0;
    const flat = spec.flatAmount === 'full' ? 'full' : spec.flatAmount + mod;
    return { flat, specStr: flat === 'full' ? 'full' : String(flat) };
  }
  const flat = spec.modifier + (spec.addCastingMod ? (casterProfile?.modifier || 0) : 0);
  // repo-check-fixes-spells (fix-as-you-find): a multi-term pool (Ice
  // Storm 2d10+4d6, Meteor Swarm 20d6+20d6) prints every term — it used
  // to print the first term only, so the player was told to roll 2d10.
  const dice = Array.isArray(spec.terms) && spec.terms.length
    ? spec.terms.map(t => `${t.count}d${t.sides}`).join('+')
    : `${spec.count}d${spec.sides}`;
  const specStr = `${dice}${flat > 0 ? `+${flat}` : flat < 0 ? `${flat}` : ''}`;
  return { flat, specStr };
}

/**
 * Flat-amount PC spells (Heal, Mass Heal, Guardian of Faith, Power Word
 * Heal): nothing for the player to roll, so the amount applies at cast
 * time — the same treatment companions get. 'full' healing passes a
 * saturating amount to applyHealing and reports the actual delta.
 */
/** Harm that needs a spell attack is the ATTACK marker's: this is the rest, saved against or simply landing. */
const landsHere = (spellName, spec) => !!spellSaveAbility(spellName) || !!spec.auto || String(spellName).toLowerCase() === 'magic missile';
/** Damage after an enemy's save, an Aura of Evasion around it counted. */
async function afterEnemySave(sessionId, enemyId, ability, total, save, onSave) {
  const { evadedDamage } = await import('./activeSpellService.js');
  return evadedDamage({ kind: 'enemy', id: enemyId }, ability, onSave, total, save || { success: false }, sessionId);
}

async function applyFlatPcSpellEffect(sessionId, characterId, charRow, spellName, spec, specStr, flat, spellSave, targetName, lvl = 0) {
  if (spec.kind === 'healing') {
    const target = await resolveHealTarget(characterId, targetName, { kind: 'player', id: characterId, name: charRow.name || 'Player' });
    if (!target) return null;
    // Family 5: flat healing has no player roll, so Disciple of Life
    // (a fixed 2 + slot level) is system-applied here with the flat
    // amount itself — there is no reported total to state it in.
    // Blessed Healer rides the post-cast hook (once per cast), not this
    // per-target function; Supreme Healing has no dice to max on a
    // flat spell.
    const life = lifeHealingForCast({ ...actorSubclass(charRow, false), slotLevel: lvl, targetName, casterName: charRow.name });
    const bonus = life.isLife ? life.discipleBonus : 0;
    const applied = await applyHealing(target, flat === 'full' ? 99999 : flat + bonus, spellName, { by: charRow.name || null });
    const outcome = { spell: spellName, kind: 'healing', caster: charRow.name || 'Player', target: target.name, total: flat === 'full' ? applied : flat + bonus, applied };
    if (life.isLife) outcome.life = { discipleBonus: bonus, diceMaxed: life.diceMaxed };
    await stashSpellEffectOutcome(sessionId, outcome);
    return outcome;
  }
  if (!landsHere(spellName, spec) || !targetName) return null;
  const seq = await getCurrentEncounterSeq(sessionId);
  const enemy = seq ? await findActiveEnemy(sessionId, seq, targetName) : null;
  if (!enemy) return null;
  const saveSuccess = spellSave ? !!spellSave.success : null;
  let applied = flat === 'full' ? 0 : flat;
  applied = await afterEnemySave(sessionId, enemy.id, spellSaveAbility(spellName), applied, spellSave, spec.damageOnSave);
  let killed = false;
  let wound = null;
  let damageAdjustment = null;
  if (applied > 0) {
    const res = await applyPartyDamageToEnemy(sessionId, seq, enemy.name, applied, characterId,
      { damageType: spec.damageType, magical: true });
    killed = !!res?.killed;
    wound = res?.woundFact || null;
    if (res?.damageAdjustment) { damageAdjustment = res.damageAdjustment; applied = res.damageDealt; }
  }
  const outcome = { spell: spellName, kind: 'damage', caster: charRow.name || 'Player', target: enemy.name, total: flat, applied, saveSuccess, killed, wound, damageAdjustment };
  await stashSpellEffectOutcome(sessionId, outcome);
  return outcome;
}

/** PC cast: record the pending effect the player's next message resolves. */
async function notePcSpellEffect(sessionId, characterId, charRow, spellName, lvl, spellSave, targetName) {
  if (!sessionId || !charRow) return null;
  const spec = spellEffectSpec(spellName, { slotLevel: lvl, casterLevel: charRow.level || 1 });
  if (!spec) return null;
  const profile = await featProfile('player', characterId, spellName, spellProfileFor({ ability_scores: charRow.ability_scores, level: charRow.level }, charRow.class, charRow.subclass));
  const { flat, specStr } = effectNumbers(spec, profile);
  if (spec.flat) {
    return applyFlatPcSpellEffect(sessionId, characterId, charRow, spellName, spec, specStr, flat, spellSave, targetName, lvl);
  }
  let target = null;
  if (spec.kind === 'healing') {
    target = await resolveHealTarget(characterId, targetName, { kind: 'player', id: characterId, name: charRow.name || 'Player' });
    if (!target) return null;
  } else {
    // Damage pends only for save spells and Magic Missile — attack-roll
    // spells resolve through the ATTACK marker, never SPELL_CAST.
    if (!landsHere(spellName, spec)) return null;
    if (targetName) {
      const seq = await getCurrentEncounterSeq(sessionId);
      const enemy = seq ? await findActiveEnemy(sessionId, seq, targetName) : null;
      if (!enemy) return null;
      target = { kind: 'enemy', name: enemy.name, saveSuccess: spellSave ? !!spellSave.success : null, saveDie: spellSave?.takenDie ?? null };
    }
  }
  const { cfg } = await readSessionCfg(sessionId);
  let pending = cfg.pendingSpellEffect;
  const { runeType } = await import('./arcanaItemService.js');
  const damageType = spec.kind === 'damage' ? await runeType(sessionId, 'player', characterId, spec.damageType) : spec.damageType;
  if (!pending || pending.spell !== spellName) {
    // Family 5 (D3 — the PC rule holds for healing too): Disciple of
    // Life and Supreme Healing arrive as a pending instruction the
    // player applies when reporting the total — never silently added.
    const life = spec.kind === 'healing'
      ? lifeHealingForCast({ ...actorSubclass(charRow, false), slotLevel: lvl, targetName, casterName: charRow.name })
      : null;
    pending = {
      spell: spellName, kind: spec.kind, spec: specStr, damageType,
      damageOnSave: spec.damageOnSave, targets: [], saveAbility: spellSaveAbility(spellName) || null, level: lvl,
      ...(spec.lifesteal ? { lifesteal: spec.lifesteal } : {}),
      encounterSeq: await getCurrentEncounterSeq(sessionId),
      postedAt: Date.now(),
      ...(life?.isLife ? { life: { discipleBonus: life.discipleBonus, diceMaxed: life.diceMaxed, instruction: life.instruction } } : {}),
    };
  }
  if (target) pending.targets.push(target);
  cfg.pendingSpellEffect = pending;
  await writeSessionCfg(sessionId, cfg);
  await stashSpellEffectOutcome(sessionId, { pending: true, spell: spellName, kind: spec.kind, spec: specStr, damageType: pending.damageType, ...(pending.life ? { life: pending.life } : {}) });
  return pending;
}

/** Companion cast: roll and apply immediately. */
async function applyCompanionSpellEffect(sessionId, characterId, compRow, casterName, spellName, lvl, spellSave, targetName) {
  if (!sessionId) return null;
  let spec = spellEffectSpec(spellName, { slotLevel: lvl, casterLevel: compRow.companion_level || 1 });
  if (!spec) return null;
  // Prismatic Rune: all of it is of the one type.
  const runed = spec.kind === 'damage' ? await (await import('./arcanaItemService.js')).runeType(sessionId, 'companion', compRow.id, null) : null;
  if (runed) spec = { ...spec, damageType: runed, parts: null };
  const profile = await featProfile('companion', compRow.id, spellName, spellProfileFor({ ability_scores: compRow.companion_ability_scores, level: compRow.companion_level }, compRow.companion_class, compRow.companion_subclass));
  const { flat, specStr } = effectNumbers(spec, profile);
  let total;
  let partRolls = null;
  if (spec.flat) {
    total = flat === 'full' ? 99999 : Math.max(0, flat);
  } else if (spec.terms) {
    let sum = 0;
    partRolls = [];
    for (const t of spec.terms) {
      const r = roll(t.sides, t.count, { reason: `spell effect: ${spellName}` }).total;
      partRolls.push({ amount: r, damageType: t.damageType || null });
      sum += r;
    }
    if (partRolls.length) partRolls[0].amount += flat;
    total = Math.max(0, sum + flat);
  } else {
    const r = roll(spec.sides, spec.count, { reason: `spell effect: ${spellName}` });
    // Soothing Familiar: by the beacon, a 1 or a 2 on a healing die is a 3.
    const beacon = spec.kind === 'healing' && await (await import('./magicFeatService.js')).healingBeacon(sessionId, { kind: 'companion', id: compRow.id });
    total = Math.max(0, (beacon ? r.rolls.reduce((n, d) => n + Math.max(3, d), 0) : r.total) + flat);
  }
  if (spec.kind === 'healing') {
    // Family 5: companion healing is real math. Disciple of Life adds
    // 2 + slot level to the amount; Supreme Healing maxes the dice
    // before the roll is reported (server roll here, so max the dice
    // in the total). Blessed Healer rides the post-cast hook (once
    // per cast), not this per-target function.
    const life = lifeHealingForCast({ ...actorSubclass(compRow, true), slotLevel: lvl, targetName, casterName });
    if (life.isLife) {
      if (life.diceMaxed && !spec.flat) total = maxedHealingTotal(spec, flat);
      total += life.discipleBonus;
    }
    const self = { kind: 'companion', id: compRow.id, name: casterName };
    const target = await resolveHealTarget(characterId, targetName, self);
    if (!target) return null;
    const applied = await applyHealing(target, total, spellName, { by: casterName });
    const outcome = { spell: spellName, kind: 'healing', caster: casterName, target: target.name, total: spec.flat && spec.flatAmount === 'full' ? applied : total, applied };
    if (life.isLife) outcome.life = { discipleBonus: life.discipleBonus, diceMaxed: life.diceMaxed };
    await stashSpellEffectOutcome(sessionId, outcome);
    return outcome;
  }
  if (!landsHere(spellName, spec)) return null; // attack spells: ATTACK marker
  if (!targetName) return null;
  const seq = await getCurrentEncounterSeq(sessionId);
  const enemy = seq ? await findActiveEnemy(sessionId, seq, targetName) : null;
  if (!enemy) return null;
  const saveSuccess = spellSave ? !!spellSave.success : null;
  let applied = await afterEnemySave(sessionId, enemy.id, spellSaveAbility(spellName), total, spellSave, spec.damageOnSave);
  let killed = false;
  let wound = null;
  let damageAdjustment = null;
  let parts = null;
  if (spec.parts && partRolls && partRolls.every(p => p.damageType)) {
    // repo-check-fixes-spells: a per-type split (Meteor Swarm, Ice
    // Storm, Jallarzi's…) — the save halves each part, then each part
    // meets the target's resistance/immunity/vulnerability on its own
    // type. The adjusted sum applies as one untyped packet.
    const snap = safeParse(enemy.stats_json, null);
    parts = partRolls.map(p => {
      let amt = Math.max(0, p.amount);
      if (saveSuccess) amt = damageAfterSave(amt, spellSave, spec.damageOnSave);
      const adj = snap ? damageAdjustmentFor(snap, p.damageType, { magical: true }) : null;
      if (adj?.immune) amt = 0;
      else {
        if (adj?.resistant) amt = Math.floor(amt / 2);
        if (adj?.vulnerable) amt *= 2;
      }
      return { damageType: p.damageType, rolled: p.amount, applied: amt, adjustment: adj?.label || null };
    });
    applied = parts.reduce((s, p) => s + p.applied, 0);
    const labels = parts.filter(p => p.adjustment).map(p => `${p.damageType} ${p.adjustment}`);
    if (labels.length) damageAdjustment = labels.join(', ');
    if (applied > 0) {
      const res = await applyPartyDamageToEnemy(sessionId, seq, enemy.name, applied, characterId, { magical: true });
      killed = !!res?.killed;
      wound = res?.woundFact || null;
    }
  } else if (applied > 0) {
    const res = await applyPartyDamageToEnemy(sessionId, seq, enemy.name, applied, characterId,
      { damageType: spec.damageType, magical: true });
    killed = !!res?.killed;
    wound = res?.woundFact || null;
    if (res?.damageAdjustment) { damageAdjustment = res.damageAdjustment; applied = res.damageDealt; }
  }
  const outcome = { spell: spellName, kind: 'damage', caster: casterName, target: enemy.name, total, applied, saveSuccess, killed, wound, damageAdjustment, ...(parts ? { parts } : {}) };
  await addRevelationDamage(sessionId, seq, characterId, 'companion', compRow.id, outcome);
  if (spec.lifesteal === 'half' && applied > 0) outcome.regained = await applyHealing({ kind: 'companion', id: compRow.id, name: casterName }, Math.floor(applied / 2), spellName, { by: casterName, over: false });
  await stashSpellEffectOutcome(sessionId, outcome);
  return outcome;
}

/** Celestial Revelation's once-a-turn extra damage on a damaging spell. */
async function addRevelationDamage(sessionId, seq, characterId, kind, id, outcome) {
  if (!(outcome.applied > 0) || outcome.killed || !seq) return false;
  const { claimRevelationDamage } = await import('./speciesTraitService.js');
  const extra = await claimRevelationDamage(sessionId, seq, kind, id);
  if (!extra) return false;
  const res = await applyPartyDamageToEnemy(sessionId, seq, outcome.target, extra.amount, characterId, { damageType: extra.damageType, magical: true });
  outcome.revelation = { ...extra, dealt: res?.damageDealt ?? 0 };
  outcome.killed = !!res?.killed;
  outcome.wound = res?.woundFact || null;
  return true;
}

/** The player reported their damage/healing total — apply the pending. */
export async function resolveReportedSpellEffect(sessionId, characterId, reportedTotal) {
  const pending = await getPendingSpellEffect(sessionId);
  if (!pending) return null;
  const rolled = Math.max(0, Math.trunc(reportedTotal) || 0);
  // The player reports the dice; a feat's flat part or multiplier is the engine's.
  const total = rolled * (Number(pending.multiplier) || 1) + (Number(pending.flat) || 0);
  const { cfg } = await readSessionCfg(sessionId);
  delete cfg.pendingSpellEffect;
  await writeSessionCfg(sessionId, cfg);
  const outcomes = [];
  let concentrationCheck = null;
  let revelationDone = !!pending.species;
  for (const t of pending.targets || []) {
    if (t.kind === 'companion' && pending.kind === 'damage') {
      // A companion caught in the player's Breath Weapon.
      const { damageToCompanion } = await import('./enemySpellService.js');
      const { evadedDamage } = await import('./activeSpellService.js');
      const amount = await evadedDamage(t, pending.saveAbility || (pending.species ? 'dex' : null), pending.damageOnSave, total, { success: t.saveSuccess, takenDie: t.saveDie }, sessionId);
      const res = await damageToCompanion(sessionId, pending.encounterSeq, t.id, amount, { type: pending.damageType });
      outcomes.push({ spell: pending.spell, kind: 'damage', target: t.name, total, applied: res.applied, saveSuccess: t.saveSuccess, killed: false });
    } else if (t.kind === 'enemy') {
      const foe = pending.encounterSeq ? await findActiveEnemy(sessionId, pending.encounterSeq, t.name) : null;
      let applied = await afterEnemySave(sessionId, foe?.id ?? null, pending.saveAbility || (pending.species ? 'dex' : null), total, { success: !!t.saveSuccess, takenDie: t.saveDie }, pending.damageOnSave);
      let killed = false;
      let wound = null;
      let damageAdjustment = null;
      if (applied > 0 && pending.encounterSeq) {
        const res = await applyPartyDamageToEnemy(sessionId, pending.encounterSeq, t.name, applied, characterId,
          { damageType: pending.damageType, magical: pending.magical !== false, byPlayer: true, ignoreResistance: await (await import('./arcanaSubclassService.js')).overwhelms('player', characterId, pending.damageType) });
        killed = !!res?.killed;
        wound = res?.woundFact || null;
        if (res?.damageAdjustment) { damageAdjustment = res.damageAdjustment; applied = res.damageDealt; }
      }
      const outcome = { spell: pending.spell, kind: 'damage', target: t.name, total, applied, saveSuccess: t.saveSuccess, killed, wound, damageAdjustment };
      if (!revelationDone) revelationDone = await addRevelationDamage(sessionId, pending.encounterSeq, characterId, 'player', characterId, outcome);
      outcomes.push(outcome);
    } else if (pending.healer) {
      // Healing Hands: Mourner's Gift halves it and wounds the healer.
      const { applyHandsHealing } = await import('./speciesTraitService.js');
      const res = await applyHandsHealing({ sessionId, encounterSeq: pending.encounterSeq, healer: pending.healer, target: t, total, halve: pending.halve });
      outcomes.push({ spell: pending.spell, kind: 'healing', target: t.name, total, applied: res.healed });
      if (res.backlash) {
        outcomes.push({ spell: "Mourner's Gift", kind: 'damage', target: pending.healer.name, total: res.backlash.owed, applied: res.backlash.applied, saveSuccess: null, killed: false });
        concentrationCheck = res.backlash.concentrationCheck;
      }
    } else {
      const applied = await applyHealing(t, total, pending.spell, { by: (await dbGet('SELECT name FROM characters WHERE id = ?', [characterId]))?.name || null });
      const now = t.kind === 'player' ? await dbGet('SELECT current_hp AS hp, max_hp AS max, temp_hp AS temp FROM characters WHERE id = ?', [t.id])
        : await dbGet('SELECT companion_current_hp AS hp, companion_max_hp AS max, companion_temp_hp AS temp FROM companions WHERE id = ?', [t.id]);
      outcomes.push({ spell: pending.spell, kind: 'healing', target: t.name, total, applied, now });
    }
  }
  if (outcomes.length === 0) {
    outcomes.push({ spell: pending.spell, kind: pending.kind, target: 'no declared target', total, applied: 0, saveSuccess: null, killed: false });
  }
  const dealt = outcomes.reduce((n, o) => n + (o.kind === 'damage' ? o.applied || 0 : 0), 0);
  const { afterSpellDamage } = await import('./activeSpellService.js');
  const after = [];
  if (pending.lifesteal === 'half' && dealt > 1) {
    const back = await applyHealing({ kind: 'player', id: characterId, name: 'Player' }, Math.floor(dealt / 2), pending.spell, { over: false });
    if (back) after.push(`You regain ${back} hit points.`);
  }
  const follows = await afterSpellDamage(sessionId, characterId, pending, outcomes).catch((e) => { console.error('[spells] what follows the damage failed:', e.message); return null; });
  if (follows?.line) after.push(follows.line);
  // Boon of Erupting Spellpower: whoever it hurt goes down.
  if (pending.fells && pending.encounterSeq) {
    const { fellTheHurt } = await import('./magicFeatService.js');
    const hurt = [];
    for (const o of outcomes) if (o.kind === 'damage' && o.applied > 0 && !o.killed) { const foe = await findActiveEnemy(sessionId, pending.encounterSeq, o.target); if (foe) hurt.push(foe); }
    await fellTheHurt(hurt.map((e) => e.id));
    if (hurt.length) after.push(`${hurt.map((e) => e.name).join(' and ')} ${hurt.length === 1 ? 'is' : 'are'} thrown to the ground.`);
  }
  for (const o of outcomes) await stashSpellEffectOutcome(sessionId, o);
  const changed = total !== rolled || !!pending.halve;
  const line = changed
    ? `⚙ ${pending.spell}: you rolled ${rolled}${pending.multiplier > 1 ? ` × ${pending.multiplier}` : ''}${pending.flat ? ` + ${pending.flat}` : ''} = ${total}. ${outcomes.map((o) => `${o.target} ${o.kind === 'healing' ? 'regains' : 'takes'} ${o.applied}`).join(', ')}.`
    : null;
  return { spell: pending.spell, total, outcomes, line, concentrationCheck, ...(after.length ? { after } : {}) };
}

function dedupeNames(names) {
  const seen = new Map();
  for (const n of names || []) {
    const k = String(n).trim().toLowerCase();
    if (k && !seen.has(k)) seen.set(k, String(n).trim());
  }
  return [...seen.values()];
}

/**
 * Tier C (party side): after a failed save, the catalog condition
 * lands mechanically + its spell_effects row (repeat saves, duration,
 * concentration link) via enemySpellService. Sleep is excluded — its
 * two-stage text contradicts its catalog condition, so the DM applies
 * it by hand. Returns the condition record or null.
 */
export async function maybeApplyPartyCondition(sessionId, characterId, casterKind, casterKey, casterName, spellName, targetName, save, choice) {
  const info = lookupSpell(spellName);
  const cond = info?.appliesCondition || null;
  if (!cond || !save || save.success) return null;
  if (String(spellName).toLowerCase() === 'sleep') return null;
  if (!sessionId) return null;
  const seq = await getCurrentEncounterSeq(sessionId);
  if (!seq) return null;
  const enemy = await findActiveEnemy(sessionId, seq, targetName);
  let target = null;
  if (enemy) target = { kind: 'enemy', id: enemy.id, name: enemy.name };
  else {
    const compId = await findCompanionIdByName(characterId, targetName).catch(() => null);
    if (!compId) return null;
    target = { kind: 'companion', id: compId, name: targetName };
  }
  const { applySpellCondition } = await import('./enemySpellService.js');
  const applied = await applySpellCondition(sessionId, seq, target, spellName, { kind: casterKind, key: casterKey, name: casterName },
    { condition: cond, saveAbility: save.ability, saveDc: save.dc, choice: choice || null });
  if (applied) {
    await stashSpellEffectOutcome(sessionId, { spell: spellName, kind: 'condition', caster: casterName, target: target.name, condition: applied.condition, saveSuccess: false });
  }
  return applied;
}

async function slotMath(isPc, characterId, compId, casterRaw, lvl) {
  if (isPc) {
    const char = await dbGet('SELECT class, level, subclass, class_levels, spell_slots, spell_slots_used FROM characters WHERE id = ?', [characterId]);
    if (!char) return { ok: false, reason: 'unknown caster' };
    const maxSlots = playerSlotMax(char);
    const usedSlots = safeParse(char.spell_slots_used, {});
    const max = maxSlots[String(lvl)] || maxSlots[lvl] || 0;
    const used = usedSlots[String(lvl)] || usedSlots[lvl] || 0;
    return { ok: true, max, used, maxSlots, usedSlots };
  }
  const row = await dbGet('SELECT * FROM companions WHERE id = ?', [compId]);
  if (!row) return { ok: false, reason: `unknown caster: ${casterRaw}` };
  const maxSlots = companionSlotMax(row);
  const usedSlots = safeParse(row.companion_spell_slots_used, {});
  const max = maxSlots[String(lvl)] || maxSlots[lvl] || 0;
  const used = usedSlots[String(lvl)] || usedSlots[lvl] || 0;
  return { ok: true, max, used, maxSlots, usedSlots, row };
}

/** Spend one slot (reaction + countered casts, which bypass castSpell).
 *  Cantrips are free. Returns { ok, consumed, slotsMax, slotsUsed, slotsRemaining }. */
// class-audit gap 7 (D3, migration 116): after a slot at `lvl` is spent,
// record it in pact_slots_used when it was a Pact Magic slot — see
// spellbookService.spendsPactSlot for the rule. `usedBefore` is the shared
// map's count at that level BEFORE this spend. Best-effort: a failure
// leaves the old (whole-count) reset behaviour for this row.
export async function recordPactSpend(isPc, id, lvl, usedBefore, wantPact = false) {
  try {
    const { pactSlotsForWarlockLevel, warlockLevelFromClassLevels, spendsPactSlot } = await import('./spellbookService.js');
    const { getMulticlassSpellSlots } = await import('../config/levelProgression.js');
    const row = isPc
      ? await dbGet('SELECT class, level, class_levels, pact_slots_used FROM characters WHERE id = ?', [id])
      : await dbGet('SELECT companion_class AS class, companion_level AS level, companion_class_levels AS class_levels, pact_slots_used FROM companions WHERE id = ?', [id]);
    if (!row) return false;
    const classLevels = safeParse(row.class_levels, null);
    const warlockLevel = warlockLevelFromClassLevels(classLevels)
      ?? (String(row.class || '').toLowerCase() === 'warlock' ? Number(row.level) || 1 : null);
    if (!warlockLevel) return false;
    const pact = pactSlotsForWarlockLevel(warlockLevel);
    // Spellcasting-feature (non-pact) slots at this level: the multiclass
    // table from the other caster classes; 0 for a warlock-only caster.
    let nonPactMax = 0;
    if (Array.isArray(classLevels) && classLevels.some((e) => String(e?.class ?? '').toLowerCase() !== 'warlock')) {
      const mc = getMulticlassSpellSlots(classLevels);
      nonPactMax = Number((mc?.spellSlots || {})[lvl] || (mc?.spellSlots || {})[String(lvl)] || 0);
    }
    const pactUsed = safeParse(row.pact_slots_used, null);
    const rec = pactUsed && typeof pactUsed === 'object' && !Array.isArray(pactUsed) ? { ...pactUsed } : {};
    const isPact = spendsPactSlot({ pact, slotLevel: lvl, wantPact, nonPactMax, usedAtLevel: usedBefore, pactUsedAtLevel: Number(rec[lvl] || rec[String(lvl)] || 0) });
    if (!isPact) {
      // First spend on a pre-116 row: start the record (empty), so the next
      // short rest is precise from here on.
      if (pactUsed == null) await dbRun(`UPDATE ${isPc ? 'characters' : 'companions'} SET pact_slots_used = ? WHERE id = ?`, ['{}', id]);
      return false;
    }
    rec[String(lvl)] = (Number(rec[String(lvl)]) || 0) + 1;
    await dbRun(`UPDATE ${isPc ? 'characters' : 'companions'} SET pact_slots_used = ? WHERE id = ?`, [JSON.stringify(rec), id]);
    return true;
  } catch { return false; }
}

// class-audit gap 7: after a slot is RESTORED, the pact record at that
// level never exceeds the shared count (a restored slot is taken from the
// pact record first only when nothing else is left to restore).
export async function clampPactRecord(isPc, id, lvl) {
  try {
    const table = isPc ? 'characters' : 'companions';
    const usedCol = isPc ? 'spell_slots_used' : 'companion_spell_slots_used';
    const row = await dbGet(`SELECT ${usedCol} AS used, pact_slots_used FROM ${table} WHERE id = ?`, [id]);
    const rec = safeParse(row?.pact_slots_used, null);
    if (!rec || typeof rec !== 'object') return;
    const used = Number((safeParse(row.used, {}) || {})[String(lvl)] || 0);
    if ((Number(rec[String(lvl)]) || 0) > used) {
      if (used <= 0) delete rec[String(lvl)]; else rec[String(lvl)] = used;
      await dbRun(`UPDATE ${table} SET pact_slots_used = ? WHERE id = ?`, [JSON.stringify(rec), id]);
    }
  } catch { /* best-effort */ }
}

export async function spendSpellSlot(characterId, casterRaw, isPc, compId, level, { exhaustion = false } = {}) {
  const lvl = Math.trunc(Number(level) || 0);
  if (lvl <= 0 || currentItemCast()) return { ok: true, consumed: false, slotsMax: null, slotsUsed: null, slotsRemaining: null };
  const m = await slotMath(isPc, characterId, compId, casterRaw, lvl);
  if (!m.ok) return m;
  if (m.used >= m.max && exhaustion) { // HB-EXHAUSTION-COIN: past the slots, for two levels
    const b = await castBeyondSlots(isPc ? 'player' : 'companion', isPc ? characterId : compId, lvl, { max: m.max });
    return b.ok ? { ok: true, consumed: false, beyond: b.level, slotsMax: m.max, slotsUsed: m.used, slotsRemaining: 0 } : { ok: false, reason: b.reason };
  }
  if (m.used >= m.max) return { ok: false, reason: 'no_slots_available', slotsMax: m.max, slotsUsed: m.used, slotsRemaining: m.max - m.used };
  m.usedSlots[String(lvl)] = m.used + 1;
  if (isPc) {
    await dbRun('UPDATE characters SET spell_slots_used = ? WHERE id = ?', [JSON.stringify(m.usedSlots), characterId]);
  } else {
    await dbRun('UPDATE companions SET companion_spell_slots_used = ? WHERE id = ?', [JSON.stringify(m.usedSlots), compId]);
  }
  await recordPactSpend(isPc, isPc ? characterId : compId, lvl, m.used); // class-audit gap 7
  return { ok: true, consumed: true, slotsMax: m.max, slotsUsed: m.used + 1, slotsRemaining: m.max - (m.used + 1) };
}

/** Restore one expended slot of the given level (Wild Magic Boon rows
 *  97–00 sub-rows 3/4: "regain your lowest-level expended spell slot").
 *  Mirror of spendSpellSlot: decrements used, floored at 0, never
 *  above max. Returns { ok, consumed: false, restored, slotsMax,
 *  slotsUsed, slotsRemaining }. Cantrips (level 0) are a no-op success. */
export async function restoreSpellSlot(characterId, casterRaw, isPc, compId, level) {
  const lvl = Math.trunc(Number(level) || 0);
  if (lvl <= 0) return { ok: true, consumed: false, restored: false, slotsMax: null, slotsUsed: null, slotsRemaining: null };
  const m = await slotMath(isPc, characterId, compId, casterRaw, lvl);
  if (!m.ok) return m;
  if (m.used <= 0) return { ok: false, reason: 'no_expended_slot', slotsMax: m.max, slotsUsed: m.used, slotsRemaining: m.max - m.used };
  m.usedSlots[String(lvl)] = m.used - 1;
  if (isPc) {
    await dbRun('UPDATE characters SET spell_slots_used = ? WHERE id = ?', [JSON.stringify(m.usedSlots), characterId]);
  } else {
    await dbRun('UPDATE companions SET companion_spell_slots_used = ? WHERE id = ?', [JSON.stringify(m.usedSlots), compId]);
  }
  await clampPactRecord(isPc, isPc ? characterId : compId, lvl); // class-audit gap 7
  return { ok: true, consumed: false, restored: true, slotsMax: m.max, slotsUsed: m.used - 1, slotsRemaining: m.max - (m.used - 1) };
}

/** Availability peek (no write): the counter path checks this BEFORE
 *  consuming an armed counter, so a slot refusal never eats a counter. */
export async function peekSpellSlot(characterId, casterRaw, isPc, compId, level, { exhaustion = false } = {}) {
  const lvl = Math.trunc(Number(level) || 0);
  if (lvl <= 0 || currentItemCast()) return { ok: true };
  const m = await slotMath(isPc, characterId, compId, casterRaw, lvl);
  if (!m.ok) return m;
  if (exhaustion && m.used >= m.max && m.max > 0) return { ok: true, slotsMax: m.max, slotsUsed: m.used, slotsRemaining: 0 };
  if (m.used >= m.max) return { ok: false, reason: 'no_slots_available', slotsMax: m.max, slotsUsed: m.used, slotsRemaining: m.max - m.used };
  return { ok: true, slotsMax: m.max, slotsUsed: m.used, slotsRemaining: m.max - m.used };
}

/** Companion cast path (B4). Slots + concentration on the companion's
 *  own columns; npc_stats companions are not casters. */
export async function castCompanionSpell(characterId, casterName, spellName, lvl, opts) {
  const counts = Math.max(lvl, Number(opts.effectiveLevel) || 0);
  const compId = await findCompanionIdByName(characterId, casterName);
  if (!compId) return { type: 'spell_cast', success: false, reason: `unknown caster: ${casterName}` };
  const row = await dbGet('SELECT * FROM companions WHERE id = ?', [compId]);
  if (!row || (!currentItemCast() && (row.progression_type !== 'class_based' || !row.companion_class))) {
    return { type: 'spell_cast', success: false, reason: 'not_a_caster', caster: casterName, spell: spellName };
  }
  let casterKey = null;
  try {
    const { ledgerKeyForCompanion } = await import('./turnLedgerService.js');
    casterKey = await ledgerKeyForCompanion({ id: compId, npc_id: row.npc_id });
  } catch { /* condition rows fall back to a null caster key */ }
  // Combat item 8: an incapacitated companion caster cannot cast.
  if (await hasIncapacitatingCondition('companion', compId)) {
    return { type: 'spell_cast', success: false, reason: `${casterName} is incapacitated and cannot take actions` };
  }
  // repo-check-fixes-spells item 9: the party inventory (carried on the
  // recruiting character since migration 032) must hold a costly or
  // consumed material; spent after the cast.
  let materialCheck = null;
  if (!opts.skipMaterials) {
    const parts = await checkSpellComponents(characterId, spellName, { casterKind: 'companion', casterId: compId, level: lvl, free: !!opts.free });
    if (!parts.ok) return { ...componentRefusal(spellName, lvl, parts), caster: casterName };
    materialCheck = await checkSpellMaterial(characterId, spellName, await liftedFor('companion', compId, spellName, lvl, !!opts.free));
    if (!materialCheck.ok) {
      return { type: 'spell_cast', componentRefusal: true, caster: casterName, spell: spellName, level: lvl, slotConsumed: false, success: false, reason: materialCheck.reason, remedy: materialCheck.remedy };
    }
  }
  let concentrationStarted = false;
  // Family 5: Wild Magic Random Spell casts with no concentration even
  // when the spell normally requires it (opts.concentrationBypass).
  const concentrate = async () => {
    if (!isConcentrationSpell(spellName) || opts.concentrationBypass) return;
    try {
      const { startCompanionConcentration } = await import('./concentrationService.js');
      await startCompanionConcentration(compId, spellName);
      concentrationStarted = true;
    } catch (e) { console.error('[spellCastService] Companion concentration failed:', e.message); }
  };
  const spellInfo = lookupSpell(spellName);
  if (lvl === 0) {
    await concentrate();
    const targetNames = opts.targets?.length ? dedupeNames(opts.targets) : (opts.target ? [opts.target] : []);
    // No target named: run once with a null target, as the pre-item-6 code did — healing resolves to the caster, damage resolves untargeted.
    if (opts.skipTargets) targetNames.length = 0;
    else if (targetNames.length === 0) targetNames.push(null);
    const saves = [];
    const effects = [];
    const conditions = [];
    for (const t of targetNames) {
      const sv = await maybeSpellSave({ ...opts, characterId, target: t }, 'companion', row, spellName);
      saves.push(sv);
      const ef = await applyCompanionSpellEffect(opts.sessionId || null, characterId, row, casterName, spellName, 0, sv, t).catch(() => null);
      effects.push(ef);
      const cond = await maybeApplyPartyCondition(opts.sessionId || null, characterId, 'companion', casterKey, casterName, spellName, t, sv, opts.choice).catch(() => null);
      if (cond) conditions.push(cond);
    }
    const materialSpent0 = await spendSpellMaterial(characterId, materialCheck).catch(() => null);
    return { type: 'spell_cast', caster: casterName, spell: spellName, level: 0, slotConsumed: false, success: true, concentration: concentrationStarted, ...(saves.length === 1 && saves[0] ? { spellSave: saves[0] } : {}), ...(saves.length > 1 ? { spellSaves: saves } : {}), ...(effects.length === 1 && effects[0] ? { effect: effects[0] } : {}), ...(effects.length > 1 ? { effects } : {}), ...(conditions.length ? { conditions } : {}), ...(materialSpent0 ? { materialSpent: materialSpent0 } : {}) };
  }
  const maxSlots = companionSlotMax(row);
  const usedSlots = safeParse(row.companion_spell_slots_used, {});
  const max = maxSlots[String(lvl)] || maxSlots[lvl] || 0;
  const used = usedSlots[String(lvl)] || usedSlots[lvl] || 0;
  // A readied release (skipSlotSpend) already paid at ready time:
  // no availability check, no increment. The release handler
  // corrects the display fields below.
  // Species, lineage and legacy spells have free casts, for companions too.
  let freeCast = opts.paidBy ? { source: opts.paidBy.source, left: 0, max: 1 } : null;
  if (!opts.skipSlotSpend && !freeCast) {
    const { speciesFreeCast } = await import('./speciesMagicService.js');
    const fc = await speciesFreeCast(compId, spellName, lvl, { free: !!opts.free, slotsLeft: max - used, kind: 'companion' });
    if (fc?.refused) return { type: 'spell_cast', caster: casterName, spell: spellName, level: lvl, slotConsumed: false, success: false, reason: fc.reason };
    if (fc?.free) freeCast = { source: fc.source, left: fc.left, max: fc.max };
    else {
      const ff = await featFreeCast('companion', compId, spellName, lvl, { free: !!opts.free, slotsLeft: max - used });
      if (ff?.refused) return { type: 'spell_cast', caster: casterName, spell: spellName, level: lvl, slotConsumed: false, success: false, reason: ff.reason };
      if (ff?.free) freeCast = { source: ff.source, left: ff.left, max: ff.max };
    }
  }
  let beyond = null;
  if (!opts.skipSlotSpend && !freeCast) {
    if (used >= max) {
      const refused = { type: 'spell_cast', caster: casterName, spell: spellName, level: lvl, slotConsumed: false, success: false, slotsMax: max, slotsUsed: used };
      if (!opts.exhaustion) return { ...refused, reason: 'no_slots_available', remedy: 'Exhaustion="true" casts it anyway for two levels of exhaustion, if they choose to push that far.' };
      const b = await castBeyondSlots('companion', compId, lvl, { max });
      if (!b.ok) return { ...refused, reason: b.reason };
      beyond = b.level;
    } else {
      usedSlots[String(lvl)] = used + 1;
      await dbRun('UPDATE companions SET companion_spell_slots_used = ? WHERE id = ?', [JSON.stringify(usedSlots), compId]);
    }
  }
  await concentrate();
  const targetNames = opts.targets?.length ? dedupeNames(opts.targets) : (opts.target ? [opts.target] : []);
  // No target named: run once with a null target, as the pre-item-6 code did — healing resolves to the caster, damage resolves untargeted.
  if (opts.skipTargets) targetNames.length = 0;
  else if (targetNames.length === 0) targetNames.push(null);
  const saves = [];
  const effects = [];
  const conditions = [];
  for (const t of targetNames) {
    const sv = await maybeSpellSave({ ...opts, characterId, target: t }, 'companion', row, spellName);
    saves.push(sv);
    const ef = await applyCompanionSpellEffect(opts.sessionId || null, characterId, row, casterName, spellName, counts, sv, t).catch(() => null);
    effects.push(ef);
    const cond = await maybeApplyPartyCondition(opts.sessionId || null, characterId, 'companion', casterKey, casterName, spellName, t, sv, opts.choice).catch(() => null);
    if (cond) conditions.push(cond);
  }
  // Family 5 post-cast hook (companion face: system rolls the d20).
  // A readied release (skipSlotSpend) still fires it — the slot was
  // paid at ready time, and the release IS the cast with a slot.
  const postCast = await runPostCastHooks({
    sessionId: opts.sessionId || null, characterId, casterKind: 'companion',
    casterRow: row, casterName, spellName, slotLevel: lvl, isPc: false, opts,
  }).catch(() => ({ life: null, wildMagic: null }));
  // F5 surfacing: the hook results reach the DM's next turn via the
  // SPELL EFFECT block (and the route's spellCasts payload). The
  // return object below already carries life / wildMagic verbatim.
  await stashPostCastHookOutcomes(opts.sessionId || null, spellName, casterName, postCast);
  const materialSpent = await spendSpellMaterial(characterId, materialCheck).catch(() => null);
  return {
    type: 'spell_cast', caster: casterName, spell: spellName, level: counts, ...(counts !== lvl ? { slotLevel: lvl } : {}),
    ...(materialSpent ? { materialSpent } : {}),
    slotConsumed: !freeCast && beyond == null, success: true, slotsMax: max, slotsUsed: used + (freeCast || beyond != null ? 0 : 1),
    slotsRemaining: Math.max(0, max - used - (freeCast || beyond != null ? 0 : 1)), ...(beyond != null ? { beyondSlots: beyond } : {}), concentration: concentrationStarted, ...(freeCast ? { freeCast } : {}),
    castTime: spellInfo?.castTime || 'action', components: spellInfo?.components || [],
    ...(saves.length === 1 && saves[0] ? { spellSave: saves[0] } : {}), ...(saves.length > 1 ? { spellSaves: saves } : {}),
    ...(effects.length === 1 && effects[0] ? { effect: effects[0] } : {}), ...(effects.length > 1 ? { effects } : {}),
    ...(conditions.length ? { conditions } : {}),
    ...(postCast?.life ? { life: postCast.life } : {}),
    ...(postCast?.wildMagic ? { wildMagic: postCast.wildMagic } : {})
  };
}

/**
 * Spend-only spell hold for a readied spell (audit item 3): the slot
 * is spent when the spell is readied, not when it is released, and
 * holding the spell takes the caster's concentration — even for
 * spells that don't normally need it (unlike castSpell, which only
 * auto-starts concentration for concentration spells). No save or
 * effect is resolved here; the release resolves those. Slot math
 * mirrors castSpell/castCompanionSpell — keep in sync.
 */
export async function holdSpellSlot({ characterId, casterName, spellName, level = null }) {
  const info = lookupSpell(spellName);
  if (!info) return { type: 'spell_hold', success: false, reason: `unknown spell: ${spellName}` };
  const lvl = level != null && Number.isFinite(Number(level)) ? Math.trunc(Number(level)) : (info.level ?? 0);
  const isPc = !casterName || /^(player|pc|character)$/i.test(casterName);
  // repo-check-fixes-spells item 9: readying casts the spell now, so a
  // costly/consumed material is checked (and spent) at hold time; the
  // release then passes skipMaterials.
  const holderId = isPc ? null : await findCompanionIdByName(characterId, casterName);
  if (isPc || holderId) {
    const parts = await checkSpellComponents(characterId, spellName, { casterKind: isPc ? 'player' : 'companion', casterId: holderId, level: lvl });
    if (!parts.ok) return { type: 'spell_hold', success: false, componentRefusal: true, gate: parts.gate, reason: parts.reason, remedy: parts.remedy, spell: spellName, level: lvl };
  }
  const materialCheck = await checkSpellMaterial(characterId, spellName, await liftedFor(isPc ? 'player' : 'companion', isPc ? characterId : holderId, spellName, lvl, false));
  if (!materialCheck.ok) return { type: 'spell_hold', success: false, reason: materialCheck.reason, remedy: materialCheck.remedy, spell: spellName, level: lvl };
  if (isPc) {
    let slotConsumed = false;
    if (lvl > 0) {
      const char = await dbGet('SELECT class, level, subclass, class_levels, spell_slots, spell_slots_used FROM characters WHERE id = ?', [characterId]);
      if (!char) return { type: 'spell_hold', success: false, reason: 'unknown caster' };
      const maxSlots = playerSlotMax(char);
      const usedSlots = safeParse(char.spell_slots_used, {});
      const max = maxSlots[String(lvl)] || maxSlots[lvl] || 0;
      const used = usedSlots[String(lvl)] || usedSlots[lvl] || 0;
      if (used >= max) return { type: 'spell_hold', success: false, reason: 'no_slots_available', spell: spellName, level: lvl };
      usedSlots[String(lvl)] = used + 1;
      await dbRun('UPDATE characters SET spell_slots_used = ? WHERE id = ?', [JSON.stringify(usedSlots), characterId]);
      slotConsumed = true;
    }
    let replacedConcentration = null;
    try {
      const { getConcentration, startConcentration } = await import('./concentrationService.js');
      const current = await getConcentration(characterId);
      if (current && current.toLowerCase() !== String(spellName).toLowerCase()) replacedConcentration = current;
      await startConcentration(characterId, spellName);
    } catch (e) { console.error('[spellCastService] Hold concentration failed:', e.message); }
    const materialSpent = await spendSpellMaterial(characterId, materialCheck).catch(() => null);
    return { type: 'spell_hold', success: true, spell: spellName, level: lvl, slotConsumed, replacedConcentration, ...(materialSpent ? { materialSpent } : {}) };
  }
  const compId = await findCompanionIdByName(characterId, casterName);
  if (!compId) return { type: 'spell_hold', success: false, reason: `unknown caster: ${casterName}` };
  const row = await dbGet('SELECT * FROM companions WHERE id = ?', [compId]);
  if (!row || row.progression_type !== 'class_based' || !row.companion_class) {
    return { type: 'spell_hold', success: false, reason: 'not_a_caster', caster: casterName, spell: spellName };
  }
  let slotConsumed = false;
  if (lvl > 0) {
    const maxSlots = companionSlotMax(row);
    const usedSlots = safeParse(row.companion_spell_slots_used, {});
    const max = maxSlots[String(lvl)] || maxSlots[lvl] || 0;
    const used = usedSlots[String(lvl)] || usedSlots[lvl] || 0;
    if (used >= max) return { type: 'spell_hold', success: false, reason: 'no_slots_available', spell: spellName, level: lvl };
    usedSlots[String(lvl)] = used + 1;
    await dbRun('UPDATE companions SET companion_spell_slots_used = ? WHERE id = ?', [JSON.stringify(usedSlots), compId]);
    slotConsumed = true;
  }
  let replacedConcentration = null;
  try {
    const { getCompanionConcentration, startCompanionConcentration } = await import('./concentrationService.js');
    const current = await getCompanionConcentration(compId);
    if (current && current.toLowerCase() !== String(spellName).toLowerCase()) replacedConcentration = current;
    await startCompanionConcentration(compId, spellName);
  } catch (e) { console.error('[spellCastService] Hold concentration failed:', e.message); }
  const materialSpent = await spendSpellMaterial(characterId, materialCheck).catch(() => null);
  return { type: 'spell_hold', success: true, spell: spellName, level: lvl, slotConsumed, replacedConcentration, ...(materialSpent ? { materialSpent } : {}) };
}

/** A cast stopped by its components: nothing is spent. */
function componentRefusal(spell, level, parts) {
  return { type: 'spell_cast', spell, level, slotConsumed: false, success: false, componentRefusal: true, gate: parts.gate, reason: parts.reason, remedy: parts.remedy };
}

/** Combat item 8: is this spell harmful for charmed-caster gating?
 *  Damage (spellEffectSpec damage, including damage-plus-healing),
 *  a saving throw, or an applied condition all count. Healing-only
 *  and pure buffs do not. Non-catalog spells return null (unknown —
 *  the gate stays DM-side for them). */
export function spellIsHarmful(spellName) {
  if (!spellName) return null;
  const info = lookupSpell(spellName);
  if (!info) return null;
  const fx = spellEffectSpec(spellName, { includeConditional: true });
  // spellEffectSpec returns kind 'damage' | 'healing' — there is no
  // damage field on the spec, so kind is the damage test.
  if (fx) return fx.kind === 'damage';
  if (info.save || info.appliesCondition) return true;
  return false;
}

/** A feat's or a subclass's own casting of a spell it gives (magicFeatService, arcanaSubclassService). A failure there leaves the slot path standing. */
async function featFreeCast(kind, id, spellName, level, opts) {
  try {
    const feat = await (await import('./magicFeatService.js')).featFreeCast(kind, id, spellName, level, opts);
    if (feat?.free || feat?.refused) return feat;
    const own = await (await import('./arcanaSubclassService.js')).subclassFreeCast(kind, id, spellName, level, opts);
    return own.free || own.refused ? own : feat;
  } catch (e) { console.error('[spellCastService] feat free cast failed:', e.message); return null; }
}

/** After a cast that happened: what a running spell leaves, what the caster's feats add, and who was caught in it. */
export async function leaveBehind(context, { casterKind, casterId, casterKey = null, casterName, spell, level, targets = [], plan = null, choice = null, res }) {
  const casterRow = await dbGet(`SELECT * FROM ${casterKind === 'player' ? 'characters' : 'companions'} WHERE id = ?`, [casterId]);
  const caster = { kind: casterKind, id: casterId, key: casterKey, name: casterName };
  const said = [];
  const facts = [];
  const add = (r) => { if (r?.line) said.push(r.line); if (r?.fact || r?.line) facts.push(r.fact || r.line); };
  try {
    const { afterSpell } = await import('./activeSpellService.js');
    add(await afterSpell(context, { spell, level, caster, casterRow, targets, plan: plan || {}, choice, res }));
  } catch (e) { console.error(`[spellCast] what ${spell} leaves behind failed:`, e.message); }
  try {
    const { afterFeatCast } = await import('./magicFeatService.js');
    for (const r of await afterFeatCast(context, { spell, level, caster, casterRow, targets, res, choice })) add(r);
  } catch (e) { console.error('[spellCast] feats after a cast failed:', e.message); }
  try {
    const { afterSubclassCast } = await import('./arcanaSubclassService.js');
    for (const r of await afterSubclassCast(context, { spell, level, slotLevel: res.slotLevel ?? level, caster, targets, res, choice })) add(r);
  } catch (e) { console.error('[spellCast] subclass after a cast failed:', e.message); }
  if (!said.length && !facts.length) return res;
  return { ...res, house: true, line: [res.line, ...said].filter(Boolean).join(' ') || null, fact: [res.fact, `${casterName}'s ${spell}: ${facts.join('. ')}`].filter(Boolean).join(' ') };
}

export async function castSpell(characterId, spellName, level, opts = {}) {
  if (!characterId) return null;
  const lvl = Math.trunc(level) || 0;
  // What the spell counts as, when a subclass lifts it above the slot that pays.
  const counts = Math.max(lvl, Number(opts.effectiveLevel) || 0);
  const casterName = opts.caster ? String(opts.caster).trim() : null;
  // Combat item 8: an incapacitated PC caster cannot cast (covers
  // marker casts via castPartySpell and direct releases). Companion
  // casters are gated in castCompanionSpell below.
  if (!casterName || /^(player|pc|character)$/i.test(casterName)) {
    if (await hasIncapacitatingCondition('player', characterId)) {
      return { type: 'spell_cast', success: false, reason: 'caster is incapacitated and cannot take actions' };
    }
  }
  if (casterName && !/^(player|pc|character)$/i.test(casterName)) {
    return castCompanionSpell(characterId, casterName, spellName, lvl, { ...opts, sessionId: opts.sessionId || null, target: opts.target || null });
  }
  // repo-check-fixes-spells item 9: a costly or consumed material must
  // be carried — refused before any slot is spent. opts.skipMaterials:
  // a readied release (paid at ready time) or a Wild Magic random cast.
  let materialCheck = null;
  if (!opts.skipMaterials) {
    const parts = await checkSpellComponents(characterId, spellName, { level: lvl, free: !!opts.free });
    if (!parts.ok) return componentRefusal(spellName, lvl, parts);
    materialCheck = await checkSpellMaterial(characterId, spellName, await liftedFor('player', characterId, spellName, lvl, !!opts.free));
    if (!materialCheck.ok) {
      return { type: 'spell_cast', componentRefusal: true, spell: spellName, level: lvl, slotConsumed: false, success: false, reason: materialCheck.reason, remedy: materialCheck.remedy };
    }
  }
  if (lvl === 0) {
    const charRow = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
    let casterKey = null;
    try {
      const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
      casterKey = await ledgerKeyForPlayer(characterId);
    } catch { /* condition rows fall back to a null caster key */ }
    const targetNames = opts.targets?.length ? dedupeNames(opts.targets) : (opts.target ? [opts.target] : []);
    // No target named: run once with a null target, as the pre-item-6 code did — healing resolves to the caster, damage pends untargeted.
    if (opts.skipTargets) targetNames.length = 0;
    else if (targetNames.length === 0) targetNames.push(null);
    const saves = [];
    const pendings = [];
    const conditions = [];
    for (const t of targetNames) {
      const sv = await maybeSpellSave({ ...opts, characterId, target: t }, 'player', charRow, spellName);
      saves.push(sv);
      const pe = await notePcSpellEffect(opts.sessionId || null, characterId, charRow, spellName, 0, sv, t).catch(() => null);
      pendings.push(pe);
      const cond = await maybeApplyPartyCondition(opts.sessionId || null, characterId, 'player', casterKey, charRow?.name || 'Player', spellName, t, sv, opts.choice).catch(() => null);
      if (cond) conditions.push(cond);
    }
    const pendingEffect = pendings.find(Boolean) || null;
    const materialSpent0 = await spendSpellMaterial(characterId, materialCheck).catch(() => null);
    return { type: 'spell_cast', spell: spellName, level: 0, slotConsumed: false, success: true, ...(saves.length === 1 && saves[0] ? { spellSave: saves[0] } : {}), ...(saves.length > 1 ? { spellSaves: saves } : {}), ...(pendingEffect ? { pendingEffect } : {}), ...(conditions.length ? { conditions } : {}), ...(materialSpent0 ? { materialSpent: materialSpent0 } : {}) };
  }
  const char = await dbGet('SELECT class, level, subclass, class_levels, spell_slots, spell_slots_used FROM characters WHERE id = ?', [characterId]);
  if (!char) return null;
  const maxSlots = playerSlotMax(char);
  const usedSlots = safeParse(char.spell_slots_used, {});
  const max = maxSlots[String(lvl)] || maxSlots[lvl] || 0;
  const used = usedSlots[String(lvl)] || usedSlots[lvl] || 0;
  // HOMEBREW feat-addition-14 (Trapper): Hunter's Mark from the feat's
  // two free casts per long rest — asked for with Free="true", or used
  // automatically when no 1st-level slot is left. A free cast spends no
  // slot; beyond the two, slots pay as usual.
  let freeCast = opts.paidBy ? { source: opts.paidBy.source, left: 0, max: 1 } : null;
  if (!opts.skipSlotSpend && !freeCast) {
    try {
      const { trapperFreeCast } = await import('./featMechanicsService.js');
      const fc = await trapperFreeCast(characterId, spellName, lvl, { free: !!opts.free, slotsLeft: max - used });
      if (fc?.refused) return { type: 'spell_cast', spell: spellName, level: lvl, slotConsumed: false, success: false, reason: fc.reason };
      if (fc?.free) freeCast = { source: 'Trapper', left: fc.left, max: fc.max };
    } catch { /* the slot path below stands */ }
  }
  // Species, lineage and legacy spells have free casts of their own.
  if (!opts.skipSlotSpend && !freeCast) {
    try {
      const { speciesFreeCast } = await import('./speciesMagicService.js');
      const fc = await speciesFreeCast(characterId, spellName, lvl, { free: !!opts.free, slotsLeft: max - used });
      if (fc?.refused) return { type: 'spell_cast', spell: spellName, level: lvl, slotConsumed: false, success: false, reason: fc.reason };
      if (fc?.free) freeCast = { source: fc.source, left: fc.left, max: fc.max };
    } catch (e) { console.error('[spellCastService] species free cast failed:', e.message); }
  }
  if (!opts.skipSlotSpend && !freeCast) {
    const ff = await featFreeCast('player', characterId, spellName, lvl, { free: !!opts.free, slotsLeft: max - used });
    if (ff?.refused) return { type: 'spell_cast', spell: spellName, level: lvl, slotConsumed: false, success: false, reason: ff.reason };
    if (ff?.free) freeCast = { source: ff.source, left: ff.left, max: ff.max };
  }
  // A readied release (skipSlotSpend) already paid at ready time.
  let beyond = null;
  if (!opts.skipSlotSpend && !freeCast) {
    if (used >= max) {
      const refused = { type: 'spell_cast', spell: spellName, level: lvl, slotConsumed: false, success: false, slotsMax: max, slotsUsed: used };
      if (!opts.exhaustion) return { ...refused, reason: 'no_slots_available' };
      // HB-EXHAUSTION-COIN: past the slots, for two levels.
      const b = await castBeyondSlots('player', characterId, lvl, { max });
      if (!b.ok) return { ...refused, reason: b.reason };
      beyond = b.level;
    } else {
      usedSlots[String(lvl)] = used + 1;
      await dbRun('UPDATE characters SET spell_slots_used = ? WHERE id = ?', [JSON.stringify(usedSlots), characterId]);
      // class-audit gap 7: note a Pact Magic spend (Pact="true" asks for one).
      await recordPactSpend(true, characterId, lvl, used, !!opts.pact);
    }
  }

  // Combat Pipeline #12: Auto-start concentration for concentration spells
  // (Structural integration with #4: concentrationService)
  let concentrationStarted = false;
  // Family 5: opts.concentrationBypass (Wild Magic Random Spell) skips
  // the auto-start — the surge spell "does not" require concentration.
  if (isConcentrationSpell(spellName) && !opts.concentrationBypass) {
    try {
      const { startConcentration } = await import('./concentrationService.js');
      await startConcentration(characterId, spellName);
      concentrationStarted = true;
    } catch (e) { console.error('[spellCastService] Auto-concentration failed:', e.message); }
  }

  const spellInfo = lookupSpell(spellName);
  let pendingEffect = null;
  let saves = [];
  let conditions = [];
  {
    const charRow = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
    let casterKey = null;
    try {
      const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
      casterKey = await ledgerKeyForPlayer(characterId);
    } catch { /* condition rows fall back to a null caster key */ }
    const targetNames = opts.targets?.length ? dedupeNames(opts.targets) : (opts.target ? [opts.target] : []);
    // No target named: run once with a null target, as the pre-item-6 code did — healing resolves to the caster, damage pends untargeted.
    if (opts.skipTargets) targetNames.length = 0;
    else if (targetNames.length === 0) targetNames.push(null);
    const pendings = [];
    for (const t of targetNames) {
      const sv = await maybeSpellSave({ ...opts, characterId, target: t }, 'player', charRow, spellName);
      saves.push(sv);
      const pe = await notePcSpellEffect(opts.sessionId || null, characterId, charRow, spellName, counts, sv, t).catch(() => null);
      pendings.push(pe);
      const cond = await maybeApplyPartyCondition(opts.sessionId || null, characterId, 'player', casterKey, charRow?.name || 'Player', spellName, t, sv, opts.choice).catch(() => null);
      if (cond) conditions.push(cond);
    }
    pendingEffect = pendings.find(Boolean) || null;
  }
  // Family 5 post-cast hook (PC face: the d20 roll is OFFERED, never
  // forced — except Tides of Chaos, which forces the table roll).
  // A readied release (skipSlotSpend) still fires it: the slot was
  // paid at ready time, and the release IS the cast with a slot.
  const charRowForHook = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  const postCast = await runPostCastHooks({
    sessionId: opts.sessionId || null, characterId, casterKind: 'player',
    casterRow: charRowForHook, casterName: charRowForHook?.name || 'Player',
    spellName, slotLevel: lvl, isPc: true, opts,
  }).catch(() => ({ life: null, wildMagic: null }));
  // F5 surfacing: see the companion path above — same channel.
  await stashPostCastHookOutcomes(opts.sessionId || null, spellName, charRowForHook?.name || 'Player', postCast);
  const materialSpent = await spendSpellMaterial(characterId, materialCheck).catch(() => null);
  return {
    type: 'spell_cast',
    spell: spellName,
    level: counts,
    ...(counts !== lvl ? { slotLevel: lvl } : {}),
    ...(materialSpent ? { materialSpent } : {}),
    slotConsumed: !freeCast && beyond == null,
    success: true,
    slotsMax: max,
    slotsUsed: freeCast || beyond != null ? used : used + 1,
    slotsRemaining: Math.max(0, freeCast || beyond != null ? max - used : max - (used + 1)),
    ...(beyond != null ? { beyondSlots: beyond } : {}),
    ...(freeCast ? { freeCast } : {}),
    concentration: concentrationStarted,
    castTime: spellInfo?.castTime || 'action',
    components: spellInfo?.components || [],
    ...(saves.length === 1 && saves[0] ? { spellSave: saves[0] } : {}),
    ...(saves.length > 1 ? { spellSaves: saves } : {}),
    ...(pendingEffect ? { pendingEffect } : {}),
    ...(conditions.length ? { conditions } : {}),
    ...(postCast?.life ? { life: postCast.life } : {}),
    ...(postCast?.wildMagic ? { wildMagic: postCast.wildMagic } : {})
  };
}

/**
 * Release a readied spell (audit item 3): the stored ready must name
 * this spell (slots are at stake — a different spell would pay twice
 * and lose the held one), the level must match the held level when
 * given, and concentration must still name the held spell — if it
 * broke after readying, the held spell fizzled and the ready clears
 * with nothing cast. Firing spends the reaction (when a turn order
 * exists) and clears the ready, then casts WITHOUT spending a slot
 * again. Releasing ends the hold for non-concentration spells.
 */
async function releaseReadiedSpell(context, parsed, spell, level) {
  const sessionId = context.sessionId;
  const encounterSeq = await getCurrentEncounterSeq(sessionId);
  const casterRaw = parsed?.Caster || null;
  const isPc = !casterRaw || /^(player|pc|character)$/i.test(casterRaw);
  let casterKey = null;
  let casterName = null;
  let compId = null;
  if (isPc) {
    const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
    casterKey = await ledgerKeyForPlayer(context.characterId);
    const row = await dbGet('SELECT name FROM characters WHERE id = ?', [context.characterId]);
    casterName = row?.name || 'Player';
  } else {
    compId = await findCompanionIdByName(context.characterId, casterRaw);
    if (!compId) return { type: 'spell_cast', success: false, reason: `unknown caster: ${casterRaw}` };
    const row = await dbGet('SELECT c.npc_id, n.name FROM companions c JOIN npcs n ON c.npc_id = n.id WHERE c.id = ?', [compId]);
    if (!row) return { type: 'spell_cast', success: false, reason: `unknown caster: ${casterRaw}` };
    const { ledgerKeyForCompanion } = await import('./turnLedgerService.js');
    casterKey = await ledgerKeyForCompanion({ id: compId, npc_id: row.npc_id });
    casterName = row.name;
  }
  const { getEntry, clearField } = await import('./actionStateService.js');
  const entry = await getEntry(sessionId, encounterSeq, casterKey);
  const held = entry.ready?.heldSpell;
  if (!held) return { type: 'spell_cast', success: false, reason: 'no readied spell stored' };
  if (String(held.spell).toLowerCase() !== String(spell).toLowerCase()) {
    return { type: 'spell_cast', success: false, reason: `readied spell is "${held.spell}", not "${spell}"` };
  }
  if (level && level !== held.level) {
    return { type: 'spell_cast', success: false, reason: `readied spell is held at level ${held.level}` };
  }
  const { getConcentration, getCompanionConcentration } = await import('./concentrationService.js');
  const conc = isPc ? await getConcentration(context.characterId) : await getCompanionConcentration(compId);
  if (!conc || conc.toLowerCase() !== String(held.spell).toLowerCase()) {
    await clearField(sessionId, encounterSeq, casterKey, 'ready');
    return { type: 'spell_cast', success: false, reason: 'the held spell fizzled when concentration broke' };
  }
  const { getTurnState } = await import('./combatTurnService.js');
  const st = await getTurnState(sessionId, encounterSeq);
  if (st) {
    const { hasReactionAvailable, useReaction } = await import('./reactionService.js');
    if (!(await hasReactionAvailable(sessionId, encounterSeq, casterName))) {
      return { type: 'spell_cast', success: false, reason: 'reaction already used' };
    }
    await useReaction(sessionId, encounterSeq, casterName);
  }
  await clearField(sessionId, encounterSeq, casterKey, 'ready');
  const { beforeSpell } = await import('./activeSpellService.js');
  const aimed = dedupeNames([parsed?.Target, ...String(parsed?.Targets || '').split(',')].filter((n) => String(n || '').trim()));
  const set = await beforeSpell({ ...context, choice: parsed?.Choice || null }, { spell: held.spell, level: held.level, targets: aimed, casterName });
  if (set.refuse) return { type: 'spell_cast', success: false, reason: set.refuse, remedy: set.remedy };
  let res = await castSpell(context.characterId, held.spell, held.level, {
    caster: parsed?.Caster || null,
    target: set.targets[0] || null,
    targets: set.targets.length ? set.targets : null,
    skipTargets: !!set.skipTargets,
    sessionId: sessionId || null,
    skipSlotSpend: true,
    skipMaterials: true
  });
  if (res?.success) res = await leaveBehind(context, { casterKind: isPc ? 'player' : 'companion', casterId: isPc ? context.characterId : compId, casterKey, casterName, spell: held.spell, level: held.level, targets: set.targets, plan: set.plan, choice: parsed?.Choice || null, res });
  if (!res) return { type: 'spell_cast', success: false, reason: 'spell release failed' };
  if (res.slotsUsed != null) { res.slotsUsed -= 1; res.slotsRemaining += 1; }
  res.slotConsumed = false;
  res.readyFired = true;
  if (!isConcentrationSpell(held.spell)) {
    try {
      const { breakConcentration, breakCompanionConcentration } = await import('./concentrationService.js');
      if (isPc) await breakConcentration(context.characterId, 'readied spell released');
      else await breakCompanionConcentration(compId, 'readied spell released');
    } catch { /* best-effort */ }
  }
  return res;
}

/**
 * Item 6 party-cast handler: validity → reaction validation →
 * reaction branches → handler-level refusals → identity gating →
 * economy → armed-counter check → cast (slot spent inside castSpell,
 * economy committed after success). Readied releases bypass this
 * entirely (releaseReadiedSpell, audit item 3). A refused cast
 * consumes nothing: no slot, no action/bonus, no reaction, and an
 * armed counter is only consumed by a cast that actually happens
 * (or is countered).
 */
async function castPartySpell(context, parsed, spell, askedLevel) {
  const revival = await import('./revivalService.js');
  const rite = revival.revivalSpell(spell);
  if (!rite) return castAnySpell(context, parsed, spell, askedLevel);
  // Raising the dead: refused on the living or too late, before anything is
  // spent; otherwise the cast that lands brings them back.
  const { characterId } = context;
  const sessionId = context.sessionId || null;
  const level = Math.max(askedLevel, rite.level);
  const target = await revival.revivalTarget(sessionId, characterId, parsed?.Target || String(parsed?.Targets || '').split(',')[0].trim());
  if (!target) return castAnySpell(context, parsed, spell, level);
  const isPc = !parsed?.Caster || /^(player|pc|character)$/i.test(String(parsed.Caster));
  const caster = isPc ? (await dbGet('SELECT name FROM characters WHERE id = ?', [characterId]))?.name : parsed.Caster;
  const about = { spell, caster, target: target.name, targetKind: target.kind, revived: false };
  const refusal = await revival.revivalRefusal(rite, target, { sessionId, characterId, casterIsPlayer: isPc, casterName: caster });
  if (refusal) return { type: 'spell_cast', success: false, level, slotConsumed: false, reason: refusal, ...about };
  const res = await castAnySpell(context, parsed, spell, level);
  if (!res?.success || res.countered) return { ...res, ...about };
  return { ...res, ...about, ...await landRevival(rite, target, { sessionId, characterId, choice: parsed?.Choice }) };
}

/** A revival spell that was cast: the dead return, unless their spirit will not (the DM plays a companion's). */
async function landRevival(rite, target, { sessionId, characterId, choice }) {
  const revival = await import('./revivalService.js');
  if (target.kind === 'companion' && /unwilling|refuse/i.test(String(choice || ''))) {
    await revival.noteUnwilling(target);
    return { unwilling: true };
  }
  await revival.returnToLife(sessionId, characterId, rite, target);
  return { revived: true };
}

/** The player's revival spell, held up by a Counterspell they then resisted: null for any other spell. */
export async function finishCounteredRevival(sessionId, effect) {
  const revival = await import('./revivalService.js');
  const rite = revival.revivalSpell(effect.spell);
  const target = rite && await revival.revivalTarget(sessionId, effect.casterId, effect.targets?.[0]);
  if (!target?.dead) return null;
  return { target: target.name, targetKind: target.kind, revived: false, ...await landRevival(rite, target, { sessionId, characterId: effect.casterId, choice: effect.choice }) };
}

async function castAnySpell(context, parsed, spell, level) {
  const sessionId = context.sessionId || null;
  const casterRaw = parsed?.Caster || null;
  const isPc = !casterRaw || /^(player|pc|character)$/i.test(String(casterRaw));
  const encounterSeq = sessionId ? await getCurrentEncounterSeq(sessionId) : null;
  const slotFail = (spent) => ({ type: 'spell_cast', spell, level, slotConsumed: false, success: false, reason: spent.reason, ...(spent.slotsMax != null ? { slotsMax: spent.slotsMax, slotsUsed: spent.slotsUsed, slotsRemaining: spent.slotsRemaining } : {}) });
  const slotOk = (spent) => (spent.consumed ? { slotsMax: spent.slotsMax, slotsUsed: spent.slotsUsed, slotsRemaining: spent.slotsRemaining } : {});
  // (1) Caster validity BEFORE gating (mirrors castCompanionSpell).
  let casterKind = 'player';
  let casterKey = null;
  let casterName = 'Player';
  let compId = null;
  let charRow = null;
  let compRow = null;
  if (isPc) {
    const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
    casterKey = await ledgerKeyForPlayer(context.characterId);
    charRow = await dbGet('SELECT * FROM characters WHERE id = ?', [context.characterId]);
    casterName = charRow?.name || 'Player';
  } else {
    compId = await findCompanionIdByName(context.characterId, casterRaw);
    if (!compId) return { type: 'spell_cast', success: false, reason: `unknown caster: ${casterRaw}` };
    compRow = await dbGet('SELECT * FROM companions WHERE id = ?', [compId]);
    if (!compRow || (!currentItemCast() && (compRow.progression_type !== 'class_based' || !compRow.companion_class))) {
      return { type: 'spell_cast', success: false, reason: 'not_a_caster', caster: casterRaw, spell };
    }
    const { ledgerKeyForCompanion } = await import('./turnLedgerService.js');
    casterKey = await ledgerKeyForCompanion({ id: compId, npc_id: compRow.npc_id });
    casterKind = 'companion';
    casterName = casterRaw;
  }
  // Combat item 8: an incapacitated caster cannot cast (actions and
  // reactions both blocked). Checked before the reaction branches,
  // so a refused reaction cast spends no slot and no reaction.
  if (await hasIncapacitatingCondition(isPc ? 'player' : 'companion', isPc ? context.characterId : compId)) {
    return { type: 'spell_cast', success: false, reason: `${casterName} is incapacitated and cannot take actions` };
  }
  // light-and-components: verbal, somatic and pouch/focus, before any
  // reaction, counter or slot is touched. A readied release paid already.
  const casterId = isPc ? context.characterId : compId;
  const freely = /^(true|yes|1)$/i.test(String(parsed?.Free || ''));
  const lifted = await liftedFor(casterKind, casterId, spell, level, freely);
  const parts = await checkSpellComponents(context.characterId, spell, { casterKind, casterId: isPc ? null : compId, level, free: freely });
  if (!parts.ok) return { ...componentRefusal(spell, level, parts), ...(isPc ? {} : { caster: casterName }) };
  const ess = await import('./enemySpellService.js');
  const info = lookupSpell(spell);
  // A reaction-only spell (Shield, Counterspell, …) implies Reaction="true".
  const reaction = parsed?.Reaction === true || parsed?.Reaction === 'true' || ess.isReactionOnlySpell(spell);
  // HB-EXHAUSTION-COIN: the player's own words must say they push past; the DM cannot spend it for them.
  const exhaustion = /^(true|yes|1)$/i.test(String(parsed?.Exhaustion || ''))
    && (!isPc || /exhaust|push(?:ing)? (?:past|beyond|through)|past (?:my|the) (?:limit|slot)/i.test(String(context.playerAction || '')));
  // (2) Reaction validity (catalog spells only; non-catalog tracks).
  const v = ess.validateReactionUsage(spell, reaction);
  if (!v.allowed) return { type: 'spell_cast', success: false, reason: v.reason, remedy: v.remedy };
  const reactionName = await ess.reactionNameFor(sessionId, encounterSeq, casterKey, casterName);
  // A reaction spell a feat gives has its own cast; otherwise the slot pays.
  const payReaction = async () => {
    const slots = await peekSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
    const own = await featFreeCast(casterKind, casterId, spell, level, { free: freely, slotsLeft: slots.ok ? slots.slotsRemaining : 0 });
    if (own?.refused) return { ok: false, reason: own.reason };
    return own?.free ? { ok: true, consumed: false, freeCast: { source: own.source, left: own.left, max: own.max } } : spendSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
  };
  if (reaction) {
    // (3) Reaction branches: budget checked before any spend.
    const rc = await ess.checkReaction(sessionId, encounterSeq, reactionName);
    if (!rc.allowed) return { type: 'spell_cast', success: false, reason: rc.reason, remedy: rc.remedy };
    const key = String(spell).toLowerCase();
    if (key === 'counterspell') {
      // mechanical-reactions item 2: arming checks the slot and the
      // reaction (above) but spends neither — both are spent when the
      // counter fires on the enemy cast it answers (firePartyCounter).
      const peek = await peekSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
      if (!peek.ok) return slotFail(peek);
      const prof = ess.partySpellProfile(casterKind, isPc ? charRow : compRow);
      ess.armPartyCounter(context, {
        item: currentItemCast()?.counter || null,
        counterspeller: casterName, dc: prof?.saveDc ?? null, targetName: parsed?.Target || null,
        deferred: true, level, casterRaw, isPc, compId, reactionName, encounterSeq, exhaustion,
      });
      return { type: 'spell_cast', spell, level, slotConsumed: false, success: true, counterArmed: true, dc: prof?.saveDc ?? null, note: 'the slot and reaction are spent when the counter fires on an enemy cast in this same message' };
    }
    // arcana-spells-feats: a roll already made is answered. The player's own is said with their die.
    if (key === 'moment of prescience' || key === 'reweave fate') {
      const mf = await import('./magicFeatService.js');
      if (key === 'moment of prescience' && isPc) return { type: 'spell_cast', success: false, reason: 'the player says Moment of Prescience with the die that failed ("4, moment of prescience"), or answers a hit with it when the engine asks' };
      const slots = await peekSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
      const own = await mf.featFreeCast(casterKind, casterId, spell, level, { free: freely, slotsLeft: slots.ok ? slots.slotsRemaining : 0, peek: true });
      if (!slots.ok && !own.free) return slotFail(slots);
      let spent = null;
      const pay = async () => { spent = await payReaction(); await ess.spendReaction(sessionId, encounterSeq, reactionName); };
      const r = key === 'reweave fate' ? await mf.reweaveOther(context, parsed?.Target || casterName, { level, pay }) : await mf.momentForCompanion(context, { kind: 'companion', id: compId, name: casterName }, { level, pay });
      return { type: 'spell_cast', spell, level, slotConsumed: !!spent?.consumed, ...r, ...(spent ? slotOk(spent) : {}) };
    }
    if (key === 'shield') {
      const spent = await payReaction();
      if (!spent.ok) return slotFail(spent);
      await ess.setShield(sessionId, encounterSeq, casterKey);
      await ess.spendReaction(sessionId, encounterSeq, reactionName);
      return { type: 'spell_cast', spell, level, slotConsumed: spent.consumed, success: true, shieldSet: true, ...slotOk(spent) };
    }
    if (['absorb elements', 'hellish rebuke', 'backlash'].includes(key)) {
      // Availability peek first: a slot refusal must not eat the
      // last-damage record the trio would answer.
      const peek = await peekSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
      // A species spell (the Infernal legacy's Hellish Rebuke) has its free
      // cast as a reaction too: asked for, or used when no slot is left.
      const reactorId = isPc ? context.characterId : compId;
      const freeOpts = { free: parsed?.Free === true || parsed?.Free === 'true', slotsLeft: peek.ok ? peek.slotsRemaining : 0, kind: casterKind };
      const { speciesFreeCast } = await import('./speciesMagicService.js');
      const free = await speciesFreeCast(reactorId, spell, level, { ...freeOpts, peek: true });
      const own = free.free || free.refused ? null : await featFreeCast(casterKind, casterId, spell, level, { ...freeOpts, peek: true });
      if (free.refused) return { type: 'spell_cast', spell, level, slotConsumed: false, success: false, reason: free.reason };
      if (!free.free && !own?.free && !peek.ok) return slotFail(peek);
      const reactor = { kind: casterKind, id: reactorId, key: casterKey, name: casterName };
      const trio = await ess.resolveTrioReaction(sessionId, encounterSeq, reactor, spell, level, { dc: parsed?.Dc != null ? Number(parsed.Dc) : null, sessionCharacterId: context.characterId, speciesCast: !!free.free });
      if (trio.success === false) return { type: 'spell_cast', success: false, reason: trio.reason, remedy: trio.remedy };
      let spent;
      if (free.free) {
        await speciesFreeCast(reactorId, spell, level, freeOpts);
        spent = { ok: true, consumed: false, freeCast: { source: free.source, left: free.left, max: free.max } };
      } else {
        spent = await payReaction();
        if (!spent.ok) return slotFail(spent);
      }
      await ess.spendReaction(sessionId, encounterSeq, reactionName);
      const { type: _trioType, ...trioRest } = trio;
      return { type: 'spell_cast', spell, level, slotConsumed: spent.consumed, ...trioRest, success: true, ...(spent.freeCast ? { freeCast: spent.freeCast } : slotOk(spent)) };
    }
    // Generic reaction spells: slot + reaction, effects DM-narrated.
    const spent = await payReaction();
    if (!spent.ok) return slotFail(spent);
    await ess.spendReaction(sessionId, encounterSeq, reactionName);
    return { type: 'spell_cast', spell, level, slotConsumed: spent.consumed, success: true, tracking: true, note: 'reaction spell effects are DM-narrated (not wired)', ...slotOk(spent) };
  }
  // (4) Non-reaction: target parsing + handler-level refusals BEFORE economy.
  const targets = [];
  if (parsed?.Target) targets.push(String(parsed.Target));
  if (parsed?.Targets) {
    for (const t of String(parsed.Targets).split(',')) {
      const n = t.trim();
      if (n) targets.push(n);
    }
  }
  const deduped = dedupeNames(targets);
  // Combat item 8: a charmed caster cannot target the charmer with a
  // harmful spell. Resolved targets only (unresolved names fall
  // through to the resolver's own unknown-target handling); skipped
  // outside an encounter, where targets are not engine-resolved.
  if (sessionId && encounterSeq && deduped.length) {
    const charmer = await charmerFor(isPc ? 'player' : 'companion', isPc ? context.characterId : compId);
    if (charmer && spellIsHarmful(spell)) {
      const pcNameRow = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [context.characterId]).catch(() => null);
      for (const t of deduped) {
        let tKind = null;
        let tId = null;
        if (isPlayerRef(t, pcNameRow?.name, pcNameRow?.nickname)) {
          tKind = 'player'; tId = context.characterId;
        } else {
          const tCompId = await findCompanionIdByName(context.characterId, t).catch(() => null);
          if (tCompId) { tKind = 'companion'; tId = tCompId; }
          else {
            const tEnemy = await findActiveEnemy(sessionId, encounterSeq, t).catch(() => null);
            if (tEnemy) { tKind = 'enemy'; tId = tEnemy.id; }
          }
        }
        if (tKind && charmer.kind === tKind && Number(charmer.id) === Number(tId)) {
          return { type: 'spell_cast', success: false, reason: `${casterName} is charmed by ${charmer.name || 'the target'} and cannot target them with harmful spells` };
        }
      }
    }
  }
  const spellKey = String(spell).toLowerCase();
  // arcana-subclasses: what the caster's subclass does to the spell as it is cast. The slot stays the one named.
  const own = await import('./arcanaSubclassService.js');
  // A spell out of an item is nobody's own: no subclass shapes it.
  const item = currentItemCast();
  const boost = item ? null : await own.castBoost(casterKind, casterId, spell, level, parsed?.Boost);
  if (boost?.reason) return { type: 'spell_cast', spell, level, slotConsumed: false, success: false, reason: boost.reason };
  if (boost?.needsSlot && freely) return { type: 'spell_cast', spell, level, slotConsumed: false, success: false, reason: `${boost.name} answers a spell cast with a slot, not a free one` };
  const counts = boost?.level ?? level;
  if (spellKey === 'magic missile' && deduped.length > 1) {
    return { type: 'spell_cast', success: false, reason: 'party Magic Missile cannot split across distinct targets through the single reported total', remedy: 'Cast separately at each target, or name one target (repeat it for extra darts).' };
  }
  if (spellKey === 'hold person' && deduped.length > 1) {
    const allowed = 1 + Math.max(0, counts - 2);
    if (deduped.length > allowed) {
      return { type: 'spell_cast', success: false, reason: `Hold Person at level ${counts} targets at most ${allowed} target${allowed === 1 ? '' : 's'}, not ${deduped.length} targets`, remedy: `Upcast to level ${level + (deduped.length - allowed)} or drop targets.` };
    }
  }
  // arcana-spells-feats: how many a spell reaches, who it cannot be laid on, and whom its save does not touch.
  const active = await import('./activeSpellService.js');
  const set = await active.beforeSpell({ ...context, choice: parsed?.Choice || null }, { spell, level: counts, targets: deduped, casterName });
  if (set.refuse) return { type: 'spell_cast', spell, level, slotConsumed: false, success: false, reason: set.refuse, ...(set.remedy ? { remedy: set.remedy } : {}) };
  deduped.splice(0, deduped.length, ...set.targets);
  const tls = await import('./turnLedgerService.js');
  // (5) Identity gating (member-only; non-members pass ungated).
  const gate = await tls.checkSpellIdentity(sessionId, encounterSeq, casterKey);
  if (!gate.allowed) return { type: 'spell_cast', success: false, reason: gate.reason, remedy: gate.remedy };
  // (6) Economy (catalog castTime is the authority).
  const asBonus = /^(true|yes|1)$/i.test(String(parsed?.Bonus || ''));
  let quick = await (await import('./magicFeatService.js')).castTimeFor(casterKind, casterId, spell, asBonus);
  const part = item ? null : await own.castPartOf(sessionId, encounterSeq, casterKind, casterId, casterKey, spell, level, { bonus: asBonus });
  if (part?.castTime || part?.reason) quick = part;
  const folded = part?.part && !part.blocked ? part : null;
  if (quick?.reason) return { type: 'spell_cast', success: false, reason: quick.reason };
  const castTime = item?.castTime || quick?.castTime || info?.castTime || 'action';
  // HOMEBREW Spellrazor Style: a touch cantrip beside a dagger attack is part
  // of that Attack action, and costs no action of its own.
  const mfs = await import('./martialFeatService.js');
  const casterRow = isPc ? charRow : compRow;
  const inAttack = item?.free || /^(1 )?action$/i.test(castTime) && await mfs.cantripInAttackAction(sessionId, encounterSeq, casterKind, casterRow, casterKey, spell, deduped);
  const econ = inAttack || folded ? { allowed: true } : await tls.checkSpellEconomy(sessionId, encounterSeq, casterKey, { castTime, level: item ? 0 : level });
  if (!econ.allowed) return { type: 'spell_cast', success: false, reason: econ.reason, remedy: econ.remedy };
  // (6b) repo-check-fixes-spells item 9: a missing costly/consumed
  // material refuses here, before a counter or slot is touched. The
  // cast below (castSpell) re-checks and spends it.
  const materialGate = await checkSpellMaterial(context.characterId, spell, lifted);
  if (!materialGate.ok) return { type: 'spell_cast', componentRefusal: true, spell, level, slotConsumed: false, success: false, reason: materialGate.reason, remedy: materialGate.remedy };
  // Total cover: a harmful spell reaches nobody behind it, whether aimed or caught in a blast.
  if (sessionId && encounterSeq && deduped.length && spellIsHarmful(spell)) {
    const walled = [];
    for (const t of deduped) if ((await findActiveEnemy(sessionId, encounterSeq, t))?.cover === 'full') walled.push(t);
    if (walled.length === deduped.length) return { type: 'spell_cast', spell, level, slotConsumed: false, success: false, reason: `${walled.join(' and ')} ${walled.length === 1 ? 'is' : 'are'} behind total cover and cannot be reached` };
    for (const t of walled) deduped.splice(deduped.indexOf(t), 1);
    if (walled.length) await ess.pushDmNotice(sessionId, `${walled.join(' and ')} ${walled.length === 1 ? 'is' : 'are'} behind total cover: ${spell} does not reach them.`);
    if (walled.length && parsed?.Target && walled.includes(String(parsed.Target))) parsed = { ...parsed, Target: deduped[0] };
  }
  // (6c) Q15: the player hears who an area spell would catch before a slot goes.
  if (isPc) {
    const { warnFirst } = await import('./blastService.js');
    const warning = await warnFirst(sessionId, encounterSeq, casterKey, spell, deduped);
    if (warning) return { ...warning, level };
  }
  // (6d) Power Word Pain: a Constitution save before any spell; a failure wastes the action and keeps the slot.
  const pain = await active.painBeforeCasting(context, { kind: casterKind, id: isPc ? context.characterId : compId, name: casterName }, spell);
  if (pain) {
    const peek = await peekSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
    if (!peek.ok) return slotFail(peek);
    if (pain.player) {
      const spent = await spendSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
      await tls.spendSpellEconomy(sessionId, encounterSeq, casterKey, { castTime, level, spellName: spell });
      await ess.postPendingSave(sessionId, context.characterId, 'Constitution', pain.dc, 'pendingCounteredCast', { spell, level, effectiveLevel: counts, casterKind: 'player', casterId: context.characterId, casterKey, casterName, targets: deduped, skipTargets: !!set.skipTargets, plan: set.plan, castTime, choice: parsed?.Choice || null, pain: true, ...(spent.beyond != null ? { beyond: true } : {}) });
      return { type: 'spell_cast', spell, level, slotConsumed: spent.consumed, success: true, countered: 'pending', pain: true, house: true, line: `The pain claws at you as you start on ${spell}.`, fact: `${casterName} must make a Constitution save before ${spell} can be cast; the engine has asked. Do not narrate the spell yet`, ...slotOk(spent) };
    }
    if (!pain.success) {
      await tls.spendSpellEconomy(sessionId, encounterSeq, casterKey, { castTime, level, spellName: spell });
      return { type: 'spell_cast', caster: casterName, spell, level, slotConsumed: false, success: true, countered: true, pain: true, house: true, line: `${casterName} starts on ${spell}, and the pain breaks it off.`, fact: `${casterName}'s ${spell} failed: the action is wasted, the slot is not` };
    }
  }
  // (7) Armed enemy counter — after gating, so a counter never
  // launders an illegal off-turn cast. Slot peek first so a slot
  // refusal never eats an armed counter.
  // A casting nobody can see or hear gives a counterspeller nothing to answer.
  if (sessionId && encounterSeq && !lifted?.unseen) {
    const counter = await ess.takeEnemyCounter(sessionId, encounterSeq, casterName);
    if (counter) {
      const rearm = async () => ess.armEnemyCounter(sessionId, encounterSeq, { ...counter });
      if (counter.dc == null) {
        await rearm();
      } else {
        // Caster slot peek first, so a slot refusal never eats the
        // armed counter (and never makes the counterspeller pay).
        const peek = await peekSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
        if (!peek.ok) {
          await rearm();
          return slotFail(peek);
        }
        // mechanical-reactions item 2: the counter's own slot and the
        // counterspeller's reaction are spent now, when it fires — not
        // when it was armed. A counterspeller who can no longer pay
        // (reaction used, slot gone) does not fire; the cast goes on.
        const fired = await ess.fireEnemyCounter(sessionId, encounterSeq, counter);
        if (fired.fired && isPc) {
          // The slot is reserved at declaration: a made save completes
          // the cast without a second spend, a failed save refunds it.
          const spent = await spendSpellSlot(context.characterId, casterRaw, isPc, compId, level, { exhaustion });
          await tls.spendSpellEconomy(sessionId, encounterSeq, casterKey, { castTime, level, spellName: spell });
          await boost?.commit({ slotConsumed: true });
          const effect = { spell, level, effectiveLevel: counts, casterKind: 'player', casterId: context.characterId, casterKey, casterName, targets: deduped, skipTargets: !!set.skipTargets, plan: set.plan, castTime, choice: parsed?.Choice || null, ...(item ? { item: { item: item.item, spell, dc: item.dc, mod: item.mod, pb: item.pb } } : {}), ...(spent.beyond != null ? { beyond: true } : {}) };
          await ess.postPendingSave(sessionId, context.characterId, 'Constitution', counter.dc, 'pendingCounteredCast', effect);
          await ess.pushDmNotice(sessionId, `Ask ${casterName} for a Constitution save vs counterspell DC ${counter.dc} — ${spell} completes on a success; on a failure it has no effect and its slot is not expended.`);
          return { type: 'spell_cast', spell, level, slotConsumed: spent.consumed, success: true, countered: 'pending', counterspeller: counter.enemyName, ...slotOk(spent) };
        }
        if (fired.fired) {
          const save = await ess.rollCompanionSave(sessionId, context.characterId, casterName, 'con', counter.dc, spell);
          if (!save.success) {
            // mechanical-reactions item 2 (2024 PHB Counterspell): the
            // action is wasted, but the slot isn't expended.
            await tls.spendSpellEconomy(sessionId, encounterSeq, casterKey, { castTime, level, spellName: spell });
            return { type: 'spell_cast', spell, level, slotConsumed: false, success: true, countered: true, counterspeller: counter.enemyName, slotsMax: peek.slotsMax ?? null, slotsUsed: peek.slotsUsed ?? null, slotsRemaining: peek.slotsRemaining ?? null };
          }
          // Save made: counter spent, cast proceeds below.
        }
      }
    }
  }
  // (8) Cast (slot spent inside; targets looped, conditions applied).
  let res = await castSpell(context.characterId, spell, level, {
    caster: casterRaw, target: deduped[0] || null,
    targets: deduped.length ? deduped : null, skipTargets: !!set.skipTargets,
    choice: parsed?.Choice || null, sessionId: sessionId || null, exhaustion, effectiveLevel: counts, paidBy: item ? { source: item.item } : folded?.paid || null,
    free: parsed?.Free === true || /^(true|yes|1)$/i.test(String(parsed?.Free || '')),
    pact: parsed?.Pact === true || /^(true|yes|1)$/i.test(String(parsed?.Pact || '')),
  });
  if (res && res.success) {
    if (folded) await folded.pay();
    await boost?.commit(res);
    if (boost) { res.boost = boost.name; if (boost.two) res.two = true; }
    if (!inAttack && !folded) await tls.spendSpellEconomy(sessionId, encounterSeq, casterKey, { castTime, level: item ? 0 : level, spellName: spell });
    if (sessionId) await quick?.pay();
    if (lifted?.unseen) res.unseen = true;
    if (sessionId && spellEffectSpec(spell, { slotLevel: counts, casterLevel: 1 })?.kind === 'damage') await (await import('./arcanaItemService.js')).runeSpent(sessionId, casterKind, casterId);
    try { await mfs.noteSpell(sessionId, encounterSeq, casterKind, casterRow, casterKey, spell, deduped, inAttack); }
    catch (e) { console.error('[spellCast] martial feat note failed:', e.message); }
    res = await leaveBehind(context, { casterKind, casterId: isPc ? context.characterId : compId, casterKey, casterName, spell, level: res.level ?? level, targets: deduped, plan: set.plan, choice: parsed?.Choice || null, res });
    try {
      const { catchFriends } = await import('./blastService.js');
      const said = await catchFriends({ sessionId, encounterSeq, characterId: context.characterId, casterKind, casterKey, casterName, casterRow, spell, level: counts, targets: deduped });
      if (said.length) return { ...res, house: true, line: [res.line, ...said].filter(Boolean).join(' '), fact: [res.fact, `${casterName}'s ${spell}: ${said.join(' ')}`].filter(Boolean).join(' ') };
    } catch (e) { console.error('[spellCast] friends in the area failed:', e.message); }
  }
  return res;
}

registerMarkerHandler('SPELL_CAST', async (parsed, context) => {
  if (!context?.characterId) return null;
  try {
    // The hero named by name or nickname is the player (it used to be "unknown caster").
    if (parsed?.Caster) {
      const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [context.characterId]);
      if (isPlayerRef(parsed.Caster, pc?.name, pc?.nickname)) parsed = { ...parsed, Caster: 'Player' };
    }
    const spell = parsed?.Spell;
    // A Level left out, or lower than the spell itself, is the spell's own level: a slot is never skipped over a missing number.
    const level = Math.max(Number(parsed?.Level) || 0, parsed?.Ready === true || parsed?.Ready === 'true' ? 0 : Number(lookupSpell(spell)?.level) || 0);
    if (!spell) return null;
    let res;
    if (parsed?.Ready === true || parsed?.Ready === 'true') {
      res = await releaseReadiedSpell(context, parsed, spell, level);
    } else {
      res = await castPartySpell(context, parsed, spell, level);
    }
    // Hide v2 (audit item 4): casting a spell with a Verbal
    // component ends hidden — the book's invisibility-end rule.
    // Best-effort: a cast result is never broken by this clear.
    if (res?.success) {
      try {
        const info = lookupSpell(spell);
        if (info?.components?.includes('V') && !res.unseen && context.sessionId) {
          const enc = await getCurrentEncounterSeq(context.sessionId);
          if (enc) {
            const { getEntry, clearField } = await import('./actionStateService.js');
            const { ledgerKeyForPlayer, ledgerKeyForCompanion } = await import('./turnLedgerService.js');
            const casterRaw = parsed?.Caster;
            let casterKey = null;
            let whose = { kind: 'player', id: context.characterId };
            if (!casterRaw || /^(player|pc|character)$/i.test(String(casterRaw))) {
              casterKey = await ledgerKeyForPlayer(context.characterId);
            } else {
              const { findCompanionIdByName } = await import('./conditionService.js');
              const compId = await findCompanionIdByName(context.characterId, String(casterRaw));
              if (compId) {
                whose = { kind: 'companion', id: compId };
                const compRow = await dbGet('SELECT npc_id FROM companions WHERE id = ?', [compId]);
                if (compRow) casterKey = await ledgerKeyForCompanion({ id: compId, npc_id: compRow.npc_id });
              }
            }
            const { staysHidden } = await import('./magicFeatService.js');
            if (casterKey && (await getEntry(context.sessionId, enc, casterKey)).hidden && !(await staysHidden(context.sessionId, whose.kind, whose.id))) {
              await clearField(context.sessionId, enc, casterKey, 'hidden');
            }
          }
        }
      } catch { /* verbal-clear never breaks a cast */ }
    }
    // loot-systems-review LQ4: what clung to somebody lets go.
    if (res?.success && !res.countered && !res.counterArmed && /^remove curse$/i.test(String(spell).trim())) {
      const { liftCurses } = await import('./magicItemDiscoveryService.js');
      res.lifted = await liftCurses(context.characterId);
    }
    // Q41: the Summon spells bring their spirit with them, and Battle Familiar its familiar.
    if (res?.success && !res.countered && !res.counterArmed && !(parsed?.Reaction) && context.sessionId) {
      const { isSpiritSpell, summonSpirit, callBattleFamiliar } = await import('./summonService.js');
      if (/^battle familiar$/i.test(String(spell).trim())) res.summoned = await callBattleFamiliar(context, { caster: parsed?.Caster, level: res.level ?? level, choice: parsed?.Choice || parsed?.Target, slot: !!res.slotConsumed });
      if (isSpiritSpell(spell)) res.summoned = await summonSpirit(context, { spell, caster: parsed?.Caster, level: res.level ?? level, choice: parsed?.Choice || parsed?.Target, slot: !!res.slotConsumed, two: !!res.two });
    }
    // light-and-components: Light, Daylight, Continual Flame and Darkvision
    // change what the party sees.
    if (res?.success && !res.countered && !res.counterArmed) {
      try {
        const { noteSpellLight } = await import('./lightService.js');
        await noteSpellLight(context.characterId, spell, parsed?.Target || parsed?.Caster || null);
      } catch (e) { console.error('[spellCastService] spell light failed:', e.message); }
    }
    return res;
  } catch (e) {
    console.error('[spellCastService] SPELL_CAST handler failed:', e.message);
    return null;
  }
});

// F5 surfacing — the Wild Magic report marker. A PC offer (see
// runWildMagicHook) is a question the player answers on a later turn:
// the DM asks for the roll, the player reports it, and the DM emits
// [WILD_MAGIC_REPORT: D20=<roll>] (or D100=<roll> for a Tides of Chaos
// forced roll). This handler spends NO slot and casts NOTHING — it
// only feeds the reported die into the hook the offer already opened,
// then stashes the outcome on the same SPELL EFFECT channel as a cast.
// Refuses fail-closed: no pending offer, no roll reported, or an
// out-of-range die leaves the offer standing for a correct report.
registerMarkerHandler('WILD_MAGIC_REPORT', async (parsed, context) => {
  if (!context?.characterId || !context?.sessionId) return null;
  try {
    const sessionId = parseInt(context.sessionId);
    const { cfg } = await readSessionCfg(sessionId);
    const offer = cfg.pendingWildMagicOffer || null;
    if (!offer) return { type: 'wild_magic_report', success: false, reason: 'no_pending_wild_magic_offer' };
    const d20Raw = parsed?.D20 != null ? Number(parsed.D20) : null;
    const d100Raw = parsed?.D100 != null ? Number(parsed.D100) : null;
    const d100SecondRaw = parsed?.D100Second != null ? Number(parsed.D100Second) : null;
    // The dice of the row itself: as many as were asked for, each as the die can show it.
    const row = offer.row ? surgeRowForRange(offer.row) : null;
    const dice = String(parsed?.Dice ?? '').split(/[^\d]+/).filter(Boolean).map(Number);
    if (row) {
      const wants = surgeDice(row, { creatures: (offer.targets || []).length, dice: offer.dice || [] }).slice((offer.dice || []).length);
      if (dice.length !== wants.length || dice.some((d, i) => d < 1 || d > wants[i])) {
        return { type: 'wild_magic_report', success: false, reason: `the player still rolls ${wants.map((s) => `d${s}`).join(', ')} for this, one number for each die` };
      }
    }
    if (d20Raw == null && d100Raw == null && !row) {
      return { type: 'wild_magic_report', success: false, reason: 'no_roll_reported' };
    }
    if (d20Raw != null && (!Number.isFinite(d20Raw) || d20Raw < 1 || d20Raw > 20)) {
      return { type: 'wild_magic_report', success: false, reason: 'invalid_d20' };
    }
    if (d100Raw != null && (!Number.isFinite(d100Raw) || d100Raw < 1 || d100Raw > 100)) {
      return { type: 'wild_magic_report', success: false, reason: 'invalid_d100' };
    }
    if (d100SecondRaw != null && (!Number.isFinite(d100SecondRaw) || d100SecondRaw < 1 || d100SecondRaw > 100)) {
      return { type: 'wild_magic_report', success: false, reason: 'invalid_d100' };
    }
    const isPc = offer.casterKind !== 'companion';
    // The player's dice come from the player: a number they never sent leaves the offer standing.
    if (isPc && !(await playerSaid(context, [d20Raw, d100Raw, d100SecondRaw, ...dice].filter((n) => n != null)))) {
      return { type: 'wild_magic_report', success: false, reason: 'the player has not sent that number: ask them to roll, and report only what they say' };
    }
    const casterRow = isPc
      ? await dbGet('SELECT * FROM characters WHERE id = ?', [offer.casterId])
      : await dbGet('SELECT * FROM companions WHERE id = ?', [offer.casterId]);
    if (!casterRow) return { type: 'wild_magic_report', success: false, reason: 'unknown caster' };
    const choiceIndex = parsed?.Choice != null ? (Number(parsed.Choice) === 2 ? 1 : 0) : undefined;
    const hookOpts = {
      d20Roll: d20Raw ?? offer.d20 ?? null, d100Roll: d100Raw,
      ...(row ? { settledRow: row, settledD100: offer.d100 ?? null, surgeDice: [...(offer.dice || []), ...dice], targets: offer.targets || [] } : {}),
      rollAgain: !!offer.again,
      d100Rolls: (d100Raw != null && d100SecondRaw != null) ? [d100Raw, d100SecondRaw] : null,
      tableChoiceIndex: choiceIndex,
      tidesOfChaos: !!offer.forced,
      reportingOffer: true,
    };
    const wildMagic = await runWildMagicHook({
      sessionId, characterId: context.characterId, casterKind: offer.casterKind,
      casterRow, casterName: offer.casterName, spellName: offer.spellName,
      slotLevel: offer.slotLevel, isPc, opts: hookOpts,
    });
    // The report answers the offer — consume it either way (a 19 is
    // an answer too). The triggered row, when there is one, stashes
    // on the same channel as a cast's own surge.
    try {
      const { cfg: freshCfg } = await readSessionCfg(sessionId);
      if (!wildMagic?.offered) delete freshCfg.pendingWildMagicOffer; // the next die is asked for already
      // Drop the now-stale offer line from the pending spell-effects
      // block, so the DM is not asked for the same roll twice.
      if (Array.isArray(freshCfg.recentSpellEffects)) {
        freshCfg.recentSpellEffects = freshCfg.recentSpellEffects.filter(
          (o) => !(o && o.kind === 'wild_magic' && o.offered && o.spell === offer.spellName)
        );
      }
      await writeSessionCfg(sessionId, freshCfg);
    } catch { /* best-effort */ }
    await stashPostCastHookOutcomes(sessionId, offer.spellName, offer.casterName, { life: null, wildMagic });
    return { type: 'wild_magic_report', success: true, caster: offer.casterName, spell: offer.spellName, wildMagic };
  } catch (e) {
    console.error('[spellCastService] WILD_MAGIC_REPORT handler failed:', e.message);
    return { type: 'wild_magic_report', success: false, reason: `wild_magic_report_failed: ${e.message}` };
  }
});

export default { castSpell, castCompanionSpell, resolveSpellSave, getPendingSpellEffect, resolveReportedSpellEffect, formatSpellEffectBlock, enemySaveModifier, stashSpellEffectOutcome, spellIsHarmful, runPostCastHooks, runWildMagicHook, restoreSpellSlot, lifeHealingForCast, preserveLifePoolFor, maxedHealingTotal };

