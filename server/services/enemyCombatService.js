/**
 * Enemy Combat Service (Structural #8: P3-A).
 * Server-side enemy HP + enemy turn resolution. The server rolls enemy
 * attacks via rng.js — the AI narrates but does not decide the outcome.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { changeFacts, readFacts } from './combatFactsService.js';
import { roll, rollD20 } from '../utils/rng.js';
import { safeParse } from '../utils/safeParse.js';
import { applyHpChange } from './characterHpService.js';
import { getConditions, conditionDefenseEffects, conditionAttackEffects, banePenalty, slowAcPenalty } from './conditionService.js';
import { damageAdjustmentFor } from './bestiaryLookupService.js';
import { woundOf, woundFact } from './woundService.js';
import { rollCritical } from './combatHouseRules.js';
import { enemyCritThreshold } from './partyAttackService.js'; // Mechanics hooks D5: DM-declared enemy crit threshold (function declaration — safe across the partyAttackService <-> enemyCombatService import cycle, called only at runtime)

export function parseDamageDice(diceStr) {
  if (!diceStr || typeof diceStr !== 'string') return null;
  const m = diceStr.trim().match(/^(\d+)d(\d+)([+-]\d+)?$/i);
  if (!m) return null;
  return { count: parseInt(m[1], 10), sides: parseInt(m[2], 10), modifier: m[3] ? parseInt(m[3], 10) : 0 };
}

export function parseEnemyStats(enemiesString) {
  if (!enemiesString || typeof enemiesString !== 'string') return [];
  const enemies = [], parts = [];
  let depth = 0, current = '';
  for (const ch of enemiesString) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(current.trim()); current = ''; }
    else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  const DEF = { maxHp: 10, armorClass: 12, attackBonus: 3, damageDice: '1d6', dexMod: 0 };
  for (const part of parts) {
    const m = part.match(/^(.+?)\s*\((.+)\)\s*$/);
    if (!m) { if (part) enemies.push({ name: part, ...DEF }); continue; }
    const name = m[1].trim(), s = m[2], stats = { ...DEF };
    const hp = s.match(/HP\s+(\d+)/i); if (hp) stats.maxHp = parseInt(hp[1], 10);
    const ac = s.match(/AC\s+(\d+)/i); if (ac) stats.armorClass = parseInt(ac[1], 10);
    const atk = s.match(/ATK\s+([+-]?\d+)/i); if (atk) stats.attackBonus = parseInt(atk[1], 10);
    const dmg = s.match(/DMG\s+([\dd+-]+)/i); if (dmg && parseDamageDice(dmg[1])) stats.damageDice = dmg[1];
    const dex = s.match(/DEX\s+([+-]?\d+)/i); if (dex) stats.dexMod = parseInt(dex[1], 10);
    if (name) enemies.push({ name, ...stats });
  }
  return enemies;
}

export async function createEncounterEnemies(sessionId, encounterSeq, enemies) {
  const created = [];
  for (const e of enemies) {
    const r = await dbRun(
      `INSERT INTO combat_enemies (session_id, encounter_seq, name, max_hp, current_hp, armor_class, attack_bonus, damage_dice, dex_mod, status, stats_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      [sessionId, encounterSeq, e.name, e.maxHp, e.maxHp, e.armorClass, e.attackBonus, e.damageDice, e.dexMod, e.statsJson || null]);
    // Q22: somebody met before comes as they are, wounds and all.
    if (e.recall) await (await import('./enemyRecordService.js')).applyRecall(Number(r.lastInsertRowid), e.recall);
    created.push({ id: Number(r.lastInsertRowid), sessionId, encounterSeq, name: e.name,
      maxHp: e.maxHp, currentHp: e.maxHp, armorClass: e.armorClass,
      attackBonus: e.attackBonus, damageDice: e.damageDice, dexMod: e.dexMod, status: 'active',
      statsJson: e.statsJson || null });
  }
  return created;
}

export async function getNextEncounterSeq(sessionId) {
  const row = await dbGet('SELECT COALESCE(MAX(encounter_seq), 0) AS m FROM combat_enemies WHERE session_id = ?', [sessionId]);
  return (row?.m || 0) + 1;
}

export async function findActiveEnemy(sessionId, encounterSeq, enemyName) {
  return dbGet(
    `SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' AND LOWER(name) = LOWER(?) LIMIT 1`,
    [sessionId, encounterSeq, enemyName]);
}

export async function applyDamageToEnemy(sessionId, encounterSeq, enemyName, amount, opts = {}) {
  const enemy = await findActiveEnemy(sessionId, encounterSeq, enemyName);
  if (!enemy) return null;
  const rawDamage = Math.max(0, Math.trunc(amount) || 0);
  // Step 1 (v1.0.194): resistances / vulnerabilities / immunities from
  // the COMBAT_START statblock snapshot, for TYPED damage only. The
  // weapon and spell paths pass their damage type (+ whether it is
  // magical); untyped ENEMY_DAMAGE markers carry no type and apply
  // exactly as before — a stated approximation.
  let adjustment = null;
  let damage = rawDamage;
  // Burning oil (DMG): somebody splashed with it takes 5 more from the next fire.
  if (rawDamage > 0 && String(opts?.damageType || '').toLowerCase() === 'fire') {
    const who = String(enemy.name).toLowerCase();
    if (((await readFacts(sessionId, encounterSeq)).oiled || []).includes(who)) {
      damage += 5;
      await changeFacts(sessionId, encounterSeq, (f) => { f.oiled = f.oiled.filter((n) => n !== who); });
    }
  }
  // Go to Ground: a hit by an attack, halved before anything it resists. `halve`: the rest of the same blow.
  const halved = damage > 0 && (!!opts.halve || (!!opts.attack && await (await import('./creatureTraitService.js')).goesToGround(sessionId, encounterSeq, enemy)));
  if (halved) damage = Math.floor(damage / 2);
  if (damage > 0 && opts?.damageType) {
    const snap = safeParse(enemy.stats_json, null);
    adjustment = snap ? damageAdjustmentFor(snap, opts.damageType, { magical: !!opts.magical }) : null;
    if (adjustment?.immune) damage = 0;
    else {
      if (adjustment?.resistant && !opts.ignoreResistance) damage = Math.floor(damage / 2);
      if (adjustment?.vulnerable) damage = damage * 2;
    }
  }
  // A running spell on it: Invulnerability, Iron Body.
  if (damage > 0) {
    const { spellTurnsDamage, spellResists } = await import('./activeSpellService.js');
    const turned = await spellTurnsDamage('enemy', enemy.id, opts?.damageType, sessionId);
    if (turned) { damage = 0; adjustment = { immune: true, label: `immune (${turned})` }; }
    else if (!opts.ignoreResistance && !adjustment?.resistant && await spellResists('enemy', enemy.id, opts?.damageType, sessionId)) { damage = Math.floor(damage / 2); adjustment = { ...(adjustment || {}), resistant: true, label: 'resistant (Iron Body)' }; }
  }
  const resisted = opts.ignoreResistance && adjustment?.resistant && !adjustment.vulnerable ? null : adjustment?.label || null;
  const damageAdjustment = halved && resisted !== 'immune' ? [resisted, 'Go to Ground'].filter(Boolean).join(' + ') : resisted;
  if (damage === 0) return { type: 'enemy_damage', enemyName: enemy.name, enemyId: enemy.id, damageDealt: 0, rawDamage, damageAdjustment, halved, currentHp: enemy.current_hp, maxHp: enemy.max_hp, status: enemy.status, killed: false, wound: woundOf(enemy)?.word ?? null, woundFact: woundFact(enemy) };
  const newHp = Math.max(0, enemy.current_hp - damage);
  // Q17: a melee blow that drops it may leave it out cold instead of dead.
  // Dueling Ground: a duelist who falls is out cold and Stable, never dead.
  const caught = newHp === 0 ? await (await import('./activeSpellService.js')).duelCatch('enemy', enemy.id) : null;
  const knockedOut = newHp === 0 && (!!opts.knockout || !!caught);
  const killed = newHp === 0 && !knockedOut;
  await dbRun('UPDATE combat_enemies SET current_hp = ?, status = ?, out_reason = ? WHERE id = ?', [newHp, killed ? 'dead' : knockedOut ? 'settled' : 'active', knockedOut ? 'unconscious' : null, enemy.id]);
  if (newHp > 0) await (await import('./arcanaSubclassService.js')).subclassHurt(sessionId, encounterSeq, enemy.id, { byPlayer: !!opts.byPlayer || opts.attacker?.kind === 'player' });
  // Combat Pipeline #8: Death is an event, not just a flag
  let deathEvent = null;
  if (killed) {
    deathEvent = await recordDeathEvent(sessionId, encounterSeq, enemy).catch(() => null);
  }
  return { type: 'enemy_damage', enemyName: enemy.name, enemyId: enemy.id, damageDealt: damage, rawDamage, damageAdjustment, halved, currentHp: newHp, maxHp: enemy.max_hp,
    status: killed ? 'dead' : knockedOut ? 'settled' : 'active', killed, ...(knockedOut ? { knockedOut } : {}), bloodied: !killed && newHp <= enemy.max_hp / 2, deathEvent,
    wound: woundOf({ ...enemy, current_hp: newHp })?.word ?? null, woundFact: woundFact({ ...enemy, current_hp: newHp }) };
}

export function getCoverAcBonus(cover) {
  const c = (cover || 'none').toLowerCase();
  if (c === 'half') return 2;
  if (c === 'three-quarters' || c === 'three_quarters') return 5;
  return 0;
}

/**
 * Record a death event (Combat Pipeline #8).
 * Death is an event that triggers loot (#9) and XP (#10).
 */
export async function recordDeathEvent(sessionId, encounterSeq, enemy, killedBy = null) {
  // Look up XP from bestiary
  let xpValue = 0;
  try {
    const { lookupBestiary } = await import('./bestiaryService.js');
    const entry = await lookupBestiary(enemy.name);
    if (entry) xpValue = entry.xp_value || 0;
  } catch (e) { /* best-effort */ }
  const r = await dbRun(
    `INSERT INTO combat_death_events (session_id, encounter_seq, enemy_id, enemy_name, killed_by, xp_value)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [sessionId, encounterSeq, enemy.id, enemy.name, killedBy, xpValue]
  );
  try { await (await import('./activeSpellService.js')).lanternCatches(sessionId, encounterSeq, enemy); }
  catch (e) { console.error('[enemyCombat] spirit lantern failed:', e.message); }
  return { deathEventId: Number(r.lastInsertRowid), enemyName: enemy.name, xpValue };
}

/** The attack's damage type: the one declared or from the chosen action, else
 *  the statblock's primary attack. Null when nothing names it. */
async function enemyAttackDamageType(enemy, declared) {
  try {
    const { normalizeDamageType } = await import('./resistanceService.js');
    if (normalizeDamageType(declared)) return normalizeDamageType(declared);
    const { primaryActionFor, lookupBestiaryFull } = await import('./bestiaryLookupService.js');
    const entry = safeParse(enemy.stats_json, null)?.actions ? safeParse(enemy.stats_json, null) : await lookupBestiaryFull(enemy.name);
    return normalizeDamageType(primaryActionFor(entry)?.damageType);
  } catch { return null; }
}

const statsPrimary = (enemy) => (safeParse(enemy.stats_json, null)?.actions || []).find((a) => a.attackBonus != null) || null;
const SHOOTS = /\b(?:shoots?|shooting|shot|loos(?:es?|ing)|fires?|firing|arrows?|bolts?|quarrels?|(?:cross|long|short)?bow(?:string)?|slings?|javelins?|darts? (?:from|across)|throw(?:s|ing)?|flings?|lobs?|hurl(?:s|ing)?(?! (?:itself|himself|herself|themsel\w+)))\b/i;
/** Does this attack come from range? The chosen action says so, or the DM's words do, or the distance does. */
async function attackIsRanged(sessionId, encounterSeq, enemy, target, actionName, story = '') {
  try {
    const { primaryActionFor } = await import('./bestiaryLookupService.js');
    const block = safeParse(enemy.stats_json, null);
    const action = (block?.actions || []).find((a) => actionName && String(a.name).toLowerCase() === String(actionName).toLowerCase()) || primaryActionFor(block);
    if (action?.kind === 'ranged') return true;
    const { distanceBetween, reachFor } = await import('./movementService.js');
    const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
    const { combatFallbackId } = await import('./worldIdService.js');
    const { feet } = await distanceBetween(sessionId, encounterSeq, combatFallbackId(sessionId, encounterSeq, enemy.id), await ledgerKeyForTarget(target.type, target.id));
    // From afar it shoots or throws, if it has anything that reaches; a wolf still has to run.
    const canReach = !block?.actions?.length || block.actions.some((a) => /ranged/i.test(`${a.kind || ''} ${a.range || ''}`) || a.range);
    const afar = canReach && feet != null && feet > await reachFor(sessionId, 'enemy', enemy.id);
    // A club swung at somebody's ribs is not a crossbow, however far off the swinger began.
    const told = String(story || '').replace(/\[[^\]]*\]/g, ' ').trim();
    return afar && (!told || SHOOTS.test(told));
  } catch { return false; }
}

export async function resolveEnemyAttack(sessionId, encounterSeq, enemyName, target, opts = {}) {
  const enemy = await findActiveEnemy(sessionId, encounterSeq, enemyName);
  if (!enemy || !target?.id) return null;
  // Full cover: nobody behind it can be targeted at all (2024), the party included.
  if (target.cover === 'full') return { type: 'enemy_attack', success: false, reason: `${target.name === 'Player' ? 'the player' : target.name} is behind full cover and cannot be targeted` };
  // Defeat outcomes: a group that does not want the player dead leaves them
  // alone once they are down.
  try {
    const { sparesTheDowned } = await import('./defeatOutcomeService.js');
    const spared = await sparesTheDowned(sessionId, encounterSeq, enemy, target);
    if (spared) return { type: 'enemy_attack', success: false, reason: spared };
  } catch { /* best-effort; a lookup failure never blocks an attack */ }
  // Combat item 5: enemy action economy — budgets enforced here so
  // every enemy attack path (ENEMY_ATTACK, OA, Ready) shares them.
  // Reactions bypass budgets (their reaction was already spent by
  // the caller); off-turn non-reaction attacks resolve unenforced
  // (legacy), and the cap bites on the enemy's own turn. The gate
  // runs before any hidden/help consumption below, so a refused
  // attack consumes nothing.
  let economy = {};
  const budgetBefore = await dbGet('SELECT turn_budget_json, action_state_json FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]).catch(() => null);
  try {
    const { checkEnemyAction } = await import('./enemyEconomyService.js');
    const { combatFallbackId } = await import('./worldIdService.js');
    const gate = await checkEnemyAction(sessionId, encounterSeq, combatFallbackId(sessionId, encounterSeq, enemy.id), enemy.name, enemy.id, opts);
    if (gate?.error) return { type: 'enemy_attack', success: false, reason: gate.error };
    economy = gate;
  } catch { /* best-effort; economy never blocks an attack on lookup failure */ }
  const weaponName = economy.actionName || statsPrimary(enemy)?.name || '';
  const { enemyAmmo, noteShot } = await import('./usageDieService.js');
  const ammo = await enemyAmmo(enemy, weaponName);
  if (ammo?.dry) return { type: 'enemy_attack', success: false, reason: ammo.dry };
  if (ammo) await noteShot(sessionId, encounterSeq, 'enemy', enemy.id, ammo.type);
  const ranged = await attackIsRanged(sessionId, encounterSeq, enemy, target, economy.actionName, opts.story);
  // Q13: a blow struck hand to hand brings the enemy to whoever it struck, so the picture stays true.
  if (!ranged && !opts.reaction) {
    try {
      const { closeIn } = await import('./battlefieldService.js');
      const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
      const { combatFallbackId } = await import('./worldIdService.js');
      const { geometricDistance, readZones } = await import('./movementService.js');
      const mine = combatFallbackId(sessionId, encounterSeq, enemy.id);
      const theirs = target.type === 'ally' ? `ally:${target.id}` : await ledgerKeyForTarget(target.type, target.id);
      const zones = await readZones(sessionId, encounterSeq);
      if (zones?.zones?.length && (geometricDistance(zones, mine, theirs).feet ?? 0) > 10) {
        const { character_id: characterId } = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
        const why = await closeIn({ sessionId, characterId }, encounterSeq, { key: mine, kind: 'enemy', id: enemy.id, name: enemy.name }, theirs, 'far');
        // Nobody was struck at, so nothing is spent: it can still come closer, or choose something else.
        if (why && budgetBefore) await dbRun('UPDATE combat_turn_state SET turn_budget_json = ?, action_state_json = ? WHERE session_id = ? AND encounter_seq = ?', [budgetBefore.turn_budget_json, budgetBefore.action_state_json, sessionId, encounterSeq]);
        if (why) return { type: 'enemy_attack', success: false, reason: why !== 'far' ? why : `${enemy.name} is too far from ${target.name || 'its target'} to strike this turn: it has to MOVE closer, DASH, or use something that reaches` };
      }
    } catch (e) { console.error('[enemyCombat] closing in failed:', e.message); }
  }
  // LQ1: the fine blade in its hand is the one it swings.
  const { gearPlus } = await import('./lootPlanService.js');
  const gearAdds = gearPlus(enemy);
  const usedAttackBonus = (economy.actionStats?.attackBonus ?? enemy.attack_bonus) + gearAdds;
  const usedDamageDice = economy.actionStats?.damageDice ?? enemy.damage_dice;
  const damageType = await enemyAttackDamageType(enemy, opts.damageType || economy.actionStats?.damageType || null);
  // Combat Pipeline #6: Cover bonus to AC (D&D 2024)
  if (opts.through) {
    const { throughCreature } = await import('./battlefieldService.js');
    const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
    const { combatFallbackId } = await import('./worldIdService.js');
    const key = await ledgerKeyForTarget(target.type, target.id);
    target = { ...target, cover: await throughCreature(sessionId, encounterSeq, target.cover, combatFallbackId(sessionId, encounterSeq, enemy.id), key) };
  }
  const coverBonus = target.cover ? getCoverAcBonus(target.cover) : 0;
  // Combat Pipeline #11: Morale buff to attack (if enemies are rallied)
  let moraleBonus = 0;
  try {
    const { getMoraleBuff } = await import('./moraleService.js');
    moraleBonus = await getMoraleBuff(sessionId, encounterSeq, 'enemies');
    // HOMEBREW HB-FLANKING: enemies flank too.
    const { flankBonus } = await import('./manoeuvreService.js');
    const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
    const { combatFallbackId } = await import('./worldIdService.js');
    moraleBonus += await flankBonus(sessionId, encounterSeq, combatFallbackId(sessionId, encounterSeq, enemy.id), target.type === 'ally' ? `ally:${target.id}` : await ledgerKeyForTarget(target.type, target.id), { ranged });
  } catch (e) { /* best-effort */ }
  // Conditions (v1.0.190): attacks against a prone / blinded /
  // restrained / incapacitated target are rolled with advantage;
  // against an invisible target, with disadvantage. Both at once
  // cancel, per 5e advantage algebra.
  let attackRolls = null;
  let attackMode = null;
  // Presence-based advantage algebra (see partyAttackService): any
  // advantage source + any disadvantage source = a straight roll,
  // regardless of source counts. Collect flags, resolve once at end.
  let hasAdvantage = false;
  let hasDisadvantage = false;
  let autoCrit = false;
  try {
    const targetConds = target.type === 'companion'
      ? await getConditions('companion', target.id)
      : target.type === 'player'
        ? await getConditions('player', target.id)
        : [];
    // Somebody at 0 hit points is unconscious, whether or not the word is on their sheet.
    const downed = target.type === 'player' ? (await dbGet('SELECT current_hp FROM characters WHERE id = ?', [target.id]))?.current_hp === 0
      : target.type === 'companion' ? (await dbGet('SELECT companion_current_hp AS hp FROM companions WHERE id = ?', [target.id]))?.hp === 0 : false;
    if (downed) hasAdvantage = true;
    const { helplessBlow } = await import('./battlefieldService.js');
    const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
    const { combatFallbackId } = await import('./worldIdService.js');
    autoCrit = (target.type === 'player' || target.type === 'companion') && await helplessBlow(sessionId, encounterSeq, combatFallbackId(sessionId, encounterSeq, enemy.id), await ledgerKeyForTarget(target.type, target.id), targetConds, { ranged, downed });
    const defense = conditionDefenseEffects(targetConds, { ranged });
    if (defense.attackerAdvantage) hasAdvantage = true;
    if (defense.attackerDisadvantage) hasDisadvantage = true;
  } catch { /* conditions are best-effort; the attack itself must not fail */ }
  // Attacker's own conditions (combat-real B3): a blinded / poisoned /
  // frightened / prone / restrained enemy attacks at disadvantage; an
  // invisible one with advantage — merged with the target-side state
  // above through the same algebra, never stacked past it.
  let atkPenalty = 0;
  try {
    const attackerConds = safeParse(enemy.active_conditions, []);
    const atk = conditionAttackEffects(Array.isArray(attackerConds) ? attackerConds : []);
    if (atk.advantage) hasAdvantage = true;
    if (atk.disadvantage) hasDisadvantage = true;
    atkPenalty = (atk.penalty || 0) + banePenalty(Array.isArray(attackerConds) ? attackerConds : []);
  } catch { /* best-effort */ }
  // Weapon Mastery — Sap (Step 2, v1.0.195): a Sap weapon hit leaves
  // this enemy's next attack roll disadvantaged. partyAttackService
  // sets the flag in session_config; it is consumed here, exactly
  // once, when the enemy next attacks.
  let sapped = false;
  try {
    const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
    const cfg = safeParse(s?.session_config, {}) || {};
    if (cfg.masterySap && cfg.masterySap[enemy.id]) {
      delete cfg.masterySap[enemy.id];
      await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
      hasDisadvantage = true;
      sapped = true;
    }
  } catch { /* best-effort */ }
  // Combat item 3, Tier 3: a dodging target is attacked at
  // disadvantage — same presence algebra as every other source.
  try {
    const { getEntry } = await import('./actionStateService.js');
    const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
    const targetKey = await ledgerKeyForTarget(target.type, target.id);
    const targetEntry = await getEntry(sessionId, encounterSeq, targetKey);
    if (targetEntry.dodge) hasDisadvantage = true;
    // Hide v2 (audit item 4): attacks against a hidden creature are
    // disadvantaged — the Invisible condition's other half.
    if (targetEntry.hidden) hasDisadvantage = true;
    // Defeat outcomes: a party that failed to get away is exposed until
    // the player's next turn.
    if (targetEntry.exposed) hasAdvantage = true;
  } catch { /* best-effort; action state never blocks an attack */ }
  // Combat item 3, Tier 3 (enemy Hide — Zach's veto of party-only
  // Hide): a hidden enemy's next attack is at advantage, consumed
  // on the roll like every other consume-on-use source.
  try {
    const { getEntry, clearField } = await import('./actionStateService.js');
    const { combatFallbackId } = await import('./worldIdService.js');
    const attackerKey = combatFallbackId(sessionId, encounterSeq, enemy.id);
    const attackerEntry = await getEntry(sessionId, encounterSeq, attackerKey);
    if (attackerEntry.hidden) {
      await clearField(sessionId, encounterSeq, attackerKey, 'hidden');
      hasAdvantage = true;
    }
    // Enemy Help (Tier 3 follow-up, Zach's audit item 1): a helped
    // enemy ally's next attack against the helped-against target
    // is at advantage, consumed on the roll like party Help. The
    // target name here is resolvePartyTarget's name ('Player' for
    // the PC, the companion name otherwise) — the HELP handler
    // stores exactly that form.
    if (attackerEntry.help && String(attackerEntry.help.targetName || '').toLowerCase() === String(target.name || '').toLowerCase()) {
      await clearField(sessionId, encounterSeq, attackerKey, 'help');
      hasAdvantage = true;
    }
  } catch { /* best-effort */ }
  // Divination Adept stepped into this roll.
  const seen = await (await import('./magicFeatService.js')).consumePrescience(sessionId, 'enemy', enemy.id);
  if (seen?.mode === 'advantage') hasAdvantage = true;
  if (seen?.mode === 'disadvantage') hasDisadvantage = true;
  // A vestige's Cursed Invocation, on whoever strikes at it or its warlock.
  if (await (await import('./vestigeService.js')).cursedAgainst(sessionId, enemy.id, target)) hasDisadvantage = true;
  if (await (await import('./creatureTraitService.js')).marshalledBy(sessionId, encounterSeq, enemy)) hasAdvantage = true;
  attackMode = hasAdvantage && hasDisadvantage ? null : hasAdvantage ? 'advantage' : hasDisadvantage ? 'disadvantage' : null;
  let attackRoll;
  if (attackMode) {
    const a = rollD20(`enemy attack: ${enemy.name}`);
    const b = rollD20(`enemy attack: ${enemy.name}`);
    attackRolls = [a, b];
    attackRoll = attackMode === 'advantage' ? Math.max(a, b) : Math.min(a, b);
  } else {
    attackRoll = rollD20(`enemy attack: ${enemy.name}`);
  }
  // HOMEBREW weapon-mastery and weapon-pair feats: a defender's timed AC,
  // and the -2 of an enemy left reeling by a glaive.
  let martialAc = 0;
  try {
    const { martialDefense } = await import('./martialFeatService.js');
    const d = await martialDefense(sessionId, encounterSeq, enemy, target);
    martialAc = d.ac;
    atkPenalty += d.penalty;
  } catch (e) { console.error('[enemyCombat] martial feat defence failed:', e.message); }
  const totalToHit = attackRoll + usedAttackBonus + moraleBonus + atkPenalty;
  // Item 6: a live Shield entry adds +5 AC for a party defender.
  let shieldBonus = 0;
  try {
    const { shieldBonusFor } = await import('./enemySpellService.js');
    const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
    shieldBonus = await shieldBonusFor(sessionId, encounterSeq, await ledgerKeyForTarget(target.type, target.id));
  } catch { /* best-effort; shield never blocks an attack */ }
  // Dragon Aspect (Warder) adds to a party defender's Armor Class while it runs.
  let aspectBonus = 0;
  if (target.type !== 'enemy') {
    try {
      const { stateAcBonus } = await import('./speciesTraitService.js');
      aspectBonus = await stateAcBonus(sessionId, target.type, target.id);
    } catch (e) { console.error('[enemyCombat] species AC state failed:', e.message); }
  }
  const targetAc = (target.armorClass || 10) + coverBonus + shieldBonus + aspectBonus + martialAc + await slowAcPenalty(target.type, target.id);
  const critThreshold = enemyCritThreshold(enemy);
  const rolledCrit = attackRoll === 20 || attackRoll >= critThreshold, isFumble = attackRoll === 1;
  const hit = rolledCrit || (!isFumble && totalToHit >= targetAc);
  const isCrit = rolledCrit || (hit && autoCrit);
  const judged = { autoCrit, attackRoll, attackRolls, attackMode, sapped, usedAttackBonus, atkPenalty, totalToHit, targetAc, hit, isCrit, isFumble, usedDamageDice, damageType, ranged, gearAdds,
    economy: { actionName: economy.actionName ?? null, multiattackRemaining: economy.multiattackRemaining ?? null, legendaryRemaining: economy.legendaryRemaining ?? null, bonusSpent: !!economy.bonusSpent } };
  // mechanical-reactions (PM decision 2026-11-25): a hit on the player
  // pauses BEFORE damage when the player can answer it with Shield
  // (known, slot left, reaction free). The engine asks; the player
  // answers "Shield" or "pass"; resumeHeldEnemyAttack lands it.
  if (hit && target.type === 'player' && !opts.noReactionOffer) {
    try {
      const { maybeOfferHit } = await import('./reactionOfferService.js');
      const offer = await maybeOfferHit(sessionId, encounterSeq, { enemyName: enemy.name, target: { type: target.type, id: target.id, name: target.name, armorClass: target.armorClass, cover: target.cover ?? null }, judged });
      if (offer) {
        return { type: 'enemy_attack', success: true, held: true, enemyName: enemy.name, targetName: target.name || 'target', targetType: target.type, reactionOffer: offer.prompt };
      }
    } catch (e) { console.warn('[enemyCombat] reaction offer failed (non-fatal):', e.message); }
  }
  // Warlike Familiar: for a companion or a summoned friend it steps in by itself, when that turns the blow.
  if (hit && !isCrit && (target.type === 'companion' || target.type === 'ally')) {
    const pc = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
    const { interceptReady } = await import('./magicFeatService.js');
    const guard = await interceptReady(sessionId, encounterSeq, pc?.character_id, { kind: target.type, id: target.id });
    if (guard && guard.familiar !== target.name && totalToHit < targetAc + guard.ac) {
      await (await import('./reactionService.js')).useReaction(sessionId, encounterSeq, guard.familiar);
      await (await import('./enemySpellService.js')).pushDmNotice(sessionId, `${guard.familiar} used its Reaction to throw itself between ${enemy.name} and ${target.name}, and the blow missed.`);
      return landEnemyAttack(sessionId, encounterSeq, enemy, target, { ...judged, hit: false, targetAc: targetAc + guard.ac });
    }
  }
  return landEnemyAttack(sessionId, encounterSeq, enemy, target, judged);
}

/** Roll damage and apply a judged enemy attack (split out so a hit on
 *  the player can pause for a reaction before it lands). */
async function landEnemyAttack(sessionId, encounterSeq, enemy, target, judged) {
  const { attackRoll, attackRolls, attackMode, sapped, usedAttackBonus, atkPenalty, totalToHit, targetAc, hit, isCrit, isFumble, usedDamageDice, damageType, economy } = judged;
  let damage = 0, damageRolls = [];
  if (hit) {
    const dice = parseDamageDice(usedDamageDice) || { count: 1, sides: 6, modifier: 0 };
    const reason = `enemy damage: ${enemy.name}`;
    const r = isCrit ? rollCritical([{ count: dice.count * 2, sides: dice.sides }], reason) : roll(dice.sides, dice.count, { reason });
    damageRolls = r.rolls;
    damage = Math.max(0, r.total + dice.modifier + (judged.gearAdds || 0));
    // What the player's reaction took off it, before any resistance.
    if (judged.soften?.reduce) damage = Math.max(0, damage - judged.soften.reduce);
    // Grave Ground's withering: its hits are 1d6 weaker.
    if ((safeParse(enemy.active_conditions, []) || []).map((c) => String(c).toLowerCase()).includes('withered')) damage = Math.max(0, damage - roll(6, 1, { reason: 'withered' }).total);
    // Enfeebling Shot: one shot die weaker.
    damage = Math.max(0, damage - await (await import('./arcaneShotService.js')).enfeebledBy(sessionId, encounterSeq, enemy.id));
  }
  // The target's resistances (species, subclass, feat) against a typed attack.
  let resisted = null;
  if (damage > 0 && damageType && (target.type === 'player' || target.type === 'companion')) {
    try {
      const { applyResistanceForActor } = await import('./resistanceService.js');
      const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
      const r = await applyResistanceForActor(
        { kind: target.type, id: target.id, sessionId, encounterSeq, ledgerKey: await ledgerKeyForTarget(target.type, target.id) },
        damage, damageType, { sourceKind: 'attack', magical: false });
      if (r.result) { resisted = { result: r.result, source: r.source, rolled: damage, damageType }; damage = r.amount; }
    } catch (e) { console.error('[enemyCombat] resistance read failed:', e.message); }
  }
  if (judged.soften?.halve) damage = Math.floor(damage / 2);
  let hpResult = null;
  if (damage > 0) {
    // S2: the engine judged the crit; at 0 HP it counts as two failed death saves.
    if (target.type === 'player') hpResult = await applyHpChange(target.id, -damage, `enemy attack: ${enemy.name}`, { crit: isCrit }).then(async (hp) => {
      if (!hp?.droppedToZero) return hp;
      const { maybeKnockOut } = await import('./defeatOutcomeService.js');
      const ko = judged.ranged ? null : await maybeKnockOut(sessionId, encounterSeq, enemy, target.id).catch(() => null);
      return ko ? { ...hp, ...ko } : hp;
    });
    else if (target.type === 'companion') {
      // Companions store HP in companion_current_hp (there is no
      // companions.current_hp — writing it threw, the marker handler
      // swallowed the throw, and enemy hits on companions silently did
      // nothing in live play until v1.0.189).
      // S2: one companion damage path (temp HP, drop reset, damage at 0 HP).
      const { applyCompanionDamage } = await import('./characterHpService.js');
      const comp = await applyCompanionDamage(target.id, damage, { crit: isCrit });
      hpResult = { ...comp, applied: true, damage, hpDamage: comp.applied ?? 0 };
      if (comp.droppedToZero && !judged.ranged) {
        const { maybeKnockOut } = await import('./defeatOutcomeService.js');
        Object.assign(hpResult, await maybeKnockOut(sessionId, encounterSeq, enemy, target.id, 'companion').catch(() => null) || {});
      }
      // Companion concentration (combat-real B4): damage taken forces
      // the same CON save the PC makes in characterHpService.
      try {
        const { checkCompanionConcentration } = await import('./concentrationService.js');
        const cc = await checkCompanionConcentration(target.id, damage);
        if (cc) hpResult.concentrationCheck = cc;
      } catch { /* best-effort */ }
    } else if (target.type === 'ally') {
      // class-audit gap 8: a summon takes the hit (temp HP first; 0 HP ends it).
      const { applyDamageToAlly } = await import('./entityService.js');
      const res = await applyDamageToAlly(target.id, damage, { damageType });
      hpResult = { ...(res || {}), applied: true, damage, hpDamage: res?.damageDealt ?? 0 };
    }
  }
  // Item 6, Tier F2: every damage path writes the last-damage
  // record, so a damage-hook reaction can answer the latest hit.
  if (damage > 0 && hpResult) {
    try {
      const { recordDamage } = await import('./lastDamageService.js');
      const hpDamage = target.type === 'player'
        ? Math.max(0, (hpResult.previousHp ?? 0) - (hpResult.currentHp ?? 0))
        : (hpResult.hpDamage ?? 0);
      if (hpDamage > 0) {
        await recordDamage(sessionId, target.type, target.id, {
          amount: hpDamage, type: damageType || null, attackerKind: 'enemy', attackerId: enemy.id,
          attackerName: enemy.name, encounterSeq,
        });
      }
    } catch { /* records never break an attack */ }
  }
  // House rule LQ22: a critical hit, or acid, fire and rust, marks what turned the blow.
  if (damage > 0 && (target.type === 'player' || target.type === 'companion')) {
    try {
      const D = await import('./durabilityService.js');
      if (D.marksArmor({ isCrit, hit, damageType, enemyName: enemy.name })) await D.notchArmor({ sessionId, encounterSeq, kind: target.type, id: target.id, name: target.name });
    } catch (e) { console.error('[enemyCombat] armor notch failed:', e.message); }
  }
  // The blow has landed: what the player could answer it with is theirs to choose (Q29).
  if (damage > 0 && target.type === 'player' && hpResult && !hpResult.droppedToZero && !hpResult.died) {
    try {
      const { maybeOfferHarm } = await import('./reactionOfferService.js');
      await maybeOfferHarm(sessionId, encounterSeq, { enemyName: enemy.name, target, type: damageType || '', damage: Math.max(0, (hpResult.previousHp ?? 0) - (hpResult.currentHp ?? 0)), judged: { ranged: !!judged.ranged, damageType } });
    } catch (e) { console.warn('[enemyCombat] reaction offer failed (non-fatal):', e.message); }
  }
  const missed = !hit && target.type === 'player' ? await (await import('./arcaneShotService.js')).noteMissedMe(sessionId, target.id, enemy.name) : null;
  return { type: 'enemy_attack', enemyName: enemy.name, targetName: target.name || 'target', targetType: target.type, ...(missed ? { opening: missed.line } : {}),
    attackRoll, ...(attackRolls ? { attackRolls, attackMode } : {}), ...(sapped ? { sapped: true } : {}), attackBonus: usedAttackBonus, penalty: atkPenalty, totalToHit, targetAc, hit, isCrit, isFumble,
    damage, damageRolls, damageDice: usedDamageDice, hpResult,
    ...(damageType ? { damageType } : {}), ...(resisted ? { resisted } : {}),
    ...(economy.actionName ? { actionName: economy.actionName } : {}),
    ...(economy.multiattackRemaining != null ? { multiattackRemaining: economy.multiattackRemaining } : {}),
    ...(economy.legendaryRemaining != null ? { legendaryRemaining: economy.legendaryRemaining } : {}),
    ...(economy.bonusSpent ? { bonusSpent: true } : {}) };
}

/** Instinctive Charm: the blow meant for the player falls on somebody else, with the same roll. { hit, damage, killed } */
export async function strikeInstead(sessionId, encounterSeq, enemy, to, held) {
  const j = held.judged;
  if (to.kind !== 'enemy') {
    const { resolvePartyTarget } = await import('./combatMarkerService.js');
    const target = await resolvePartyTarget({ sessionId, characterId: held.target.id }, encounterSeq, to.name);
    if (!target) return null;
    const targetAc = Number(target.armorClass) || 10;
    const crit = j.attackRoll >= enemyCritThreshold(enemy);
    const r = await landEnemyAttack(sessionId, encounterSeq, enemy, target, { ...j, targetAc, isCrit: crit, hit: crit || (!j.isFumble && j.totalToHit >= targetAc) });
    return { hit: r.hit, damage: r.damage, killed: !!(r.hpResult?.killed || r.hpResult?.droppedToZero) };
  }
  const foe = await findActiveEnemy(sessionId, encounterSeq, to.name);
  if (!foe) return null;
  const crit = j.attackRoll >= enemyCritThreshold(enemy);
  if (!crit && (j.isFumble || j.totalToHit < (Number(foe.armor_class) || 10) + getCoverAcBonus(foe.cover))) return { hit: false, damage: 0 };
  const dice = parseDamageDice(j.usedDamageDice) || { count: 1, sides: 6, modifier: 0 };
  const reason = `enemy damage: ${enemy.name}`;
  const r = crit ? rollCritical([{ count: dice.count * 2, sides: dice.sides }], reason) : roll(dice.sides, dice.count, { reason });
  const got = await applyDamageToEnemy(sessionId, encounterSeq, foe.name, Math.max(0, r.total + dice.modifier + (j.gearAdds || 0)), { attack: true, damageType: j.damageType || null });
  return { hit: true, damage: got?.damageDealt ?? 0, killed: !!got?.killed };
}

/**
 * mechanical-reactions: land an enemy attack that paused for the
 * player's reaction. `answer` is what the reaction does (hitReactionService
 * .effectOf): armor class, a second die, a miss, less damage. The hit is
 * re-judged; a critical hit still hits whatever the armor class.
 */
export async function resumeHeldEnemyAttack(sessionId, encounterSeq, held, answer = {}) {
  const enemy = await findActiveEnemy(sessionId, encounterSeq, held.enemyName);
  if (!enemy) return { type: 'enemy_attack', success: false, reason: `${held.enemyName} is no longer in the fight` };
  const a = typeof answer === 'number' ? { ac: answer } : answer || {};
  const j = { ...held.judged };
  if (a.again) {
    const second = rollD20(`disadvantage: ${enemy.name}`);
    const taken = Math.min(j.attackRoll, second);
    j.attackRolls = [j.attackRoll, second];
    j.attackMode = 'disadvantage';
    j.totalToHit += taken - j.attackRoll;
    j.attackRoll = taken;
    j.isCrit = taken >= enemyCritThreshold(enemy);
    j.isFumble = taken === 1;
  }
  const targetAc = j.targetAc + (Number(a.ac) || 0);
  const hit = !a.miss && (j.isCrit || (!j.isFumble && j.totalToHit >= targetAc));
  if (hit && j.autoCrit) j.isCrit = true;
  return landEnemyAttack(sessionId, encounterSeq, enemy, held.target, { ...j, targetAc, hit, ...(a.miss ? { isCrit: false } : {}), soften: { reduce: a.reduce || 0, halve: !!(a.halve || (a.elseHalve && hit)) } });
}

/**
 * Party-caused enemy damage with the full kill follow-through
 * (combat-real B2): applyDamageToEnemy + morale, in ONE place. A kill
 * puts nothing in anybody's pack: loot is found, not awarded (Zach, 2026-12-23). ENEMY_DAMAGE used to inline this in combatMarkerService —
 * with a latent bug: it read morale.fled, a field checkMorale never
 * returns (the real field is breakChecks), so the flee note never
 * surfaced even though enemies did flee. Party attacks (partyAttack
 * Service) and ENEMY_DAMAGE both call this now.
 */
export async function applyPartyDamageToEnemy(sessionId, encounterSeq, enemyName, amount, characterId, opts = {}) {
  const result = await applyDamageToEnemy(sessionId, encounterSeq, enemyName, amount, opts);
  // Item 6, Tier F2: party damage writes the last-damage record
  // (attacker + type when known) and checks enemy concentration,
  // mirroring the party's own damage path.
  if (result && result.damageDealt > 0) {
    try {
      const { recordDamage } = await import('./lastDamageService.js');
      const atk = opts.attacker || null;
      await recordDamage(sessionId, 'enemy', result.enemyId, {
        amount: result.damageDealt, type: opts.damageType || null,
        attackerKind: atk?.kind || null, attackerId: atk?.id ?? null,
        attackerName: atk?.name || null, encounterSeq, source: opts.source || null,
      });
    } catch { /* records never break damage */ }
    try {
      const { checkEnemyConcentration } = await import('./concentrationService.js');
      result.concentrationCheck = await checkEnemyConcentration(sessionId, encounterSeq, result.enemyId, result.damageDealt, { broken: /^mage breaker$/i.test(String(opts.weapon || '').trim()) });
    } catch { /* concentration never breaks damage */ }
  }
  if ((result?.killed && result?.deathEvent) || result?.knockedOut) {
    try {
      const { checkMorale } = await import('./moraleService.js');
      const morale = await checkMorale(sessionId, encounterSeq);
      if (morale?.announce) {
        result.morale = morale;
        result.systemNote = (result.systemNote || '') + '\n' + (morale.systemNote || '');
      }
    } catch (e) { console.error('[enemyCombatService] morale failed:', e.message); }
  }
  return result;
}

export async function getActiveEnemies(sessionId, encounterSeq) {
  return dbAll(
    `SELECT id, name, max_hp AS maxHp, current_hp AS currentHp, armor_class AS armorClass,
            attack_bonus AS attackBonus, damage_dice AS damageDice, status
     FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' ORDER BY id`,
    [sessionId, encounterSeq]);
}

export async function getCurrentEncounterSeq(sessionId) {
  const row = await dbGet('SELECT COALESCE(MAX(encounter_seq), 0) AS m FROM combat_enemies WHERE session_id = ?', [sessionId]);
  return row?.m || 0;
}

export default { parseDamageDice, parseEnemyStats, createEncounterEnemies, getNextEncounterSeq,
  findActiveEnemy, applyDamageToEnemy, applyPartyDamageToEnemy, resolveEnemyAttack, getActiveEnemies, getCurrentEncounterSeq, getCoverAcBonus, recordDeathEvent };

