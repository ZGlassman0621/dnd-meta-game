/**
 * Combat Marker Service (Phase 3 SC-6.4d)
 *
 * Owns the COMBAT_START + COMBAT_END marker handlers. COMBAT_START is
 * the heaviest single-marker handler in SC-6.4 — it rolls initiative
 * for the player, all active companions, and all enemies (with DEX
 * modifier estimation from `estimateEnemyDexMod`), sorts the turn
 * order, and returns the structured `{turnOrder, currentTurn, round}`
 * shape the route used to assemble for the response payload.
 *
 * Created during SC-6.4d because no existing combat service owned
 * AI-driven combat-state initialization. Single-purpose module; if
 * future combat markers emerge ([COMBAT_TURN_ADVANCE], etc.), they
 * can co-locate here.
 */

import { isPlayerRef } from '../utils/playerName.js';
import { playerSaid } from '../utils/playerSaid.js';
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler as registerMarkerHandler, registerRunsBefore, dispatchParsedMarker } from './markerPipeline.js';
import { inWords } from '../data/lootLooks.js';
import { estimateEnemyDexMod } from './dmSessionService.js';
import { rollD20 as rngRollD20 } from '../utils/rng.js';
import { ensureWorldId, combatFallbackId } from './worldIdService.js'; // Combat item 3: turn-order entry keys
import { checkTurnIdentity, checkBonus, spendBonus, ledgerKeyForPlayer, ledgerKeyForCompanion, ledgerKeyForTarget } from './turnLedgerService.js'; // Combat item 3, Tier 3
import { getEntry, setField, clearField, untilFor } from './actionStateService.js'; // Combat item 3, Tier 3
import { parseEnemyStats, createEncounterEnemies, getNextEncounterSeq, applyPartyDamageToEnemy, resolveEnemyAttack, getCurrentEncounterSeq, findActiveEnemy } from './enemyCombatService.js';
import { initializeTurnOrder, advanceTurn, getTurnState, getPartyCover, setPartyCover } from './combatTurnService.js';
import { setPendingInitiative, sortOrder } from './combatLoopService.js'; // combat-loop fix P4: the player's own initiative d20
import { hasReactionAvailable, useReaction } from './reactionService.js';
import { getCoverAcBonus } from './enemyCombatService.js';
import { attackBlockedByConditions, hasIncapacitatingCondition, findCompanionIdByName, charmerFor, d20Penalty, d20PenaltySource, getConditions } from './conditionService.js'; // Combat item 8: action/refusal sweep
import { lookupBestiary } from './bestiaryService.js';
import { loadSpeciesActor, luckyDie } from './speciesTraitService.js';
import { lookupBestiaryFull, primaryActionFor, bestiaryDigestLine, abilityMod } from './bestiaryLookupService.js';
import { getPlayerCombatAc, abilityModifier } from './combatStatsService.js';

// Initiative is mechanically meaningful, so it routes through the central RNG
// (Phase 3.3) rather than a local Math.random wrapper.
const rollD20 = () => rngRollD20('initiative');
/** Q3, the 2024 book: somebody caught off guard rolls initiative with disadvantage. */
const rollInitiative = (caught) => (caught ? Math.min(rollD20(), rollD20()) : rollD20());
/** Who the DM says was caught off guard: names, "the party" or "the enemies". */
export function surprisedBy(text) {
  const said = String(text || '').toLowerCase().split(',').map((s) => s.trim().replace(/^the /, '')).filter(Boolean);
  const bare = (n) => String(n || '').toLowerCase().trim().replace(/^the /, '').replace(/\s+\d+$/, '');
  return (name, side) => said.some((s) => s === String(name || '').toLowerCase() || s === bare(name)
    || (side === 'enemy' ? /^(?:all )?enem(?:y|ies)$/.test(s) : /^(?:all )?(?:party|heroes)$/.test(s))
    || (side === 'player' && /^(?:player|you)$/.test(s)));
}

/**
 * COMBAT_START handler. Single-instance per response. Heaviest handler
 * in SC-6.4d.
 *
 * Side effect: NONE on the database — purely computes initiative state
 * for in-memory return + the SYSTEM note text. The route handler's
 * existing dm_sessions persist already covers the combatStart payload
 * via the messages-array push the handler returns the systemNote for.
 *
 * Returns `{combatStart: {turnOrder, currentTurn, round}, systemNote}`
 * — the route extracts `combatStart` for the response payload and
 * pushes `systemNote` to result.messages.
 */
/**
 * Enemies joining a fight already running (PM decision, Muse 2026-11-23).
 * Names are numbered on from the ones already in the fight ("Thug 3"
 * after Thug 1 and Thug 2; a lone unnumbered "Goblin" counts as 1), so
 * every marker can still tell them apart. Each joiner's initiative is the
 * engine's d20 (an enemy's roll) and it is slotted in by initiative
 * (after existing ties). An entry slotted before the current turn moves
 * the current-turn pointer with it, so whoever is acting stays acting.
 * Known edge: turn hooks keyed on the turn index (Slow expiry) set
 * before a join can be off by the inserted count.
 */
/** The Dexterity score that breaks an initiative tie (Q48): the stat block's, else the modifier's own. */
function dexScoreOf(enemy, mod) {
  return Number(safeParse(enemy.statsJson, null)?.abilities?.dex) || 10 + 2 * mod;
}

async function joinRunningFight(sessionId, encounterSeq, state, parsedStats, enemyStats, enemyDigests, { summoned = false } = {}) {
  const existing = await dbAll('SELECT name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]);
  const baseOf = (n) => String(n).replace(/\s+\d+$/, '').toLowerCase();
  const taken = new Set(existing.map((e) => String(e.name).toLowerCase()));
  const highest = {};
  for (const e of existing) {
    const m = String(e.name).match(/\s+(\d+)$/);
    const k = baseOf(e.name);
    highest[k] = Math.max(highest[k] || 0, m ? Number(m[1]) : 1);
  }
  // A listed name that IS an enemy already in this fight is that enemy,
  // not a newcomer: the live DM re-listed the whole fight ("Thug 2, Thug
  // 1, Thug 3, Thug 4") when two joined, and the first two were cloned.
  const keep = [];
  for (let i = 0; i < enemyStats.length; i++) {
    const listed = String(parsedStats[i]?.name ?? enemyStats[i].name);
    if (!taken.has(listed.toLowerCase())) keep.push(i);
  }
  const already = enemyStats.length - keep.length;
  if (keep.length === 0) {
    return { type: 'combat_start', joined: [], encounterSeq, combatStart: null,
      systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Everyone you listed is already in the fight — no one joined. The fight goes on; never emit [TURN_ADVANCE].` };
  }
  // Q26: nobody comes who was not called where the player could hear it and stop it.
  if (!summoned) {
    const { gateReinforcements, alarmAnswered } = await import('./meetingService.js');
    const why = await gateReinforcements(sessionId, encounterSeq);
    if (why) {
      return { type: 'combat_start', joined: [], refusedJoin: keep.map((i) => String(parsedStats[i]?.name ?? enemyStats[i].name).replace(/\s+\d+$/, '')), encounterSeq, combatStart: null,
        systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: No one joined the fight: ${why}. Nobody new is here.` };
    }
    await alarmAnswered(sessionId, encounterSeq);
  }
  const newCount = {};
  for (const i of keep) newCount[baseOf(parsedStats[i].name)] = (newCount[baseOf(parsedStats[i].name)] || 0) + 1;
  const named = keep.map((i) => {
    const s = enemyStats[i];
    const listed = String(parsedStats[i]?.name ?? s.name);
    // The DM's own numbered name ("Thug 3") stands when nothing holds it.
    if (/\s+\d+$/.test(listed) && !taken.has(listed.toLowerCase())) {
      taken.add(listed.toLowerCase());
      const k = baseOf(listed);
      highest[k] = Math.max(highest[k] || 0, Number(listed.match(/(\d+)$/)[1]));
      return { ...s, name: listed };
    }
    const base = listed.replace(/\s+\d+$/, '');
    const k = base.toLowerCase();
    if (!highest[k] && newCount[k] === 1) { highest[k] = 1; taken.add(k); return { ...s, name: base }; }
    let next = (highest[k] || 0) + 1;
    while (taken.has(`${k} ${next}`)) next++;
    highest[k] = next;
    taken.add(`${k} ${next}`);
    return { ...s, name: `${base} ${next}` };
  });
  const created = await createEncounterEnemies(sessionId, encounterSeq, named);
  const order = [...state.turnOrder];
  let current = state.currentIndex;
  const joined = [];
  for (let i = 0; i < named.length; i++) {
    const e = named[i];
    const dexMod = e.initiative ?? (e.dexMod || estimateEnemyDexMod(e.name));
    const roll = rngRollD20(`initiative (joining): ${e.name}`);
    const entry = {
      name: e.name, type: 'enemy',
      key: created[i] ? combatFallbackId(sessionId, encounterSeq, created[i].id) : `enemy:${String(e.name).toLowerCase()}`,
      roll, modifier: dexMod, dex: dexScoreOf(e, dexMod), initiative: roll + dexMod,
    };
    let pos = order.findIndex((c) => (c.initiative ?? 0) < entry.initiative
      || ((c.initiative ?? 0) === entry.initiative && (c.dex ?? 0) < entry.dex));
    if (pos < 0) pos = order.length;
    order.splice(pos, 0, entry);
    if (pos <= current) current += 1;
    joined.push(entry);
  }
  await dbRun('UPDATE combat_turn_state SET turn_order_json = ?, current_index = ?, updated_at = CURRENT_TIMESTAMP WHERE session_id = ? AND encounter_seq = ?',
    [JSON.stringify(order), current, sessionId, encounterSeq]);
  const digestText = enemyDigests.length
    ? `\nEnemy intel (system facts from the bestiary — narrate these traits, actions and spells faithfully; do not invent others):\n${enemyDigests.map(d => `- ${d}`).join('\n')}`
    : '';
  const systemNote = `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${joined.map((j) => `${j.name} (initiative ${j.initiative})`).join(', ')} JOINED the fight already running — no new fight started${already ? ` (${already} of those you listed ${already === 1 ? 'was' : 'were'} already in it)` : ''}. Use ${joined.length === 1 ? 'that name' : 'those names'} in every marker. Turn order now: ${order.map((c) => `${c.name} ${c.initiative ?? '-'}`).join(', ')}. The round goes on; never emit [TURN_ADVANCE].${digestText}`;
  return { type: 'combat_start', joined: joined.map((j) => j.name), encounterSeq, systemNote, combatStart: null };
}

registerMarkerHandler('COMBAT_START', async (parsed, context) => {
  if (!context?.characterId) return null;
  try {
    const character = await dbGet(
      'SELECT id, name, nickname, ability_scores FROM characters WHERE id = ?',
      [context.characterId]
    );
    if (!character) return null;
    const charAbilities = typeof character.ability_scores === 'string'
      ? safeParse(character.ability_scores, {})
      : (character.ability_scores || {});
    // B1 fix: sheets store SHORT ability keys (dex). The old read of
    // .dexterity silently made every initiative modifier +0.
    const playerDexMod = abilityModifier(charAbilities.dex ?? charAbilities.dexterity ?? 10);

    const turnOrder = [];
    const caught = surprisedBy(parsed?.Surprised);

    // Item 3, Tier 1: every entry carries its ledger key (world ID
    // for party/companions, combat fallback for enemies) so the turn
    // ledger can gate on identity. Best-effort throughout: a missing
    // key falls back to the id-based key, never blocks combat start.
    let playerKey = `player:${character.id}`;
    try { playerKey = (await ensureWorldId('characters', character.id)) || playerKey; } catch { /* fallback stands */ }

    // Player initiative (combat-loop fix P4, Zach 2026-11-23): the engine
    // never rolls for the player. The player's d20 is asked for after
    // this marker; combatLoopService.resolvePlayerInitiative adds the Dex
    // modifier and slots the player into the order. Until then nobody acts.
    // feat-addition-14: Alert adds +PB (the 2024 book feat — the engine
    // added Dex only before), Tactician asks for a d4 the player rolls,
    // and either feat lets the player swap with a willing ally.
    let initFeats = { flat: 0, flatReasons: [], extraDie: null, canSwap: false, swapSources: [] };
    try {
      const { initiativeFeatsFor } = await import('./featMechanicsService.js');
      initFeats = await initiativeFeatsFor(character.id);
    } catch { /* feats are best-effort; Dex always stands */ }
    // Initiative is a Dexterity check, so what stands against every d20 test stands against it.
    const heldBack = await getConditions('player', character.id);
    const pendingPlayer = {
      name: character.nickname || character.name || 'Player',
      type: 'player',
      key: playerKey,
      modifier: playerDexMod + initFeats.flat + d20Penalty(heldBack),
      penalty: d20Penalty(heldBack), penaltySource: d20PenaltySource(heldBack),
      dexModifier: playerDexMod, dexScore: Number(charAbilities.dex ?? charAbilities.dexterity ?? 10),
      featBonus: initFeats.flat, featReasons: initFeats.flatReasons,
      extraDie: initFeats.extraDie, canSwap: initFeats.canSwap, swapSources: initFeats.swapSources,
      ...([character.name, character.nickname].some((n) => n && caught(n, 'player')) ? { surprised: true } : {}),
    };

    // Companion initiatives. Schema notes preserved from the legacy
    // inline block: companions.name doesn't exist (lives on npcs via
    // npc_id); FK is recruited_by_character_id; active state is
    // status='active' rather than a boolean.
    const activeCompanions = await dbAll(
      `SELECT c.id AS companionId, n.id AS npcId, n.world_id AS npcWorldId,
              n.name AS name, c.companion_ability_scores
       FROM companions c
       JOIN npcs n ON c.npc_id = n.id
       WHERE c.recruited_by_character_id = ? AND c.status = 'active'`,
      [context.characterId]
    );
    for (const comp of activeCompanions) {
      const compAbilities = typeof comp.companion_ability_scores === 'string'
        ? safeParse(comp.companion_ability_scores, {})
        : (comp.companion_ability_scores || {});
      const compDexMod = abilityModifier(compAbilities.dex ?? compAbilities.dexterity ?? 10) + d20Penalty(await getConditions('companion', comp.companionId));
      // Halfling Luck: a companion's 1 is rerolled and the new die stands.
      const compRoll = luckyDie(await loadSpeciesActor('companion', comp.companionId), rollInitiative(caught(comp.name, 'companion')));
      let compKey = comp.npcWorldId || `companion:${comp.companionId}`;
      if (!comp.npcWorldId) {
        try { compKey = (await ensureWorldId('npcs', comp.npcId)) || compKey; } catch { /* fallback stands */ }
      }
      turnOrder.push({
        name: comp.name,
        type: 'companion',
        key: compKey,
        roll: compRoll,
        modifier: compDexMod,
        dex: Number(compAbilities.dex ?? compAbilities.dexterity ?? 10),
        initiative: compRoll + compDexMod
      });
    }

    // Enemy initiatives — parse stat blocks (Structural #8).
    // Combat Pipeline #7: Check bestiary first for canonical stats.
    // Priority: bestiary > AI-provided stats > defaults.
    // Step 1 (v1.0.194): the FULL 2024 block resolves for every enemy
    // (bestiaryLookupService: DB statblock_json overlay > canonical
    // data > legacy-shaped row). Default-shaped specs take their
    // numbers from the block; AI-specified numbers stand as given.
    // Either way the block snapshots into combat_enemies.stats_json
    // (migration 085) — saves, resistances and condition immunities
    // read it in combat — and a one-line digest per block joins the
    // system note so the DM narrates real traits and actions. The
    // row keeps the DM's name for the enemy: markers target enemies
    // by that name, and the block's book name may differ (the DM's
    // "Goblin" is the book's "Goblin Warrior").
    // Campaign play slice: in a chapter place, the place's own dangers decide
    // the fight — the waiting wave, whatever count was written.
    const { planPlaceFight, onFightStarted } = await import('./defeatOutcomeService.js');
    let placePlan = null;
    if (context?.sessionId && !context.engineStart) {
      const seqNow = await getCurrentEncounterSeq(context.sessionId);
      const inFight = !!(seqNow && (await getTurnState(context.sessionId, seqNow).catch(() => null))?.turnOrder?.length);
      placePlan = await planPlaceFight(context.characterId, parsed.Enemies, { running: inFight }).catch(() => null);
      if (placePlan && !placePlan.enemies) {
        return { type: 'combat_start', joined: [], encounterSeq: seqNow, combatStart: null,
          systemNote: '[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Those creatures belong to this place and come when the engine says so. No one joined; the fight goes on.' };
      }
    }
    const parsedStats = parseEnemyStats((placePlan ? placePlan.enemies : parsed.Enemies) || '');
    // F3 (combat-loop fix): same-name enemies get distinct names — "Thug 1",
    // "Thug 2" — because every marker finds an enemy by name. The bestiary
    // lookup below still uses the base name.
    const nameCounts = {};
    for (const p of parsedStats) nameCounts[String(p.name).toLowerCase()] = (nameCounts[String(p.name).toLowerCase()] || 0) + 1;
    const nameSeen = {};
    const uniqueNames = parsedStats.map((p) => {
      const k = String(p.name).toLowerCase();
      if (nameCounts[k] < 2) return p.name;
      nameSeen[k] = (nameSeen[k] || 0) + 1;
      return `${p.name} ${nameSeen[k]}`;
    });
    let enemyStats = [];
    const enemyDigests = [];
    let parsedIdx = -1;
    for (const p of parsedStats) {
      parsedIdx++;
      const isDefault = p.maxHp === 10 && p.armorClass === 12 && p.attackBonus === 3;
      const full = await lookupBestiaryFull(p.name).catch(() => null);
      let spec = p;
      if (isDefault) {
        if (full) {
          const primary = primaryActionFor(full);
          spec = {
            name: p.name,
            maxHp: full.hp,
            armorClass: full.ac,
            attackBonus: primary?.attackBonus ?? p.attackBonus,
            damageDice: primary?.damageDice ?? p.damageDice,
            dexMod: full.abilities ? abilityMod(full.abilities.dex) : (full.dexMod ?? p.dexMod),
          };
        } else {
          const entry = await lookupBestiary(p.name).catch(() => null);
          if (entry) {
            spec = {
              name: entry.display_name,
              maxHp: entry.max_hp,
              armorClass: entry.armor_class,
              attackBonus: entry.attack_bonus,
              damageDice: entry.damage_dice,
              dexMod: entry.dex_mod,
            };
          }
        }
      }
      if (full) {
        spec = { ...spec, statsJson: JSON.stringify(full), initiative: full.initiative ?? null };
        const line = bestiaryDigestLine(full);
        if (line) enemyDigests.push(line);
      }
      enemyStats.push({ ...spec, name: uniqueNames[parsedIdx] });
    }

    // Q22: whoever was met before is the same creature, with the same wounds. A wave the
    // place itself sends is new; somebody named and on record as dead does not come.
    let recalled = { back: [], dead: [] };
    if (!context?.engineStart && enemyStats.length) {
      try {
        const { recallEnemies } = await import('./enemyRecordService.js');
        recalled = await recallEnemies(context.characterId, enemyStats, { places: !placePlan?.wave });
        const kept = new Set(recalled.specs.map((s) => s.name));
        for (let i = parsedStats.length - 1; i >= 0; i--) if (!kept.has(enemyStats[i].name)) parsedStats.splice(i, 1);
        enemyStats = recalled.specs;
      } catch (e) { console.error('[combatMarkerService] nobody recalled:', e.message); }
      if (!enemyStats.length) {
        return { type: 'combat_start', joined: [], refusedJoin: recalled.dead, combatStart: null,
          systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${recalled.dead.join(', ')} ${recalled.dead.length === 1 ? 'is' : 'are'} dead on record. No fight started.` };
      }
    }

    // A fight already running (it has a turn state): the listed enemies
    // JOIN it (PM decision, Muse 2026-11-23) — same encounter, initiative
    // rolled for them, slotted into the current order, every existing
    // state kept. Only with no fight running does a fresh fight start.
    if (context?.sessionId && enemyStats.length > 0) {
      const runningSeq = await getCurrentEncounterSeq(context.sessionId);
      const running = runningSeq ? await getTurnState(context.sessionId, runningSeq).catch(() => null) : null;
      if (running?.turnOrder?.length) {
        const joined = await joinRunningFight(context.sessionId, runningSeq, running, parsedStats, enemyStats, enemyDigests, { summoned: !!context.engineStart });
        if (joined.refusedJoin) return joined;
        const { layOut } = await import('./battlefieldService.js');
        await layOut(context.sessionId, runningSeq, parsed).catch((e) => console.error('[combatMarkerService] ground not recorded:', e.message));
        const more = await onFightStarted({ sessionId: context.sessionId, encounterSeq: runningSeq, characterId: context.characterId, fresh: false });
        if (more.note) joined.systemNote += `\n${more.note}`;
        return joined;
      }
    }
    const encounterSeq = context?.sessionId ? await getNextEncounterSeq(context.sessionId) : 1;
    // Created rows come back in insertion order, matching enemyStats
    // by index — that pairing is what stamps each mook's fallback key.
    let createdEnemies = [];
    if (context?.sessionId && enemyStats.length > 0) {
      createdEnemies = await createEncounterEnemies(context.sessionId, encounterSeq, enemyStats);
    }
    // Campaign play slice: what each enemy group wants is rolled now, and the
    // fight is linked to its place.
    let wantsNote = '';
    if (createdEnemies.length) {
      try {
        const started = await onFightStarted({ sessionId: context.sessionId, encounterSeq, characterId: context.characterId, plan: placePlan, fresh: !context.engineStart });
        if (started.note) wantsNote = `\n${started.note}`;
        if (recalled.back.length) wantsNote += `\nMet before, and the same creature${recalled.back.length === 1 ? '' : 's'}, with the wounds they had: ${recalled.back.join(', ')}. Play them knowing the party.`;
        const { armEnemies, glowing } = await import('./lootPlanService.js');
        for (const n of await glowing(context.sessionId, encounterSeq, context.characterId)) wantsNote += `\nThe ${n} the party carries begins to glow: something here is undead or a fiend.`;
        for (const g of await armEnemies(context.sessionId, encounterSeq, context.characterId)) wantsNote += g.use === 'weapon' ? `\n${g.enemy} fights with ${inWords(g.look)}, and it bites deeper than such a thing should; the engine has counted it.` : g.use === 'worn' ? `\n${g.enemy} has ${inWords(g.look)}, and blows glance off it that should not; the engine has counted it.` : `\n${g.enemy} carries a small flask, and will drink from it when badly hurt: the engine does that.`;
        if (placePlan) wantsNote += `\nThe engine set this fight: ${createdEnemies.map((e) => e.name).join(', ')}.`;
      } catch (e) { console.error('[combatMarkerService] fight record failed:', e.message); }
    }
    for (let ei = 0; ei < enemyStats.length; ei++) {
      const enemy = enemyStats[ei];
      const enemyDexMod = enemy.initiative ?? (enemy.dexMod || estimateEnemyDexMod(enemy.name));
      const enemyRoll = rollInitiative(caught(enemy.name, 'enemy'));
      const enemyKey = createdEnemies[ei]
        ? combatFallbackId(context.sessionId, encounterSeq, createdEnemies[ei].id)
        : `enemy:${String(enemy.name).toLowerCase()}`;
      turnOrder.push({
        name: enemy.name,
        type: 'enemy',
        key: enemyKey,
        roll: enemyRoll,
        modifier: enemyDexMod,
        dex: dexScoreOf(enemy, enemyDexMod),
        initiative: enemyRoll + enemyDexMod
      });
    }

    // class-audit gap 8: summons already serving (Hound of Ill Omen,
    // Accursed Specter, Faithful Summons beasts) join the new fight with
    // their own engine-rolled initiative.
    try {
      // A Vestige Patron's vestige has a body in every fight; it acts in the warlock's turn.
      await (await import('./vestigeService.js')).embody(context.sessionId, encounterSeq, context.characterId);
      const { allyTurnEntries } = await import('./allyCombatService.js');
      const { listActiveFriendlyActors } = await import('./entityService.js');
      for (const e of allyTurnEntries(await listActiveFriendlyActors(context.sessionId))) turnOrder.push(e);
    } catch { /* summons are best-effort; the fight starts either way */ }

    turnOrder.splice(0, turnOrder.length, ...sortOrder(turnOrder));

    const orderStr = turnOrder.map(c => `${c.name} (${c.initiative})`).join(', ');
    const digestText = enemyDigests.length
      ? `\nEnemy intel (system facts from the bestiary — narrate these traits, actions and spells faithfully; do not invent others):\n${enemyDigests.map(d => `- ${d}`).join('\n')}`
      : '';
    const systemNote = `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Initiative rolled for the NPCs: ${orderStr}. The engine is now asking ${pendingPlayer.name} to roll a d20${pendingPlayer.extraDie ? ` and a ${pendingPlayer.extraDie} (Tactician)` : ''} for initiative (it adds ${pendingPlayer.modifier >= 0 ? '+' : ''}${pendingPlayer.modifier} after)${pendingPlayer.canSwap ? `; ${pendingPlayer.swapSources.join('/')} lets them swap initiative with a willing ally once` : ''}; nobody acts until that number is in. From then on the ENGINE runs every turn: on each NPC's turn it asks you what that NPC does. Never emit [TURN_ADVANCE].${digestText}${wantsNote}`;

    // Combat Pipeline #2: Store turn order server-side
    if (context?.sessionId) {
      try {
        await initializeTurnOrder(context.sessionId, encounterSeq, turnOrder);
        await setPendingInitiative(context.sessionId, { ...pendingPlayer, encounterSeq, characterId: context.characterId });
        const { layOut } = await import('./battlefieldService.js');
        await layOut(context.sessionId, encounterSeq, parsed);
      } catch (e) {
        console.error('[combatMarkerService] Failed to store turn order:', e.message);
      }
    }

    // Scene layer wiring: COMBAT_START Scene=/Room= auto-links the new
    // encounter to a dungeon room. A failed link surfaces in roomLink
    // and stores nothing; combat still starts (legacy, not a wrong room).
    let roomLink = null;
    if (context?.sessionId && parsed?.Scene != null && parsed?.Room) {
      try {
        const { setEncounterRoom } = await import('./dungeonSceneStorageService.js');
        const linked = await setEncounterRoom({ sessionId: context.sessionId, encounterSeq, sceneId: Number(parsed.Scene), roomKey: String(parsed.Room).trim() });
        roomLink = { success: true, ...linked };
      } catch (e) {
        roomLink = { success: false, reason: e.message };
      }
    }

    return {
      type: 'combat_start',
      combatStart: { turnOrder, currentTurn: 0, round: 1, encounterSeq, awaitingPlayerInitiative: pendingPlayer.name },
      systemNote,
      roomLink
    };
  } catch (e) {
    console.error('[combatMarkerService] COMBAT_START handler failed:', e.message);
    return null;
  }
});

/**
 * COMBAT_END handler. Presence-only marker; the route ends the fight on
 * it (clears the turn state; the client clears the tracker).
 *
 * Combat resolution (Zach 2026-11-23: "Fights need some sort of
 * resolution"): refused while any enemy of the current encounter is
 * still active — the DM gets a note naming who stands and the
 * resolutions that exist (ENEMY_FLEE / ENEMY_SURRENDER / COMBAT_SETTLE).
 */
registerMarkerHandler('COMBAT_END', async (parsed, context) => {
  try {
    if (context?.sessionId) {
      const seq = await getCurrentEncounterSeq(context.sessionId);
      // Only a fight that is running (it has a turn state): an encounter
      // ended before this rule existed may still list "active" enemies.
      const running = seq ? await dbGet('SELECT 1 FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [context.sessionId, seq]).catch(() => null) : null;
      if (running) {
        const { encounterEnemies, isStanding, combatEndRefusalNote } = await import('./combatResolutionService.js');
        const standing = (await encounterEnemies(context.sessionId, seq)).filter(isStanding).map((e) => e.name);
        if (standing.length) {
          return { type: 'combat_end', refused: true, standing, systemNote: combatEndRefusalNote(standing) };
        }
      }
    }
  } catch (e) { console.error('[combatMarkerService] COMBAT_END check failed:', e.message); }
  return { type: 'combat_end' };
});

/**
 * ENEMY_DAMAGE handler (Structural #8).
 * [ENEMY_DAMAGE: Enemy="Goblin" Amount=8] — player dealt damage to an enemy.
 * Server applies it to combat_enemies, reports HP and death.
 */
registerMarkerHandler('ENEMY_DAMAGE', async (parsed, context) => {
  if (!context?.sessionId || !context?.characterId) return null;
  try {
    const enemyName = parsed?.Enemy;
    if (!enemyName) return null;
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return null;
    // Combat item 7: a table cause (Fall/Trap/Hazard) replaces the
    // declared amount — the engine rolls, the DM names the cause.
    // A table field present beats Amount (the table is authoritative).
    const { resolveTableCause, applyTableDamageToEnemy } = await import('./damageTableService.js');
    const tableCause = resolveTableCause({
      fall: parsed?.Fall, trap: parsed?.Trap, hazard: parsed?.Hazard,
      severity: parsed?.Severity, type: parsed?.Type, save: parsed?.Save,
      amount: parsed?.Amount,
    });
    if (tableCause?.refusal) {
      return { type: 'enemy_damage', success: false, reason: tableCause.refusal.reason, remedy: tableCause.refusal.remedy };
    }
    if (tableCause) {
      return applyTableDamageToEnemy(context.sessionId, encounterSeq, enemyName, tableCause, context.characterId);
    }
    const amount = Number(parsed?.Amount);
    if (!Number.isFinite(amount)) return null;
    // XP Decision 2026-10-16: Kill XP auto-award REMOVED. XP is session-end only
    // via LLM scoring (combat/exploration/quests/discovery/social). Death events
    // still record xp_value as input data for the scorer.
    // Kill loot + morale live in applyPartyDamageToEnemy (combat-real B2) —
    // shared with party attacks so a kill resolves identically either way.
    // Item 6, Tier F2: declared player damage records the attacker
    // (the session PC) so a damage-hook reaction can answer it;
    // the type stays null (declared damage is untyped).
    const pcRow = await dbGet('SELECT name FROM characters WHERE id = ?', [context.characterId]);
    const result = await applyPartyDamageToEnemy(context.sessionId, encounterSeq, enemyName, amount, context.characterId,
      { attacker: { kind: 'player', id: context.characterId, name: pcRow?.name || 'Player' } });
    return result;
  } catch (e) {
    console.error('[combatMarkerService] ENEMY_DAMAGE handler failed:', e.message);
    return null;
  }
});

/**
 * Resolve a party member as an attack target (combat-real B1/B2):
 * computed AC for the PC (equipment truth; armor_class column is the
 * no-equipment fallback), stored AC for companions, plus any
 * SET_COVER state recorded for them this encounter. Shared by
 * ENEMY_ATTACK and OPPORTUNITY_ATTACK.
 */
export async function resolvePartyTarget(context, encounterSeq, targetName) {
  let target = null;
  const wanted = String(targetName || '').toLowerCase();
  const c = await dbGet('SELECT id, name, nickname FROM characters WHERE id = ?', [context.characterId]);
  if (c && isPlayerRef(wanted, c.name, c.nickname)) {
    const combatAc = await getPlayerCombatAc(context.characterId).catch(() => null);
    target = { type: 'player', id: c.id, armorClass: combatAc?.ac || 10, name: 'Player' };
  } else {
    const comp = await dbGet(
      `SELECT c.id, c.armor_class, n.name FROM companions c JOIN npcs n ON c.npc_id = n.id
       WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?) LIMIT 1`,
      [context.characterId, targetName]);
    if (comp) target = { type: 'companion', id: comp.id, armorClass: comp.armor_class || 10, name: comp.name };
    else {
      // class-audit gap 8: an enemy can target a summon (hound, specter,
      // Faithful Summons beast) by name.
      try {
        const { findActiveAlly } = await import('./allyCombatService.js');
        const ally = await findActiveAlly(context.sessionId, targetName);
        if (ally) target = { type: 'ally', id: ally.id, armorClass: ally.armorClass || 10, name: ally.name };
      } catch { /* no summon target */ }
    }
  }
  if (target) {
    const cover = await getPartyCover(context.sessionId, encounterSeq, target.name).catch(() => null);
    if (cover) target.cover = cover;
  }
  return target;
}

/**
 * ENEMY_ATTACK handler (Structural #8).
 * [ENEMY_ATTACK: Enemy="Goblin" Target="Player"] — resolve an enemy's attack.
 * Server rolls to-hit vs target AC via rng.js, rolls damage on hit,
 * applies through the HP pipeline. Returns the result for AI narration.
 */
// mechanical-reactions (PM decision 2026-11-25): once a marker in this
// batch paused for the player's reaction, the same NPC's later attacks and
// casts wait behind it and replay after the player answers.
async function queuedBehindReaction(context, key, parsed) {
  if (!context?.reactionHeld) return false;
  const { queueBehindOffer, rebuildMarker } = await import('./reactionOfferService.js');
  return queueBehindOffer(context.sessionId, rebuildMarker(key, parsed));
}

registerMarkerHandler('ENEMY_ATTACK', async (parsed, context) => {
  if (!context?.sessionId || !context?.characterId) return null;
  try {
    if (await queuedBehindReaction(context, 'ENEMY_ATTACK', parsed)) return { type: 'enemy_attack', success: true, queued: true, enemyName: parsed?.Enemy };
    const enemyName = parsed?.Enemy;
    const targetName = parsed?.Target || 'Player';
    if (!enemyName) return null;
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return null;
    // Combat item 8: an incapacitated enemy cannot act, and a
    // charmed enemy cannot attack the charmer. Checked before any
    // reaction spend (Ready branch) or economy spend.
    const gateEnemy = await findActiveEnemy(context.sessionId, encounterSeq, enemyName);
    if (gateEnemy) {
      const gateTarget = await resolvePartyTarget(context, encounterSeq, targetName);
      const blocked = await attackBlockedByConditions('enemy', gateEnemy.id, gateTarget?.type, gateTarget?.id);
      if (blocked) return { type: 'enemy_attack', success: false, reason: blocked };
    }
    // Item 3, Tier 3 (enemy Ready — Zach's veto of party-only
    // Ready): a readied enemy attack fires via Ready="true" — the
    // stored READY and an available reaction are required, and the
    // reaction is spent on the firing, exactly like the party path.
    if (actionTruthy(parsed?.Ready)) {
      // Item 5: a readied attack cannot also be a legendary action —
      // refused here, before any reaction is spent.
      if (actionTruthy(parsed?.Legendary)) {
        return { type: 'enemy_attack', success: false, reason: 'a readied attack cannot also be a legendary action', reactionConsumed: false };
      }
      const enemy = await findActiveEnemy(context.sessionId, encounterSeq, enemyName);
      if (!enemy) return null;
      const enemyKey = combatFallbackId(context.sessionId, encounterSeq, enemy.id);
      const readyEntry = await getEntry(context.sessionId, encounterSeq, enemyKey);
      if (!readyEntry.ready) return { type: 'enemy_attack', success: false, reason: `no readied action stored for ${enemyName}`, reactionConsumed: false };
      const st = await getTurnState(context.sessionId, encounterSeq);
      if (st) {
        if (!(await hasReactionAvailable(context.sessionId, encounterSeq, enemyName))) return { type: 'enemy_attack', success: false, reason: 'reaction already used', reactionConsumed: false };
        await useReaction(context.sessionId, encounterSeq, enemyName);
      }
      await clearField(context.sessionId, encounterSeq, enemyKey, 'ready');
      const target = await resolvePartyTarget(context, encounterSeq, targetName);
      if (!target) return { type: 'enemy_attack', success: false, reason: `unknown target: ${targetName}`, reactionConsumed: true };
      const attack = await resolveEnemyAttack(context.sessionId, encounterSeq, enemyName, target, { reaction: true, damageType: parsed?.Type || null });
      if (attack?.held) context.reactionHeld = true;
      return { type: 'enemy_attack', success: true, readyFired: true, reactionConsumed: true, attack };
    }
    const target = await resolvePartyTarget(context, encounterSeq, targetName);
    if (!target) return null;
    // Item 5: enemy action economy — the resolver enforces the cap,
    // multiattack accounting, legendary budget, and bonus budget.
    const economyOpts = {
      multiattack: actionTruthy(parsed?.Multiattack),
      legendary: actionTruthy(parsed?.Legendary),
      legendaryCost: parsed?.Cost != null ? Number(parsed.Cost) : 1,
      legendaryTotal: parsed?.LegendaryTotal != null ? Number(parsed.LegendaryTotal) : null,
      bonus: actionTruthy(parsed?.Bonus),
      damageType: parsed?.Type || null,
    };
    const result = await resolveEnemyAttack(context.sessionId, encounterSeq, enemyName, target, { ...economyOpts, through: parsed?.Through || null, story: context.narrative });
    if (result?.held) context.reactionHeld = true;
    return result;
  } catch (e) {
    console.error('[combatMarkerService] ENEMY_ATTACK handler failed:', e.message);
    return null;
  }
});

// ---------------------------------------------------------------------------
// Combat item 5: enemy action economy markers.
// MULTIATTACK declares a turn's pattern; LEGENDARY_SPEND spends the
// legendary budget on non-attacks; LAIR_ACTION fires the lair's
// once-per-round action; ENEMY_SLOTS sets a caster's slots;
// ENEMY_CAST resolves through enemySpellService (item 6).
// All five return { success: false, reason } for a missing enemy.
// ---------------------------------------------------------------------------
registerMarkerHandler('MULTIATTACK', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const enemyName = parsed?.Enemy;
    if (!enemyName) return { type: 'multiattack', success: false, reason: 'MULTIATTACK needs Enemy=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'multiattack', success: false, reason: 'no active encounter' };
    const enemy = await findActiveEnemy(context.sessionId, encounterSeq, enemyName);
    if (!enemy) return { type: 'multiattack', success: false, reason: `unknown enemy: ${enemyName}` };
    const { declareMultiattack } = await import('./enemyEconomyService.js');
    const key = combatFallbackId(context.sessionId, encounterSeq, enemy.id);
    const actions = String(parsed?.Attacks || '').split(',');
    const declared = await declareMultiattack(context.sessionId, encounterSeq, key, enemy.name, actions);
    if (declared.error) return { type: 'multiattack', success: false, reason: declared.error };
    return { type: 'multiattack', success: true, enemy: declared.enemy, actions: declared.actions };
  } catch (e) {
    console.error('[combatMarkerService] MULTIATTACK handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('LEGENDARY_SPEND', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const enemyName = parsed?.Enemy;
    if (!enemyName) return { type: 'legendary_spend', success: false, reason: 'LEGENDARY_SPEND needs Enemy=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'legendary_spend', success: false, reason: 'no active encounter' };
    const enemy = await findActiveEnemy(context.sessionId, encounterSeq, enemyName);
    if (!enemy) return { type: 'legendary_spend', success: false, reason: `unknown enemy: ${enemyName}` };
    const { spendLegendary } = await import('./enemyEconomyService.js');
    const key = combatFallbackId(context.sessionId, encounterSeq, enemy.id);
    const spent = await spendLegendary(context.sessionId, encounterSeq, key, enemy.name, enemy.id,
      parsed?.Cost != null ? Number(parsed.Cost) : 1,
      parsed?.Total != null ? Number(parsed.Total) : null);
    if (spent.error) return { type: 'legendary_spend', success: false, reason: spent.error };
    return { type: 'legendary_spend', success: true, enemy: enemy.name, effect: parsed?.Effect || null, legendaryRemaining: spent.legendaryRemaining ?? null, tracked: spent.spent };
  } catch (e) {
    console.error('[combatMarkerService] LEGENDARY_SPEND handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('LAIR_ACTION', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const lairName = parsed?.Lair;
    const effect = parsed?.Effect;
    if (!lairName || !effect) return { type: 'lair_action', success: false, reason: 'LAIR_ACTION needs Lair= and Effect=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'lair_action', success: false, reason: 'no active encounter' };
    const { declareLairAction } = await import('./enemyEconomyService.js');
    const declared = await declareLairAction(context.sessionId, encounterSeq, lairName, effect);
    if (declared.error) return { type: 'lair_action', success: false, reason: declared.error };
    return { type: 'lair_action', success: true, lair: declared.lair, effect: declared.effect, round: declared.round };
  } catch (e) {
    console.error('[combatMarkerService] LAIR_ACTION handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('ENEMY_SLOTS', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const enemyName = parsed?.Enemy;
    const spec = parsed?.Slots;
    if (!enemyName || !spec) return { type: 'enemy_slots', success: false, reason: 'ENEMY_SLOTS needs Enemy= and Slots=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'enemy_slots', success: false, reason: 'no active encounter' };
    const enemy = await findActiveEnemy(context.sessionId, encounterSeq, enemyName);
    if (!enemy) return { type: 'enemy_slots', success: false, reason: `unknown enemy: ${enemyName}` };
    const { parseSlotsSpec, setEnemySlots } = await import('./enemyEconomyService.js');
    const slots = parseSlotsSpec(spec);
    await setEnemySlots(enemy.id, slots);
    return { type: 'enemy_slots', success: true, enemy: enemy.name, slots };
  } catch (e) {
    console.error('[combatMarkerService] ENEMY_SLOTS handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('ENEMY_CAST', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    if (await queuedBehindReaction(context, 'ENEMY_CAST', parsed)) return { type: 'enemy_cast', success: true, queued: true, enemy: parsed?.Enemy };
    const enemyName = parsed?.Enemy;
    const spell = parsed?.Spell;
    if (!enemyName || !spell) return { type: 'enemy_cast', success: false, reason: 'ENEMY_CAST needs Enemy= and Spell=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'enemy_cast', success: false, reason: 'no active encounter' };
    const enemy = await findActiveEnemy(context.sessionId, encounterSeq, enemyName);
    if (!enemy) return { type: 'enemy_cast', success: false, reason: `unknown enemy: ${enemyName}` };
    const key = combatFallbackId(context.sessionId, encounterSeq, enemy.id);
    // A darkenbeast's stored spell, cast through it by whoever made it.
    const traits = await import('./creatureTraitService.js');
    const via = parsed?.Via ? await traits.imprintReady(context.sessionId, encounterSeq, enemy, String(parsed.Via), spell, parsed?.Level) : null;
    if (via?.refuse) return { type: 'enemy_cast', success: false, reason: via.refuse, remedy: via.remedy };
    const level = via ? via.level : await (await import('./enemyEconomyService.js')).enemyCastLevel(enemy, spell, parsed?.Level);
    // A spell of its day spends no slot, so the rule of one slot a turn leaves it alone.
    const day = via ? null : await (await import('./enemyEconomyService.js')).dailySpell(enemy.name, spell);
    const slotLevel = via || day ? 0 : level;
    const mimic = !!day?.mimic; // Spell Mimicry is an effect, not a casting: nothing counters it.
    // A reaction-only spell (Shield, Counterspell, …) implies Reaction="true".
    const { isReactionOnlySpell } = await import('./enemySpellService.js');
    const reaction = actionTruthy(parsed?.Reaction) || isReactionOnlySpell(spell);
    const dc = parsed?.Dc != null ? Number(parsed.Dc) : null;
    const targets = [];
    if (parsed?.Target) targets.push(String(parsed.Target));
    if (parsed?.Targets) {
      for (const t of String(parsed.Targets).split(',')) {
        const name = t.trim();
        if (name) targets.push(name);
      }
    }
    // Combat item 8: an incapacitated enemy cannot cast, and a
    // charmed enemy cannot target the charmer with a harmful spell.
    // Checked before prereqs, so a refusal consumes nothing.
    if (await hasIncapacitatingCondition('enemy', enemy.id)) {
      return { type: 'enemy_cast', success: false, reason: `${enemy.name} is incapacitated and cannot take actions` };
    }
    if (targets.length) {
      const enemyCharmer = await charmerFor('enemy', enemy.id);
      const { spellIsHarmful } = await import('./spellCastService.js');
      if (enemyCharmer && spellIsHarmful(spell)) {
        for (const t of targets) {
          const pt = await resolvePartyTarget(context, encounterSeq, t);
          let tKind = pt?.type || null;
          let tId = pt?.id ?? null;
          if (!tKind) {
            const te = await findActiveEnemy(context.sessionId, encounterSeq, t);
            if (te) { tKind = 'enemy'; tId = te.id; }
          }
          if (tKind && enemyCharmer.kind === tKind && Number(enemyCharmer.id) === Number(tId)) {
            return { type: 'enemy_cast', success: false, reason: `${enemy.name} is charmed by ${enemyCharmer.name || 'the target'} and cannot target them with harmful spells` };
          }
        }
      }
    }
    // arcana-spells-feats: the same reach and the same refusals as the party's casts.
    const active = await import('./activeSpellService.js');
    const set = reaction ? { targets } : await active.beforeSpell({ ...context, choice: parsed?.Choice || null }, { spell, level: Math.max(level, 0), targets, casterName: enemy.name });
    if (set.refuse) return { type: 'enemy_cast', success: false, reason: set.refuse, remedy: set.remedy };
    targets.splice(0, targets.length, ...set.targets);
    const ess = await import('./enemySpellService.js');
    // (a) Prereqs before any spend: reaction validity, save DC and
    // attack-bonus availability. A refused cast consumes nothing.
    const prereq = await ess.enemyCastPrereqs(context.sessionId, encounterSeq, enemy, spell, {
      reaction, level, dc, atkBonus: parsed?.AtkBonus != null ? Number(parsed.AtkBonus) : null, bare: !!via || mimic,
    });
    if (!prereq.allowed) return { type: 'enemy_cast', success: false, reason: prereq.reason, remedy: prereq.remedy, ...(prereq.componentRefusal ? { componentRefusal: true, spell } : {}) };
    // (b) Reaction budget, checked before the slot spend.
    if (reaction) {
      const rc = await ess.checkReaction(context.sessionId, encounterSeq, enemy.name);
      if (!rc.allowed) return { type: 'enemy_cast', success: false, reason: rc.reason, remedy: rc.remedy };
    } else {
      // (c) Enemy leveled-spell rule (bonus/action symmetry, long
      // casting times refused in combat).
      const { lookupSpell } = await import('../data/spellCatalog.js');
      const castTime = lookupSpell(spell)?.castTime || 'action';
      const ruled = await ess.checkEnemyLeveledRule(context.sessionId, encounterSeq, key, { castTime, level: slotLevel });
      if (!ruled.allowed) return { type: 'enemy_cast', success: false, reason: ruled.reason, remedy: ruled.remedy };
    }
    // (d) Economy + slot (slot availability before economy spend).
    // mechanical-reactions item 2: an enemy Counterspell is ARMED here
    // (slot availability checked, nothing spent) and pays its slot and
    // reaction when it fires on the party cast it answers.
    const armingCounter = reaction && String(spell).toLowerCase().trim() === 'counterspell';
    const { castEnemySpell, restoreEnemySlot } = await import('./enemyEconomyService.js');
    const cast = await castEnemySpell(context.sessionId, encounterSeq, key, enemy.id, enemy.name, spell, level,
      { bonus: actionTruthy(parsed?.Bonus), legendary: actionTruthy(parsed?.Legendary),
        legendaryCost: parsed?.Cost != null ? Number(parsed.Cost) : 1, dc, reaction, deferSlot: armingCounter, stored: !!via });
    if (cast.error) return { type: 'enemy_cast', success: false, reason: cast.error };
    const burned = via ? { house: true, line: await traits.imprintSpent(context.sessionId, encounterSeq, enemy, via.beast) } : {};
    if (!reaction) {
      const { lookupSpell } = await import('../data/spellCatalog.js');
      const castTime = lookupSpell(spell)?.castTime || 'action';
      await ess.markEnemyLeveledCast(context.sessionId, encounterSeq, key, { castTime, level: slotLevel });
    }
    // (e) Counterspell interception (non-reaction casts only): the
    // counter never launders an illegal cast — economy already ran.
    // mechanical-reactions (PM decision 2026-11-25): with no counter armed
    // in this batch, the engine asks the PLAYER — when Counterspell is
    // actually available (known, level-3+ slot, reaction free) — before
    // the spell resolves. The enemy's slot and action are already spent.
    if (!reaction && !mimic && context.characterId && !(context.armedCounterspells || []).length) {
      const { maybeOfferCounterspell } = await import('./reactionOfferService.js');
      const offer = await maybeOfferCounterspell(context.sessionId, encounterSeq, context.characterId, {
        enemyName: enemy.name, enemyKey: key, spell: cast.spell, castLevel: cast.level,
        resolveOpts: { targets, dc, atkBonus: parsed?.AtkBonus != null ? Number(parsed.AtkBonus) : null,
          casterLevel: parsed?.CasterLevel != null ? Number(parsed.CasterLevel) : null,
          reaction: false, choice: parsed?.Choice || null, sessionCharacterId: context.characterId ?? null },
      }).catch(() => null);
      if (offer) {
        context.reactionHeld = true;
        return { type: 'enemy_cast', success: true, held: true, enemy: enemy.name, spell: cast.spell, level: cast.level, slotsRemaining: cast.slotsRemaining, reactionOffer: offer.prompt, ...burned };
      }
    }
    // Power Word Pain on the caster: the save comes before the spell.
    if (!reaction && !mimic) {
      const pain = await active.painBeforeCasting(context, { kind: 'enemy', id: enemy.id, name: enemy.name }, spell);
      if (pain && !pain.success) {
        const refunded = await restoreEnemySlot(enemy.id, cast.level);
        return { type: 'enemy_cast', success: true, countered: true, pain: true, house: true, enemy: enemy.name, spell: cast.spell, level: cast.level, slotRefunded: refunded.restored, line: [`${enemy.name} starts on ${cast.spell}, and the pain breaks it off.`, burned.line].filter(Boolean).join(' ') };
      }
    }
    if (!reaction && !mimic) {
      const counter = ess.takePartyCounter(context, enemy.name);
      const fired = counter ? await ess.firePartyCounter(context, counter) : { fired: false };
      if (fired.fired) {
        const save = await ess.rollEnemySave(context.sessionId, encounterSeq, enemy, 'con', counter.dc, spell, { magical: true });
        if (!save.success) {
          // 2024 PHB Counterspell: the action is wasted, but the slot
          // isn't expended — give back the slot castEnemySpell spent.
          const refunded = await restoreEnemySlot(enemy.id, cast.level);
          return { type: 'enemy_cast', success: true, countered: true, counterspeller: counter.counterspeller, enemy: enemy.name, spell: cast.spell, level: cast.level, slotRefunded: refunded.restored, slotsRemaining: refunded.restored ? refunded.slotsRemaining : cast.slotsRemaining, ...burned };
        }
      }
    }
    // (f) Resolution (Tiers A–D, F, F2).
    const resolved = await ess.resolveEnemyCast(context.sessionId, encounterSeq, enemy, key, spell, level, {
      targets, dc, atkBonus: parsed?.AtkBonus != null ? Number(parsed.AtkBonus) : null,
      casterLevel: parsed?.CasterLevel != null ? Number(parsed.CasterLevel) : null,
      reaction, choice: parsed?.Choice || null, sessionCharacterId: context.characterId ?? null,
    });
    // (g) Reaction spent only after successful resolution — except an
    // armed Counterspell, whose reaction is spent when it fires.
    if (reaction && !armingCounter && resolved?.success !== false) {
      await ess.spendReaction(context.sessionId, encounterSeq, enemy.name);
    }
    const out = { ...resolved, enemy: enemy.name, spell: cast.spell, level: cast.level, slotsRemaining: cast.slotsRemaining, dc: cast.dc, ...burned };
    if (reaction || resolved?.success === false) return out;
    const saveDc = dc ?? cast.dc ?? await ess.enemySpellDc(enemy, null);
    const left = await active.afterSpell(context, { spell: cast.spell, level: cast.level, caster: { kind: 'enemy', id: enemy.id, key, name: enemy.name }, targets, plan: set.plan, choice: parsed?.Choice || null, res: resolved, dc: saveDc, mod: await ess.enemyCastingMod(enemy, saveDc, null) });
    return left ? { ...out, house: true, line: [left.line, burned.line].filter(Boolean).join(' ') || null, fact: left.fact || left.line } : out;
  } catch (e) {
    console.error('[combatMarkerService] ENEMY_CAST handler failed:', e.message);
    return null;
  }
});

/**
 * OPPORTUNITY_ATTACK handler (Combat Pipeline #5).
 * [OPPORTUNITY_ATTACK: Attacker="Name" Target="Name"] — reaction attack when
 * a combatant leaves reach. Consumes the attacker's reaction for the round.
 */
registerMarkerHandler('OPPORTUNITY_ATTACK', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const attacker = parsed?.Attacker;
    const target = parsed?.Target;
    if (!attacker || !target) return null;
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return null;
    // Item 3, Tier 3: a Disengaged mover cannot be opportunity-
    // attacked — and the refusal must NOT burn the attacker's
    // reaction, so this check goes before the reaction burn below.
    try {
      const partyMover = await resolvePartyTarget(context, encounterSeq, target);
      let moverKey = null;
      if (partyMover) moverKey = await ledgerKeyForTarget(partyMover.type, partyMover.id);
      else {
        const enemyMover = await findActiveEnemy(context.sessionId, encounterSeq, target);
        if (enemyMover) moverKey = combatFallbackId(context.sessionId, encounterSeq, enemyMover.id);
      }
      if (moverKey) {
        const moverEntry = await getEntry(context.sessionId, encounterSeq, moverKey);
        if (moverEntry.disengage) return { type: 'opportunity_attack', success: false, reason: `${target} Disengaged — opportunity attacks cannot target them`, attacker, target, reactionConsumed: false };
      }
    } catch { /* best-effort; a failed check must not block the OA */ }
    // Combat item 8: an incapacitated attacker cannot react, and a
    // charmed attacker cannot attack the charmer. Checked BEFORE
    // the reaction is spent, so a refusal consumes nothing.
    const oaEnemyAttacker = await findActiveEnemy(context.sessionId, encounterSeq, attacker);
    if (oaEnemyAttacker) {
      const { opportunityBlocked } = await import('./martialFeatService.js');
      const reeling = await opportunityBlocked(context.sessionId, encounterSeq, oaEnemyAttacker);
      if (reeling) return { type: 'opportunity_attack', success: false, reason: reeling, attacker, target, reactionConsumed: false };
      const oaPartyTarget = await resolvePartyTarget(context, encounterSeq, target);
      const oaBlocked = await attackBlockedByConditions('enemy', oaEnemyAttacker.id, oaPartyTarget?.type, oaPartyTarget?.id);
      if (oaBlocked) return { type: 'opportunity_attack', success: false, reason: oaBlocked, attacker, target, reactionConsumed: false };
    } else {
      const oaCharacter = await dbGet('SELECT * FROM characters WHERE id = ?', [context.characterId]);
      const oaIsPc = isPlayerRef(attacker, oaCharacter?.name, oaCharacter?.nickname);
      const oaEnemyTarget = await findActiveEnemy(context.sessionId, encounterSeq, target);
      if (oaIsPc) {
        const oaBlocked = await attackBlockedByConditions('player', context.characterId, 'enemy', oaEnemyTarget?.id);
        if (oaBlocked) return { type: 'opportunity_attack', success: false, reason: oaBlocked, attacker, target, reactionConsumed: false };
      } else {
        const oaCompId = await findCompanionIdByName(context.characterId, attacker);
        if (oaCompId) {
          const oaBlocked = await attackBlockedByConditions('companion', oaCompId, 'enemy', oaEnemyTarget?.id);
          if (oaBlocked) return { type: 'opportunity_attack', success: false, reason: oaBlocked, attacker, target, reactionConsumed: false };
        }
      }
    }
    // Check reaction availability (D&D 2024: one per round)
    const available = await hasReactionAvailable(context.sessionId, encounterSeq, attacker);
    if (!available) {
      return { type: 'opportunity_attack', success: false, reason: 'reaction_already_used', attacker, target };
    }
    await useReaction(context.sessionId, encounterSeq, attacker);
    // Combat-real B6: resolve a REAL attack through whichever resolver
    // owns the attacker. Enemy → resolveEnemyAttack against the party
    // target; companion → partyAttackService's server roll; the PC → a
    // pending attack (the player rolls for their own reaction).
    const enemyAttacker = await findActiveEnemy(context.sessionId, encounterSeq, attacker);
    if (enemyAttacker) {
      const partyTarget = await resolvePartyTarget(context, encounterSeq, target);
      if (!partyTarget) return { type: 'opportunity_attack', success: false, reason: `unknown target: ${target}`, attacker, target, reactionConsumed: true };
      const attack = await resolveEnemyAttack(context.sessionId, encounterSeq, attacker, partyTarget, { reaction: true });
      if (attack?.held) context.reactionHeld = true;
      return { type: 'opportunity_attack', success: true, attacker, target, reactionConsumed: true, attack };
    }
    const enemyTarget = await findActiveEnemy(context.sessionId, encounterSeq, target);
    if (!enemyTarget) return { type: 'opportunity_attack', success: false, reason: `unknown target: ${target}`, attacker, target, reactionConsumed: true };
    const { createPcPendingAttack, resolveCompanionAttack } = await import('./partyAttackService.js');
    // NOTE: findCompanionIdByName is NOT re-imported here. It comes from the
    // static item-8 import at the top; a local re-import in this try block
    // shadowed the companion branch above into TDZ and crashed every
    // companion opportunity attack (capstone + combat-real gate).
    const character = await dbGet('SELECT * FROM characters WHERE id = ?', [context.characterId]);
    const isPc = isPlayerRef(attacker, character?.name, character?.nickname);
    if (isPc) {
      // Item 3, Tier 1: reactions are exempt from the turn-identity
      // gate (they legitimately fire on others' turns); their flags
      // are slot-keyed, so they are fresh on the reaction's slot.
      const { pending, error } = await createPcPendingAttack(context.sessionId, context.characterId, character, enemyTarget, { reaction: true });
      if (error) return { type: 'opportunity_attack', success: false, reason: error, attacker, target, reactionConsumed: true };
      return { type: 'opportunity_attack', success: true, attacker, target, reactionConsumed: true, pending: true, pendingAttack: pending };
    }
    const compId = await findCompanionIdByName(context.characterId, attacker);
    if (!compId) return { type: 'opportunity_attack', success: false, reason: `unknown attacker: ${attacker}`, attacker, target, reactionConsumed: true };
    const companionRow = await dbGet(`SELECT c.*, n.name AS display_name FROM companions c LEFT JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?`, [compId]);
    const attack = await resolveCompanionAttack(context.sessionId, context.characterId, companionRow, enemyTarget, { reaction: true });
    return { type: 'opportunity_attack', success: true, attacker, target, reactionConsumed: true, attack };
  } catch (e) {
    console.error('[combatMarkerService] OPPORTUNITY_ATTACK handler failed:', e.message);
    return null;
  }
});

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Combat item 4, movement v1 (zones): the fight is a graph of named
// areas, not a grid. ZONES declares the graph (areas + foot-cost
// edges + optional starting placements); MOVE walks it on a turn
// movement budget; DASH doubles this turn's budget. Same area =
// 5 ft for reach and range purposes; no zones declared = one area
// ("the fight"), a brawl, all melee. Zone names cannot contain
// ',', ':' or '-' (the list, feet, and edge separators).
// ---------------------------------------------------------------------------
registerMarkerHandler('ZONES', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const zonesRaw = String(parsed?.Zones || '').trim();
    if (!zonesRaw) return { type: 'zones', success: false, reason: 'ZONES needs Zones="area1,area2"' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'zones', success: false, reason: 'no active encounter' };
    const { readZones, writeZones, normalizeZone, edgeKey } = await import('./movementService.js');
    const existing = await readZones(context.sessionId, encounterSeq);
    if (!existing) return { type: 'zones', success: false, reason: 'no combat turn state — declare zones after COMBAT_START' };
    const zones = [...new Set(zonesRaw.split(',').map((z) => normalizeZone(z)).filter(Boolean))];
    if (!zones.length) return { type: 'zones', success: false, reason: 'ZONES needs at least one area in Zones=' };
    const edges = {};
    const edgesRaw = String(parsed?.Edges || '').trim();
    if (edgesRaw) {
      for (const part of edgesRaw.split(',')) {
        const seg = part.trim();
        if (!seg) continue;
        const bits = seg.split(':');
        if (bits.length < 2 || bits.length > 3) return { type: 'zones', success: false, reason: `bad edge "${seg}" — use "area1-area2:feet" or "area1-area2:feet:difficult"` };
        const pair = bits[0].split('-');
        if (pair.length !== 2) return { type: 'zones', success: false, reason: `bad edge "${seg}" — use "area1-area2:feet"` };
        const a = normalizeZone(pair[0]);
        const b = normalizeZone(pair[1]);
        const feet = Number(bits[1]);
        if (!zones.includes(a) || !zones.includes(b)) return { type: 'zones', success: false, reason: `edge "${seg}" names an area not in Zones=` };
        if (!Number.isFinite(feet) || feet <= 0) return { type: 'zones', success: false, reason: `edge "${seg}" needs a positive feet value` };
        edges[edgeKey(a, b)] = { feet, difficult: String(bits[2] || '').toLowerCase().trim() === 'difficult' };
      }
    }
    // A re-declaration replaces the graph wholesale. Positions
    // survive when their area still exists; otherwise they fall
    // back to the first declared area (via positionOf).
    const positions = {};
    for (const [key, zone] of Object.entries(existing.positions || {})) {
      if (zones.includes(zone)) positions[key] = zone;
    }
    const placesRaw = String(parsed?.Places || '').trim();
    const placed = [];
    if (placesRaw) {
      for (const part of placesRaw.split(',')) {
        const seg = part.trim();
        if (!seg) continue;
        const bits = seg.split(':');
        if (bits.length !== 2) return { type: 'zones', success: false, reason: `bad placement "${seg}" — use "Name:area"` };
        const zone = normalizeZone(bits[1]);
        if (!zones.includes(zone)) return { type: 'zones', success: false, reason: `placement "${seg}" names an area not in Zones=` };
        const target = await resolveActionTarget(context, encounterSeq, bits[0].trim());
        if (!target) return { type: 'zones', success: false, reason: `unknown combatant: ${bits[0].trim()}` };
        positions[target.key] = zone;
        placed.push({ name: target.name, zone });
      }
    }
    const { parseLandmarks } = await import('./battlefieldService.js');
    const ok = await writeZones(context.sessionId, encounterSeq, { zones, edges, positions, ...(parsed?.Landmarks ? { landmarks: { ...existing.landmarks, ...parseLandmarks(parsed.Landmarks) } } : {}) });
    if (parsed?.Narrow !== undefined) await (await import('./combatFactsService.js')).changeFacts(context.sessionId, encounterSeq, (f) => { f.narrow = !!parsed.Narrow; });
    if (!ok) return { type: 'zones', success: false, reason: 'could not store the zone graph' };
    return { type: 'zones', success: true, zones, edges: Object.keys(edges).length, placed };
  } catch (e) {
    console.error('[combatMarkerService] ZONES handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('MOVE', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const targetRaw = String(parsed?.Target || '').trim();
    const toRaw = String(parsed?.To || '').trim();
    if (!targetRaw || !toRaw) return { type: 'move', success: false, reason: 'MOVE needs Target= and To=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'move', success: false, reason: 'no active encounter' };
    const mover = await resolveActionTarget(context, encounterSeq, targetRaw);
    if (!mover) return { type: 'move', success: false, reason: `unknown mover: ${targetRaw}` };
    const { readZones, writeZones, normalizeZone, edgeKey, positionOf, moveCost, moveBudget, spendMove, speedFor, isSpeedZero, provokedByMove } = await import('./movementService.js');
    const data = await readZones(context.sessionId, encounterSeq);
    if (!data) return { type: 'move', success: false, reason: 'no combat turn state — move after COMBAT_START' };
    // Turn-gated for the party (Q1); enemies are DM-governed (Q2).
    if (mover.kind !== 'enemy') {
      const gateErr = await gateActionTarget(context, encounterSeq, mover);
      if (gateErr) return { type: 'move', success: false, reason: gateErr };
    }
    // Prone: the only way on is to crawl, at twice the cost (2024).
    const crawling = (await getConditions(mover.kind, mover.id)).includes('prone');
    // Speed 0 (grappled / restrained) cannot move at all.
    if (await isSpeedZero(context.sessionId, mover.kind, mover.id)) return { type: 'move', success: false, reason: `${mover.name} cannot move (speed 0)` };
    const to = normalizeZone(toRaw);
    const from = positionOf(data, mover.key);
    let cost = null;
    let path = null;
    let nextData = data;
    // HOMEBREW Quarterstaff Mastery: difficult ground costs nothing extra.
    const { ignoresDifficultGround, enemyMoved } = await import('./martialFeatService.js');
    const sure = await ignoresDifficultGround(mover.kind, mover.id);
    if (data.zones.includes(to)) {
      const found = moveCost(sure ? { ...data, edges: Object.fromEntries(Object.entries(data.edges || {}).map(([k, e]) => [k, { ...e, difficult: false }])) } : data, from, to);
      if (!found) return { type: 'move', success: false, reason: `no path from ${from} to ${to}` };
      cost = found.cost;
      path = found.path;
    } else {
      // Organic creation: a new area joined to the mover's area by
      // the declared distance (a difficult edge when flagged). When
      // no graph exists yet, the mover's default area becomes the
      // first declared area so the edge has both ends.
      const feet = Number(parsed?.Distance);
      if (!Number.isFinite(feet) || feet <= 0) return { type: 'move', success: false, reason: `To="${toRaw}" is not a declared area — MOVE needs Distance="feet" to create it` };
      const difficult = actionTruthy(parsed?.Difficult);
      nextData = { zones: data.zones.length ? [...data.zones, to] : [from, to], edges: { ...data.edges, [edgeKey(from, to)]: { feet, difficult } }, positions: { ...data.positions } };
      cost = difficult && !sure ? feet * 2 : feet;
      path = [from, to];
    }
    const speed = await speedFor(context.sessionId, mover.kind, mover.id);
    const budget = await moveBudget(context.sessionId, encounterSeq, mover.key);
    if (!budget) return { type: 'move', success: false, reason: 'no movement budget — move after COMBAT_START' };
    const allowance = speed * (budget.dashed ? 2 : 1);
    const remaining = allowance - budget.spent;
    if (crawling) cost *= 2;
    // A stretched floor: every foot is hard going for the one it holds.
    const { hardGround } = await import('./activeSpellService.js');
    if (!sure && await hardGround(context.sessionId, mover)) cost *= 2;
    if (cost > remaining) return { type: 'move', success: false, reason: `${mover.name} has ${remaining} ft of movement left, but ${to} costs ${cost} ft` };
    const spent = await spendMove(context.sessionId, encounterSeq, mover.key, cost);
    if (!spent) return { type: 'move', success: false, reason: 'could not record the movement' };
    nextData.positions[mover.key] = to;
    const stored = await writeZones(context.sessionId, encounterSeq, nextData);
    if (!stored) return { type: 'move', success: false, reason: 'could not store the move' };
    // Scene layer wiring: a declared Room= re-links the encounter to
    // that room after a successful move (same scene as the current
    // link, or Scene= when given). A failed re-link never undoes the
    // move; it surfaces in roomLink. No Room= means no re-link — zone
    // names are not room keys.
    let roomLink = null;
    if (parsed?.Room) {
      try {
        const { relinkOnMove } = await import('./sceneLinkService.js');
        const sceneNum = parsed?.Scene != null && !Number.isNaN(Number(parsed.Scene)) ? Number(parsed.Scene) : null;
        roomLink = await relinkOnMove({ sessionId: context.sessionId, encounterSeq, roomKey: String(parsed.Room).trim(), sceneId: sceneNum });
      } catch (e) { roomLink = { success: false, reason: e.message }; }
    }
    // Opportunity attacks: whoever's reach the mover left, step by
    // step. Disengaged or hidden movers provoke nobody.
    let provoked = [];
    try {
      const entry = await getEntry(context.sessionId, encounterSeq, mover.key);
      provoked = await provokedByMove(context.sessionId, encounterSeq, mover.key, mover.kind === 'enemy' ? 'enemy' : 'party', path, !!entry.hidden, !!entry.disengage);
    } catch { /* best-effort */ }
    // HOMEBREW Spear Mastery (Braced): the ground covered in a spear's reach.
    let braced = [];
    if (mover.kind === 'enemy') {
      try { braced = await enemyMoved(context.sessionId, encounterSeq, context.characterId, mover.id, path); }
      catch (e) { console.error('[combatMarkerService] braced spear failed:', e.message); }
    }
    // Whatever they stood in is over once they have gone; leaving somebody's reach costs a blow.
    const { breakPositions, takeOpportunities } = await import('./manoeuvreService.js');
    if (from !== to) await breakPositions(context.sessionId, encounterSeq, mover.key);
    const opportunities = await takeOpportunities(context, provoked, mover.kind === 'player' ? 'Player' : mover.name, encounterSeq);
    return { type: 'move', success: true, opportunities, mover: mover.name, from, to, feet: cost, remaining: remaining - cost, provoked: provoked.map((p) => p.name), roomLink, ...(braced.length ? { braced } : {}) };
  } catch (e) {
    console.error('[combatMarkerService] MOVE handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('DASH', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const targetRaw = String(parsed?.Target || '').trim();
    if (!targetRaw) return { type: 'dash', success: false, reason: 'DASH needs Target=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'dash', success: false, reason: 'no active encounter' };
    const target = await resolveActionTarget(context, encounterSeq, targetRaw);
    if (!target) return { type: 'dash', success: false, reason: `unknown target: ${targetRaw}` };
    // Combat item 8: incapacitated creatures cannot take actions.
    if (await hasIncapacitatingCondition(target.kind, target.id)) return { type: 'dash', success: false, reason: `${target.name} is incapacitated and cannot take actions` };
    if ((await getConditions(target.kind, target.id)).includes('hobbled')) return { type: 'dash', success: false, reason: `${target.name} cannot Dash: the footing is gone from under them` };
    // Turn-gated for the party (Q1); enemies are DM-governed (Q2).
    if (target.kind !== 'enemy') {
      const gateErr = await gateActionTarget(context, encounterSeq, target);
      if (gateErr) return { type: 'dash', success: false, reason: gateErr };
    }
    const { moveBudget, setDashed, speedFor } = await import('./movementService.js');
    // Bonus="true" is the Cunning Action / Step of the Wind bridge
    // (Tier 3 pattern): checked before anything is set, charged
    // only after the Dash lands. Enemies charge their bonus budget
    // the same way (item 5 — the Tier 3 note-never-charged flip).
    const bonusFlag = actionTruthy(parsed?.Bonus);
    if (bonusFlag && target.kind !== 'enemy') {
      const bc = await checkBonus(context.sessionId, encounterSeq, target.key);
      if (!bc.allowed) return { type: 'dash', success: false, reason: `${bc.reason} ${bc.remedy}` };
    } else if (bonusFlag && target.kind === 'enemy') {
      const { checkEnemyBonus } = await import('./enemyEconomyService.js');
      const ebc = await checkEnemyBonus(context.sessionId, encounterSeq, target.key, target.name);
      if (ebc.error) return { type: 'dash', success: false, reason: ebc.error };
    }
    const budget = await moveBudget(context.sessionId, encounterSeq, target.key);
    if (!budget) return { type: 'dash', success: false, reason: 'no movement budget — dash after COMBAT_START' };
    if (budget.dashed) return { type: 'dash', success: false, reason: `${target.name} already dashed this turn` };
    const dashed = await setDashed(context.sessionId, encounterSeq, target.key);
    if (!dashed) return { type: 'dash', success: false, reason: 'could not record the Dash' };
    if (bonusFlag && target.kind !== 'enemy') await spendBonus(context.sessionId, encounterSeq, target.key, 'Dash');
    else if (bonusFlag && target.kind === 'enemy') {
      const { spendEnemyBonus } = await import('./enemyEconomyService.js');
      const spent = await spendEnemyBonus(context.sessionId, encounterSeq, target.key, target.name);
      if (spent.error) return { type: 'dash', success: false, reason: spent.error };
    }
    const speed = await speedFor(context.sessionId, target.kind, target.id);
    const dashResult = { type: 'dash', success: true, target: target.name, speed, budget: speed * 2 };
    if (bonusFlag && target.kind === 'enemy') dashResult.bonusSpent = true;
    return dashResult;
  } catch (e) {
    console.error('[combatMarkerService] DASH handler failed:', e.message);
    return null;
  }
});

// ---------------------------------------------------------------------------
// Combat item 3, Tier 3: Dodge / Disengage / Help / Hide / Ready.
// Party actions are identity-gated like any turn action (Q1); enemy
// Dodge / Disengage are DM-governed (Q2), so they skip the gate.
// Hide and Ready are mechanical for enemies too (Zach's veto of
// party-only: narrative fallbacks break the system) — a hidden
// enemy's next attack is advantaged in resolveEnemyAttack, and an
// enemy's readied attack fires via ENEMY_ATTACK Ready="true".
// Action costs are DM-attested (the engine does not gate actions
// generally); Bonus="true" on Dodge / Disengage / Hide charges the
// Tier 2 bonus instead, and is checked before the state is set so
// a refused bonus spends nothing and sets nothing.
// ---------------------------------------------------------------------------
export async function resolveActionTarget(context, encounterSeq, targetRaw) {
  const wanted = String(targetRaw || '').trim();
  const c = await dbGet('SELECT id, name, nickname FROM characters WHERE id = ?', [context.characterId]);
  if (c && isPlayerRef(wanted, c.name, c.nickname)) {
    return { kind: 'player', id: c.id, key: await ledgerKeyForPlayer(c.id), name: c.name };
  }
  const comp = await dbGet(
    `SELECT c.id, c.npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
     WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?) LIMIT 1`,
    [context.characterId, wanted]);
  if (comp) return { kind: 'companion', id: comp.id, key: await ledgerKeyForCompanion(comp), name: comp.name };
  const enemy = await findActiveEnemy(context.sessionId, encounterSeq, wanted);
  if (enemy) return { kind: 'enemy', id: enemy.id, key: combatFallbackId(context.sessionId, encounterSeq, enemy.id), name: enemy.name };
  return null;
}

function actionTruthy(v) {
  return ['true', 'yes', '1'].includes(String(v || '').toLowerCase().trim());
}

export async function gateActionTarget(context, encounterSeq, target) {
  if (target.kind === 'enemy') return null;
  const id = await checkTurnIdentity(context.sessionId, encounterSeq, target.key);
  return id.allowed ? null : `${id.reason} ${id.remedy}`;
}

registerMarkerHandler('DODGE', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const targetRaw = String(parsed?.Target || '').trim();
    if (!targetRaw) return { type: 'dodge', success: false, reason: 'DODGE needs Target=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'dodge', success: false, reason: 'no active encounter' };
    const target = await resolveActionTarget(context, encounterSeq, targetRaw);
    if (!target) return { type: 'dodge', success: false, reason: `unknown target: ${targetRaw}` };
    // Combat item 8: incapacitated creatures cannot take actions
    // (including firing a readied Dodge — firing costs a reaction).
    if (await hasIncapacitatingCondition(target.kind, target.id)) return { type: 'dodge', success: false, reason: `${target.name} is incapacitated and cannot take actions` };
    // Firing a readied Dodge: the stored ready + reaction are the
    // cost (the action was paid when it was readied), so this is
    // exempt from the identity gate and from any bonus charge.
    let readyFired = false;
    if (actionTruthy(parsed?.Ready)) {
      const fireErr = await fireReadiedAction(context, encounterSeq, target);
      if (fireErr) return { type: 'dodge', success: false, reason: fireErr };
      readyFired = true;
    }
    if (!readyFired) {
      const gateErr = await gateActionTarget(context, encounterSeq, target);
      if (gateErr) return { type: 'dodge', success: false, reason: gateErr };
    }
    // Enemies have no tracked bonus action until item 5, so a
    // Bonus flag on an enemy's move is noted, never charged.
    const bonusFlag = actionTruthy(parsed?.Bonus);
    if (bonusFlag && !readyFired && target.kind !== 'enemy') {
      const bc = await checkBonus(context.sessionId, encounterSeq, target.key);
      if (!bc.allowed) return { type: 'dodge', success: false, reason: `${bc.reason} ${bc.remedy}` };
      // Arcane Infiltrator's bonus-action Dodge is a counted one.
      const door = ['player', 'companion'].includes(target.kind) ? await (await import('./magicFeatService.js')).dodgePayment(target.kind, target.id) : null;
      if (door?.reason) return { type: 'dodge', success: false, reason: door.reason };
      await door?.pay();
    }
    await setField(context.sessionId, encounterSeq, target.key, 'dodge', { until: await untilFor(context.sessionId, encounterSeq, target.key) });
    if (bonusFlag && !readyFired && target.kind !== 'enemy') await spendBonus(context.sessionId, encounterSeq, target.key, 'Dodge');
    const dodgeResult = { type: 'dodge', success: true, target: target.name };
    if (readyFired) dodgeResult.readyFired = true;
    if (bonusFlag && target.kind === 'enemy') dodgeResult.bonusIgnored = 'enemy bonus action not charged for Dodge in v1 (free)'; 
    return dodgeResult;
  } catch (e) {
    console.error('[combatMarkerService] DODGE handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('DISENGAGE', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const targetRaw = String(parsed?.Target || '').trim();
    if (!targetRaw) return { type: 'disengage', success: false, reason: 'DISENGAGE needs Target=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'disengage', success: false, reason: 'no active encounter' };
    const target = await resolveActionTarget(context, encounterSeq, targetRaw);
    if (!target) return { type: 'disengage', success: false, reason: `unknown target: ${targetRaw}` };
    // Combat item 8: incapacitated creatures cannot take actions
    // (including firing a readied Disengage — firing costs a reaction).
    if (await hasIncapacitatingCondition(target.kind, target.id)) return { type: 'disengage', success: false, reason: `${target.name} is incapacitated and cannot take actions` };
    // Firing a readied Disengage: same exemption as Dodge — the
    // stored ready + reaction are the cost, no identity gate, no
    // bonus charge.
    let readyFired = false;
    if (actionTruthy(parsed?.Ready)) {
      const fireErr = await fireReadiedAction(context, encounterSeq, target);
      if (fireErr) return { type: 'disengage', success: false, reason: fireErr };
      readyFired = true;
    }
    if (!readyFired) {
      const gateErr = await gateActionTarget(context, encounterSeq, target);
      if (gateErr) return { type: 'disengage', success: false, reason: gateErr };
    }
    const bonusFlag = actionTruthy(parsed?.Bonus);
    if (bonusFlag && !readyFired && target.kind !== 'enemy') {
      const bc = await checkBonus(context.sessionId, encounterSeq, target.key);
      if (!bc.allowed) return { type: 'disengage', success: false, reason: `${bc.reason} ${bc.remedy}` };
    }
    await setField(context.sessionId, encounterSeq, target.key, 'disengage', { until: await untilFor(context.sessionId, encounterSeq, target.key) });
    if (bonusFlag && !readyFired && target.kind !== 'enemy') await spendBonus(context.sessionId, encounterSeq, target.key, 'Disengage');
    const disengageResult = { type: 'disengage', success: true, target: target.name };
    if (readyFired) disengageResult.readyFired = true;
    if (bonusFlag && target.kind === 'enemy') disengageResult.bonusIgnored = 'enemy bonus action not charged for Disengage in v1 (free)'; 
    return disengageResult;
  } catch (e) {
    console.error('[combatMarkerService] DISENGAGE handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('HELP', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const helperRaw = String(parsed?.Helper || '').trim();
    const targetRaw = String(parsed?.Target || '').trim();
    const allyRaw = String(parsed?.Ally || '').trim();
    if (!helperRaw || !targetRaw || !allyRaw) return { type: 'help', success: false, reason: 'HELP needs Helper=, Target=, and Ally=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'help', success: false, reason: 'no active encounter' };
    // Enemy Help (Tier 3 follow-up, Zach's audit item 1): helper
    // and ally must be on the SAME side, and the target on the
    // OPPOSITE side — a party member helping an enemy, or an enemy
    // helping the party, is refused with the reason named (charmed
    // helpers stay DM-side). The enemy attack path reads the stored
    // help exactly like the party path does.
    const helper = await resolveActionTarget(context, encounterSeq, helperRaw);
    if (!helper) return { type: 'help', success: false, reason: `unknown helper: ${helperRaw}` };
    // Combat item 8: an incapacitated helper cannot take the Help
    // action. (Charmed helpers stay DM-side per the existing note:
    // helping is not attacking the charmer.)
    if (await hasIncapacitatingCondition(helper.kind, helper.id)) return { type: 'help', success: false, reason: `${helper.name} is incapacitated and cannot take actions` };
    const ally = await resolveActionTarget(context, encounterSeq, allyRaw);
    if (!ally) return { type: 'help', success: false, reason: `unknown ally: ${allyRaw}` };
    const helperSide = helper.kind === 'enemy' ? 'enemy' : 'party';
    const allySide = ally.kind === 'enemy' ? 'enemy' : 'party';
    if (helperSide !== allySide) return { type: 'help', success: false, reason: 'HELP helper and ally must be on the same side' };
    let targetName;
    let targetDisplay;
    let targetKey = null;
    if (allySide === 'party') {
      const enemy = await findActiveEnemy(context.sessionId, encounterSeq, targetRaw);
      if (!enemy) return { type: 'help', success: false, reason: `no active enemy named "${targetRaw}"` };
      targetName = enemy.name.toLowerCase();
      targetDisplay = enemy.name;
      targetKey = combatFallbackId(context.sessionId, encounterSeq, enemy.id);
    } else {
      const partyTarget = await resolveActionTarget(context, encounterSeq, targetRaw);
      if (!partyTarget || partyTarget.kind === 'enemy') return { type: 'help', success: false, reason: 'HELP ally and target must be on opposite sides' };
      // The enemy attack path sees party targets through
      // resolvePartyTarget, which names the PC 'Player' — store
      // that name, not the character name, or help vs the PC
      // would never match.
      targetName = partyTarget.kind === 'player' ? 'player' : partyTarget.name.toLowerCase();
      targetDisplay = partyTarget.name;
      targetKey = partyTarget.key;
    }
    // Combat item 4: Help needs the helper within 5 ft of the
    // target — checked before any reaction is spent or gate is
    // passed, so a refused Help consumes nothing.
    try {
      const { distanceBetween } = await import('./movementService.js');
      const d = await distanceBetween(context.sessionId, encounterSeq, helper.key, targetKey);
      if (d.feet === null || d.feet > 5) return { type: 'help', success: false, reason: `${helper.name} is too far from ${targetDisplay} to Help — Help needs the helper within 5 ft of the target` };
    } catch { /* best-effort; a broken distance check never blocks Help */ }
    // Firing a readied Help: the helper's stored ready + reaction
    // are the cost — exempt from the identity gate (the helper was
    // gated when the ready was stored).
    let readyFired = false;
    if (actionTruthy(parsed?.Ready)) {
      const fireErr = await fireReadiedAction(context, encounterSeq, helper);
      if (fireErr) return { type: 'help', success: false, reason: fireErr };
      readyFired = true;
    }
    if (!readyFired) {
      const gateErr = await gateActionTarget(context, encounterSeq, helper);
      if (gateErr) return { type: 'help', success: false, reason: gateErr };
    }
    await setField(context.sessionId, encounterSeq, ally.key, 'help', { helperKey: helper.key, targetName, until: await untilFor(context.sessionId, encounterSeq, helper.key) });
    return { type: 'help', success: true, helper: helper.name, ally: ally.name, target: targetDisplay, ...(readyFired ? { readyFired: true } : {}) };
  } catch (e) {
    console.error('[combatMarkerService] HELP handler failed:', e.message);
    return null;
  }
});

// One check resolution for Hide v2 + Search (audit item 4): a
// player-rolled total comes in as the override (with the die when
// it was a natural 1 or 20). Without one, the system rolls for a
// companion or enemy; for the player it comes back `awaitingPlayer`
// so the caller asks them for the die (search-player-roll,
// hide-player-roll). Natural 1 never succeeds, natural 20 always
// succeeds (Zach, 2026-10-20).
async function resolveCheckTotal(context, actor, skill, dc, given, givenDie, { distance = null } = {}) {
  // light-and-components: a party member looking for something in poor light.
  const lit = skill === 'Perception' ? await partyPerceptionLight(context, actor, distance) : null;
  if (lit?.effect === 'unseen') return { total: 0, die: null, modifier: null, passed: false, light: lit.reason };
  // A number for the player counts only when it is the player's: the DM may not make one up.
  if (Number.isFinite(given) && (actor.kind !== 'player' || await playerSaid(context, [given]))) {
    const die = Number.isFinite(givenDie) ? givenDie : null;
    const passed = die === 1 ? false : die === 20 ? true : given >= dc;
    return { total: given, die, modifier: null, passed };
  }
  // The engine never rolls for the player (Zach, 2026-11-23).
  if (actor.kind === 'player') {
    return { awaitingPlayer: true, disadvantage: lit?.effect === 'disadvantage' ? lit.reason : null };
  }
  const { getNpcCheckModifier, resolveDice } = await import('./rollRequestService.js');
  const modifier = (await getNpcCheckModifier(actor.name, 'skill', skill, context.characterId))?.modifier ?? 0;
  const dim = lit?.effect === 'disadvantage';
  const dice = dim ? [rngRollD20(), rngRollD20()] : [rngRollD20()];
  const judged = resolveDice({ dice, modifier, dc, advantage: dim ? 'disadvantage' : null });
  return { total: judged.total, die: judged.takenDie, modifier, ...(dim ? { dice, light: lit.reason } : {}), passed: judged.outcome === 'success' || judged.outcome === 'critical_success' };
}

/** The light's effect on a player or companion looking; null for anyone else
 *  (enemy sight is not modelled). `actor` needs kind or type, and name. */
async function partyPerceptionLight(context, actor, distance = null) {
  const kind = actor.kind || actor.type;
  if (kind !== 'player' && kind !== 'companion') return null;
  try {
    const { perceptionLight } = await import('./lightService.js');
    let id = context.characterId;
    if (kind === 'companion') {
      const { findCompanionIdByName } = await import('./conditionService.js');
      id = await findCompanionIdByName(context.characterId, actor.name);
      if (!id) return null;
    }
    return await perceptionLight({ characterId: context.characterId, sessionId: context.sessionId, kind, id, distance });
  } catch (e) {
    console.error('[combatMarkerService] light check failed:', e.message);
    return null;
  }
}

/** Known distance in feet between two combatants, or null. */
async function feetBetween(context, encounterSeq, a, b) {
  try {
    const { distanceBetween } = await import('./movementService.js');
    return (await distanceBetween(context.sessionId, encounterSeq, a, b)).feet;
  } catch { return null; }
}

// Opposing combatants whose passive Perception meets the Stealth
// total spot the hider immediately (2024: the find DC applies to
// passive scores too). Best-effort: an unresolvable passive is
// skipped, never blocking the hide. Allies' eyes don't count.
async function passiveSpotters(context, encounterSeq, target, total) {
  const spotters = [];
  try {
    const st = await getTurnState(context.sessionId, encounterSeq);
    if (!st?.turnOrder) return spotters;
    const { getPcPassive, getNpcCheckModifier } = await import('./rollRequestService.js');
    const partySide = target.kind === 'player' || target.kind === 'companion';
    for (const entry of st.turnOrder) {
      if (entry.key === target.key) continue;
      const opponent = partySide ? entry.type === 'enemy' : (entry.type === 'player' || entry.type === 'companion');
      if (!opponent) continue;
      try {
        let passive = null;
        if (entry.type === 'player') passive = await getPcPassive(context.characterId, 'Perception');
        else {
          const mod = await getNpcCheckModifier(entry.name, 'skill', 'Perception', context.characterId);
          if (mod) passive = 10 + mod.modifier;
        }
        const lit = await partyPerceptionLight(context, entry, await feetBetween(context, encounterSeq, entry.key, target.key));
        if (lit?.effect === 'unseen') continue;
        if (lit?.effect === 'disadvantage' && passive != null) passive -= 5;
        if (passive != null && passive >= total) spotters.push({ name: entry.name, passive });
      } catch { /* one unresolvable passive never blocks the hide */ }
    }
  } catch { /* no turn order, no sweep */ }
  return spotters;
}

/** The player's Hide waiting on their die, or null. */
export async function waitingHide(sessionId) {
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  return cfg.pendingHide && cfg.pendingRoll?.effectKey === cfg.pendingHide.key ? cfg.pendingHide : null;
}

/** Judge a pending Hide on the player's reported dice, then set up the attack
 *  that waited for it. Null for a foreign key. A failed Hide keeps its record,
 *  so a Heroic Inspiration reroll of the same die still lands on it. */
export async function applyPendingHide(sessionId, effectKey, rollOutcome) {
  if (!sessionId || !effectKey) return null;
  const read = async () => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  const effect = (await read()).pendingHide;
  if (!effect || effect.key !== effectKey) return null;
  const { encounterSeq, targetKey, characterId, hiderName, heldAttack } = effect;
  const context = { sessionId, characterId };
  const { dice, takenDie, total } = rollOutcome;
  const passed = rollOutcome.outcome === 'success' || rollOutcome.outcome === 'critical_success';
  const spotters = passed ? await passiveSpotters(context, encounterSeq, { kind: 'player', key: targetKey }, total) : [];
  const hidden = passed && !spotters.length;
  if (hidden) await setField(sessionId, encounterSeq, targetKey, 'hidden', { total });
  // The record is settled before the attack goes out, so it is not held again.
  const cfg = await read();
  if (hidden) delete cfg.pendingHide;
  else cfg.pendingHide = { ...effect, heldAttack: null, attackSetUp: effect.attackSetUp || !!heldAttack };
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);

  const released = heldAttack ? [await dispatchParsedMarker('ATTACK', heldAttack, context)] : [];
  // A reroll that succeeds after the attack was set up, its die still unrolled.
  if (hidden && !heldAttack && effect.attackSetUp) {
    const { grantHiddenToPendingAttack } = await import('./partyAttackService.js');
    if (await grantHiddenToPendingAttack(sessionId)) await clearField(sessionId, encounterSeq, targetKey, 'hidden');
  }

  const bonus = total - takenDie;
  const taken = dice.length > 1 ? ` (from ${dice.join(' and ')})` : '';
  const seenBy = spotters.map((s) => s.name).join(' and ');
  // No difficulty and no passive score: the player never sees the number to beat.
  const math = `Hide: d20 ${takenDie}${taken} ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)} = ${total} — ${hidden ? 'you are hidden' : spotters.length ? `${seenBy} ${spotters.length === 1 ? 'spots' : 'spot'} you` : 'you are not hidden'}`;
  const opened = released[0]?.ok && released[0].result?.success;
  const attackFact = !heldAttack
    ? (effect.bonus ? ' It used their bonus action; their action is still to come.' : '')
    : opened
      ? ` Their attack on ${heldAttack.Target}, which waited for this roll, is now set up and they roll it next. Do not emit ATTACK for it again and do not narrate its result.`
      : ` Their attack on ${heldAttack.Target}, which waited for this roll, was refused.`;
  return {
    hidden, math, released,
    line: hidden ? 'Nobody sees you: you are hidden.' : spotters.length ? `${seenBy} ${spotters.length === 1 ? 'sees' : 'see'} you: you are not hidden.` : 'That will not hide you: you are still in plain view.',
    fact: `[HIDE — system fact: ${hiderName} ${hidden ? 'is now HIDDEN' : `is NOT hidden${spotters.length ? ` (${seenBy} spotted them)` : ''}`}. This Hide is resolved: do not emit HIDE for it again.${attackFact} Narrate the Hide.]`,
    attackWaited: !!heldAttack,
    // A bonus-action Hide leaves the action; so does a waiting attack.
    turnStaysOpen: !!(effect.bonus || heldAttack),
  };
}

/** The reply to a settled Hide does not open it, or its waiting attack, again. */
export async function stripSettledHide(text, characterId, outcome) {
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [characterId]);
  const isPc = (marker, field) => isPlayerRef(marker.match(new RegExp(`\\b${field}\\s*=\\s*"?([^"\\]]*)`, 'i'))?.[1]?.trim() || '', pc?.name, pc?.nickname);
  let out = String(text || '').replace(/\[HIDE\b[^\]]*\]/gi, (m) => (isPc(m, 'Target') ? '' : m));
  if (outcome.attackWaited) out = out.replace(/\[ATTACK\s*:[^\]]*\]/gi, (m) => (isPc(m, 'Attacker') ? '' : m));
  return out;
}

// The player's Hide is settled before an attack in the same reply is set up
// (hide-player-roll): whether they are hidden decides the attack's dice.
registerRunsBefore('HIDE', 'ATTACK', async (parsed, context) => {
  if (!context?.characterId || actionTruthy(parsed?.End)) return false;
  const c = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [context.characterId]);
  return isPlayerRef(String(parsed?.Target || '').trim(), c?.name, c?.nickname);
});

registerMarkerHandler('HIDE', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const targetRaw = String(parsed?.Target || '').trim();
    if (!targetRaw) return { type: 'hide', success: false, reason: 'HIDE needs Target=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'hide', success: false, reason: 'no active encounter' };
    const target = await resolveActionTarget(context, encounterSeq, targetRaw);
    if (!target) return { type: 'hide', success: false, reason: `unknown target: ${targetRaw}` };
    // Ending hidden (a shout, stepping out) is a free action, not a
    // turn action: no identity gate, no bonus, no check.
    if (actionTruthy(parsed?.End)) {
      const entry = await getEntry(context.sessionId, encounterSeq, target.key);
      if (!entry.hidden) return { type: 'hide', success: false, reason: `${target.name} is not hidden` };
      await clearField(context.sessionId, encounterSeq, target.key, 'hidden');
      return { type: 'hide', success: true, target: target.name, ended: true };
    }
    // While the player's die is awaited, a repeated marker changes nothing —
    // not even one carrying a number: only the player's die settles it.
    const asked = { type: 'hide', success: true, pending: true, target: target.name };
    if (target.kind === 'player' && await waitingHide(context.sessionId)) return asked;
    // Combat item 8: incapacitated creatures cannot take actions.
    // Placed after the End branch above (ending hidden is free, not
    // an action) and before the Ready branch (firing costs a reaction).
    if (await hasIncapacitatingCondition(target.kind, target.id)) return { type: 'hide', success: false, reason: `${target.name} is incapacitated and cannot take actions` };
    // Nobody acts before the player's initiative is in (their next number is it).
    if (target.kind === 'player' && !(Number.isFinite(Number(parsed?.Stealth)) && await playerSaid(context, [Number(parsed.Stealth)]))) {
      const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [context.sessionId]);
      if (safeParse(row?.session_config, {})?.pendingInitiative) return { type: 'hide', success: false, reason: 'roll initiative first — the fight starts once the initiative d20 is in' };
    }
    // Firing a readied Hide: same exemption as Dodge — the stored
    // ready + reaction are the cost, no identity gate, no bonus.
    let readyFired = false;
    if (actionTruthy(parsed?.Ready)) {
      const fireErr = await fireReadiedAction(context, encounterSeq, target);
      if (fireErr) return { type: 'hide', success: false, reason: fireErr };
      readyFired = true;
    }
    if (!readyFired) {
      const gateErr = await gateActionTarget(context, encounterSeq, target);
      if (gateErr) return { type: 'hide', success: false, reason: gateErr };
    }
    const bonusFlag = actionTruthy(parsed?.Bonus);
    if (bonusFlag && !readyFired && target.kind !== 'enemy') {
      const bc = await checkBonus(context.sessionId, encounterSeq, target.key);
      if (!bc.allowed) return { type: 'hide', success: false, reason: `${bc.reason} ${bc.remedy}` };
    }
    // The action is taken here, so the bonus is spent even if the
    // check fails — like a missed attack still spending the swing.
    if (bonusFlag && !readyFired && target.kind !== 'enemy') await spendBonus(context.sessionId, encounterSeq, target.key, 'Hide');
    // Hide v2 (audit item 4): DC 15 Stealth check, then the passive
    // sweep — an opposing passive that meets the total spots the
    // hider on the spot and the hide does not take.
    const stealth = await resolveCheckTotal(context, target, 'Stealth', 15, Number(parsed?.Stealth), Number(parsed?.StealthDie));
    if (stealth.awaitingPlayer) {
      const { postPendingSave, pushDmNotice } = await import('./enemySpellService.js');
      const effect = { characterId: context.characterId, hiderName: target.name, targetKey: target.key, encounterSeq, bonus: bonusFlag, readyFired };
      const { stealthAdvantage } = await import('./martialFeatService.js');
      const light = await stealthAdvantage(context.characterId);
      const posted = await postPendingSave(context.sessionId, context.characterId, 'Stealth', 15, 'pendingHide', effect, 'skill',
        light ? { advantage: 'advantage', advantageReason: 'only daggers in hand' } : {});
      if (!posted) return { type: 'hide', success: false, reason: 'could not ask the player for the Stealth roll' };
      await pushDmNotice(context.sessionId, `${target.name} is rolling Stealth to hide. Do not say whether they are hidden until the engine does. An attack they declare waits for that roll: do not narrate it.`);
      return asked;
    }
    if (!stealth.passed) {
      const reason = stealth.die === 1
        ? `${target.name} rolled a natural 1 on Stealth — the hide fails`
        : `${target.name} failed the DC 15 Stealth check (${stealth.total})`;
      return { type: 'hide', success: false, target: target.name, stealthTotal: stealth.total, reason };
    }
    const spotters = await passiveSpotters(context, encounterSeq, target, stealth.total);
    if (spotters.length) {
      const names = spotters.map((s) => `${s.name} (passive ${s.passive})`).join(', ');
      return { type: 'hide', success: false, target: target.name, stealthTotal: stealth.total, reason: `${target.name} was spotted by ${names}` };
    }
    await setField(context.sessionId, encounterSeq, target.key, 'hidden', { total: stealth.total });
    const hideResult = { type: 'hide', success: true, target: target.name, stealthTotal: stealth.total };
    if (stealth.die != null) hideResult.die = stealth.die;
    if (stealth.modifier != null) hideResult.modifier = stealth.modifier;
    if (readyFired) hideResult.readyFired = true;
    if (bonusFlag && target.kind === 'enemy') hideResult.bonusIgnored = 'enemy bonus action not charged for Hide in v1 (free)'; 
    return hideResult;
  } catch (e) {
    console.error('[combatMarkerService] HIDE handler failed:', e.message);
    return null;
  }
});

/** The player's Search waiting on their die, or null. */
async function waitingSearch(sessionId) {
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  return cfg.pendingSearch && cfg.pendingRoll?.effectKey === cfg.pendingSearch.key ? cfg.pendingSearch : null;
}

/** Judge a pending Search on the player's reported dice. Null for a foreign
 *  key. A failed search keeps its record, so a Heroic Inspiration reroll of
 *  the same die still lands on it. */
export async function applyPendingSearch(sessionId, effectKey, rollOutcome) {
  if (!sessionId || !effectKey) return null;
  const read = async () => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  const effect = (await read()).pendingSearch;
  if (!effect || effect.key !== effectKey) return null;
  const found = rollOutcome.outcome === 'success' || rollOutcome.outcome === 'critical_success';
  if (found) {
    await clearField(sessionId, effect.encounterSeq, effect.targetKey, 'hidden');
    const cfg = await read(); // clearField may have written the config
    delete cfg.pendingSearch;
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  }
  const { dice, takenDie, total } = rollOutcome;
  const bonus = total - takenDie;
  const taken = dice.length > 1 ? ` (from ${dice.join(' and ')})` : '';
  // No Stealth total here: the player never sees the number to beat.
  const math = `Search: d20 ${takenDie}${taken} ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)} = ${total} — ${found ? `${effect.targetName} found` : `${effect.targetName} stays hidden`}`;
  return {
    found, math,
    line: found ? `You find ${effect.targetName}.` : `You look hard, and ${effect.targetName} stays out of your sight.`,
    fact: `[SEARCH — system fact: ${effect.searcherName} ${found ? `FOUND ${effect.targetName}, who is no longer hidden` : `did NOT find ${effect.targetName}, who stays hidden`}. This Search is resolved: do not emit SEARCH for it again. Narrate it.]`,
  };
}

// Finding a hidden creature (audit item 4, 2024 Hide): a Wisdom
// (Perception) check against the hider's stored Stealth total. A
// player's total they already rolled comes in as Perception=; without
// one the engine posts the check and waits for their die
// (search-player-roll). Companions and enemies are system-rolled.
// Success finds the hider and hidden clears for everyone: the book
// makes hidden global, so one finder finds them, period.
registerMarkerHandler('SEARCH', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const searcherRaw = String(parsed?.Searcher || '').trim();
    const targetRaw = String(parsed?.Target || '').trim();
    if (!searcherRaw) return { type: 'search', success: false, reason: 'SEARCH needs Searcher=' };
    if (!targetRaw) return { type: 'search', success: false, reason: 'SEARCH needs Target=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'search', success: false, reason: 'no active encounter' };
    const searcher = await resolveActionTarget(context, encounterSeq, searcherRaw);
    if (!searcher) return { type: 'search', success: false, reason: `unknown searcher: ${searcherRaw}` };
    // Combat item 8: searching is an action; an incapacitated
    // searcher cannot take it.
    if (await hasIncapacitatingCondition(searcher.kind, searcher.id)) return { type: 'search', success: false, reason: `${searcher.name} is incapacitated and cannot take actions` };
    const target = await resolveActionTarget(context, encounterSeq, targetRaw);
    if (!target) return { type: 'search', success: false, reason: `unknown target: ${targetRaw}` };
    if (searcher.key === target.key) return { type: 'search', success: false, reason: 'a searcher cannot search for themself' };
    // Searching is an action: the SEARCHER's turn is gated (enemies
    // are DM-governed per Q2, so gateActionTarget skips them).
    const gateErr = await gateActionTarget(context, encounterSeq, searcher);
    if (gateErr) return { type: 'search', success: false, reason: gateErr };
    const entry = await getEntry(context.sessionId, encounterSeq, target.key);
    if (!entry.hidden) return { type: 'search', success: false, reason: `${target.name} is not hidden` };
    // A total-less hidden (pre-v2 state) falls back to the hide DC.
    const dc = Number.isFinite(entry.hidden?.total) ? entry.hidden.total : 15;
    const asked = { type: 'search', success: true, pending: true, searcher: searcher.name, target: target.name };
    // While the player's die is awaited, a repeated marker changes nothing —
    // not even one carrying a number: only the player's die settles it.
    if (searcher.kind === 'player' && (await waitingSearch(context.sessionId))?.targetKey === target.key) return asked;
    const check = await resolveCheckTotal(context, searcher, 'Perception', dc, Number(parsed?.Perception), Number(parsed?.PerceptionDie),
      { distance: await feetBetween(context, encounterSeq, searcher.key, target.key) });
    if (check.awaitingPlayer) {
      const { postPendingSave, pushDmNotice } = await import('./enemySpellService.js');
      const effect = { searcherName: searcher.name, targetName: target.name, targetKey: target.key, encounterSeq };
      const posted = await postPendingSave(context.sessionId, context.characterId, 'Perception', dc, 'pendingSearch', effect, 'skill',
        check.disadvantage ? { advantage: 'disadvantage', advantageReason: check.disadvantage } : {});
      if (!posted) return { type: 'search', success: false, reason: 'could not ask the player for the Search roll' };
      await pushDmNotice(context.sessionId, `${searcher.name} is rolling Perception to find ${target.name}. Do not say whether they find them until the engine does.`);
      return asked;
    }
    if (!check.passed) {
      const reason = check.light && !check.dice ? `${searcher.name} cannot see in this light — ${target.name} stays hidden`
        : check.die === 1
        ? `${searcher.name} rolled a natural 1 — ${target.name} stays hidden`
        : `${searcher.name} failed to find ${target.name} (Perception ${check.total} vs Stealth ${dc})`;
      const failResult = { type: 'search', success: false, searcher: searcher.name, target: target.name, perceptionTotal: check.total, stealthTotal: dc, reason };
      if (check.die != null) failResult.die = check.die;
      if (check.modifier != null) failResult.modifier = check.modifier;
      return failResult;
    }
    await clearField(context.sessionId, encounterSeq, target.key, 'hidden');
    const foundResult = { type: 'search', success: true, found: true, searcher: searcher.name, target: target.name, perceptionTotal: check.total, stealthTotal: dc };
    if (check.die != null) foundResult.die = check.die;
    if (check.modifier != null) foundResult.modifier = check.modifier;
    return foundResult;
  } catch (e) {
    console.error('[combatMarkerService] SEARCH handler failed:', e.message);
    return null;
  }
});

// Fire a readied action (audit item 3): the stored ready + an
// available reaction are required, and the reaction is spent here,
// before any other gate — the same shape as a readied attack firing
// in partyAttackService. No stored ready, or no reaction left, is a
// named refusal and nothing is spent. The stored Action text is NOT
// matched (the DM attests the circumstance, as with Bonus="true");
// readied spells match strictly on the held spell instead, because
// slots are at stake.
async function fireReadiedAction(context, encounterSeq, actor) {
  const entry = await getEntry(context.sessionId, encounterSeq, actor.key);
  if (!entry.ready) return `no readied action stored for ${actor.name}`;
  const st = await getTurnState(context.sessionId, encounterSeq);
  if (st) {
    if (!(await hasReactionAvailable(context.sessionId, encounterSeq, actor.name))) return 'reaction already used';
    await useReaction(context.sessionId, encounterSeq, actor.name);
  }
  await clearField(context.sessionId, encounterSeq, actor.key, 'ready');
  return null;
}

/**
 * mechanical-reactions item 2: an armed enemy Counterspell against a
 * readied spell. Returns a handler result when the counter fired (the
 * hold is countered, pending, or — save made — completed), or null when
 * no counter applies and the normal hold should run. The caster's slot
 * is spent only when the hold actually happens (a countered spell's
 * slot isn't expended, 2024 PHB Counterspell); the Ready action is
 * wasted either way.
 */
async function counterReadiedHold(context, encounterSeq, target, spellRaw, parsed, { action, trigger }) {
  const ess = await import('./enemySpellService.js');
  const counter = await ess.takeEnemyCounter(context.sessionId, encounterSeq, target.name);
  if (!counter) return null;
  const rearm = async () => ess.armEnemyCounter(context.sessionId, encounterSeq, { ...counter });
  if (counter.dc == null) { await rearm(); return null; }
  const { lookupSpell } = await import('../data/spellCatalog.js');
  const level = parsed?.Level != null ? Math.trunc(Number(parsed.Level)) : (lookupSpell(spellRaw)?.level ?? 0);
  const isPc = target.kind === 'player';
  const { peekSpellSlot } = await import('./spellCastService.js');
  const peek = await peekSpellSlot(context.characterId, isPc ? null : target.name, isPc, isPc ? null : target.id, level);
  if (!peek.ok) { await rearm(); return { type: 'ready', success: false, reason: peek.reason }; }
  const fired = await ess.fireEnemyCounter(context.sessionId, encounterSeq, counter);
  if (!fired.fired) return null;
  const effect = {
    hold: true, spell: spellRaw, level, characterId: context.characterId, encounterSeq,
    casterKind: isPc ? 'player' : 'companion', casterId: isPc ? context.characterId : target.id,
    casterName: target.name, targetKey: target.key, action, trigger,
  };
  if (isPc) {
    await ess.postPendingSave(context.sessionId, context.characterId, 'Constitution', counter.dc, 'pendingCounteredCast', effect);
    await ess.pushDmNotice(context.sessionId, `Ask ${target.name} for a Constitution save vs counterspell DC ${counter.dc} — the readied ${spellRaw} is held on a success; on a failure it has no effect and its slot is not expended.`);
    return { type: 'ready', success: true, target: target.name, action, trigger, heldSpell: spellRaw, countered: 'pending', counterspeller: counter.enemyName, slotConsumed: false };
  }
  const save = await ess.rollCompanionSave(context.sessionId, context.characterId, target.name, 'con', counter.dc, spellRaw);
  if (!save.success) {
    return { type: 'ready', success: true, target: target.name, action, trigger, heldSpell: spellRaw, countered: true, counterspeller: counter.enemyName, slotConsumed: false };
  }
  return completeReadiedHold(context.sessionId, effect);
}

/** Hold a readied spell (slot, concentration, stored ready). Used by a
 *  counter that failed against the hold. */
export async function completeReadiedHold(sessionId, effect) {
  const { holdSpellSlot } = await import('./spellCastService.js');
  const held = await holdSpellSlot({ characterId: effect.characterId, casterName: effect.casterKind === 'player' ? null : effect.casterName, spellName: effect.spell, level: effect.level });
  if (!held.success) return { type: 'ready', success: false, reason: held.reason };
  await setField(sessionId, effect.encounterSeq, effect.targetKey, 'ready', { action: effect.action, trigger: effect.trigger, until: await untilFor(sessionId, effect.encounterSeq, effect.targetKey), heldSpell: { spell: held.spell, level: held.level } });
  return { type: 'ready', success: true, target: effect.casterName, action: effect.action, trigger: effect.trigger, heldSpell: held.spell, heldLevel: held.level, slotConsumed: held.slotConsumed, ...(held.replacedConcentration ? { replacedConcentration: held.replacedConcentration } : {}) };
}

registerMarkerHandler('READY', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const targetRaw = String(parsed?.Target || '').trim();
    const action = String(parsed?.Action || '').trim();
    const trigger = String(parsed?.Trigger || '').trim();
    if (!targetRaw || !action || !trigger) return { type: 'ready', success: false, reason: 'READY needs Target=, Action=, and Trigger=' };
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return { type: 'ready', success: false, reason: 'no active encounter' };
    const target = await resolveActionTarget(context, encounterSeq, targetRaw);
    if (!target) return { type: 'ready', success: false, reason: `unknown target: ${targetRaw}` };
    // Combat item 8: incapacitated creatures cannot take actions
    // (Ready itself is an action, and firing it costs a reaction).
    if (await hasIncapacitatingCondition(target.kind, target.id)) return { type: 'ready', success: false, reason: `${target.name} is incapacitated and cannot take actions` };
    const gateErr = await gateActionTarget(context, encounterSeq, target);
    if (gateErr) return { type: 'ready', success: false, reason: gateErr };
    const spellRaw = String(parsed?.Spell || '').trim();
    if (spellRaw) {
      // A readied spell: enemies have no spellcasting path, so only
      // party members can hold one. The slot is spent now and the
      // spell is held with concentration until released or lost.
      if (target.kind === 'enemy') return { type: 'ready', success: false, reason: 'enemy spellcasting has no engine path yet — enemies cannot ready spells' };
      // mechanical-reactions item 2: readying a spell CASTS it (2024
      // PHB Ready: "you cast it as normal but hold its energy"), so an
      // armed enemy Counterspell answers it here, like any party cast.
      // light-and-components: components first — a spell that cannot be
      // cast draws no Counterspell.
      const { checkSpellComponents } = await import('./spellComponentService.js');
      const parts = await checkSpellComponents(context.characterId, spellRaw, { casterKind: target.kind === 'player' ? 'player' : 'companion', casterId: target.kind === 'player' ? null : target.id });
      if (!parts.ok) return { type: 'ready', success: false, componentRefusal: true, spell: spellRaw, reason: parts.reason, remedy: parts.remedy };
      const counterResult = await counterReadiedHold(context, encounterSeq, target, spellRaw, parsed, { action, trigger });
      if (counterResult) return counterResult;
      const { holdSpellSlot } = await import('./spellCastService.js');
      const held = await holdSpellSlot({ characterId: context.characterId, casterName: target.kind === 'player' ? null : target.name, spellName: spellRaw, level: parsed?.Level != null ? Number(parsed.Level) : null });
      if (!held.success) return { type: 'ready', success: false, reason: held.reason, ...(held.componentRefusal ? { componentRefusal: true, spell: spellRaw, remedy: held.remedy } : {}) };
      await setField(context.sessionId, encounterSeq, target.key, 'ready', { action, trigger, until: await untilFor(context.sessionId, encounterSeq, target.key), heldSpell: { spell: held.spell, level: held.level } });
      return { type: 'ready', success: true, target: target.name, action, trigger, heldSpell: held.spell, heldLevel: held.level, slotConsumed: held.slotConsumed, ...(held.replacedConcentration ? { replacedConcentration: held.replacedConcentration } : {}) };
    }
    await setField(context.sessionId, encounterSeq, target.key, 'ready', { action, trigger, until: await untilFor(context.sessionId, encounterSeq, target.key) });
    return { type: 'ready', success: true, target: target.name, action, trigger };
  } catch (e) {
    console.error('[combatMarkerService] READY handler failed:', e.message);
    return null;
  }
});

/**
 * SET_COVER handler (Combat Pipeline #6), Phase B Feature= validation
 * (ruled 2026-10-29: cover must actually exist in the room where the
 * fight is happening, and a failed check must surface, never silently).
 * [SET_COVER: Target="Goblin" Cover="half" Feature="Toppled pillar"]
 * Valid: none, half, three-quarters, full. D&D 2024: +2/+5 AC.
 *
 * Enforcement, in order:
 *   - Cover="none" clears cover and needs no feature (it grants nothing).
 *   - When the encounter is linked to a scene room (migration 089,
 *     setEncounterRoom), the named feature MUST be in that room's
 *     stored feature list with the matching cover tier. A missing,
 *     non-cover, or wrong-tier feature returns success:false with a
 *     systemNote and writes NOTHING — the route pushes that note into
 *     the DM's context so the DM/player learn to move, instead of the
 *     cover silently landing. No Feature at all in a linked room is
 *     the same failure, with the room's real cover features listed.
 *   - When NO room is linked, there is no feature list to check
 *     against (a fight outside a scene room), so the pre-Phase-B grant
 *     stands, marked featureVerified:false. That is the legacy path,
 *     not a scene validation — scene entry still has to link the room
 *     for validation to bite in a dungeon fight (see setEncounterRoom).
 *   - Tier mismatch does NOT auto-grant the feature's tier: the DM
 *     asked for a tier that is not there, so nothing is granted and
 *     the note says what the feature actually gives.
 */
registerMarkerHandler('SET_COVER', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const target = parsed?.Target;
    const cover = (parsed?.Cover || 'none').toLowerCase();
    const feature = parsed?.Feature ? String(parsed.Feature).trim() : '';
    if (!target) return null;
    const valid = ['none', 'half', 'three-quarters', 'three_quarters', 'full'];
    if (!valid.includes(cover)) return null;
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return null;
    const enemy = await findActiveEnemy(context.sessionId, encounterSeq, target);
    // Party targets (combat-real B2): cover lives in the encounter's
    // turn state and resolveEnemyAttack reads it via resolvePartyTarget.
    const partyTarget = enemy ? null : await resolvePartyTarget(context, encounterSeq, target);
    if (!enemy && !partyTarget) return null;
    const resolvedName = enemy ? enemy.name : partyTarget.name;
    const resolvedKind = enemy ? 'enemy' : partyTarget.type;

    // Validation (granting cover only): Cover="none" clears, never grants.
    let featureVerified = false;
    if (cover !== 'none') {
      const { getEncounterRoom, validateCoverFeature, coverFeatureNames } =
        await import('./dungeonSceneStorageService.js');
      const room = await getEncounterRoom(context.sessionId, encounterSeq).catch(() => null);
      if (room) {
        const coverNames = coverFeatureNames(room.features);
        const coverList = coverNames.length > 0
          ? coverNames.map(n => `"${n}"`).join(', ')
          : 'none — there is no cover feature in this room';
        if (!feature) {
          return {
            type: 'set_cover', success: false, reason: 'feature_required_in_scene',
            target: resolvedName, targetKind: resolvedKind, cover, roomKey: room.roomKey,
            availableCoverFeatures: coverNames,
            systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Cover NOT granted to ${resolvedName}: this fight is in room ${room.roomKey}, and cover must come from a feature in that room. Available cover here: ${coverList}. Re-emit SET_COVER with Feature="<name>" and the matching Cover tier, or narrate that no cover is available and ${resolvedName} must move to find cover.`,
          };
        }
        const check = validateCoverFeature(room.features, { feature, cover });
        if (check.valid) featureVerified = true;
        if (!check.valid) {
          let why;
          if (check.reason === 'feature_not_found') {
            why = `there is no feature named "${feature}" in room ${room.roomKey}. Available cover here: ${coverList}.`;
          } else if (check.reason === 'feature_not_cover') {
            why = `"${feature}" exists in room ${room.roomKey} but provides no cover. Available cover here: ${coverList}.`;
          } else {
            why = `"${feature}" in room ${room.roomKey} gives ${check.coverTier} cover, not ${cover}. Grant only what the feature actually gives, or move to different cover.`;
          }
          return {
            type: 'set_cover', success: false, reason: check.reason,
            target: resolvedName, targetKind: resolvedKind, cover, feature, roomKey: room.roomKey,
            availableCoverFeatures: coverNames,
            systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Cover NOT granted to ${resolvedName}: ${why} Tell the player plainly that the cover is not there, so they know to move.`,
          };
        }
      }
    }

    if (enemy) {
      await dbRun('UPDATE combat_enemies SET cover = ? WHERE id = ?', [cover, enemy.id]);
      return { type: 'set_cover', success: true, target: enemy.name, targetKind: 'enemy', cover, acBonus: getCoverAcBonus(cover), feature: feature || null, featureVerified };
    }
    await setPartyCover(context.sessionId, encounterSeq, partyTarget.name, cover);
    return { type: 'set_cover', success: true, target: partyTarget.name, targetKind: partyTarget.type, cover, acBonus: getCoverAcBonus(cover), feature: feature || null, featureVerified };
  } catch (e) {
    console.error('[combatMarkerService] SET_COVER handler failed:', e.message);
    return null;
  }
});

/**
 * The DM note for a turn advance: whose turn it is, plus whatever the
 * advance itself produced (lair hazard tick, turn-start heals, grants,
 * Wild Magic surges). Shared by the TURN_ADVANCE handler and the
 * engine-driven loop (combat-loop fix), which advances turns itself.
 */
export function formatTurnAdvanceNote(newState) {
  if (!newState) return '';
  // Lair hazard auto-roll (2026-11-04): only real hazard outcomes
  // reach the DM note — a strike, a telegraph, or a precursor.
  // Skips (no linked room, no lair) stay in the returned
  // lairHazard object for diagnostics and are not narrated every
  // round, or every unlinked fight would spam the note. The
  // struck/telegraphed detail is DM-facing narration fuel, not
  // player text: the DM adjudicates what the party sees.
  const lairHazard = newState.lairHazard || null;
  let systemNote = `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Turn advanced. It is now ${newState.currentTurn?.name}'s turn (Round ${newState.round}).`;
  if (lairHazard?.struck?.hazard) {
    const h = lairHazard.struck.hazard;
    const caught = (lairHazard.struck.results || []).filter((r) => !r.avoided && !r.skipped).map((r) => `${r.name} (${r.damageTaken})`).join(', ');
    systemNote += `\n[LAIR HAZARD] ${h.feature} (${h.severity}, ${h.type}) struck: ${caught || 'everyone avoided it'}.`;
  } else if (lairHazard?.telegraphed) {
    const t = lairHazard.telegraphed;
    systemNote += `\n[LAIR HAZARD TELEGRAPH] ${t.feature} (${t.severity}, ${t.type}) is about to strike — it lands on the next round's tick unless the party moves, stabilizes, or leaves.`;
  } else if (lairHazard?.hazard?.precursor) {
    systemNote += `\n[LAIR HAZARD PRECURSOR] ${lairHazard.hazard.feature}: ${lairHazard.hazard.note}`;
  }
  // Mechanics hooks (M13): turn-start subclass effects ride newState.
  if (newState.turnStartHeal) {
    const h = newState.turnStartHeal; // { applied, kind, actor, amount, currentHp, maxHp, newHp, feature: 'Survivor' }
    systemNote += `\n[SURVIVOR] ${h.actor} regains ${h.amount} HP at the start of their turn.`;
  }
  if (newState.turnStartGrants?.length) {
    for (const g of newState.turnStartGrants) { // { feature: 'Heroic Warrior', actor, kind, granted: 'Heroic Inspiration' }
      systemNote += `\n[${g.feature.toUpperCase()}] ${g.actor} gains ${g.granted}.`;
    }
  }
  if (newState.turnStartSurge?.length) { // string[]
    for (const n of newState.turnStartSurge) systemNote += `\n[WILD MAGIC] ${n}`;
  }
  return systemNote;
}

/**
 * TURN_ADVANCE handler (Combat Pipeline #2).
 * [TURN_ADVANCE] — advance to the next combatant in initiative order.
 * Since the combat-loop fix the ENGINE advances turns and the route
 * strips this marker from the DM's replies; the handler stays for any
 * direct dispatch (tests, tools) and shares the note text above.
 */
registerMarkerHandler('TURN_ADVANCE', async (parsed, context) => {
  if (!context?.sessionId) return null;
  try {
    const encounterSeq = await getCurrentEncounterSeq(context.sessionId);
    if (!encounterSeq) return null;
    const newState = await advanceTurn(context.sessionId, encounterSeq);
    if (!newState) return null;
    const lairHazard = newState.lairHazard || null;
    const systemNote = formatTurnAdvanceNote(newState);
    return {
      type: 'turn_advance',
      currentTurn: newState.currentTurn,
      round: newState.round,
      lairHazard,
      systemNote
    };
  } catch (e) {
    console.error('[combatMarkerService] TURN_ADVANCE handler failed:', e.message);
    return null;
  }
});
