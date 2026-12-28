/**
 * The eight Arcana Unleashed subclasses in play (arcana-subclasses, 2026-12-27). What each
 * feature IS lives in server/data/subclasses/arcanaUnleashed.js; this says when it answers.
 *
 *   who has it       holder
 *   at the cast      castBoost, subclassFreeCast, castPartOf, afterSubclassCast
 *   always on        subclassResists, stoneSpeed, stoneDarkvision, stoneSave, subclassConcentration,
 *                    conversationalistBonus, alteredFace, summonGifts, durableResists, witheringStrike,
 *                    overwhelms, focusedStrikeOn
 *   answering a blow charmReady, turnTheBlow, harvestReady, harvest (offered by hitReactionService)
 *   said with a die  declareSubclassDice ("28, tenacious 4"; the shots are arcaneShotService's)
 *   [SUBCLASS_USE]   useSubclass: everything the player chooses to do. The archer's part is in
 *                    arcaneShotService, the warlock's in vestigeService.
 *
 * Counters live in class_resources_json.used under au_<feature> (a long rest clears them;
 * sr_au_ ones come back on a short rest too); the ones the book counts by a modifier are
 * subclass pools (subclassService). The player's dice are asked for and never rolled.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { featuresForActor, parseSubclassChoices } from './subclassService.js';
import { spellProfileFor } from './combatStatsService.js';
import { lookupSpell, spellEffectSpec, spellSaveAbility } from '../data/spellCatalog.js';
import { saveMade } from './combatHouseRules.js';
import { STONE_RESISTS } from '../data/subclasses/arcanaUnleashed.js';

export const low = (s) => String(s || '').trim().toLowerCase();
const same = (a, b) => low(a) === low(b);
export const modOf = (n) => Math.floor(((Number(n) || 10) - 10) / 2);
const names = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const schoolOf = (spell) => lookupSpell(spell)?.school || null;
export const readCfg = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
export const writeCfg = (sessionId, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
export const seqOf = async (sessionId) => (sessionId ? (await import('./enemyCombatService.js')).getCurrentEncounterSeq(sessionId).catch(() => null) : null);
const tell = async (sessionId, text) => (await import('./enemySpellService.js')).pushDmNotice(sessionId, text);

// ---------------------------------------------------------------------------
// Who has it
// ---------------------------------------------------------------------------

/** { kind, id, row, name, level (in the subclass's class), pb, mods, className, subclass, choices, has(key), feature(key), dc }, or null. */
export async function holder(kind, id) {
  if (!id || !['player', 'companion'].includes(kind)) return null;
  const pc = kind === 'player';
  const row = pc ? await dbGet('SELECT * FROM characters WHERE id = ?', [id])
    : await dbGet('SELECT c.*, n.name AS npc_name FROM companions c LEFT JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [id]);
  if (!row) return null;
  const className = pc ? row.class : row.companion_class;
  const subclass = pc ? row.subclass : row.companion_subclass;
  const total = Number(pc ? row.level : row.companion_level) || 1;
  const features = featuresForActor({ className, subclassName: subclass, level: total, classLevels: pc ? row.class_levels : row.companion_class_levels });
  if (!features.length) return null;
  const scores = safeParse(pc ? row.ability_scores : row.companion_ability_scores, {}) || {};
  const mods = Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => [a, modOf(scores[a])]));
  const pb = Math.floor((total - 1) / 4) + 2;
  return {
    kind, id, row, name: pc ? row.name : row.npc_name || 'The companion', level: features[0].classLevel, total, pb, mods, className, subclass,
    choices: parseSubclassChoices(pc ? row.subclass_choices_json : row.companion_subclass_choices_json),
    has: (key) => features.some((f) => f.key === key), feature: (key) => features.find((f) => f.key === key) || null, features,
    dc: spellProfileFor({ ability_scores: scores, level: total }, className, subclass)?.saveDc ?? null,
  };
}
export const holds = async (kind, id, key) => !!(await holder(kind, id))?.has(key);

/** Is the wizard's spellbook in a hand? The equipment slots are the record. */
export function holdsSpellbook(row) {
  const worn = safeParse(row?.equipment, {}) || {};
  if (((safeParse(row?.spellbook_json, {}) || {}).status || 'intact') !== 'intact') return false;
  return [worn.mainHand, worn.offHand].some((i) => /\bspell ?book\b/i.test(String(i?.name || (typeof i === 'string' ? i : ''))));
}

// ---------------------------------------------------------------------------
// Counters, windows
// ---------------------------------------------------------------------------

const TABLE = { player: 'characters', companion: 'companions' };
export async function resourcesOf(kind, id) { return (await (await import('./classFeatureService.js')).getClassResources(kind, id))?.resources || { used: {} }; }
export async function saveResources(kind, id, resources) { await dbRun(`UPDATE ${TABLE[kind]} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(resources), id]); }
export async function usedOf(kind, id, key) { return Number((await resourcesOf(kind, id)).used[key]) || 0; }
export async function setUsed(kind, id, key, n) {
  const r = await resourcesOf(kind, id);
  if (n > 0) r.used[key] = n; else delete r.used[key];
  await saveResources(kind, id, r);
}
const pool = async (f, key) => (await import('./classFeatureService.js')).spendResource(f.kind, f.id, key);
async function slot(f, level) {
  const { spendSpellSlot } = await import('./spellCastService.js');
  return spendSpellSlot(f.kind === 'player' ? f.id : f.row.recruited_by_character_id, f.name, f.kind === 'player', f.kind === 'companion' ? f.id : null, level);
}
/** A slot of at least `least`, the cheapest there is unless one is named. { level } or { reason }. */
export async function payWithSlot(f, least, wanted = 0) {
  if (wanted && wanted < least) return { reason: `it takes a slot of level ${least} or higher` };
  const { peekSpellSlot } = await import('./spellCastService.js');
  for (let l = Math.max(least, wanted || least); l <= (wanted || 9); l++) {
    const p = await peekSpellSlot(f.id, f.name, true, null, l);
    if (p.ok && (await slot(f, l)).ok) return { level: l };
  }
  return { reason: `they have no spell slot of level ${wanted || least}${wanted ? '' : ' or higher'} left` };
}

/** What a cast or a blow leaves open for the player's word: until the next cast, or the second message after. */
export async function openWindow(sessionId, key, data) {
  const cfg = await readCfg(sessionId);
  cfg.subOpen = { ...(cfg.subOpen || {}), [key]: { ...data, at: Number(cfg.playerActionSeq) || 0 } };
  await writeCfg(sessionId, cfg);
}
export const openNow = (cfg, key) => { const w = cfg.subOpen?.[key]; return w && (Number(cfg.playerActionSeq) || 0) <= w.at + 1 ? w : null; };
export async function closeWindow(sessionId, key) {
  const cfg = await readCfg(sessionId);
  if (!cfg.subOpen?.[key]) return;
  delete cfg.subOpen[key];
  await writeCfg(sessionId, cfg);
}

const active = () => import('./activeSpellService.js');
/** Within `feet` of each other, or nobody has said where they stand. */
export async function near(sessionId, a, b, feet) {
  const seq = await seqOf(sessionId);
  const d = seq ? await (await active()).feetBetween(sessionId, seq, a, b) : null;
  return d == null || d <= feet;
}
/** The player's reaction: null when it is there, else why not. Outside a fight nobody counts them. */
export async function reactionBlock(sessionId, id) {
  const seq = await seqOf(sessionId);
  const { getTurnState } = await import('./combatTurnService.js');
  if (!seq || !(await getTurnState(sessionId, seq).catch(() => null))) return null;
  const r = await (await import('./reactionOfferService.js')).playerReactionState(sessionId, seq, id);
  return r.ok ? null : r.reason;
}
export async function takeReaction(sessionId, id) {
  const seq = await seqOf(sessionId);
  if (!seq) return;
  const r = await (await import('./reactionOfferService.js')).playerReactionState(sessionId, seq, id);
  if (r.ok) await (await import('./reactionService.js')).useReaction(sessionId, seq, r.name);
}
/** Ask the player for a feature's dice. `first`: before whatever else waits, because it changes it. */
export async function askDie(sessionId, f, { label, dice, data, prompt, first = false }) {
  const { postReactionDie } = await import('./playerReactionDiceService.js');
  await postReactionDie(sessionId, { kind: 'subclass_die', characterId: f.id, label, dice, data, prompt, first });
}

// ---------------------------------------------------------------------------
// At the cast
// ---------------------------------------------------------------------------

/** Enchantments whose printed text adds a creature for each slot level above the first. */
const ADDS_A_TARGET = new Set(['animal friendship', 'bane', 'bless', 'catnap', 'charm monster', 'charm person', 'command', 'fast friends', 'heroism', 'hold monster', 'hold person', 'incite greed', 'motivational speech', "tasha's hideous laughter"]);
const TOP = 9;

/**
 * What the caster does to a spell as they cast it: SPELL_CAST Boost="empowered" (Empowered
 * Transmutation), "split" (Split Enchantment), "splinter" (Splintered Summons) or "thrall"
 * (Undead Thralls on Animate Dead). null for none; { reason } refuses before anything is
 * spent; else { level, name, two?, commit(res) } and the slot stays the one that was named.
 */
export async function castBoost(kind, id, spell, level, boost) {
  const how = low(boost);
  if (!how || /^(none|no|false)$/.test(how)) return null;
  const f = await holder(kind, id);
  const up = Math.min(TOP, level + 1);
  const count = (key, name) => async (res) => { if (res?.slotConsumed) { const r = await pool(f, key); if (!r.success) console.error(`[arcanaSubclass] ${name}: ${r.reason}`); } };
  const uses = async (key, name) => {
    const { getClassResources, resourceMaxima } = await import('./classFeatureService.js');
    const { resources, row } = await getClassResources(kind, id);
    const pc = kind === 'player';
    const max = resourceMaxima({ className: f.className, level: f.total, abilityScores: pc ? row.ability_scores : row.companion_ability_scores, subclassName: f.subclass, classLevels: pc ? row.class_levels : row.companion_class_levels })[key] || 0;
    return (Number(resources.used[key]) || 0) < max ? null : `${name} is spent (${max} of ${max}) until a long rest`;
  };
  if (/empower|transmut/.test(how)) {
    if (!f?.has('empowered_transmutation')) return { reason: 'they do not have Empowered Transmutation' };
    if (schoolOf(spell) !== 'Transmutation' || level < 1) return { reason: `Empowered Transmutation answers a Transmutation spell cast with a slot, and ${spell} is not one` };
    if (spellSaveAbility(spell) || spellEffectSpec(spell, { slotLevel: level, casterLevel: f.total, includeConditional: true })?.kind === 'damage') return { reason: `${spell} makes an attack roll or forces a saving throw, so Empowered Transmutation cannot lift it` };
    const gone = await uses('empoweredTransmutation', 'Empowered Transmutation');
    return gone ? { reason: gone } : { level: up, name: 'Empowered Transmutation', needsSlot: true, commit: count('empoweredTransmutation', 'Empowered Transmutation') };
  }
  if (/split/.test(how) && !/splinter/.test(how)) {
    if (!f?.has('split_enchantment')) return { reason: 'they do not have Split Enchantment' };
    if (level < 1 || !ADDS_A_TARGET.has(low(spell))) return { reason: `Split Enchantment answers an Enchantment spell that reaches one more creature when cast with a higher slot, and ${spell} does not` };
    const gone = await uses('splitEnchantment', 'Split Enchantment');
    return gone ? { reason: gone } : { level: up, name: 'Split Enchantment', needsSlot: true, commit: count('splitEnchantment', 'Split Enchantment') };
  }
  if (/splinter|two|pair/.test(how)) {
    if (!f?.has('splintered_summons')) return { reason: 'they do not have Splintered Summons' };
    const { isSpiritSpell } = await import('./summonService.js');
    if (!isSpiritSpell(spell) || schoolOf(spell) !== 'Conjuration' || level < 1) return { reason: `Splintered Summons answers a Conjuration spell that summons a spirit, and ${spell} is not one the engine holds` };
    if (await usedOf(kind, id, 'au_splintered')) return { reason: 'Splintered Summons is spent until a long rest, or until a level 5 or higher slot is given for it' };
    return { level, name: 'Splintered Summons', two: true, needsSlot: true, commit: async (res) => { if (res?.slotConsumed) await setUsed(kind, id, 'au_splintered', 1); } };
  }
  if (/thrall/.test(how)) {
    if (!f?.has('undead_thralls') || !same(spell, 'Animate Dead')) return { reason: 'Undead Thralls lifts Animate Dead, for a Necromancer of level 6' };
    return { level: up, name: 'Undead Thralls', commit: async () => {} };
  }
  return { reason: `Boost="${boost}" names nothing the engine knows: empowered, split, splinter or thrall` };
}

const FREE = [['undead_thralls', 'Animate Dead', 3, 'Undead Thralls'], ['wondrous_alteration', 'Alter Self', 2, 'Wondrous Alteration'], ['shape_shifter', 'Polymorph', 4, 'Shape-Shifter']];
/** The one cast a long rest gives back: the shape of featFreeCast. */
export async function subclassFreeCast(kind, id, spell, level, { free = false, slotsLeft = 0, peek = false } = {}) {
  const own = FREE.find(([, s]) => same(s, spell));
  if (!own) return { free: false };
  const f = await holder(kind, id);
  if (!f?.has(own[0])) return { free: false };
  if (Number(level) > own[2]) return free ? { refused: true, reason: `${own[3]} casts ${own[1]} at level ${own[2]}; a higher level needs a slot` } : { free: false };
  if (!free && slotsLeft > 0) return { free: false };
  const key = `au_free_${own[0]}`;
  if (await usedOf(kind, id, key)) return free ? { refused: true, reason: `the free ${own[1]} is spent until a long rest` } : { free: false };
  if (!peek) await setUsed(kind, id, key, 1);
  return { free: true, source: own[3], left: 0, max: 1 };
}

/**
 * A cast that is part of something else and costs no action of its own. null, or
 * { part: true, name, paid?, castTime?, pay(), reason? }:
 *   Dispelling Recovery         Dispel Magic right after a healing or mending spell
 *   Mystic Fighting Style       a Sorcerer cantrip in place of one blow of the Attack action
 *   Improved Mystic Fighting    a level 1 or 2 Sorcerer spell in a Flurry of Blows (Bonus="true")
 */
export async function castPartOf(sessionId, seq, kind, id, key, spell, level, { bonus = false } = {}) {
  const f = await holder(kind, id);
  if (!f || !sessionId) return null;
  const info = lookupSpell(spell);
  if (f.has('dispelling_recovery') && same(spell, 'Dispel Magic') && openNow(await readCfg(sessionId), 'dispelling_recovery')) {
    if (level > 3) return null;
    const again = await usedOf(kind, id, 'sr_au_dispelling') > 0;
    return { part: true, name: 'Dispelling Recovery', paid: { source: again ? 'Dispelling Recovery, for one use of Channel Divinity' : 'Dispelling Recovery' },
      pay: async () => {
        if (again) { const r = await pool(f, 'channelDivinity'); if (!r.success) return r; } else await setUsed(kind, id, 'sr_au_dispelling', 1);
        await closeWindow(sessionId, 'dispelling_recovery');
        return { success: true };
      },
      blocked: again && !(await poolLeft(f, 'channelDivinity')) ? 'Dispelling Recovery is spent until a short or long rest, and no Channel Divinity is left to bring it back' : null };
  }
  const sorcerer = info?.classes?.includes('Sorcerer') && /^(1 )?action$/i.test(info.castTime || '');
  if (!sorcerer) return null;
  const tls = await import('./turnLedgerService.js');
  const budget = seq ? await tls.getBudget(sessionId, seq, key) : null;
  if (f.has('mystic_fighting_style') && Number(level) === 0 && !bonus) {
    if (!budget || budget.mysticCantrip === (budget.surgesSpent || 0) + 1) return null;
    const { extraAttackCount } = await import('./classFeatureService.js');
    const extraAttacks = extraAttackCount(f.className, f.total);
    if (!tls.attackBudgetDecision(budget, { extraAttacks }).allowed || budget.spellActionTaken) return null;
    return { part: true, name: 'Mystic Fighting Style', pay: async () => {
      await tls.recordAttack(sessionId, seq, key, { extraAttacks });
      await tls.updateBudget(sessionId, seq, key, { mysticCantrip: (budget.surgesSpent || 0) + 1 });
      return { success: true };
    } };
  }
  if (f.has('improved_mystic_fighting_style') && bonus && Number(level) >= 1 && Number(level) <= 2) {
    if (!(await poolLeft(f, 'focus'))) return { reason: 'Flurry of Blows costs a Focus Point, and none is left' };
    return { castTime: 'bonus action', name: 'Improved Mystic Fighting Style', pay: () => pool(f, 'focus') };
  }
  return null;
}
async function poolLeft(f, key) {
  const { resourceMaxima } = await import('./classFeatureService.js');
  const pc = f.kind === 'player';
  const max = resourceMaxima({ className: f.className, level: f.total, abilityScores: pc ? f.row.ability_scores : f.row.companion_ability_scores, subclassName: f.subclass, classLevels: pc ? f.row.class_levels : f.row.companion_class_levels })[key] || 0;
  return Math.max(0, max - await usedOf(f.kind, f.id, key));
}

/** Spells that end a condition as they mend (Dispelling Recovery's second door). */
const ENDS_A_CONDITION = /^(?:lesser restoration|greater restoration|power word heal|heal|mass heal|protection from poison|remove curse|freedom of movement|dispel evil and good|calm emotions)$/i;
const isCharm = (spell) => lookupSpell(spell)?.appliesCondition === 'charmed';
const HOUR = /(\d+)\s*(minute|hour|day)/i;
const spellHours = (spell) => { const m = HOUR.exec(lookupSpell(spell)?.duration || ''); return m ? Number(m[1]) * { minute: 1 / 60, hour: 1, day: 24 }[m[2].toLowerCase()] : 0; };

/** After a cast that happened. `level` is what the spell counts as; res.slotConsumed says a slot paid. */
export async function afterSubclassCast(context, { spell, level, slotLevel, caster, targets = [], res, choice = null }) {
  const { sessionId } = context;
  const f = await holder(caster.kind, caster.id);
  if (!f || !sessionId || res?.countered) return [];
  const pc = caster.kind === 'player';
  const out = [];
  const school = schoolOf(spell);
  const paid = !!res?.slotConsumed;
  const S = Number(slotLevel ?? level) || 0;
  const saves = [res?.spellSave, ...(res?.spellSaves || [])].filter(Boolean).map((s) => ({ name: s.enemy || s.companion || s.target, success: !!s.success, total: s.total ?? null, takenDie: s.takenDie ?? null, dc: s.dc ?? null, ability: s.ability || null }));
  if (pc) {
    const cfg = await readCfg(sessionId);
    cfg.subOpen = {};
    cfg.lastSubCast = { spell: String(spell), level: Number(level) || 0, slot: paid, targets: [...targets], saves, at: Number(cfg.playerActionSeq) || 0 };
    await writeCfg(sessionId, cfg);
  }

  // Arcana Domain
  if (pc && f.has('modify_magic') && saves.some((s) => s.success) && await poolLeft(f, 'channelDivinity')) {
    out.push({ line: `${names(saves.filter((s) => s.success).map((s) => s.name))} held against it. You could spend Channel Divinity to press the spell: say "tenacious".` });
  }
  if (pc && f.has('dispelling_recovery') && paid && (spellEffectSpec(spell, { slotLevel: level, casterLevel: f.total })?.kind === 'healing' || ENDS_A_CONDITION.test(low(spell)))
    && (!(await usedOf(f.kind, f.id, 'sr_au_dispelling')) || await poolLeft(f, 'channelDivinity'))) {
    await openWindow(sessionId, 'dispelling_recovery', {});
    out.push({ line: 'In the same breath you could unravel magic: Dispel Magic, for no slot.' });
  }
  // Enchanter
  if (f.has('instinctive_charm') && school === 'Enchantment' && paid && await usedOf(f.kind, f.id, 'au_instinctive')) {
    await setUsed(f.kind, f.id, 'au_instinctive', 0);
    if (pc) out.push({ line: 'Your Instinctive Charm is ready again.' });
  }
  if (pc && f.has('alter_memories') && school === 'Enchantment' && paid && isCharm(spell)) {
    const kept = targets.filter((t) => !saves.some((s) => same(s.name, t) && s.success));
    if (kept.length) {
      const cfg = await readCfg(sessionId);
      const now = Number(cfg.elapsedHours) || 0;
      cfg.alterMemories = { spell: String(spell), targets: kept, until: now + spellHours(spell), hours: spellHours(spell), seq: await seqOf(sessionId) };
      await writeCfg(sessionId, cfg);
      out.push({ line: `One of them need never know what you did${kept.length > 1 ? ': say whose mind you hide it from' : ''}, and before the spell ends you can take the memory of it.`, fact: `${f.name} may choose one charmed target (${names(kept)}) who stays unaware of having been charmed, and once before ${spell} ends may cut memories out of them` });
    }
  }
  // Necromancer
  if (f.has('necromancy_spellbook') && school === 'Necromancy' && paid) {
    if (pc) { await openWindow(sessionId, 'undead_vitality', { hp: S + f.level }); if ((await undeadNear(context, f, 60)).length) out.push({ line: `Undead Vitality: an undead you can see within 60 feet can regain ${S + f.level} hit points. Say which.` }); }
  }
  // Transmuter
  if (pc && f.has('transmuters_stone') && school === 'Transmutation' && paid && (await resourcesOf('player', f.id)).stone) {
    await openWindow(sessionId, 'stone_change', {});
    out.push({ line: "The spell loosens your stone: you may change what it gives." });
  }
  if (f.has('wondrous_alteration') && same(spell, 'Alter Self')) {
    const form = /aqua|water|gill/i.test(String(choice || '')) ? 'aquatic' : /weapon|claw|fang|horn|spine/i.test(String(choice || '')) ? 'weapons' : /appear|look|face|disguise/i.test(String(choice || '')) ? 'appearance' : null;
    const r = await resourcesOf(f.kind, f.id);
    r.alterSelf = form;
    await saveResources(f.kind, f.id, r);
    out.push(form ? { line: ALTERED[form], fact: ALTERED[form] } : { line: 'Say which it is: Aquatic Adaptation, Change Appearance or Natural Weapons.', fact: 'the player names the form of Alter Self; write [SUBCLASS_USE: Feature="Wondrous Alteration" Option="aquatic|appearance|weapons"]' });
  }
  if (pc && f.has('shape_shifter') && same(spell, 'Polymorph') && targets.some((t) => same(t, f.name) || /^(player|self|me)$/i.test(t)) && !(await usedOf('player', f.id, 'au_shape_mind'))) {
    await openWindow(sessionId, 'shape_mind', {});
    out.push({ line: 'You could keep your own mind in that shape, once until a long rest: say so.' });
  }
  return out;
}
const ALTERED = {
  aquatic: 'Under water you can Dash as a Bonus Action.',
  appearance: 'While you wear that face, Deception comes with Advantage.',
  weapons: 'What you have grown strikes for 2d6, and your Concentration holds with Advantage.',
};

// ---------------------------------------------------------------------------
// Always on
// ---------------------------------------------------------------------------

/** The stone they carry: { benefits: [{ kind, type? }], owner } or null. Its holder may be somebody else. */
export async function stoneOn(kind, id) {
  if (!['player', 'companion'].includes(kind)) return null;
  const owners = kind === 'player' ? [id] : [(await dbGet('SELECT recruited_by_character_id AS o FROM companions WHERE id = ?', [id]))?.o].filter(Boolean);
  for (const o of owners) {
    const stone = safeParse((await dbGet('SELECT class_resources_json FROM characters WHERE id = ?', [o]))?.class_resources_json, {})?.stone;
    if (stone && stone.holder?.kind === kind && Number(stone.holder.id) === Number(id)) return { ...stone, owner: o };
  }
  return null;
}
const gives = (stone, k) => (stone?.benefits || []).filter((b) => b.kind === k);

/** What this one's subclass makes them resist: its name, or null. */
export async function subclassResists(sessionId, kind, id, type) {
  const t = low(type);
  if (!t) return null;
  if (gives(await stoneOn(kind, id), 'resistance').some((b) => b.type === t)) return "Transmuter's Stone";
  const f = await holder(kind, id);
  if (t === 'necrotic' && f?.has('necromancy_spellbook')) return 'Necromancy Spellbook';
  if (kind === 'player' && f?.has('vestige_power')) return (await import('./vestigeService.js')).sharedResistance(sessionId, id, t);
  return null;
}
export async function stoneSpeed(kind, id) { return gives(await stoneOn(kind, id), 'speed').length ? 10 : 0; }
export async function stoneDarkvision(kind, id) { return gives(await stoneOn(kind, id), 'darkvision').length > 0; }
/** A saving throw with the stone in hand: { proficient, advantage }. */
export async function stoneSave(kind, id, ability) {
  const stone = await stoneOn(kind, id);
  return { proficient: !!stone && ability === 'con', advantage: ability === 'str' && gives(stone, 'mighty build').length > 0 ? "Transmuter's Stone" : null };
}
/** Focused Conjuration, and the grown weapons of Alter Self. */
export async function subclassConcentration(kind, id, spell) {
  const f = await holder(kind, id);
  const grown = f?.has('wondrous_alteration') && same(spell, 'Alter Self') && (await resourcesOf(kind, id)).alterSelf === 'weapons';
  return { unbreakable: !!f?.has('focused_conjuration') && schoolOf(spell) === 'Conjuration', advantage: !!grown };
}
/** Change Appearance on a Deception check: 'Wondrous Alteration' while the spell runs, or null. */
export async function alteredFace(kind, id, skill) {
  if (!/^deception$/i.test(String(skill || ''))) return null;
  const row = await dbGet(`SELECT concentrating_on, class_resources_json FROM ${TABLE[kind]} WHERE id = ?`, [id]).catch(() => null);
  return same(row?.concentrating_on, 'Alter Self') && safeParse(row.class_resources_json, {})?.alterSelf === 'appearance' && await holds(kind, id, 'wondrous_alteration') ? 'Wondrous Alteration' : null;
}
/** Enchanting Conversationalist: the Intelligence modifier (at least 1) on the chosen skill. Pure. */
export function conversationalistBonus(row, skill) {
  if (!row?.subclass) return 0;
  const picked = [].concat(parseSubclassChoices(row.subclass_choices_json).enchanting_conversationalist_skill || [])[0];
  if (!picked || !same(picked, skill)) return 0;
  if (!featuresForActor({ className: row.class, subclassName: row.subclass, level: row.level, classLevels: row.class_levels }).some((f) => f.key === 'enchanting_conversationalist')) return 0;
  return Math.max(1, modOf((safeParse(row.ability_scores, {}) || {}).int));
}

// Summoned and raised creatures ----------------------------------------------

const isUndead = (a) => /undead/i.test(String(safeParse(a?.statsJson, null)?.type?.type || safeParse(a?.statsJson, null)?.type || '')) || a?.flags?.undead;
const necromantic = (a) => schoolOf(a?.flags?.spell) === 'Necromancy';

/** What the caster's subclass gives a creature a spell has just brought: { extraHp, tempHp, flags }. */
export async function summonGifts(kind, id, spell, { slot: paid = false, undead = false } = {}) {
  const f = await holder(kind, id);
  const out = { extraHp: 0, tempHp: 0, flags: {} };
  if (!f) return out;
  if (f.has('durable_summons') && paid && schoolOf(spell) === 'Conjuration') { out.tempHp = 2 * f.level; out.flags.durable = true; }
  if (f.has('undead_thralls') && undead && schoolOf(spell) === 'Necromancy' && kind === 'player' && holdsSpellbook(f.row)) out.extraHp = Math.max(0, f.mods.int + Math.floor(f.level / 2));
  return out;
}
/** Durable Summons: while its temporary hit points last it resists all but four types. */
export const durableResists = (ally, type) => !!(ally?.flags?.durable && ally.tempHp > 0 && type && !/^(force|necrotic|psychic|radiant)$/i.test(type));
/** Withering Strike: extra Necrotic damage when an undead of theirs hits. */
export async function witheringStrike(sessionId, ally) {
  if (ally?.ownerKind !== 'player' || !isUndead(ally)) return 0;
  const f = await holder('player', ally.ownerId);
  if (!f?.has('undead_thralls') || !holdsSpellbook(f.row)) return 0;
  return await near(sessionId, { kind: 'player', id: f.id }, { kind: 'ally', id: ally.id, name: ally.name }, 60) ? Math.max(1, f.mods.int) : 0;
}
/** Overwhelming Necrosis: a Wizard spell's or feature's damage passes Resistance to Necrotic. */
export async function overwhelms(kind, id, type) {
  if (kind !== 'player' || !same(type, 'necrotic')) return false;
  const f = await holder(kind, id);
  return !!f?.has('grave_power') && holdsSpellbook(f.row);
}
/** The undead near them that answer to them, or any the fight holds. */
/** Undead Familiar: may it attack now, for one of its master's own attacks and its Reaction? Null when that is paid. */
export async function orderFamiliar(sessionId, seq, ally) {
  if (!ally.flags?.strikesFor) return 'a familiar cannot attack';
  const f = await holder(ally.ownerKind, ally.ownerId);
  if (!f?.has('necromancy_spellbook')) return 'a familiar cannot attack';
  const tls = await import('./turnLedgerService.js');
  const { useReaction } = await import('./reactionService.js');
  const { checkReaction } = await import('./enemySpellService.js');
  const key = await tls.ledgerKeyForTarget(ally.ownerKind, ally.ownerId);
  const turn = await tls.checkTurnIdentity(sessionId, seq, key);
  if (!turn.allowed) return `${ally.name} attacks only in ${ally.ownerName}'s Attack action`;
  const rx = await checkReaction(sessionId, seq, ally.name);
  if (!rx.allowed) return rx.reason;
  const budget = await tls.getBudget(sessionId, seq, key);
  if (budget) {
    const { extraAttackCount } = await import('./classFeatureService.js');
    const extraAttacks = extraAttackCount(f.className, f.total);
    const go = tls.attackBudgetDecision(budget, { extraAttacks });
    if (!go.allowed) return go.reason;
    await tls.recordAttack(sessionId, seq, key, { extraAttacks });
  }
  await useReaction(sessionId, seq, ally.name);
  return null;
}
async function undeadNear(context, f, feet, { own = false } = {}) {
  const { sessionId } = context;
  const me = { kind: f.kind, id: f.id };
  const { listActiveFriendlyActors } = await import('./entityService.js');
  const out = [];
  for (const a of await listActiveFriendlyActors(sessionId)) {
    if (!isUndead(a) || (own && !(a.ownerKind === f.kind && Number(a.ownerId) === Number(f.id)))) continue;
    const who = { kind: 'ally', id: a.id, name: a.name, row: a };
    if (await near(sessionId, me, who, feet)) out.push(who);
  }
  if (own) return out;
  const seq = await seqOf(sessionId);
  for (const e of seq ? await dbAll("SELECT id, name, stats_json FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active'", [sessionId, seq]) : []) {
    const type = safeParse(e.stats_json, null)?.type;
    if (/undead/i.test(String(type?.type || type || ''))) out.push({ kind: 'enemy', id: e.id, name: e.name, row: e });
  }
  return out;
}
/** Harvest Undead at the moment they are Bloodied: the undead of theirs in sight. */
export async function harvestReady(sessionId, f, held) {
  if (!f?.has('harvest_undead')) return null;
  const now = Number(f.row.current_hp);
  const half = Math.floor(Number(f.row.max_hp) / 2);
  if (!(now > 0 && now <= half && now + (Number(held?.damage) || 0) > half)) return null;
  const [first] = await undeadNear({ sessionId }, f, 1e9, { own: true });
  return first ? { name: first.name, hp: f.level } : null;
}

/** The chosen answer: that undead falls, and they regain their Wizard level. */
export async function harvest(sessionId, characterId, { name, hp }) {
  const { listActiveFriendlyActors, applyDamageToAlly } = await import('./entityService.js');
  const u = (await listActiveFriendlyActors(sessionId)).find((a) => same(a.name, name) && a.ownerKind === 'player' && Number(a.ownerId) === Number(characterId));
  if (!u) return { line: 'Harvest Undead finds nothing left to take.' };
  await applyDamageToAlly(u.id, u.currentHp + u.tempHp);
  const f = await holder('player', characterId);
  const got = await (await import('./spellCastService.js')).applyHealing({ kind: 'player', id: characterId, name: f.name }, hp, 'Harvest Undead', { over: false });
  return { line: `Harvest Undead: ${name} falls to dust, and you regain ${got} hit points.`, fact: `[REACTION, system fact: Harvest Undead reduced ${name} to 0 hit points and ${f.name} regained ${got}.]` };
}

// ---------------------------------------------------------------------------
// Instinctive Charm
// ---------------------------------------------------------------------------

/** Can they turn this blow aside? { others } it could fall on instead, or null. */
export async function charmReady(sessionId, seq, characterId, held) {
  const f = await holder('player', characterId);
  if (!f?.has('instinctive_charm') || await usedOf('player', characterId, 'au_instinctive')) return null;
  const { findActiveEnemy } = await import('./enemyCombatService.js');
  const enemy = await findActiveEnemy(sessionId, seq, held.enemyName);
  if (!enemy || !(await near(sessionId, meOf(f), { kind: 'enemy', id: enemy.id }, 30))) return null;
  const from = { kind: 'enemy', id: enemy.id };
  const reach = held.judged?.ranged ? 1e9 : 5;
  const others = [];
  for (const e of await dbAll("SELECT id, name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' AND id <> ? ORDER BY id", [sessionId, seq, enemy.id])) others.push({ kind: 'enemy', id: e.id, name: e.name });
  for (const c of await dbAll("SELECT c.id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND COALESCE(c.companion_current_hp, 1) > 0", [characterId])) others.push({ kind: 'companion', id: c.id, name: c.name });
  for (const a of await (await import('./entityService.js')).listActiveFriendlyActors(sessionId)) if (!a.flags.untargetable) others.push({ kind: 'ally', id: a.id, name: a.name });
  const inReach = [];
  for (const o of others) if (await near(sessionId, from, o, reach)) inReach.push(o);
  return { others: inReach };
}
/** The enemy saves; on a failure the blow misses them and falls on whoever they named, else the first foe in reach, else nobody asked for. */
export async function turnTheBlow(sessionId, seq, characterId, held, { others = [], said = '' } = {}) {
  const f = await holder('player', characterId);
  const { findActiveEnemy, strikeInstead } = await import('./enemyCombatService.js');
  const enemy = await findActiveEnemy(sessionId, seq, held.enemyName);
  if (!f || !enemy) return { effect: {}, line: '' };
  await setUsed('player', characterId, 'au_instinctive', 1);
  const save = await (await import('./enemySpellService.js')).rollEnemySave(sessionId, seq, enemy, 'wis', f.dc, 'Instinctive Charm');
  if (save.success) return { effect: {}, line: `Instinctive Charm: ${enemy.name} shakes it off, and the blow comes on.`, fact: `[REACTION, system fact: ${enemy.name} resisted Instinctive Charm; the attack lands as judged.]` };
  const to = others.find((o) => low(said).includes(low(o.name))) || others.find((o) => o.kind === 'enemy') || others[0] || null;
  const hit = to ? await strikeInstead(sessionId, seq, enemy, to, held) : null;
  return { effect: { miss: true }, line: `Instinctive Charm: the blow turns aside from you${to ? ` and goes for ${to.name}${hit?.hit ? `, for ${hit.damage} damage${hit.killed ? '. It falls' : ''}` : ', and misses'}` : ''}.`,
    fact: `[REACTION, system fact: ${enemy.name}'s attack misses ${f.name}${to ? ` and the same roll is made against ${to.name}: ${hit?.hit ? `a hit for ${hit.damage}` : 'a miss'}` : ''}.]` };
}

// ---------------------------------------------------------------------------
// Focused Strike
// ---------------------------------------------------------------------------

/** Does this creature save at Disadvantage against this caster's spells? */
export async function focusedStrikeOn(sessionId, enemyId, casterKind, casterId) {
  if (casterKind !== 'player') return false;
  return ((await readCfg(sessionId)).focusedStrike || []).some((m) => Number(m.enemyId) === Number(enemyId) && Number(m.by) === Number(casterId));
}
/** The player's turn begins: what lasted until then is over. */
export async function subclassTurnStart(sessionId, characterId) {
  if (await holds('player', characterId, 'vestige_companion')) {
    const { curseTick } = await import('./vestigeService.js');
    await curseTick(sessionId, characterId);
  }
  const cfg = await readCfg(sessionId);
  if (!cfg.focusedStrike?.length) return;
  cfg.focusedStrike = cfg.focusedStrike.filter((m) => Number(m.by) !== Number(characterId));
  await writeCfg(sessionId, cfg);
}

// ---------------------------------------------------------------------------
// Rests
// ---------------------------------------------------------------------------

/** After a player's rest: what opens, what the stone is. Returns lines for the rest's own report. */
export async function subclassRest(characterId, type, { arcaneRecovery = false } = {}) {
  const f = await holder('player', characterId);
  if (!f) return [];
  const out = [];
  const r = await resourcesOf('player', characterId);
  delete r.focusToSlot; delete r.alterSelf;
  if (type === 'short' && f.has('mystic_focus')) { r.focusToSlot = true; out.push('You may turn Focus Points into one spent spell slot now.'); }
  if (type === 'long' && f.has('transmuters_stone')) { r.stoneReady = true; out.push(`You may make a Transmuter's Stone now: say what it gives${f.has('potent_stone') ? ' (two things)' : ''} and who carries it.`); }
  await saveResources('player', characterId, r);
  if (type === 'short' && arcaneRecovery && f.has('grave_power') && holdsSpellbook(f.row)) {
    const eased = await (await import('./conditionService.js')).reduceExhaustion('player', characterId);
    if (eased.changed) out.push('Grave Resilience: one level of Exhaustion leaves you.');
  }
  if (f.has('vestige_companion')) out.push(...await (await import('./vestigeService.js')).vestigeRest(characterId, type));
  return out;
}
/** A fight starts: Focus Points turn into slots only in the quiet after a rest; an archer finds a shot. */
export async function subclassInitiative(sessionId, characterId) {
  const f = await holder('player', characterId);
  if (!f) return null;
  const r = await resourcesOf('player', characterId);
  if (r.focusToSlot) { delete r.focusToSlot; await saveResources('player', characterId, r); }
  if (f.has('ever_ready_shot') && Number(r.used.arcaneShot) > 0) {
    await setUsed('player', characterId, 'arcaneShot', Number(r.used.arcaneShot) - 1);
    return { line: '⚙ Ever-Ready Shot: one Arcane Shot comes back to you.' };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Said with a die
// ---------------------------------------------------------------------------

/** "28, tenacious 4": the d6 comes off a made save before the damage lands. null, { hold, prompt } or { action, line }. */
export async function declareSubclassDice(sessionId, characterId, action) {
  const shot = await (await import('./arcaneShotService.js')).declareShot(sessionId, characterId, action);
  if (shot) return shot;
  const m = String(action || '').match(/\btenacious(?:\s+spell)?\b\s*[,;:-]?\s*(\d{1,2})?/i);
  if (!m || String(action).length > 80) return null;
  const f = await holder('player', characterId);
  if (!f?.has('modify_magic')) return null;
  const cfg = await readCfg(sessionId);
  const rest = String(action).replace(m[0], ' ').replace(/[,;.!]+/g, ' ').replace(/\b(?:and|with|use|my|the|i)\b/gi, ' ').trim();
  if (!m[1] || !/^\d+$/.test(rest) || !cfg.pendingSpellEffect) return null; // the DM's marker carries the plain words
  const die = Number(m[1]);
  if (die < 1 || die > 6) return { hold: true, prompt: `Tenacious Spell is a d6. Send your damage again, like "${rest}, tenacious 4".` };
  const t = tenaciousTarget(cfg, null);
  if (t.reason) return { hold: true, prompt: `Tenacious Spell does not help here: ${t.reason}. Send your damage again without it.` };
  const paid = await pool(f, 'channelDivinity');
  if (!paid.success) return { hold: true, prompt: 'You have no Channel Divinity left. Send your damage again without Tenacious Spell.' };
  const r = await settleTenacious(sessionId, characterId, t.save, die);
  return { action: rest, line: r.line.replace(/^⚙ /, '') };
}

/** The made save Tenacious Spell presses: the one named, or the only one. */
function tenaciousTarget(cfg, wanted) {
  const c = cfg.lastSubCast;
  if (!c || (Number(cfg.playerActionSeq) || 0) > c.at + 1) return { reason: 'it answers a spell they have just cast' };
  const held = c.saves.filter((s) => s.success && !s.pressed && s.total != null);
  if (!held.length) return { reason: 'nobody has made a save against that spell' };
  const save = wanted ? held.find((s) => same(s.name, wanted)) : held.length === 1 ? held[0] : null;
  return save ? { save } : { reason: wanted ? `${wanted} did not make its save against that spell` : `Target= must say which of ${names(held.map((s) => s.name))}` };
}
/** The d6 is on the table: the save's total, less that. */
async function settleTenacious(sessionId, characterId, save, die) {
  const total = save.total - die;
  const stands = saveMade(save.takenDie, total, save.dc);
  const cfg = await readCfg(sessionId);
  const spell = cfg.lastSubCast?.spell;
  for (const s of cfg.lastSubCast?.saves || []) if (same(s.name, save.name)) { s.pressed = true; s.success = stands; }
  if (stands) { await writeCfg(sessionId, cfg); return { line: `⚙ Tenacious Spell: ${die} off, and ${save.name} still holds.`, math: `Tenacious Spell: 1d6 ${die}` }; }
  const p = cfg.pendingSpellEffect;
  if (p && same(p.spell, spell)) for (const t of p.targets) if (same(t.name, save.name)) t.saveSuccess = false;
  for (const a of cfg.pendingReactionDice || []) if (a.kind === 'spell_followup' && same(a.data?.spell, spell)) for (const t of a.data.targets || []) if (same(t.name, save.name)) t.success = false;
  await writeCfg(sessionId, cfg);
  const { maybeApplyPartyCondition } = await import('./spellCastService.js');
  const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
  const f = await holder('player', characterId);
  const laid = await maybeApplyPartyCondition(sessionId, characterId, 'player', await ledgerKeyForPlayer(characterId), f?.name || 'Player', spell, save.name, { success: false, ability: save.ability, dc: save.dc }, null).catch(() => null);
  return { line: `⚙ Tenacious Spell: ${die} off, and ${save.name}'s save breaks.${laid ? ` ${save.name} is ${laid.condition}.` : ''}`, math: `Tenacious Spell: 1d6 ${die}` };
}

/** A die asked for by one of these features has come (playerReactionDiceService). */
export async function settleSubclassDie(sessionId, ask, total) {
  const { what } = ask.data;
  if (what === 'tenacious') return settleTenacious(sessionId, ask.characterId, ask.data.save, total);
  if (what === 'fortify') {
    const amount = total + ask.data.flat;
    await (await active()).giveTemp(ask.data.who, amount);
    return { line: `⚙ Fortifying Spell: ${ask.data.who.name} gains ${amount} temporary hit points.`, math: `Fortifying Spell: rolled ${total} + ${ask.data.flat}` };
  }
  if (what === 'shot') return (await import('./arcaneShotService.js')).settleShot(sessionId, ask, total);
  if (what === 'youth') return settleYouth(sessionId, ask, total);
  if (what === 'extinguish') return settleExtinguish(sessionId, ask, total);
  return { line: `⚙ ${ask.label}: ${total}.` };
}

// ---------------------------------------------------------------------------
// [SUBCLASS_USE]
// ---------------------------------------------------------------------------

const no = (reason) => ({ success: false, reason });
const ALIAS = {
  'fortifying spell': 'modify_magic', 'tenacious spell': 'modify_magic', 'undead vitality': 'necromancy_spellbook', 'bolster undead': 'deaths_master', 'extinguish undead': 'deaths_master',
  'distant transposition': 'benign_transposition', 'potent stone': 'transmuters_stone', panacea: 'master_transmuter', 'restore life': 'master_transmuter', 'restore youth': 'master_transmuter',
  'major transformation': 'master_transmuter', 'divine power': 'vestige_companion', "vestige's strike": 'vestige_companion', vestige: 'vestige_companion',
};
const NOT_USED = {
  dispelling_recovery: 'write the SPELL_CAST for Dispel Magic in the window after the healing spell: the engine casts it for nothing', split_enchantment: 'write Boost="split" on the SPELL_CAST',
  empowered_transmutation: 'write Boost="empowered" on the SPELL_CAST', mystic_fighting_style: 'write the cantrip\'s SPELL_CAST in the turn\'s Attack action',
  improved_mystic_fighting_style: 'write the SPELL_CAST with Bonus="true"', instinctive_charm: 'the engine offers it when a blow lands', harvest_undead: 'the engine offers it when it can answer',
};

registerHandler('SUBCLASS_USE', async (parsed, context) => {
  if (!context?.sessionId || !context?.characterId) return null;
  const asked = String(parsed?.Feature || '').trim();
  let res;
  let name = asked;
  try {
    const f = await holder('player', context.characterId);
    const key = ALIAS[low(asked)] || f?.features.find((x) => same(x.name, asked) || x.key === low(asked).replace(/[' ]+/g, '_'))?.key;
    name = f?.feature(key)?.name || asked;
    if (!f || !f.has(key)) res = no(`they have no feature called ${asked || '(nothing named)'}`);
    else if (NOT_USED[key]) res = no(`${NOT_USED[key]}`);
    else res = await useSubclass(context, f, key, low(asked), parsed);
  } catch (e) { console.error('[arcanaSubclass] SUBCLASS_USE failed:', e); res = no('the engine could not settle it'); }
  res = res || no('it is not something the engine is asked to do');
  if (ALIAS[low(asked)]) name = asked;
  if (!res.success) {
    return { type: 'subclass_use', feature: name, ...res, house: true, ...(/=/.test(res.reason) ? {} : { line: `⚙ ${name}: ${res.reason}. Nothing was spent.` }),
      systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${name} was NOT used — ${res.reason}. Do not narrate its effect.` };
  }
  return { type: 'subclass_use', feature: name, house: true, ...res, systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${name}: ${res.fact || res.line}.` };
});

const ARCHER = new Set(['arcane_shot', 'curving_shot', 'magical_ammunition', 'masterful_shots']);
async function useSubclass(context, f, key, asked, parsed) {
  if (ARCHER.has(key)) return (await import('./arcaneShotService.js')).useArcher(context, f, key, parsed);
  if (/^vestige|^semblance/.test(key)) return (await import('./vestigeService.js')).useVestige(context, f, key, asked, parsed);
  return USES[key]?.(context, f, asked, parsed) ?? null;
}

const meOf = (f) => ({ kind: 'player', id: f.id, name: f.name });
const refused = async (sessionId, f, cost, label, dry) => (await active()).pay(sessionId, await seqOf(sessionId), meOf(f), cost, label, dry);
/** Anybody named: in the fight, in the party, or an npcs row. */
async function whoIs(context, name) {
  const got = await (await active()).whoIs(context, await seqOf(context.sessionId), name);
  if (got) return got;
  const n = await dbGet('SELECT id, name, ability_scores FROM npcs WHERE LOWER(name) = LOWER(?) OR LOWER(nickname) = LOWER(?) ORDER BY id DESC LIMIT 1', [String(name || '').trim(), String(name || '').trim()]);
  return n ? { kind: 'npc', id: n.id, name: n.name, row: n } : null;
}
/** A save against one of these features: { success } or { pending }. A person outside a fight saves by their own abilities. */
async function saveVs(context, f, label, who, ability, dc) {
  if (who.kind === 'npc') {
    const { rollD20 } = await import('../utils/rng.js');
    const die = rollD20(`save: ${who.name}`);
    return { success: die + modOf((safeParse(who.row.ability_scores, {}) || {})[ability]) >= dc, takenDie: die };
  }
  const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
  return (await active()).saveOf(context, await seqOf(context.sessionId), { id: null, name: label, dc, caster: { ...meOf(f), key: await ledgerKeyForPlayer(f.id) }, data: {} }, who, ability);
}
const usesLeft = async (f, key, label) => (await poolLeft(f, key) ? null : `${label} is spent until a long rest`);

const USES = {
  async modify_magic(context, f, asked, p) {
    const { sessionId } = context;
    const how = /fortif/.test(`${asked} ${low(p.Option)}`) ? 'fortify' : /tenac/.test(`${asked} ${low(p.Option)}`) ? 'tenacious' : null;
    if (!how) return no('Option= must be fortifying or tenacious');
    if (!(await poolLeft(f, 'channelDivinity'))) return no('no Channel Divinity is left');
    const cfg = await readCfg(sessionId);
    const c = cfg.lastSubCast;
    if (!c || (Number(cfg.playerActionSeq) || 0) > c.at + 1) return no('it answers a spell they have just cast');
    if (c.modified) return no('that spell has been shaped already');
    if (how === 'tenacious') {
      const t = tenaciousTarget(cfg, p.Target);
      if (t.reason) return no(t.reason);
      await pool(f, 'channelDivinity');
      await askDie(sessionId, f, { label: 'Tenacious Spell', dice: '1d6', first: true, data: { what: 'tenacious', save: t.save }, prompt: `🎲 Tenacious Spell: roll 1d6 and send it. It comes off ${t.save.name}'s save.` });
      return { success: true, line: `⚙ Tenacious Spell: the magic pulls at ${t.save.name} a second time.`, fact: `the player rolls 1d6 against ${t.save.name}'s save, and the engine settles whether it still holds. State no outcome yet` };
    }
    const who = p.Target ? await whoIs(context, p.Target) : c.targets.length === 1 ? await whoIs(context, c.targets[0]) : !c.targets.length ? meOf(f) : null;
    if (!who || who.kind === 'npc') return no(`Target= must be one target of ${c.spell}`);
    const hit = c.targets.length ? c.targets.some((t) => same(t, who.name) || (who.kind === 'player' && /^(player|self|me)$/i.test(t))) : who.kind === 'player';
    if (!hit) return no(`${who.name} is not a target of ${c.spell}`);
    await pool(f, 'channelDivinity');
    const fresh = await readCfg(sessionId); fresh.lastSubCast.modified = true; await writeCfg(sessionId, fresh);
    await askDie(sessionId, f, { label: 'Fortifying Spell', dice: '2d8', data: { what: 'fortify', who: { kind: who.kind, id: who.id, name: who.name }, flat: f.level }, prompt: `🎲 Fortifying Spell: roll 2d8 and send the total. I add ${f.level} after.` });
    return { success: true, line: `⚙ Fortifying Spell: strength runs along the spell into ${who.kind === 'player' ? 'you' : who.name}.`, fact: `${who.name} is about to gain temporary hit points; the player rolls them` };
  },

  async mystic_focus(context, f, asked, p) {
    const level = Number(p.Level) || 0;
    if (/slot|recover|spell/.test(low(p.Option)) && !/focus$/.test(low(p.Option))) {
      const cost = { 1: 2, 2: 3, 3: 5, 4: 6 }[level];
      const least = { 1: 6, 2: 7, 3: 13, 4: 19 }[level];
      if (!cost) return no('Level= must be the slot to bring back, 1 to 4');
      if (f.level < least) return no(`a level ${level} slot comes back this way from Monk level ${least}`);
      const r = await resourcesOf('player', f.id);
      if (!r.focusToSlot) return no('Focus Points turn into a slot when a short rest ends, once');
      if (await poolLeft(f, 'focus') < cost) return no(`it costs ${cost} Focus Points and they have ${await poolLeft(f, 'focus')}`);
      const { restoreSpellSlot } = await import('./spellCastService.js');
      const back = await restoreSpellSlot(f.id, f.name, true, null, level);
      if (!back.ok) return no(`no level ${level} slot of theirs is spent`);
      const fresh = await resourcesOf('player', f.id);
      delete fresh.focusToSlot; fresh.used.focus = (Number(fresh.used.focus) || 0) + cost;
      await saveResources('player', f.id, fresh);
      return { success: true, line: `⚙ Mystic Focus: ${cost} Focus Points become a level ${level} spell slot.` };
    }
    const spentFocus = await usedOf('player', f.id, 'focus');
    if (!spentFocus) return no('their Focus Points are all there');
    if (!level) return no('Level= must be the slot they give up');
    const paid = await payWithSlot(f, level, level);
    if (paid.reason) return no(paid.reason);
    const back = Math.min(spentFocus, level);
    await setUsed('player', f.id, 'focus', spentFocus - back);
    return { success: true, line: `⚙ Mystic Focus: a level ${level} slot becomes ${back} Focus Point${back === 1 ? '' : 's'}.` };
  },

  async focused_strike(context, f, asked, p) {
    const who = p.Target ? await whoIs(context, p.Target) : null;
    if (who?.kind !== 'enemy') return no('Target= must be the creature they used Stunning Strike on');
    const cfg = await readCfg(context.sessionId);
    cfg.focusedStrike = [...(cfg.focusedStrike || []).filter((m) => Number(m.enemyId) !== Number(who.id)), { enemyId: who.id, by: f.id }];
    await writeCfg(context.sessionId, cfg);
    return { success: true, line: `⚙ Focused Strike: ${who.name} is open to your magic until your next turn.` };
  },

  async benign_transposition(context, f, asked, p) {
    const { sessionId } = context;
    const feet = f.has('distant_transposition') ? 60 : 30;
    if (/regain|restore|refresh/.test(low(p.Option))) {
      if (!f.has('distant_transposition')) return no('a slot brings it back from level 6');
      const spent = await usedOf('player', f.id, 'benignTransposition');
      if (!spent) return no('every use is still there');
      const paid = await payWithSlot(f, 3, Number(p.Level) || 0);
      if (paid.reason || paid.level < 3) return no(paid.reason || 'it takes a slot of level 3 or higher');
      await setUsed('player', f.id, 'benignTransposition', spent - 1);
      return { success: true, line: `⚙ Distant Transposition: a level ${paid.level} slot brings one use back.` };
    }
    const gone = await usesLeft(f, 'benignTransposition', 'Benign Transposition') || await refused(sessionId, f, 'bonus', 'Benign Transposition', true);
    if (gone) return no(gone);
    if (!p.Target) return no('Target= must be the place they step to, or the willing creature they change places with');
    const seq = await seqOf(sessionId);
    const who = await (await active()).whoIs(context, seq, p.Target);
    if (who && who.kind !== 'player') {
      const d = await (await active()).feetBetween(sessionId, seq, meOf(f), who);
      if (d != null && d > feet) return no(`${who.name} is ${d} feet away and it reaches ${feet}`);
      const { sizeIndex } = await import('./featMechanicsService.js');
      const size = safeParse(who.row?.stats_json || who.row?.statsJson, null)?.size;
      if (size && (sizeIndex(size) ?? 2) > sizeIndex('medium')) return no(`${who.name} is too big: Medium or smaller`);
      if (who.kind === 'enemy') return no(`${who.name} would have to be willing`);
      await swapPlaces(sessionId, seq, meOf(f), who);
      await pool(f, 'benignTransposition'); await refused(sessionId, f, 'bonus', 'Benign Transposition');
      return { success: true, line: `⚙ Benign Transposition: you and ${who.name} change places.`, fact: `${f.name} and ${who.name} have teleported into each other's places` };
    }
    const moved = seq ? await stepTo(sessionId, seq, f, p.Target, feet) : null;
    if (moved?.reason) return no(moved.reason);
    await pool(f, 'benignTransposition'); await refused(sessionId, f, 'bonus', 'Benign Transposition');
    return { success: true, line: `⚙ Benign Transposition: you are ${feet} feet away or less, and nothing crossed between.`, fact: `${f.name} teleported to ${p.Target}, up to ${feet} feet; nobody gets an opportunity attack` };
  },

  async splintered_summons(context, f, asked, p) {
    if (!/regain|restore|refresh/.test(low(p.Option))) return no('write Boost="splinter" on the SPELL_CAST');
    if (!(await usedOf('player', f.id, 'au_splintered'))) return no('it is still there to use');
    const paid = await payWithSlot(f, 5, Number(p.Level) || 0);
    if (paid.reason || paid.level < 5) return no(paid.reason || 'it takes a slot of level 5 or higher');
    await setUsed('player', f.id, 'au_splintered', 0);
    return { success: true, line: `⚙ Splintered Summons: a level ${paid.level} slot makes it ready again.` };
  },

  async hypnotic_presence(context, f, asked, p) {
    const { sessionId } = context;
    const gone = await usesLeft(f, 'hypnoticPresence', 'Hypnotic Presence') || await refused(sessionId, f, 'action', 'Hypnotic Presence', true);
    if (gone) return no(gone);
    const who = p.Target ? await whoIs(context, p.Target) : null;
    if (!who || who.kind === 'player') return no('Target= must be a creature within 10 feet that can see or hear them');
    if (!(await near(sessionId, meOf(f), who, 10))) return no(`${who.name} is more than 10 feet away`);
    await pool(f, 'hypnoticPresence'); await refused(sessionId, f, 'action', 'Hypnotic Presence');
    const s = await saveVs(context, f, 'Hypnotic Presence', who, 'wis', f.dc);
    if (s.success) return { success: true, held: false, line: `⚙ Hypnotic Presence: ${who.name} blinks, and is not caught.` };
    if (['enemy', 'companion'].includes(who.kind)) {
      const { applySpellCondition } = await import('./enemySpellService.js');
      const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
      await applySpellCondition(sessionId, await seqOf(sessionId), who, 'Hypnotic Presence', { ...meOf(f), key: await ledgerKeyForPlayer(f.id) }, { condition: 'charmed', saveAbility: 'wis', saveDc: f.dc, rounds: 10 });
    }
    return { success: true, held: true, line: `⚙ Hypnotic Presence: ${who.name} stands caught by you.`, fact: `${who.name} is Charmed for 1 minute, Incapacitated, Speed 0. It ends early if ${who.name} takes damage, is moved more than 10 feet from ${f.name}, or can neither see nor hear them` };
  },

  async alter_memories(context, f, asked, p) {
    const { sessionId } = context;
    const cfg = await readCfg(sessionId);
    const a = cfg.alterMemories;
    const now = Number(cfg.elapsedHours) || 0;
    if (!a || (a.until <= now && !(a.hours < 1 && a.until > now - 1e-9))) return no('it answers an Enchantment spell of theirs, cast with a slot, that has charmed somebody and still lasts');
    const name = p.Target || (a.targets.length === 1 ? a.targets[0] : null);
    if (!name || !a.targets.some((t) => same(t, name))) return no(`Target= must be one of those ${a.spell} charmed: ${names(a.targets)}`);
    if (/hide|unaware|secret/.test(low(p.Option))) {
      cfg.alterMemories.unaware = name; await writeCfg(sessionId, cfg);
      return { success: true, line: `⚙ Alter Memories: ${name} will never know they were charmed.`, fact: `${name} does not know, and will not learn from this, that ${f.name} charmed them` };
    }
    if (a.unaware && !same(a.unaware, name)) return no(`it was ${a.unaware} they chose for this spell`);
    const cost = await refused(sessionId, f, 'action', 'Alter Memories', true);
    if (cost) return no(cost);
    const who = await whoIs(context, name);
    if (!who || who.kind === 'player') return no(`the engine has nobody called ${name}`);
    const most = Math.min(Math.max(1, 1 + f.mods.int), Math.max(a.hours, 0));
    const hours = Math.min(most, Number(p.Level || String(p.Option || '').match(/\d+(?:\.\d+)?/)?.[0]) || most);
    await refused(sessionId, f, 'action', 'Alter Memories');
    delete cfg.alterMemories; await writeCfg(sessionId, cfg);
    const s = await saveVs(context, f, 'Alter Memories', who, 'int', f.dc);
    if (s.success) return { success: true, line: `⚙ Alter Memories: ${name}'s mind holds on to what it knows.` };
    const words = hours >= 1 ? `the last ${hours} hour${hours === 1 ? '' : 's'}` : `the last ${Math.round(hours * 60)} minute${Math.round(hours * 60) === 1 ? '' : 's'}`;
    const lost = await forget(sessionId, who, hours);
    return { success: true, hours, lost, line: `⚙ Alter Memories: ${words} are gone from ${name}.`, fact: `${name} has lost all memory of ${words}, and does not know that anything is missing. What happened still happened, and everybody else who was there remembers it${lost ? ` (${lost} thing${lost === 1 ? '' : 's'} on record ${lost === 1 ? 'is' : 'are'} no longer known to ${name})` : ''}` };
  },

  async necromancy_spellbook(context, f, asked, p) {
    const w = openNow(await readCfg(context.sessionId), 'undead_vitality');
    if (!w) return no('it answers a Necromancy spell they have just cast with a slot');
    const all = await undeadNear(context, f, 60);
    const who = p.Target ? all.find((u) => same(u.name, p.Target)) : all.length === 1 ? all[0] : null;
    if (!who) return no(`Target= must be an undead within 60 feet${all.length ? `: ${names(all.map((u) => u.name))}` : ', and there is none'}`);
    await closeWindow(context.sessionId, 'undead_vitality');
    const got = who.kind === 'ally' ? (await (await import('./entityService.js')).healFriendlyActor(who.id, w.hp))?.healed || 0
      : (await (await import('./enemySpellService.js')).healEnemy(context.sessionId, await seqOf(context.sessionId), who.name, w.hp)).applied || 0;
    return { success: true, line: `⚙ Undead Vitality: ${who.name} regains ${got} hit points.` };
  },

  async deaths_master(context, f, asked, p) {
    const { sessionId } = context;
    if (!holdsSpellbook(f.row)) return no('they must be holding their spellbook');
    if (/bolster/.test(`${asked} ${low(p.Option)}`)) {
      if (await usedOf('player', f.id, 'au_bolster')) return no('Bolster Undead is spent until a long rest');
      const cost = await refused(sessionId, f, 'bonus', 'Bolster Undead', true);
      if (cost) return no(cost);
      const wanted = String(p.Targets || p.Target || '').split(',').map(low).filter(Boolean);
      const all = (await undeadNear(context, f, 60, { own: true })).filter((u) => necromantic(u.row) && (!wanted.length || wanted.includes(low(u.name))));
      if (!all.length) return no('no undead they made or summoned with a Necromancy spell is within 60 feet');
      for (const u of all) await (await active()).giveTemp(u, f.level);
      await refused(sessionId, f, 'bonus', 'Bolster Undead'); await setUsed('player', f.id, 'au_bolster', 1);
      return { success: true, line: `⚙ Bolster Undead: ${names(all.map((u) => u.name))} gain${all.length === 1 ? 's' : ''} ${f.level} temporary hit points.` };
    }
    if (!/extinguish|explode/.test(`${asked} ${low(p.Option)}`)) return no('Option= must be bolster or extinguish');
    const seq = await seqOf(sessionId);
    const fell = [
      ...(await dbAll("SELECT id, name, stats_json, flags_json, owner_kind, owner_id, 'ally' AS side FROM combat_allies WHERE session_id = ? AND status = 'dead' ORDER BY id DESC", [sessionId])).filter((a) => isUndead({ statsJson: a.stats_json, flags: safeParse(a.flags_json, {}) })),
      ...(seq ? await dbAll("SELECT id, name, stats_json, max_hp, 'enemy' AS side FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND current_hp <= 0 ORDER BY id DESC", [sessionId, seq]) : []).filter((e) => /undead/i.test(JSON.stringify(safeParse(e.stats_json, null)?.type || ''))),
    ];
    const cfg = await readCfg(sessionId);
    const u = fell.find((x) => (!p.Target || same(x.name, p.Target)) && !(cfg.extinguished || []).includes(`${x.side}:${x.id}`));
    if (!u) return no('it answers an undead in sight that has just been reduced to 0 hit points');
    const mine = u.side === 'ally' && u.owner_kind === 'player' && Number(u.owner_id) === Number(f.id);
    if (!mine) {
      const barred = await reactionBlock(sessionId, f.id);
      if (barred) return no(barred);
      const paid = await payWithSlot(f, 5, Number(p.Level) || 0);
      if (paid.reason || paid.level < 5) return no(paid.reason || 'it takes a slot of level 5 or higher');
      await takeReaction(sessionId, f.id);
    }
    cfg.extinguished = [...(cfg.extinguished || []), `${u.side}:${u.id}`].slice(-20);
    const dice = Math.max(1, Math.ceil(await hitDiceOf(u) / 2));
    const fresh = await readCfg(sessionId); fresh.extinguished = cfg.extinguished; await writeCfg(sessionId, fresh);
    const targets = [];
    for (const n of String(p.Targets || '').split(',').map((s) => s.trim()).filter(Boolean)) { const w = await (await active()).whoIs(context, seq, n); if (w) targets.push({ kind: w.kind, id: w.id, name: w.name }); }
    const { feetBetween } = await active();
    if (!p.Targets && seq) for (const e of await dbAll("SELECT id, name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active'", [sessionId, seq])) {
      const d = await feetBetween(sessionId, seq, { kind: u.side, id: u.id }, { kind: 'enemy', id: e.id });
      if (d != null && d <= 10) targets.push({ kind: 'enemy', id: e.id, name: e.name });
    }
    await askDie(sessionId, f, { label: 'Extinguish Undead', dice: `${dice}d6`, data: { what: 'extinguish', targets, seq, dc: f.dc, from: u.name }, prompt: `🎲 ${u.name} comes apart. Roll ${dice}d6 for Extinguish Undead and send the total.` });
    return { success: true, line: `⚙ Extinguish Undead: ${u.name} bursts.`, fact: `${u.name} explodes; everybody within 10 feet saves${targets.length ? ` (${names(targets.map((t) => t.name))})` : ''}, and the player is rolling the damage. State no number` };
  },

  async transmuters_stone(context, f, asked, p) {
    const { sessionId } = context;
    const r = await resourcesOf('player', f.id);
    const changing = !!openNow(await readCfg(sessionId), 'stone_change') && !!r.stone;
    const giving = !!r.stone && !p.Option && p.Target;
    if (!r.stoneReady && !changing && !giving) return no('the stone is made when a long rest ends, and changed when a Transmutation spell is cast with a slot');
    const picked = giving ? { benefits: r.stone.benefits } : readBenefits(p.Option, f);
    if (picked.reason) return no(picked.reason);
    let to = r.stone && !r.stoneReady ? r.stone.holder : { kind: 'player', id: f.id, name: f.name };
    if (p.Target) {
      const w = await (await active()).whoIs(context, await seqOf(sessionId), p.Target);
      if (!w || !['player', 'companion'].includes(w.kind)) return no('Target= must be the player or a companion, who carries it');
      to = { kind: w.kind, id: w.id, name: w.name };
    }
    const fresh = await resourcesOf('player', f.id);
    fresh.stone = { benefits: picked.benefits, holder: to };
    if (!changing && !giving) delete fresh.stoneReady;
    await saveResources('player', f.id, fresh);
    if (changing) await closeWindow(sessionId, 'stone_change');
    return { success: true, line: `⚙ Transmuter's Stone: ${to.kind === 'player' ? 'you carry' : `${to.name} carries`} it. It gives ${stoneWords(fresh.stone)}, and a steadier constitution.` };
  },

  async wondrous_alteration(context, f, asked, p) {
    const form = ['aquatic', 'appearance', 'weapons'].find((k) => low(p.Option).includes(k.replace(/s$/, '')));
    if (!same(f.row.concentrating_on, 'Alter Self')) return no('it answers while Alter Self runs');
    if (!form) return no('Option= must be aquatic, appearance or weapons');
    const r = await resourcesOf('player', f.id);
    r.alterSelf = form;
    await saveResources('player', f.id, r);
    return { success: true, line: `⚙ Wondrous Alteration: ${ALTERED[form]}` };
  },

  async shape_shifter(context, f) {
    if (!openNow(await readCfg(context.sessionId), 'shape_mind')) return no('it answers Polymorph, cast on themselves just now');
    await setUsed('player', f.id, 'au_shape_mind', 1); await closeWindow(context.sessionId, 'shape_mind');
    return { success: true, line: '⚙ Shape-Shifter: the shape is the beast\'s and the mind is yours.', fact: `${f.name} keeps their memories, speech, Intelligence, Wisdom and Charisma, proficiencies, class features and feats in that form, and can cast Transmutation spells that need no costly or consumed material` };
  },

  async master_transmuter(context, f, asked, p) { return masterTransmuter(context, f, `${asked} ${low(p.Option)}`, p); },
};

/** Two change places; where nobody drew the ground, only the story moves. */
export async function swapPlaces(sessionId, seq, a, b) {
  const mv = await import('./movementService.js');
  const zones = seq ? await mv.readZones(sessionId, seq) : null;
  if (!zones?.zones?.length) return false;
  const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
  const [ka, kb] = [await ledgerKeyForTarget(a.kind, a.id), await ledgerKeyForTarget(b.kind, b.id)];
  const [pa, pb] = [mv.positionOf(zones, ka), mv.positionOf(zones, kb)];
  await mv.writeZones(sessionId, seq, { ...zones, positions: { ...zones.positions, [ka]: pb, [kb]: pa } });
  return true;
}
async function stepTo(sessionId, seq, f, place, feet) {
  const mv = await import('./movementService.js');
  const zones = await mv.readZones(sessionId, seq);
  if (!zones?.zones?.some((z) => mv.normalizeZone(z) === mv.normalizeZone(place))) return null;
  const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
  const r = await mv.teleportActor(sessionId, await ledgerKeyForPlayer(f.id), place, { encounterSeq: seq, maxFeet: feet });
  return r.success ? r : { reason: r.reason };
}
/** An undead's Hit Dice at the moment it fell: none are ever spent in a fight. */
async function hitDiceOf(u) {
  const said = JSON.stringify(safeParse(u.stats_json, null)?.hp ?? '') .match(/(\d+)d\d+/);
  if (said) return Number(said[1]);
  const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
  const e = await lookupBestiaryFull(String(u.name).replace(/\s+\d+.*$|\s*\(.*$/, '')).catch(() => null);
  return Number(JSON.stringify([e?.hit_dice, e?.hitDice, e?.hp_dice, e?.hp]).match(/(\d+)d\d+/)?.[1]) || 1;
}
async function settleExtinguish(sessionId, ask, total) {
  const { targets, seq, dc, from } = ask.data;
  const f = await holder('player', ask.characterId);
  const context = { sessionId, characterId: ask.characterId };
  const { hurt } = await active();
  const said = [];
  for (const t of targets) {
    const who = await (await active()).whoIs(context, seq, t.name);
    if (!who) continue;
    const s = await saveVs(context, f, 'Extinguish Undead', who, 'dex', dc);
    if (s.pending) { said.push(`${t.name} must save`); continue; }
    const got = await hurt(sessionId, { spell: 'Extinguish Undead', caster: meOf(f), seq, characterId: f.id, type: 'necrotic' }, who, s.success ? Math.floor(total / 2) : total);
    if (!s.success && !got.killed) { const { useReaction } = await import('./reactionService.js'); await useReaction(sessionId, seq, who.name).catch(() => null); }
    said.push(`${t.name} takes ${got.applied} necrotic${got.killed ? ' and dies' : s.success ? '' : ' and can take no Reaction until its next turn'}`);
  }
  return { line: `⚙ Extinguish Undead: ${from} bursts${said.length ? `. ${said.join('; ')}` : ', and nobody is near enough to feel it'}.`, math: `Extinguish Undead: rolled ${total}` };
}

// The stone ------------------------------------------------------------------

/** "darkvision and fire resistance" → { benefits } or { reason }. One benefit, or two from level 10. */
export function readBenefits(text, f) {
  const said = low(text);
  const out = [];
  if (/darkvision/.test(said)) out.push({ kind: 'darkvision' });
  if (/speed/.test(said)) out.push({ kind: 'speed' });
  for (const t of STONE_RESISTS) if (said.includes(low(t))) out.push({ kind: 'resistance', type: low(t) });
  const potent = f.has('potent_stone');
  if (/might/.test(said)) out.push({ kind: 'mighty build' });
  if (/tremor/.test(said)) out.push({ kind: 'tremorsense' });
  if (!potent && out.some((b) => /might|tremor/.test(b.kind))) return { reason: 'Mighty Build and Tremorsense come with Potent Stone, at level 10' };
  if (!out.length) return { reason: `Option= must name what it gives: darkvision, speed, or resistance to ${names(STONE_RESISTS)}${potent ? ', mighty build or tremorsense' : ''}` };
  if (out.length > (potent ? 2 : 1)) return { reason: potent ? 'the stone gives two things at most' : 'the stone gives one thing' };
  return { benefits: out };
}
export const stoneWords = (s) => names(s.benefits.map((b) => ({ darkvision: 'Darkvision', speed: '10 more feet of Speed', resistance: `Resistance to ${b.type} damage`, 'mighty build': 'Advantage on Strength saves and a bigger back', tremorsense: 'Tremorsense to 30 feet' }[b.kind])));

const PRICE = async (name) => {
  const { lookupItemByName } = await import('../data/merchantLootTables.js');
  const { itemCp } = await import('./campaignBuilder/serviceRules.js');
  const i = lookupItemByName(String(name || '').trim());
  return i ? { name: i.name, cp: itemCp(i), magic: !!i.magic || /^(uncommon|rare|very rare|legendary|artifact)$/i.test(i.rarity || '') } : null;
};
const YOUNG = 18;

async function masterTransmuter(context, f, how, p) {
  const { sessionId } = context;
  const stone = await stoneOn('player', f.id);
  if (!stone) return no('they must be carrying their Transmuter\'s Stone');
  const what = /panacea/.test(how) ? 'panacea' : /life|raise/.test(how) ? 'life' : /youth/.test(how) ? 'youth' : /transform/.test(how) ? 'major' : null;
  if (!what) return no('Option= must be major transformation, panacea, restore life or restore youth');
  const cost = await refused(sessionId, f, 'action', 'Master Transmuter', true);
  if (cost) return no(cost);
  const who = what === 'major' || what === 'life' ? null : p.Target ? await (await active()).whoIs(context, await seqOf(sessionId), p.Target) : meOf(f);
  let plan;
  if (what === 'major') {
    const [from, to] = [await PRICE(p.Target), await PRICE(p.Item)];
    if (!p.Target || !p.Item) return no('Target= must be the object and Item= what it becomes');
    if (!from || !to) return no(`the engine has no price for ${!from ? p.Target : p.Item}, so it cannot judge which is worth more`);
    if (from.magic || to.magic) return no('neither thing may be magical');
    if (to.cp > from.cp) return no(`${to.name} is worth more than ${from.name}, and the stone cannot make value`);
    plan = { run: async () => {
      const { removeFromPack, sceneOf } = await import('./lootLedgerService.js');
      const taken = await removeFromPack(f.id, from.name, 1, 'used').catch(() => null);
      if (taken) {
        const { lookupItemByName } = await import('../data/merchantLootTables.js');
        await (await import('./lootTradeService.js')).bring(await sceneOf(f.id), lookupItemByName(to.name), 1);
      }
      return { line: `${from.name} becomes ${to.name}.`, fact: `after 10 minutes of handling, ${from.name} has become ${to.name}, of like size and mass${taken ? '; the pack is changed' : '; it was not in the pack, so nothing in the pack changed'}` };
    } };
  } else if (what === 'panacea') {
    if (!who) return no('Target= must be the creature they touch');
    plan = { run: async () => {
      const max = who.kind === 'player' ? f.row.max_hp : who.kind === 'companion' ? (await dbGet('SELECT companion_max_hp AS m FROM companions WHERE id = ?', [who.id])).m : who.row?.max_hp ?? who.row?.maxHp ?? 0;
      const amount = Math.floor(Number(max) / 2);
      const { applyHealing } = await import('./spellCastService.js');
      const got = who.kind === 'ally' ? (await (await import('./entityService.js')).healFriendlyActor(who.id, amount))?.healed || 0
        : who.kind === 'enemy' ? (await (await import('./enemySpellService.js')).healEnemy(sessionId, await seqOf(sessionId), who.name, amount)).applied || 0
          : await applyHealing({ kind: who.kind, id: who.id, name: who.name }, amount, 'Panacea', { by: f.name, over: false });
      const { removeCondition } = await import('./conditionService.js');
      if (who.kind !== 'ally') for (const c of ['poisoned', 'petrified']) await removeCondition(who.kind, who.id, c).catch(() => null);
      const lifted = ['player', 'companion'].includes(who.kind) ? await (await import('./magicItemDiscoveryService.js')).liftCurses(f.id) : [];
      return { line: `${who.kind === 'player' ? 'you regain' : `${who.name} regains`} ${got} hit points${lifted.length ? `; the hold of ${names(lifted)} is broken` : ''}.`, fact: `${who.name} is healed of every magical contagion, of poison and of petrification, and every curse on them is lifted${lifted.length ? `, ${names(lifted)} among them` : ''}` };
    } };
  } else if (what === 'youth') {
    if (!who || !['player', 'companion'].includes(who.kind)) return no('Target= must be a willing creature of the party');
    plan = { run: async () => {
      const { reduceExhaustion } = await import('./conditionService.js');
      for (let i = 0; i < 6 && (await reduceExhaustion(who.kind, who.id)).changed; i++);
      await askDie(sessionId, f, { label: 'Restore Youth', dice: '3d10', data: { what: 'youth', who: { kind: who.kind, id: who.id, name: who.name } }, prompt: '🎲 Restore Youth: roll 3d10 and send the total. That many years fall away.' });
      return { line: `the tiredness leaves ${who.kind === 'player' ? 'you' : who.name}, and the years begin to.`, fact: `${who.name} has no Exhaustion left; the player is rolling how many years fall away` };
    } };
  } else {
    if (!p.Target) return no('Target= must be the dead creature');
    const revival = await import('./revivalService.js');
    const rite = revival.revivalSpell('Raise Dead');
    const dead = await revival.revivalTarget(sessionId, context.characterId, p.Target);
    if (!dead?.dead) return no(`${p.Target} is not among the dead the engine knows`);
    const why = await revival.revivalRefusal(rite, dead, { sessionId, characterId: context.characterId, casterIsPlayer: true, casterName: f.name });
    if (why) return no(typeof why === 'string' ? why : why.reason);
    plan = { run: async () => { await revival.returnToLife(sessionId, context.characterId, rite, dead); return { line: `${dead.name} breathes.`, fact: `${dead.name} is raised, ${revival.returnedAs(rite)}: Raise Dead, with the stone in place of the diamond` }; } };
  }
  let kept = false;
  if (/keep|slot/.test(low(p.Option)) || Number(p.Level) >= 7) {
    const paid = await payWithSlot(f, 7, Number(p.Level) >= 7 ? Number(p.Level) : 0);
    if (paid.reason) return no(paid.reason);
    kept = paid.level;
  }
  await refused(sessionId, f, 'action', 'Master Transmuter');
  const did = await plan.run();
  if (!kept) { const r = await resourcesOf('player', f.id); delete r.stone; await saveResources('player', f.id, r); }
  return { success: true, line: `⚙ Master Transmuter: ${did.line} ${kept ? `A level ${kept} slot holds the stone together.` : 'The stone crumbles to dust.'}`, fact: `${did.fact}. ${kept ? 'The stone survives' : 'The stone is dust'}` };
}
async function settleYouth(sessionId, ask, total) {
  const { who } = ask.data;
  const at = who.kind === 'player' ? await dbGet('SELECT id, age FROM characters WHERE id = ?', [who.id]) : await dbGet('SELECT n.id, n.age FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [who.id]);
  const age = Number(String(at?.age ?? '').match(/\d+/)?.[0]) || null;
  if (!age) return { line: `⚙ Restore Youth: ${who.name} looks ${total} years younger. No age is on record to change.`, math: `Restore Youth: rolled ${total}` };
  const next = Math.min(age, Math.max(YOUNG, age - total));
  const r = await resourcesOf(who.kind, who.id);
  r.looksAge = { age: next, by: 'Restore Youth' };
  await saveResources(who.kind, who.id, r);
  return { line: `⚙ Restore Youth: ${age - next} years fall away. ${who.kind === 'player' ? 'You look' : `${who.name} looks`} ${next}.`, math: `Restore Youth: rolled ${total}`, fact: `[SYSTEM FACT, binding: ${who.name} is ${age} and now looks ${next}, for good.]` };
}

// What a person knows ---------------------------------------------------------

/** Everything this person learned within the last `hours`, by the session's own clock. The facts stay; only who knows them changes. */
async function forget(sessionId, who, hours) {
  const npcId = who.kind === 'npc' ? who.id : who.kind === 'companion' ? (await dbGet('SELECT npc_id FROM companions WHERE id = ?', [who.id]))?.npc_id
    : (await dbGet('SELECT id FROM npcs WHERE LOWER(name) = LOWER(?) ORDER BY id DESC LIMIT 1', [who.name]))?.id;
  if (!npcId) return 0;
  const cfg = await readCfg(sessionId);
  const now = Number(cfg.elapsedHours) || 0;
  const since = (cfg.hourMarks || []).filter((m) => m.h <= now - hours).at(-1)?.at || (cfg.hourMarks || [])[0]?.at;
  if (!since) return 0;
  const campaign = (await dbGet('SELECT c.campaign_id AS id FROM dm_sessions s JOIN characters c ON c.id = s.character_id WHERE s.id = ?', [sessionId]))?.id;
  if (!campaign) return 0;
  const facts = await dbRun("DELETE FROM fact_knowers WHERE campaign_id = ? AND knower = ? AND source <> 'seeded' AND since >= ?", [campaign, String(npcId), since]);
  let n = Number(facts?.changes ?? facts?.rowsAffected ?? 0);
  for (const h of await dbAll('SELECT id, hearers_json FROM heard_facts WHERE campaign_id = ? AND created_at >= ?', [campaign, since])) {
    const hearers = safeParse(h.hearers_json, []);
    if (!hearers.map(String).includes(String(npcId))) continue;
    await dbRun('UPDATE heard_facts SET hearers_json = ? WHERE id = ?', [JSON.stringify(hearers.filter((x) => String(x) !== String(npcId))), h.id]);
    n += 1;
  }
  return n;
}
/** When each story hour began, by the wall clock: what "the last three hours" means to the records. Pure over cfg. */
export function markHour(cfg, at = new Date().toISOString().replace('T', ' ').slice(0, 19)) {
  const h = Number(cfg.elapsedHours) || 0;
  const marks = cfg.hourMarks || [];
  if (marks.at(-1)?.h !== h) cfg.hourMarks = [...marks, { h, at }].slice(-60);
  return cfg;
}

/** Something was hurt: what a blow wakes it from. */
export async function subclassHurt(sessionId, seq, enemyId, { byPlayer = false } = {}) {
  const { clearSpellRow } = await import('./enemySpellService.js');
  for (const r of await dbAll("SELECT * FROM spell_effects WHERE session_id = ? AND encounter_seq = ? AND target_kind = 'enemy' AND target_id = ? AND LOWER(spell) IN ('hypnotic presence', 'beguiling shot')", [sessionId, seq, enemyId])) {
    if (/beguiling/i.test(r.spell) && !byPlayer) continue;
    await clearSpellRow(r);
    await tell(sessionId, `${r.target_name} is hurt, and ${r.spell} lets go of it.`);
  }
}

// ---------------------------------------------------------------------------
// What the DM is told
// ---------------------------------------------------------------------------

const HOW = {
  modify_magic: () => 'Modify Magic, right after a spell, for one Channel Divinity: [SUBCLASS_USE: Feature="Fortifying Spell" Target="<one target of it>"], or [SUBCLASS_USE: Feature="Tenacious Spell" Target="<who made the save>"].',
  dispelling_recovery: () => 'Dispelling Recovery: when the engine offers it after a healing spell, [SPELL_CAST: Spell="Dispel Magic" Level=3 Target="…"] costs neither action nor slot.',
  arcane_shot: (f) => `Arcane Shot (${[].concat(f.choices.arcane_shot_options || []).map((s) => s?.name || s).join(', ') || 'none chosen'}): most are said by the player with their damage. Piercing and Seeking make no attack roll: [SUBCLASS_USE: Feature="Arcane Shot" Option="piercing" Targets="…"] in place of an ATTACK.`,
  curving_shot: () => 'Curving Shot, right after a miss: [SUBCLASS_USE: Feature="Curving Shot" Target="<another creature>"].',
  magical_ammunition: () => 'Magical Ammunition: [SUBCLASS_USE: Feature="Magical Ammunition" Option="darkening|unlocking|vine" Target="<the surface>"].',
  indomitable_teleport: () => 'Indomitable Teleport: when they use Indomitable and make the save, they may teleport 60 feet; you place them.',
  masterful_shots: () => 'Masterful Shots, when an enemy has missed them: [SUBCLASS_USE: Feature="Masterful Shots"].',
  mystic_fighting_style: () => 'Mystic Fighting Style: a Sorcerer cantrip on their turn takes the place of one Unarmed Strike; write its SPELL_CAST beside the ATTACKs.',
  mystic_focus: () => 'Mystic Focus: [SUBCLASS_USE: Feature="Mystic Focus" Option="regain focus" Level=<slot given up>]; as a short rest ends, Option="recover slot" Level=<slot>.',
  focused_strike: () => 'Focused Strike: whenever they use Stunning Strike, also write [SUBCLASS_USE: Feature="Focused Strike" Target="<who>"].',
  improved_mystic_fighting_style: () => 'Improved Mystic Fighting Style: in a Flurry of Blows, a level 1 or 2 Sorcerer spell goes in place of two strikes: its SPELL_CAST with Bonus="true".',
  benign_transposition: () => 'Benign Transposition: [SUBCLASS_USE: Feature="Benign Transposition" Target="<a place, or a willing creature to change places with>"].',
  distant_transposition: () => 'To give a slot for one more use: Option="regain" Level=<3 or higher>.',
  splintered_summons: () => 'Splintered Summons: Boost="splinter" on the SPELL_CAST of a summoning brings two at half their hit points, once a long rest; a slot of level 5 or higher makes it ready again: [SUBCLASS_USE: Feature="Splintered Summons" Option="regain" Level=5].',
  hypnotic_presence: () => 'Hypnotic Presence: [SUBCLASS_USE: Feature="Hypnotic Presence" Target="<within 10 feet>"].',
  split_enchantment: () => 'Split Enchantment: Boost="split" on the SPELL_CAST of an Enchantment that can reach one creature more.',
  alter_memories: () => 'Alter Memories, while a charm of theirs lasts: [SUBCLASS_USE: Feature="Alter Memories" Target="<who>" Option="unaware"], and once [SUBCLASS_USE: Feature="Alter Memories" Target="<who>" Level=<hours>].',
  necromancy_spellbook: () => 'Undead Familiar: Find Familiar may bring a Skeleton or a Zombie, or an Undead animal: [SUMMON: Kind="familiar" Creature="skeleton"]. It attacks for one of the player\'s own attacks. Undead Vitality, after a Necromancy spell: [SUBCLASS_USE: Feature="Undead Vitality" Target="<an undead>"].',
  undead_thralls: () => 'Undead Thralls: Boost="thrall" on Animate Dead raises its level by one for nothing; Free="true" casts it once a long rest.',
  deaths_master: () => "Death's Master, spellbook in hand: [SUBCLASS_USE: Feature=\"Bolster Undead\"], and when an undead falls [SUBCLASS_USE: Feature=\"Extinguish Undead\" Target=\"<it>\" Targets=\"<everybody within 10 feet>\"].",
  transmuters_stone: (f) => `Transmuter's Stone: as a long rest ends, or after a Transmutation spell: [SUBCLASS_USE: Feature="Transmuter's Stone" Option="<what it gives>" Target="<who carries it>"].${f.stoneSaid || ''}`,
  empowered_transmutation: () => 'Empowered Transmutation: Boost="empowered" on the SPELL_CAST of a Transmutation with no attack roll and no save.',
  wondrous_alteration: () => 'Alter Self: name its form in Choice=. Free="true" casts it once a long rest.',
  shape_shifter: () => 'Shape-Shifter: Free="true" casts Polymorph once a long rest; on themselves they may keep their mind: [SUBCLASS_USE: Feature="Shape-Shifter"].',
  master_transmuter: () => 'Master Transmuter spends the stone: [SUBCLASS_USE: Feature="Master Transmuter" Option="panacea|restore life|restore youth|major transformation" Target="…" Item="<what it becomes>"]; Level=7 or more keeps the stone for a slot.',
};
/** The features of theirs the DM needs a marker for, as lines. */
export async function subclassLines(characterId) {
  const f = await holder('player', characterId);
  if (!f || f.features[0].source === undefined && !Object.keys(HOW).some((k) => f.has(k))) return [];
  const stone = await stoneOn('player', f.id) || (await resourcesOf('player', f.id)).stone;
  if (stone) f.stoneSaid = ` It gives ${stoneWords(stone)}; ${stone.holder.name} carries it.`;
  const out = Object.keys(HOW).filter((k) => f.has(k)).map((k) => HOW[k](f));
  if (f.has('necromancy_spellbook') && Number(f.level) >= 6) out.push(holdsSpellbook(f.row) ? 'They hold their spellbook.' : 'Their spellbook is not in a hand: Grave Power, the Thralls\' gifts and Death\'s Master wait until it is. When they take it out, write [GEAR: Do="draw" Item="Spellbook"]; Do="stow" puts it away.');
  if (f.has('vestige_companion')) out.push(...(await import('./vestigeService.js')).VESTIGE_HOW);
  return out;
}
/** The features the player names in this action, with what to write. */
export async function subclassDirective(characterId, action) {
  const f = await holder('player', characterId);
  if (!f) return '';
  const said = low(action);
  const lines = f.features.filter((x) => HOW[x.key] && (said.includes(low(x.name)) || (WORDS[x.key] || /$^/).test(said))).map((x) => HOW[x.key](f));
  return lines.length ? `\n\n[SUBCLASS: system note: ${lines.join(' ')}]` : '';
}
const WORDS = {
  modify_magic: /\b(?:tenacious|fortifying)\b/, curving_shot: /\b(?:curve|bend|ricochet)\b/, arcane_shot: /\b(?:piercing|seeking) shot\b/, benign_transposition: /\b(?:swap|transpos|change places|teleport)/,
  necromancy_spellbook: /\b(?:undead vitality|undead familiar)\b/, deaths_master: /\b(?:bolster|extinguish)\b/, transmuters_stone: /\bstone\b/, master_transmuter: /\b(?:panacea|restore (?:life|youth)|major transformation)\b/,
  hypnotic_presence: /\bhypnoti/, alter_memories: /\b(?:memor|forget|never know|unaware)/, masterful_shots: /\bshoot back\b/, splintered_summons: /\bsplinter|\btwo of them\b/, split_enchantment: /\bsplit\b/, empowered_transmutation: /\bempower/,
};

export default { holder, castBoost, subclassFreeCast, castPartOf, afterSubclassCast, declareSubclassDice, settleSubclassDie, subclassLines, subclassDirective };
