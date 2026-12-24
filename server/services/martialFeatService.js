/**
 * HOMEBREW: the engine side of the weapon-mastery and weapon-pair feats
 * (manual-playable, Zach 2026-12-22). The tables are in
 * server/data/martialFeatMechanics.js; this module holds the state and the
 * hooks. FEATURE_FLAGS.HOMEBREW_MARTIAL_FEAT_ENGINE switches it off.
 *
 * An attack passes through four steps, the same for the player and a
 * companion (partyAttackService):
 *   prepareAttack  which weapon, which declared feature, is it allowed
 *   shapeAttack    dice, flat damage, type, AC ignored: all known before the d20
 *   commitAttack   uses and once-a-turn marks, once the attack is real
 *   settleAttack   what a hit or a miss does afterwards
 * The player rolls their own dice: extra dice of the weapon's own type join
 * the damage roll, dice of another type are asked for on their own.
 *
 * State: session_config.martialFeats = { seq, turn, actors, enemies, conds },
 * dropped when another fight starts. Expiry is read against the turn order;
 * only conditions need the turn hook (martialTurnTick).
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import {
  FEATURES, MARTIAL_FEAT_DATA, martialKeys, martialAcBonus, weaponWithFeats, isShieldName, NO_METAL,
} from '../data/martialFeatMechanics.js';
import { lookupWeaponData, calculateCombatStats, abilityModifier, proficiencyBonusForLevel } from './combatStatsService.js';
import { getTurnState } from './combatTurnService.js';
import { combatFallbackId } from './worldIdService.js';
import {
  currentSlotKey, getBudget, updateBudget, checkTurnIdentity, attackBudgetDecision, recordAttack,
  checkSpellEconomy, spendSpellEconomy, ledgerKeyForPlayer, ledgerKeyForCompanion,
} from './turnLedgerService.js';
import { featUseMax } from './featMechanicsService.js';
import { extraAttackCount } from './classFeatureService.js';
import { lookupSpell, spellEffectSpec } from '../data/spellCatalog.js';
import { damageAfterSave } from './combatHouseRules.js';

const low = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const letters = (s) => low(s).replace(/[^a-z0-9]+/g, '');
const names = (raw) => String(raw || '').split(',').map((s) => s.trim()).filter(Boolean);
const TABLE = { player: 'characters', companion: 'companions' };
const FEATS_COL = { player: 'feats', companion: 'companion_feats' };

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

async function readCfg(sessionId) {
  const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return safeParse(s?.session_config, {}) || {};
}

async function turnSlot(sessionId, seq, cfg) {
  // Before a turn order exists, one player action stands in for a turn.
  return (await currentSlotKey(sessionId, seq)) || `none:${Number(cfg.playerActionSeq) || 0}`;
}

function shapeState(raw, seq, slot) {
  const s = raw && raw.seq === seq ? raw : { seq, actors: {}, enemies: {}, conds: [] };
  if (slot && s.turn?.slot !== slot) s.turn = { slot, by: {} };
  return s;
}

const actorOf = (s, key) => (s.actors[key] ||= {});
const enemyOf = (s, id) => (s.enemies[id] ||= {});
const turnOf = (s, key) => (s.turn.by[key] ||= { attacks: {}, used: {}, hurt: {}, action: [] });

async function readState(sessionId, seq) {
  const cfg = await readCfg(sessionId);
  return shapeState(cfg.martialFeats, seq, await turnSlot(sessionId, seq, cfg));
}

/** Change the state in one read and write. `fn` must not await. */
async function mutate(sessionId, seq, fn, { keepTurn = false } = {}) {
  const slot = keepTurn ? null : await turnSlot(sessionId, seq, await readCfg(sessionId));
  const cfg = await readCfg(sessionId);
  const s = shapeState(cfg.martialFeats, seq, slot);
  s.turn ||= { slot: null, by: {} };
  const out = fn(s);
  cfg.martialFeats = s;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  return out;
}

async function clock(sessionId, seq) {
  const st = await getTurnState(sessionId, seq).catch(() => null);
  return st ? { round: st.round, index: st.currentIndex, order: st.turnOrder || [] } : null;
}

/** The start (or end) of this combatant's next turn; null lasts for the fight. */
function nextTurn(p, key, edge = 'start') {
  if (!p) return null;
  const i = p.order.findIndex((e) => e?.key === key);
  const index = i < 0 ? p.index : i;
  return { round: index > p.index ? p.round : p.round + 1, index, edge };
}

function live(until, p) {
  if (!until || !p) return true;
  const now = p.round * 1000 + p.index;
  const at = until.round * 1000 + until.index;
  return until.edge === 'end' ? now <= at : now < at;
}

// ---------------------------------------------------------------------------
// The wielder
// ---------------------------------------------------------------------------

function wielder(kind, row, key) {
  const scores = safeParse(kind === 'player' ? row.ability_scores : row.companion_ability_scores, {}) || {};
  const full = { str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' };
  const score = (a) => Number(scores[a] ?? scores[full[a]] ?? 10) || 10;
  const mods = Object.fromEntries(Object.keys(full).map((a) => [a, abilityModifier(score(a))]));
  const level = Number(kind === 'player' ? row.level : row.companion_level) || 1;
  const eq = safeParse(row.equipment, {}) || {};
  return {
    kind, id: row.id, row, key, level, score, mods, eq,
    feats: martialKeys(row[FEATS_COL[kind]]),
    pb: proficiencyBonusForLevel(level),
    best: Math.max(...Object.values(mods)),
    className: kind === 'player' ? row.class : row.companion_class,
    name: row.display_name || row.name || 'Player',
  };
}

const canon = (item) => {
  const n = low(typeof item === 'string' ? item : item?.name);
  if (!n) return '';
  if (isShieldName(n)) return 'shield';
  if (/^torch/.test(n)) return 'torch';
  const t = lookupWeaponData(n);
  return low(t?.canonical || t?.name || n);
};
/** What the wielder treats the weapon as: a piton is a dagger to one who trained with them. */
const kindOf = (w, item) => (canon(item) === 'piton' && w.feats.has('hammer_and_piton_style') ? 'dagger' : canon(item));
const held = (w) => [w.eq.mainHand, w.eq.offHand].filter(Boolean).map((i) => kindOf(w, i));
const holds = (w, ...kinds) => { const h = held(w); return kinds.every((k) => h.includes(k)); };
const count = (w, kind) => held(w).filter((k) => k === kind).length;
const isWand = (i) => /\bwand\b/i.test(i?.name || '');
const inHeavyArmor = (w) => w.eq.armor && (low(w.eq.armor.type || w.eq.armor.armorType) === 'heavy' || /\b(ring mail|chain mail|splint|plate)\b/i.test(String(w.eq.armor.name || '').replace(/half plate|breastplate/i, '')));
const hasShield = (w) => holds(w, 'shield') || !!w.eq.strappedShield;

function carriedItem(w, kind) {
  const inv = safeParse(w.row.inventory, []);
  const item = (Array.isArray(inv) ? inv : []).find((i) => {
    const name = typeof i === 'string' ? i : i?.name;
    return (canon(name) === kind || canon(String(name || '').replace(/s$/, '')) === kind) && (i?.quantity == null || Number(i.quantity) > 0);
  });
  if (!item) return null;
  const name = typeof item === 'string' ? item : item.name;
  return { ...(typeof item === 'object' ? item : {}), name: lookupWeaponData(name) || kind === 'piton' || kind === 'torch' ? name : name.replace(/s$/, '') };
}

/** Find a declared feature among the held feats: { feat, name } or null. */
function featureNamed(w, raw) {
  const want = letters(raw);
  const alias = { fullforce: 'fulcrumofforce', fullforceswing: 'fulcrumofforce', thethunderattack: 'thethunder', cracking: 'crackingopen', antcavalry: 'anticavalery', anticavalry: 'anticavalery' }[want] || want;
  for (const feat of w.feats) for (const name of Object.keys(FEATURES[feat] || {})) if (letters(name) === alias) return { feat, name };
  return null;
}

function usesLeft(w, featKey) {
  const uses = MARTIAL_FEAT_DATA.get(featKey)?.uses;
  if (!uses) return null;
  const entry = (safeParse(w.row[FEATS_COL[w.kind]], []) || []).find((f) => martialKeys([f]).has(featKey));
  const max = featUseMax({ uses }, w.level);
  return Math.max(0, max - (Number(entry?.uses?.used) || 0));
}

/** Change the held entry of one feat on the wielder's row. */
async function editFeatEntry(w, featKey, fn) {
  const col = FEATS_COL[w.kind];
  const row = await dbGet(`SELECT ${col} AS feats FROM ${TABLE[w.kind]} WHERE id = ?`, [w.id]);
  const list = safeParse(row?.feats, []) || [];
  const i = list.findIndex((f) => martialKeys([f]).has(featKey));
  if (i < 0) return;
  const cur = typeof list[i] === 'string' ? { key: featKey, name: MARTIAL_FEAT_DATA.get(featKey).name } : { ...list[i] };
  list[i] = fn(cur);
  await dbRun(`UPDATE ${TABLE[w.kind]} SET ${col} = ? WHERE id = ?`, [JSON.stringify(list), w.id]);
}

async function spendUse(w, featKey) {
  const reset = MARTIAL_FEAT_DATA.get(featKey)?.uses?.reset || 'long';
  await editFeatEntry(w, featKey, (e) => ({ ...e, uses: { used: (Number(e.uses?.used) || 0) + 1, reset } }));
}

/** Change the equipment on the row (enhanced weapons, darts in a club, a shattered lance). */
async function editEquipment(w, fn) {
  const row = await dbGet(`SELECT equipment, inventory FROM ${TABLE[w.kind]} WHERE id = ?`, [w.id]);
  const eq = safeParse(row?.equipment, {}) || {};
  const inv = safeParse(row?.inventory, []);
  const out = fn(eq, Array.isArray(inv) ? inv : []);
  await dbRun(`UPDATE ${TABLE[w.kind]} SET equipment = ?, inventory = ? WHERE id = ?`, [JSON.stringify(eq), JSON.stringify(Array.isArray(inv) ? inv : []), w.id]);
  return out;
}

const slotHolding = (w, eq, kind) => ['mainHand', 'offHand'].find((s) => eq[s] && kindOf(w, eq[s]) === kind);

// ---------------------------------------------------------------------------
// The field
// ---------------------------------------------------------------------------

async function feetTo(sessionId, seq, fromKey, enemyId) {
  try {
    const { distanceBetween } = await import('./movementService.js');
    const d = await distanceBetween(sessionId, seq, fromKey, combatFallbackId(sessionId, seq, enemyId));
    return d?.feet ?? null;
  } catch { return null; }
}

async function enemiesWithin(sessionId, seq, key, feet, exceptId = null) {
  const { getActiveEnemies } = await import('./enemyCombatService.js');
  const out = [];
  for (const e of (await getActiveEnemies(sessionId, seq)) || []) {
    if (e.id === exceptId) continue;
    const d = await feetTo(sessionId, seq, key, e.id);
    if ((d ?? 5) <= feet) out.push(e);
  }
  return out;
}

/** Feet moved this turn, or null when no areas are on record to measure by. */
async function movedFeet(sessionId, seq, key) {
  const { moveBudget, readZones } = await import('./movementService.js');
  const b = await moveBudget(sessionId, seq, key);
  const z = await readZones(sessionId, seq);
  return b && z?.zones?.length ? b.spent : null;
}

/** The part of an enemy's AC that armor or hide gives: what is over 10 + Dexterity. */
function armorPart(enemy) {
  const snap = safeParse(enemy?.stats_json, null);
  const dex = snap?.abilities?.dex != null ? abilityModifier(snap.abilities.dex) : (Number(snap?.dexMod) || 0);
  return Math.max(0, (Number(enemy?.armor_class) || 10) - (10 + dex));
}

async function lowerAc(sessionId, seq, enemy, amount) {
  const row = await dbGet('SELECT armor_class FROM combat_enemies WHERE id = ?', [enemy.id]);
  const from = Number(row?.armor_class) || 10;
  const to = Math.max(1, from - amount); // 0 reads as "no AC on record" elsewhere
  await dbRun('UPDATE combat_enemies SET armor_class = ? WHERE id = ?', [to, enemy.id]);
  enemy.armor_class = to;
  await mutate(sessionId, seq, (s) => { const e = enemyOf(s, enemy.id); e.acLoss = (Number(e.acLoss) || 0) + (from - to); });
  return from - to;
}

async function enemySave(sessionId, seq, enemy, ability, dc, label) {
  const { rollEnemySave } = await import('./enemySpellService.js');
  const fresh = (await dbGet('SELECT * FROM combat_enemies WHERE id = ?', [enemy.id])) || enemy;
  return rollEnemySave(sessionId, seq, fresh, ability, dc, label);
}

/** Give a condition that ends by itself. */
async function timedCondition(sessionId, seq, kind, id, key, until) {
  const { addCondition, getConditions } = await import('./conditionService.js');
  let already = false;
  try {
    already = kind === 'enemy'
      ? (safeParse((await dbGet('SELECT active_conditions FROM combat_enemies WHERE id = ?', [id]))?.active_conditions, []) || []).includes(key)
      : ((await getConditions(kind, id)) || []).includes(key);
  } catch { already = false; }
  const mine = (c) => c.kind === kind && c.id === id && c.key === key;
  const res = await addCondition(kind, id, key);
  if (!res?.success) return res;
  await mutate(sessionId, seq, (s) => {
    // One that was there before, and not ours, is not ours to end.
    if (already && !s.conds.some(mine)) return;
    s.conds = s.conds.filter((c) => !mine(c));
    s.conds.push({ kind, id, key, until });
  });
  return res;
}

const partyCover = async (sessionId, seq, enemy) => {
  const { getCoverAcBonus } = await import('./enemyCombatService.js');
  return getCoverAcBonus(enemy.cover);
};

// ---------------------------------------------------------------------------
// 1. prepareAttack
// ---------------------------------------------------------------------------

// Which weapon a declared feature swings, when the marker does not say.
const FEATURE_WEAPON = {
  Bashing: 'shield', 'Quick Draw': 'hand crossbow', 'Unexpected Punctuation': 'hand crossbow', 'Slashing and Piercing': 'blowgun',
  'Paralytic Agent': 'blowgun', 'The Second One': 'greatsword', 'Martial Wand': 'morningstar', 'Spark and Slice': 'dagger',
  'Added Pressure': 'light crossbow', 'Sword of the Body': 'longsword', 'Vaulting Assault': 'quarterstaff', 'Hammer the Blade': 'longsword',
  'High Impact': 'sling', 'Solid Construction': 'musket', 'Spinning Assailment': 'halberd', 'Disengaging Shot': 'shortbow',
  'Second Arrow': 'shortbow', 'Fulcrum of Force': 'flail', 'Ball on a Stick': 'mace', Pulverize: 'maul', 'Cracking Open': 'warhammer',
  'Destructive Delivery': 'lance', 'Sickle Storm': 'sickle', 'Warding Swing': 'spear', Skirmishing: 'sling', 'Quick Net': 'trident',
  'Disarming Assault': 'battleaxe', 'By Pass Shield': 'battleaxe', 'Anti-Cavalery': 'halberd', 'Prepared Position': 'longbow', 'Piercing Club': 'greatclub',
};
const COUNTED = new Set(['Fulcrum of Force', 'Ball on a Stick', 'Pulverize', 'Cracking Open', 'Brutal Impact']); // spent when declared
const ON_HIT = new Set(['Paralytic Agent', 'Destructive Delivery']); // spent on a hit
const ONCE = new Set(['Bashing', 'Unexpected Punctuation', 'Martial Wand', 'Spark and Slice', 'Spinning Assailment', 'Sickle Storm', 'Hammer the Blade', 'Warding Swing', 'Skirmishing', 'Quick Net', 'Destructive Delivery', 'Sword of the Body']);

/** Which weapon swings, and the equipment as it is for this attack. */
function armFor(w, kind, use) {
  const { mainHand, offHand } = w.eq;
  const wantsPiton = kind === 'piton';
  const match = (i) => i && (wantsPiton ? canon(i) === 'piton' : kindOf(w, i) === kind);
  if (match(mainHand)) return { eq: w.eq };
  if (match(offHand)) return { eq: { ...w.eq, mainHand: offHand, offHand: mainHand } };
  const reachable = (kind === 'blowgun' && w.feats.has('blowgun_and_scimitar_style'))
    || (kind === 'dart' && w.feats.has('greatclub_and_dart_style') && holds(w, 'greatclub'))
    || ((kind === 'piton' || kind === 'dagger') && w.feats.has('hammer_and_piton_style'))
    || (kind === 'hand crossbow' && use === 'Unexpected Punctuation');
  const item = reachable ? carriedItem(w, kind) || (kind === 'dagger' ? carriedItem(w, 'piton') : null) : null;
  if (item) return { eq: { ...w.eq, mainHand: item, offHand: mainHand || offHand || null }, carried: true };
  return { error: `no ${kind} ${reachable ? 'is carried' : 'is in hand'}` };
}

/**
 * Read the declaration. Returns null (no feat has a say), { error }, or
 * { plan } where plan.row is the row to attack with and plan.opts overrides
 * the marker's options.
 */
export async function prepareAttack({ sessionId, seq, kind, row, enemy, opts, ledgerKey }) {
  const m = opts.martial || {};
  if (opts.spellName) return null;
  const w = wielder(kind, row, ledgerKey);
  const state = await readState(sessionId, seq);
  const caught = await restrainedBy(state, enemy);
  if (!w.feats.size) {
    if (names(m.use).length || names(m.also).length) return { error: `${w.name} has no feat that allows ${names(m.use)[0] || 'one attack to strike several creatures'}` };
    if (!caught) return null;
    return { plan: { w, uses: [], opts: {}, row, caught, bystander: true } };
  }
  const t = turnOf(state, w.key);
  const uses = [];
  for (const raw of names(m.use)) {
    const f = featureNamed(w, raw);
    if (!f) return { error: `${w.name} has no feature called "${raw}"` };
    if (!/ATTACK Use=/.test(FEATURES[f.feat][f.name].mark)) return { error: `${f.name} is not an attack of its own` };
    uses.push(f);
  }
  const using = (n) => uses.some((u) => u.name === n);
  const plan = { w, uses, opts: {}, row, caught, type: low(m.type) || null, mastery: low(m.mastery) || null, also: names(m.also), alsoGiven: m.also != null && m.also !== '' };

  let weapon = m.weapon ? canon(m.weapon) : uses.map((u) => FEATURE_WEAPON[u.name]).find(Boolean) || null;
  if (!weapon && using('Continues Cracking')) weapon = held(w).find((k) => k !== 'whip') || null;
  if (weapon && opts.hand !== 'off') {
    const arm = armFor(w, weapon, uses[0]?.name);
    if (arm.error) return { error: arm.error };
    plan.row = { ...row, equipment: JSON.stringify(arm.eq) };
    plan.armed = wielder(kind, plan.row, ledgerKey);
  }
  const main = (plan.armed || w).eq.mainHand;
  plan.item = opts.hand === 'off' ? w.eq.offHand : main;
  plan.kind = kindOf(w, plan.item) || 'unarmed strike';
  const k = plan.kind;

  const budget = (await getBudget(sessionId, seq, w.key)) || {};
  const done = (n) => Number(t.used[n]) || 0;
  const made = (n) => Number(t.attacks[n]) || 0;
  const per = 1 + (Number(budget.surgesSpent) || 0); // Attack actions this turn
  const moved = await movedFeet(sessionId, seq, w.key);
  const need = {
    'Sword of the Body': () => (k !== 'longsword' ? 'the kick needs a longsword in hand' : made('longsword') ? 'the kick comes before the first longsword attack of the turn' : null),
    'Vaulting Assault': () => (moved != null && moved < 10 ? 'the kick needs 10 feet of movement first' : done('Vaulting Assault') >= Math.max(1, made('quarterstaff')) ? 'one kick for each quarterstaff attack' : null),
    Bashing: () => (done('Bashing') >= per ? 'Bashing was already used with this Attack action' : null),
    'Quick Draw': () => (actorOf(state, w.key).quickDraw ? 'Quick Draw was already used this fight' : null),
    'Added Pressure': () => (budget.attackActionTaken ? 'Added Pressure needs an action other than the Attack action' : null),
    'Continues Cracking': () => (k === 'whip' ? 'the second attack needs a different weapon' : done('Continues Cracking') >= made('whip') ? 'Continues Cracking follows a whip attack, once each' : null),
    'Slashing and Piercing': () => (done('Slashing and Piercing') >= Math.floor(made('scimitar') / 2) ? 'one blowgun shot for every two scimitar attacks this turn' : null),
    'Unexpected Punctuation': () => (!t.action.length || t.action.some((a) => a.kind !== 'greatsword') ? 'it follows an Attack action of greatsword attacks only' : null),
    'The Second One': () => ((t.shots || []).filter((x) => x === enemy.id).length <= done('The Second One') ? 'it follows a hand crossbow attack on the same target' : null),
    'Spark and Slice': () => ((t.spark || []).includes(low(enemy.name)) ? null : 'it follows a damaging spell with a range over 10 feet, at a target of that spell'),
    'Martial Wand': () => (holdsWand(w) ? null : 'no wand is in hand'),
    'Spinning Assailment': () => (made('halberd') ? null : 'it comes with an Attack action made with the halberd'),
    'Hammer the Blade': () => (holds(w, 'longsword', 'warhammer') ? null : 'it needs a longsword and a warhammer in hand'),
    'Brutal Impact': () => (holds(w, 'greataxe', 'maul') ? null : 'it needs a greataxe and a maul in hand'),
    'Destructive Delivery': () => (moved != null && moved < 15 ? 'it needs 15 feet of movement first' : null),
    'Close In': () => (holds(w, 'dagger') && (holds(w, 'battleaxe') || holds(w, 'handaxe')) ? null : 'it needs an axe in one hand and a dagger in the other'),
    'Piercing Club': () => ((Number(main?.loadedDarts) || 0) > 0 ? null : 'no darts are loaded in the greatclub'),
    'Quick Net': () => (holds(w, 'net') || carriedItem(w, 'net') ? null : 'no net is carried'),
    'Disengaging Shot': async () => ((await feetTo(sessionId, seq, w.key, enemy.id) ?? 5) > 5 ? 'it needs a target within its reach of you' : null),
    'Secure Hold': () => (canon(plan.item) === 'piton' ? null : 'the attack needs a piton'),
  };
  for (const u of uses) {
    const expected = FEATURE_WEAPON[u.name];
    if (expected && k !== expected) return { error: `${u.name} needs a ${expected}` };
    const no = await need[u.name]?.();
    if (no) return { error: `${u.name}: ${no}` };
    if (ONCE.has(u.name) && !['Bashing'].includes(u.name) && done(u.name) >= (u.name === 'Unexpected Punctuation' || u.name === 'Spinning Assailment' ? per : 1)) return { error: `${u.name} was already used this turn` };
    if ((COUNTED.has(u.name) || ON_HIT.has(u.name)) && usesLeft(w, u.feat) === 0) return { error: `${u.name} has no uses left` };
  }
  if (using('Quick Draw')) {
    const p = await clock(sessionId, seq);
    if (p && p.round > 1) return { error: 'Quick Draw: only as the fight starts' };
    plan.offTurn = true;
  }
  const free = ['Sword of the Body', 'Vaulting Assault', 'Bashing', 'Quick Draw', 'Continues Cracking', 'Slashing and Piercing', 'Unexpected Punctuation', 'The Second One', 'Martial Wand', 'Spark and Slice', 'Spinning Assailment'];
  plan.free = uses.find((u) => free.includes(u.name))?.name || null;
  if (using('Added Pressure') || using('Disengaging Shot')) plan.opts.bonusAttack = true;
  if (opts.hand === 'off' && k === 'scimitar' && w.feats.has('scimitar_mastery') && count(w, 'scimitar') === 2) {
    if (done('Two Hands!') >= made('scimitar main')) return { error: 'one off-hand scimitar attack for each main-hand one' };
    plan.free = 'Two Hands!';
  }
  // Extra creatures: only a feature that strikes them takes Also=.
  plan.spread = using('Sickle Storm') ? 'storm' : using('Brutal Impact') ? 'brutal' : using('Disarming Assault') ? 'fling'
    : k === 'glaive' && w.feats.has('glaive_mastery') ? 'glaive' : k === 'lance' && w.feats.has('lance_mastery') ? 'lance'
      : k === 'handaxe' && opts.thrown && w.feats.has('handaxe_mastery') ? 'ricochet'
        : k === 'scimitar' && w.feats.has('scimitar_mastery') && count(w, 'scimitar') === 2 ? 'dervish' : null;
  if (plan.also.length && !plan.spread) return { error: 'this attack strikes one creature' };
  plan.t = t;
  plan.state = state;
  plan.moved = moved;
  return { plan };
}

const holdsWand = (w) => [w.eq.mainHand, w.eq.offHand].some(isWand);

async function restrainedBy(state, enemy) {
  const by = state.enemies[enemy?.id]?.restrainedBy;
  if (!by) return null;
  const row = await dbGet('SELECT active_conditions FROM combat_enemies WHERE id = ?', [enemy.id]);
  return (safeParse(row?.active_conditions, []) || []).includes('restrained') ? by : null;
}

// ---------------------------------------------------------------------------
// 2. shapeAttack
// ---------------------------------------------------------------------------

const ALLOWED_TYPES = [
  ['longsword', 'longsword_mastery', ['piercing', 'slashing']],
  ['halberd', 'halberd_mastery', ['bludgeoning', 'slashing', 'piercing']],
  ['halberd', 'spinning_halberd_style', ['bludgeoning', 'slashing', 'piercing']],
  ['war pick', 'war_pick_mastery', ['bludgeoning', 'piercing']],
  ['whip', 'whip_mastery', ['thunder', 'force', 'slashing']],
];

/** Change the built profile. Returns { error } or { data }: what the settle step needs, as plain JSON. */
export async function shapeAttack(plan, profile, { sessionId, seq, enemy, opts }) {
  const { w, kind: k } = plan;
  const has = (f) => w.feats.has(f);
  const using = (n) => plan.uses.some((u) => u.name === n);
  const notes = [];
  const data = { actorKey: w.key, name: w.name, kind: k, uses: plan.uses, pb: w.pb, packets: [], ignoreAc: 0, notes };
  const flat = (n, why) => { if (n) { profile.featureDamageBonus = (profile.featureDamageBonus || 0) + n; notes.push(`${why} ${n > 0 ? '+' : ''}${n}`); } };
  const dice = (d, why) => { profile.damageDice = `${profile.damageDice}+${d}`; notes.push(`${why} +${d}`); };
  if (plan.caught) dice(k === 'trident' && plan.caught === w.key && has('trident_and_net_style') ? '2d6' : '1d6', 'Flop the Fish');
  if (plan.bystander) { data.bystander = true; return { data }; }

  const mod = profile.abilityMod ?? profile.damageModifier ?? 0;
  data.mod = mod;
  const base = profile.damageDice.split('+')[0];

  // Features that replace the weapon's dice come before anything adds to them.
  if (using('Solid Construction') || (using('High Impact') && k === 'sling')) {
    const as = using('Solid Construction') ? 'greatclub' : 'club';
    const fw = weaponWithFeats({ name: as }, lookupWeaponData(as), w.feats, { wielding: [as] });
    const m = fw.properties.includes('finesse') ? Math.max(w.mods.str, w.mods.dex) : w.mods.str;
    Object.assign(profile, { damageDice: [fw.damage, ...fw.extraDice].join('+'), damageType: fw.damageType, properties: fw.properties, rangeType: 'melee', range: null, thrown: false, attackBonus: profile.attackBonus - mod + m, damageModifier: m });
    data.mod = m;
    data.kind = as;
    if (as === 'greatclub') profile.masteries = fw.masteries.filter((x) => x.always).map((x) => x.key);
    notes.push(as === 'greatclub' ? 'swung as a greatclub' : 'swung as a club');
  }
  if (using('Spinning Assailment')) { Object.assign(profile, { damageDice: '1d4', damageType: 'bludgeoning' }); notes.push('butt of the halberd'); }
  if (using('Sword of the Body') || using('Vaulting Assault')) { data.noDice = true; notes.push('kick'); }
  if (using('Hammer the Blade')) {
    const other = weaponWithFeats({ name: 'Warhammer' }, lookupWeaponData('Warhammer'), w.feats);
    profile.damageDice = `${base}+${other.damage}`;
    profile.damageType = 'slashing';
    data.ignoreResistance = true;
    notes.push('Hammer the Blade: both weapons at once');
  }
  if (k === 'shortsword' && plan.t.emplaced) { profile.damageDice = profile.damageDice.replace(/^\d+d\d+/, '1d10'); notes.push('Deadly Emplacement d10'); }
  if (using('The Second One')) {
    const xbow = plan.state.turn.by[w.key]?.shotRange || '30/120';
    Object.assign(profile, { thrown: true, thrownRange: xbow, range: xbow });
  }
  if (using('Spark and Slice')) Object.assign(profile, { thrown: true, thrownRange: profile.range });

  // Damage type
  const dual = has('maul_and_greataxe_style') && holds(w, 'greataxe', 'maul') && (k === 'maul' || k === 'greataxe');
  if (plan.type) {
    const ok = [...ALLOWED_TYPES.filter(([a, f]) => a === k && has(f)).flatMap(([, , ts]) => ts), ...(dual ? ['bludgeoning', 'slashing'] : []), profile.damageType];
    if (!ok.includes(plan.type)) return { error: `the ${profile.label} cannot deal ${plan.type} damage` };
    profile.damageType = plan.type;
  }
  if (using('Warding Swing')) { profile.damageType = 'bludgeoning'; notes.push('Warding Swing'); }

  // Mastery chosen for the shot
  if (k === 'longbow' && has('longbow_mastery')) {
    const pick = plan.mastery || null;
    if (pick && !['slow', 'sap', 'topple', 'push'].includes(pick)) return { error: 'Called Shots allow Slow, Sap, Topple or Push' };
    profile.masteries = [pick || 'slow'];
  }
  profile.mastery = profile.masteries?.[0] ?? profile.mastery ?? null;

  // Dice of the weapon's own type
  const prone = (safeParse(enemy.active_conditions, []) || []).includes('prone');
  const hurt = plan.t.hurt[enemy.id] || {};
  const mem = plan.state.enemies[enemy.id] || {};
  const me = plan.state.actors[w.key] || {};
  const clockNow = await clock(sessionId, seq);
  if ((k === 'club' || data.kind === 'club') && has('club_mastery') && opts.allyAdjacent) { profile.damageDice = profile.damageDice.replace(/^1d4/, '1d12'); notes.push('Distraction Cudgel d12'); }
  if (k === 'dart' && has('dart_mastery') && hurt.darts) dice(`${hurt.darts}d4`, 'Consistent Spread');
  if (dual) dice('2d6', 'Densely Packed Strikes');
  if (k === 'light hammer' && has('light_hammer_mastery') && prone) dice('1d12', 'Beat to Death');
  if (using('Second Arrow')) dice('1d6', 'Second Arrow');
  if (k === 'musket' && data.kind === 'musket' && me.packed && live(me.packed.until, clockNow)) { dice('1d12', 'Packed Powder'); data.usesPowder = true; }
  if (k === 'greatsword' && me.rappel && plan.t.rappel && !(plan.t.attacks.greatsword) && (plan.moved == null || plan.moved - me.rappel.base >= 30)) dice('3d6', 'Rappelling Shot');
  if (data.kind === 'sling' && has('sling_mastery')) {
    const bigger = await sizesBigger(w, enemy);
    if (bigger > 0) dice(`${bigger}d6`, 'The Bigger They Are');
  }
  if (has('war_pick_mastery') && !data.noDice) {
    const other = { piercing: 'bludgeoning', bludgeoning: 'piercing' }[profile.damageType];
    if (other && hurt.tear === other) { dice('2d6', 'Blunt and Tear'); data.usesTear = true; }
  }
  if (k === 'dagger' && has('dagger_mastery')) data.hiddenDice = '2d6';
  if (data.noDice) profile.damageDice = '0';

  // Flat damage of the weapon's own type
  if (k === 'longbow' && has('longbow_mastery')) flat(Math.max(0, w.mods.str), 'Compound Strength');
  if (using('Ball on a Stick')) flat(w.mods.str, 'Ball on a Stick');
  if (k === 'morningstar' && has('morningstar_mastery')) flat(Number(mem.acLoss) || 0, 'Exploit Sundering');
  if (k === 'pike' && has('pike_mastery')) {
    const feet = await feetTo(sessionId, seq, w.key, enemy.id);
    flat(w.pb * Math.max(1, Math.floor((feet || 5) / 5)), 'Damaging Distance');
  }
  if (k === 'pistol' && has('pistol_mastery') && fineBullets(w)) { flat(2, 'crafted bullets'); data.usesFine = true; }
  if (k === 'shortsword' && has('shortsword_mastery')) flat(Math.max(0, (await ownAc(sessionId, seq, w)) - 19), 'Testudo');
  if (k === 'sickle' && has('sickle_mastery') && me.sharp && live(me.sharp, clockNow)) flat(2, 'Sharpen Sickles');
  if (k === 'warhammer' && has('warhammer_mastery')) flat(Math.max(0, w.mods.con, Math.floor((parseFloat(w.row.weight) || 0) / 100)), 'weight behind it');
  if (using('Destructive Delivery')) flat(w.score('str'), 'Destructive Delivery');
  const axeOrDagger = ['dagger', 'handaxe', 'battleaxe'].includes(k);
  if (has('bear_fang_style') && axeOrDagger && mem.grapple?.by === w.key && (safeParse(enemy.active_conditions, []) || []).includes('grappled')) {
    data.advantage = 'Closing Jaws';
    flat(2 * (Number(mem.grapple.turns) || 0), 'Closing Jaws');
  }
  if (has('shielded_axe_style') && (k === 'battleaxe' || k === 'handaxe')) {
    const shields = [w.eq.mainHand, w.eq.offHand].filter((i) => i && canon(i) === 'shield').map((i) => Number(i.acBonus) || 2);
    if (w.eq.strappedShield) shields.push(Math.ceil((Number(w.eq.strappedShield.acBonus) || 2) / 2));
    const next = shields[Number(plan.t.used['Weighted Impact']) || 0];
    if (next) { flat(next, 'Weighted Impact'); data.weighted = true; }
  }

  // Damage of another type: its own packet
  if (k === 'blowgun' && has('blowgun_mastery')) {
    const immune = immuneTo(enemy, 'poison');
    data.packets.push(immune ? { dice: '1d8', type: 'psychic', label: 'Venomous Spit' } : { dice: '1d12', type: 'poison', label: 'Venomous Spit' });
    data.poisonable = !immune;
  }
  if (data.kind === 'greatclub' && has('greatclub_and_dart_style')) {
    if (Number(plan.item?.loadedDarts) > 0) data.packets.push({ dice: '1d4', type: 'piercing', label: 'Piercing Club' });
    if (mem.nails) data.packets.push({ flat: mem.nails, type: 'piercing', label: 'Hammering The Nails' });
  }
  if (k === 'morningstar' && has('morningstar_and_wand_style')) {
    const essence = (safeParse(w.row[FEATS_COL[w.kind]], []) || []).find((f) => martialKeys([f]).has('morningstar_and_wand_style'))?.essence;
    if (essence) data.packets.push({ dice: '1d8', type: essence, label: 'Derived Essence' });
  }
  if (k === 'dagger' && has('spellrazor_style')) {
    const last = ((await readCfg(sessionId)).martialLastSpell || {})[w.key];
    if (last) data.packets.push({ flat: w.pb, type: last, label: 'Spark the Slicer' });
  }
  if (has('weapon_and_torch_style') && holds(w, 'torch') && k !== 'torch' && !NO_METAL.has(k) && lookupWeaponData(k)) data.packets.push({ flat: w.pb, type: 'fire', label: 'Heated Steel' });

  // Armor Class set aside, the roll, the critical
  if (k === 'flail' && has('flail_mastery')) { data.ignoreAc += 2; data.orReaction = true; }
  if (k === 'war pick' && has('war_pick_mastery')) data.ignoreAc += Math.min(3, armorPart(enemy));
  if (k === 'heavy crossbow' && has('heavy_crossbow_mastery')) data.ignoreAc += Math.min(2, armorPart(enemy));
  if (using('By Pass Shield')) data.ignoreAc += 2;
  if ((k === 'pistol' && has('pistol_mastery')) || (k === 'blowgun' && has('blowgun_and_scimitar_style')) || using('Disengaging Shot')) profile.ignoreCrowding = true;
  if (k === 'dart' && plan.t.circle) data.advantage = 'Circle It';
  if (k === 'shortsword' && has('shortsword_mastery') && opts.reaction) data.advantage = 'Close Quarters';
  if (k === 'longbow' && has('longbow_mastery') && !plan.t.attacks.longbow && (using('Prepared Position') || me.sameSpot === plan.state.turn.slot)) data.advantage = 'Prepared Position';
  if (k === 'greataxe' && has('greataxe_mastery')) { data.critLower = 1; data.critMult = 3; }
  if (using('Anti-Cavalery')) {
    const d = profile.damageDice.match(/^(\d+)d(\d+)/);
    if (d) {
      // One die of the roll shows its highest face; a critical still doubles the rest.
      profile.damageDice = [Number(d[1]) > 1 ? `${Number(d[1]) - 1}d${d[2]}` : null, profile.damageDice.slice(d[0].length + 1) || null].filter(Boolean).join('+') || '0';
      if (profile.damageDice === '0') data.noDice = true;
      flat(Number(d[2]), 'Anti-Cavalery');
      data.critDice = `1d${d[2]}`;
    }
  }
  if (k === 'maul' && has('maul_mastery') && profile.damageType === 'bludgeoning') data.ignoreResistance = true;
  if (using('Fulcrum of Force')) { data.maximise = true; notes.push('Full Force: every die at its highest'); }
  if (using('Disarming Assault')) { data.halve = true; notes.push('Disarming Assault: half damage'); }
  if (k === 'rapier' && has('rapier_mastery') && plan.t.attacks.rapier === 1) { data.twice = true; notes.push('Successive Piercing: a hit lands twice'); }
  if (k === 'scimitar' && plan.free === 'Two Hands!') profile.damageModifier = mod;
  data.also = plan.also;
  data.alsoGiven = plan.alsoGiven;
  data.spread = plan.spread;
  data.reach = (profile.properties.includes('reach') ? 10 : 5) + (profile.reachBonus || 0);
  data.shotRange = profile.range || null;
  data.score = Math.max(profile.properties.includes('finesse') ? w.score('dex') : 0, w.score('str'));
  data.dcBase = 8 + w.pb;
  data.bestMod = w.best;
  data.strDex = Math.max(w.mods.str, w.mods.dex);
  data.conMods = w.mods;
  profile.featureNotes = [...(profile.featureNotes || []), ...notes.map((n) => `${n}.`)];
  return { data };
}

const immuneTo = (enemy, type) => {
  const list = safeParse(enemy?.stats_json, null)?.immunities;
  return (Array.isArray(list) ? list : [list]).some((x) => low(typeof x === 'string' ? x : JSON.stringify(x || '')).includes(type));
};

const fineBullets = (w) => (safeParse(w.row.inventory, []) || []).some((i) => /^(sling )?bullets?$/i.test(i?.name || '') && Number(i.fine) > 0);

async function ownAc(sessionId, seq, w) {
  const actor = { ability_scores: w.kind === 'player' ? w.row.ability_scores : w.row.companion_ability_scores, equipment: w.eq, level: w.level, feats: w.row[FEATS_COL[w.kind]], frost_exhaustion: w.row.frost_exhaustion };
  const s = await readState(sessionId, seq);
  return calculateCombatStats(actor).ac + timedAc(s, w.key, await clock(sessionId, seq)).ac;
}

async function sizesBigger(w, enemy) {
  const { sizeIndex } = await import('./featMechanicsService.js');
  let mine = w.row.size || null;
  if (!mine) {
    try {
      const { allowedSizesFor } = await import('./speciesService.js');
      const sizes = allowedSizesFor(w.row.race, w.row.subrace);
      mine = Array.isArray(sizes) && sizes.length === 1 ? sizes[0] : null;
    } catch { mine = null; }
  }
  const theirs = safeParse(enemy.stats_json, null)?.size;
  const a = sizeIndex(mine); const b = sizeIndex(theirs);
  return mine && theirs && a >= 0 && b >= 0 ? b - a : 0;
}

/** How much of the target's AC this attack sets aside, given a live reaction bonus. */
export function acSetAside(data, reactionBonus = 0) {
  if (!data) return 0;
  return data.orReaction ? Math.max(data.ignoreAc, reactionBonus) : data.ignoreAc || 0;
}

/** The highest total a dice expression can show ("2d8+1d6+3" -> 25). */
export function maxOfDice(spec) {
  return String(spec || '').split('+').reduce((n, t) => {
    const m = t.trim().match(/^(\d*)d(\d+)$/i);
    return n + (m ? Number(m[1] || 1) * Number(m[2]) : Number(t) || 0);
  }, 0);
}

// ---------------------------------------------------------------------------
// 3. commitAttack
// ---------------------------------------------------------------------------

/** The attack is real: marks, uses and the effects of attacking at all. */
export async function commitAttack(plan, data, profile, { sessionId, seq, enemy, attackAction }) {
  if (plan.bystander) return;
  const { w } = plan;
  const k = data.kind;
  const has = (f) => w.feats.has(f);
  const using = (n) => plan.uses.some((u) => u.name === n);
  for (const u of plan.uses) if (COUNTED.has(u.name)) await spendUse(w, u.feat);
  const p = await clock(sessionId, seq);
  const ac = [];
  if (k === 'greataxe' && has('greataxe_mastery') && attackAction) ac.push({ why: 'Warding Swings', amount: w.pb, until: nextTurn(p, w.key) });
  if (k === 'halberd' && has('spinning_halberd_style')) ac.push({ why: 'Warding Reach', amount: 2, until: nextTurn(p, w.key) });
  await mutate(sessionId, seq, (s) => {
    const t = turnOf(s, w.key);
    const me = actorOf(s, w.key);
    t.attacks[k] = (t.attacks[k] || 0) + 1;
    if (k === 'scimitar' && plan.free !== 'Two Hands!') t.attacks['scimitar main'] = (t.attacks['scimitar main'] || 0) + 1;
    if (attackAction) t.action.push({ kind: k, enemy: enemy.id });
    for (const u of plan.uses) t.used[u.name] = (t.used[u.name] || 0) + 1;
    if (plan.free === 'Two Hands!') t.used['Two Hands!'] = (t.used['Two Hands!'] || 0) + 1;
    if (using('Quick Draw')) me.quickDraw = true;
    if (k === 'hand crossbow') { if (!using('Unexpected Punctuation')) (t.shots ||= []).push(enemy.id); t.shotRange = data.shotRange; }
    if (k === 'dagger') (t.daggers ||= []).push(low(enemy.name));
    if (k === 'dart') delete t.circle;
    if (data.usesPowder) delete me.packed;
    for (const a of ac) { me.ac = (me.ac || []).filter((x) => x.why !== a.why); me.ac.push(a); }
  });
  for (const a of ac) data.notes.push(`${a.why}: +${a.amount} AC until the next turn`);
  if (using('Skirmishing')) {
    const { setDashed } = await import('./movementService.js');
    await setDashed(sessionId, seq, w.key);
    data.notes.push('Skirmishing: Dash');
  }
  if (using('Second Arrow') || data.usesFine) {
    await editEquipment(w, (eq, inv) => {
      const item = inv.find((i) => (data.usesFine ? /^(sling )?bullets?$/i : /^arrows?$/i).test(i?.name || ''));
      if (item && data.usesFine) item.fine = Math.max(0, Number(item.fine) - 1);
      else if (item) item.quantity = Math.max(0, (Number(item.quantity) || 0) - 1);
    });
  }
  if (using('Piercing Club')) await editEquipment(w, (eq) => { const slot = slotHolding(w, eq, 'greatclub'); if (slot) eq[slot].loadedDarts = Math.max(0, (Number(eq[slot].loadedDarts) || 0) - 1); });
  if (k === 'shortsword' && has('turtle_dart_style') && inHeavyArmor(w) && hasShield(w)) {
    await disengage(sessionId, seq, w.key);
    data.notes.push('Slow and Steady: no opportunity attacks');
  }
}

async function disengage(sessionId, seq, key) {
  const { setField, untilFor } = await import('./actionStateService.js');
  await setField(sessionId, seq, key, 'disengage', { until: await untilFor(sessionId, seq, key) });
}

// ---------------------------------------------------------------------------
// 4. settleAttack
// ---------------------------------------------------------------------------

/**
 * Everything a judged attack does beyond its own damage. Adds
 * outcome.martialNotes (shown to the player: no AC, no DC) and
 * outcome.martialDm (for the DM alone).
 */
export async function settleAttack({ sessionId, seq, characterId, kind, id, enemy, outcome, data, attacker }) {
  if (!data) return;
  const say = []; const dm = [];
  outcome.martialNotes = say;
  outcome.martialDm = dm;
  const row = await dbGet(kind === 'player' ? 'SELECT * FROM characters WHERE id = ?' : 'SELECT * FROM companions WHERE id = ?', [id]);
  const w = wielder(kind, { ...row, display_name: data.name }, data.actorKey);
  if (data.bystander) return;
  const has = (f) => w.feats.has(f);
  const using = (n) => data.uses.some((u) => u.name === n);
  const k = data.kind;
  const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  const { noteTargetAfter } = await import('./partyAttackService.js');
  const type = outcome.damageType;
  const strike = async (target, amount, damageType, ignoreResistance = false) => {
    const res = await applyPartyDamageToEnemy(sessionId, seq, target.name, amount, characterId, { damageType, magical: false, attacker, ignoreResistance });
    if (target.id === enemy.id && res) {
      noteTargetAfter(outcome, res);
    }
    return res;
  };
  const dealt = outcome.hit ? (outcome.damageDealt ?? outcome.damage ?? 0) : 0;
  const damaged = outcome.hit && dealt > 0;
  const p = await clock(sessionId, seq);
  const myEnd = nextTurn(p, w.key, 'end');

  // A miss
  if (!outcome.hit) {
    if (data.maximise) {
      const amount = maxOfDice(outcome.damageDiceText || data.fullDice) + (data.fullFlat || 0);
      if (kind === 'player') {
        const { applyHpChange } = await import('./characterHpService.js');
        await applyHpChange(id, -amount, 'Full Force swing gone wide');
      } else {
        const { applyCompanionDamage } = await import('./characterHpService.js');
        await applyCompanionDamage(id, amount);
      }
      say.push(`Full Force misses: ${w.name} takes ${amount} damage`);
    }
    if (k === 'dart' && has('dart_mastery')) {
      await mutate(sessionId, seq, (s) => { turnOf(s, w.key).circle = true; });
      say.push('Circle It: 5 feet of free movement, and advantage on the next dart this turn');
    }
  }

  // The hit lands again, and damage of other types
  if (damaged && data.twice && !outcome.killed) {
    const r = await strike(enemy, outcome.damage, type);
    say.push(`Successive Piercing: ${r?.damageDealt ?? 0} more damage`);
  }
  if (outcome.hit) {
    for (const x of data.packets) {
      if (outcome.killed) break;
      if (x.flat) {
        const r = await strike(enemy, x.flat, x.type);
        say.push(`${x.label}: ${r?.damageDealt ?? 0} ${x.type} damage`);
        continue;
      }
      const m = x.dice.match(/^(\d+)d(\d+)$/);
      const n = Number(m[1]) * (outcome.critical === 'hit' ? 2 : 1);
      if (kind === 'player') {
        const { postReactionDie } = await import('./playerReactionDiceService.js');
        await postReactionDie(sessionId, { kind: 'rider', characterId, encounterSeq: seq, label: x.label, dice: `${n}d${m[2]}`, damageType: x.type, targetName: enemy.name, enemyName: enemy.name, attacker });
        say.push(`${x.label}: ${n}d${m[2]} ${x.type} to roll`);
      } else {
        const r = await strike(enemy, roll(Number(m[2]), n, { reason: x.label }).total, x.type);
        say.push(`${x.label}: ${r?.damageDealt ?? 0} ${x.type} damage`);
      }
    }
  }

  // What this turn has done to the target so far
  const now = damaged ? await mutate(sessionId, seq, (s) => {
    const t = turnOf(s, w.key);
    const h = (t.hurt[enemy.id] ||= { kinds: [] });
    if (!h.kinds.includes(k)) h.kinds.push(k);
    if (k === 'dart') h.darts = (h.darts || 0) + 1;
    if (type === 'bludgeoning') h.blunt = (h.blunt || 0) + 1;
    if (data.usesTear) delete h.tear;
    else if (type === 'bludgeoning' || type === 'piercing') h.tear = type;
    if (data.weighted) t.used['Weighted Impact'] = (t.used['Weighted Impact'] || 0) + 1;
    if (h.blunt >= 3 && has('three_mountains_style')) actorOf(s, w.key).three = { enemy: enemy.id, until: nextTurn(p, w.key) };
    return { ...h };
  }) : null;

  if (outcome.hit && has('greatclub_and_dart_style') && (k === 'dart' || using('Piercing Club'))) {
    const nails = await mutate(sessionId, seq, (s) => { const e = enemyOf(s, enemy.id); e.nails = (e.nails || 0) + 1; return e.nails; });
    say.push(`${nails} dart${nails === 1 ? '' : 's'} in ${enemy.name}`);
  }
  if (outcome.hit && using('Secure Hold')) {
    await mutate(sessionId, seq, (s) => { const e = enemyOf(s, enemy.id); e.pitons = (e.pitons || 0) + 1; });
    say.push(`a piton is fixed in ${enemy.name}`);
    dm.push(`${w.name} is secured to ${enemy.name}: when it moves, they may move the same distance and may share its space. It can pull the piton out with an action and a DC 15 Athletics check.`);
  }
  if ((damaged || outcome.grazeDealt > 0) && !outcome.killed && k === 'glaive' && has('glaive_mastery')) {
    await mutate(sessionId, seq, (s) => { enemyOf(s, enemy.id).ringing = myEnd || true; });
    say.push(`Distracting Rings: ${enemy.name} attacks at -2`);
  }

  if (damaged && !outcome.killed) {
    const enemyKey = combatFallbackId(sessionId, seq, enemy.id);
    const cond = async (key, until, line) => {
      const r = await timedCondition(sessionId, seq, 'enemy', enemy.id, key, until);
      say.push(r?.success ? line : `${enemy.name} cannot be ${key}`);
      return !!r?.success;
    };
    if (data.kind === 'club' && has('club_mastery')) {
      await mutate(sessionId, seq, (s) => { enemyOf(s, enemy.id).noOpportunity = nextTurn(p, enemyKey) || true; });
      say.push(`Staggering Impact: ${enemy.name} makes no opportunity attacks until its next turn`);
    }
    if (has('anvil_of_thunder_style') && ['battleaxe', 'warhammer'].every((x) => now.kinds.includes(x)) && ['battleaxe', 'warhammer'].includes(k)) {
      await mutate(sessionId, seq, (s) => { enemyOf(s, enemy.id).shocked = nextTurn(p, enemyKey, 'end') || true; });
      await burnReaction(sessionId, seq, enemy.name);
      say.push(`Shock and Awe: ${enemy.name} has no reactions or bonus actions and half speed until the end of its next turn`);
    }
    if (has("hammer's_edge_style") && ['longsword', 'warhammer'].every((x) => now.kinds.includes(x)) && ['longsword', 'warhammer'].includes(k)) {
      const { addCondition } = await import('./conditionService.js');
      const r = await addCondition('enemy', enemy.id, 'prone');
      say.push(r?.success ? `Hammer and Anvil: ${enemy.name} is knocked prone` : `${enemy.name} cannot be knocked prone`);
    }
    if (has('weapon_and_torch_style') && now.kinds.includes('torch') && now.kinds.some((x) => x !== 'torch')) await cond('blinded', myEnd, `Blinding Light: ${enemy.name} is blinded`);
    if (has('three_mountains_style') && type === 'bludgeoning') {
      const s = await enemySave(sessionId, seq, enemy, 'con', data.dcBase + data.strDex, 'Nauseating Impacts');
      if (s.success) say.push(`Nauseating Impacts: ${enemy.name} shrugs it off`);
      else await cond('poisoned', myEnd, `Nauseating Impacts: ${enemy.name} is poisoned`);
    }
    if (using('Paralytic Agent') && data.poisonable) {
      await spendUse(w, 'blowgun_mastery');
      const s = await enemySave(sessionId, seq, enemy, 'con', data.dcBase + data.bestMod, 'Paralytic Agent');
      if (s.success) say.push(`Paralytic Agent: ${enemy.name} resists it`);
      else await cond('paralyzed', nextTurn(p, w.key), `Paralytic Agent: ${enemy.name} is paralyzed`);
    }
    const drop = async (n, why) => { const took = await lowerAc(sessionId, seq, enemy, n); if (took) say.push(`${why}: ${enemy.name}'s armor is worse by ${took}`); };
    if (k === 'morningstar' && has('morningstar_mastery')) await drop(1, 'Armor Ripping');
    if (using('Pulverize')) await drop(w.pb, 'Pulverize');
    if (using('Cracking Open')) {
      const fresh = await dbGet('SELECT armor_class FROM combat_enemies WHERE id = ?', [enemy.id]);
      if (Number(fresh?.armor_class) >= 15) await drop(4, 'Cracking Open'); else dm.push('Cracking Open: the target\'s AC is under 15, so it is not reduced.');
    }
    if (using('Close In')) {
      const { addCondition } = await import('./conditionService.js');
      const r = await addCondition('enemy', enemy.id, 'grappled', { grapplerKind: kind, grapplerId: id, grapplerName: w.name });
      if (r?.success) {
        await mutate(sessionId, seq, (s) => { enemyOf(s, enemy.id).grapple = { by: w.key, turns: 0 }; });
        say.push(`Close In: ${enemy.name} is grappled`);
      } else say.push(`${enemy.name} cannot be grappled`);
    }
    if (using('Disarming Assault')) {
      say.push(`Disarming Assault: ${enemy.name} loses hold of one item`);
      dm.push(`${enemy.name} no longer holds the item ${w.name} chose. Say where it goes, and play the enemy without it.`);
    }
    if (data.kind === 'light hammer' && has('light_hammer_mastery') && data.notes.some((n) => n.startsWith('Beat to Death'))) dm.push(`${enemy.name} must spend all its movement to stand up.`);
  }

  if (using('Quick Net') && !outcome.killed) {
    // Before or after the trident, hit or miss: the net is its own throw.
    const dc = data.dcBase + data.bestMod;
    const s = await enemySave(sessionId, seq, enemy, 'dex', dc, 'Net');
    if (s.success) say.push(`Quick Net: ${enemy.name} slips the net`);
    else {
      const { addCondition } = await import('./conditionService.js');
      const r = await addCondition('enemy', enemy.id, 'restrained');
      if (r?.success) await mutate(sessionId, seq, (st) => { enemyOf(st, enemy.id).restrainedBy = w.key; });
      say.push(r?.success ? `Quick Net: ${enemy.name} is restrained` : `${enemy.name} cannot be restrained`);
      if (r?.success) dm.push(`${enemy.name} gets out with an action and a DC ${dc} Athletics check, or by destroying the net (AC 15, 25 HP): then write CONDITION_REMOVE for Restrained.`);
    }
  }
  if (outcome.hit && using('Destructive Delivery')) {
    await spendUse(w, 'lance_mastery');
    await editEquipment(w, (eq) => { const slot = slotHolding(w, eq, 'lance'); if (slot) delete eq[slot]; });
    say.push('the lance shatters');
  }
  if (outcome.hit && using('Disengaging Shot')) {
    await disengage(sessionId, seq, w.key);
    await giveMovement(sessionId, seq, w.key, 10);
    say.push('Disengaging Shot: Disengage and 10 feet of movement');
  }

  // Other creatures struck by the same roll
  if (data.spread && data.spread !== 'dervish' && (damaged || data.spread !== 'fling')) {
    for (const e of await spreadTargets(sessionId, seq, data, enemy)) {
      const hits = outcome.hit && (outcome.critical === 'hit' || outcome.total >= await acAgainst(sessionId, seq, e, data));
      if (!hits) {
        const r = data.graze > 0 ? await strike(e, data.graze, type) : null;
        say.push(`${e.name}: the same roll misses${r ? `, and Graze deals ${r.damageDealt}` : ''}`);
        continue;
      }
      const r = await strike(e, outcome.damage, type, data.ignoreResistance);
      say.push(`${e.name} takes ${r?.damageDealt ?? 0}${r?.killed ? ' and dies' : ''}`);
      if (data.spread === 'glaive' && !r?.killed) await mutate(sessionId, seq, (s) => { enemyOf(s, e.id).ringing = myEnd || true; });
    }
  }
  if (damaged && data.spread === 'dervish') {
    let others = await enemiesWithin(sessionId, seq, w.key, data.reach, enemy.id);
    if (data.alsoGiven) others = others.filter((e) => data.also.some((n) => low(n) === low(e.name)));
    for (const e of others) {
      const r = await strike(e, data.score, 'slashing');
      say.push(`Whirling Dervish: ${e.name} takes ${r?.damageDealt ?? 0}${r?.killed ? ' and dies' : ''}`);
    }
  }

  const budget = await getBudget(sessionId, seq, w.key);
  const max = (1 + (Number(budget?.surgesSpent) || 0)) * (1 + extraAttackCount(w.className, w.level));
  if (!budget || Number(budget.attacksTaken) >= max) say.push(...await armorDenting(sessionId, seq, w.key, w.feats));
  dm.push(...followUps(w, await readState(sessionId, seq)));
}

/** The other creatures this swing also strikes. */
async function spreadTargets(sessionId, seq, data, enemy) {
  if (data.spread === 'storm' && !data.alsoGiven) return enemiesWithin(sessionId, seq, data.actorKey, data.reach, enemy.id);
  const { findActiveEnemy } = await import('./enemyCombatService.js');
  const out = [];
  for (const n of data.also) {
    const e = await findActiveEnemy(sessionId, seq, n);
    if (!e || e.id === enemy.id || out.some((o) => o.id === e.id)) continue;
    if (['glaive', 'storm'].includes(data.spread) && (await feetTo(sessionId, seq, data.actorKey, e.id) ?? 5) > data.reach) continue;
    out.push(e);
  }
  return ['storm', 'brutal'].includes(data.spread) ? out : out.slice(0, 1);
}

async function acAgainst(sessionId, seq, e, data) {
  const { shieldBonusFor } = await import('./enemySpellService.js');
  const shield = await shieldBonusFor(sessionId, seq, combatFallbackId(sessionId, seq, e.id));
  return (Number(e.armor_class) || 10) + (await partyCover(sessionId, seq, e)) + shield - acSetAside(data, shield) + await (await import('./conditionService.js')).slowAcPenalty('enemy', e.id);
}

/**
 * One roll for several creatures: when it misses the first but beats another,
 * the damage dice still have to be rolled, so the one it hits is settled
 * first. Returns that creature (and swaps the names in data), or null.
 */
export async function retarget(sessionId, seq, data, enemy, total) {
  if (!data?.spread || ['dervish', 'fling'].includes(data.spread)) return null;
  const others = await spreadTargets(sessionId, seq, data, enemy);
  for (const e of others) {
    if (total < await acAgainst(sessionId, seq, e, data)) continue;
    data.also = [enemy.name, ...others.filter((o) => o.id !== e.id).map((o) => o.name)];
    data.alsoGiven = true;
    return e;
  }
  return null;
}

/** Armor Denting: every attack of the Attack action went at one creature. */
async function armorDenting(sessionId, seq, key, feats) {
  if (!feats.has('mace_mastery')) return [];
  const id = await mutate(sessionId, seq, (s) => {
    const t = s.turn.by[key];
    if (!t || t.dented || !t.action.some((a) => a.kind === 'mace') || new Set(t.action.map((a) => a.enemy)).size !== 1) return null;
    t.dented = true;
    return t.action[0].enemy;
  }, { keepTurn: true });
  const enemy = id ? await dbGet("SELECT * FROM combat_enemies WHERE id = ? AND status = 'active'", [id]) : null;
  if (!enemy) return [];
  const took = await lowerAc(sessionId, seq, enemy, 2);
  return took ? [`Armor Denting: ${enemy.name}'s armor is worse by ${took}`] : [];
}

/** Attacks the wielder's feats still allow this turn, for the DM to mark if the player asked for them. */
function followUps(w, state) {
  const t = turnOf(state, w.key);
  const made = (n) => Number(t.attacks[n]) || 0; const done = (n) => Number(t.used[n]) || 0;
  const out = [];
  const offer = (n, when, more = '') => { if (when) out.push(`Use="${n}"${more}`); };
  offer('Bashing', w.feats.has('shield_mastery') && t.action.length && !done('Bashing') && holds(w, 'shield'));
  offer('Continues Cracking', w.feats.has('whip_mastery') && made('whip') > done('Continues Cracking'));
  offer('Slashing and Piercing', w.feats.has('blowgun_and_scimitar_style') && Math.floor(made('scimitar') / 2) > done('Slashing and Piercing'));
  offer('Unexpected Punctuation', w.feats.has('hand_crossbow_and_greatsword_style') && t.action.length && t.action.every((a) => a.kind === 'greatsword') && !done('Unexpected Punctuation'));
  offer('The Second One', w.feats.has('hand_crossbow_and_greatsword_style') && (t.shots || []).length > done('The Second One'));
  offer('Spinning Assailment', w.feats.has('spinning_halberd_style') && made('halberd') && !done('Spinning Assailment'));
  if (w.feats.has('scimitar_mastery') && count(w, 'scimitar') === 2 && made('scimitar main') > done('Two Hands!')) out.push('Hand="off"');
  return out.length ? [`${w.name} still has a free attack this turn. If the player wants it, write it as the next ATTACK with ${out.join(' or ')}.`] : [];
}

async function giveMovement(sessionId, seq, key, feet) {
  const { moveBudget } = await import('./movementService.js');
  const b = await moveBudget(sessionId, seq, key);
  if (b) await updateBudget(sessionId, seq, key, { moveSpent: b.spent - feet });
  return b;
}

async function burnReaction(sessionId, seq, name) {
  try { const { useReaction } = await import('./reactionService.js'); await useReaction(sessionId, seq, name); } catch { /* no turn order: no reactions to track */ }
}

// ---------------------------------------------------------------------------
// Defence, movement, turns
// ---------------------------------------------------------------------------

function timedAc(state, key, p) {
  const list = (state.actors[key]?.ac || []).filter((a) => live(a.until, p));
  return { ac: list.filter((a) => a.why !== 'Portable Cover').reduce((n, a) => n + a.amount, 0), cover: list.find((a) => a.why === 'Portable Cover')?.amount || 0 };
}

/** An enemy attacks one of the party: AC their feats add right now, and the attacker's penalty. */
export async function martialDefense(sessionId, seq, enemy, target) {
  if (target.type !== 'player' && target.type !== 'companion') return { ac: 0, penalty: 0 };
  const cfg = await readCfg(sessionId);
  const p = await clock(sessionId, seq);
  const s = shapeState(cfg.martialFeats, seq, null);
  const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
  const key = await ledgerKeyForTarget(target.type, target.id);
  const timed = timedAc(s, key, p);
  let ac = timed.ac;
  if (timed.cover && !target.cover) ac += timed.cover;
  if (target.type === 'companion') {
    // A companion's AC is a stored number; the player's is worked out with the feats in it.
    const row = await dbGet('SELECT equipment, companion_feats FROM companions WHERE id = ?', [target.id]);
    ac += martialAcBonus(martialKeys(row?.companion_feats), safeParse(row?.equipment, {}) || {}, (x) => x.acBonus).bonus;
  }
  const ringing = s.enemies[enemy.id]?.ringing;
  return { ac, penalty: ringing && live(ringing === true ? null : ringing, p) ? -2 : 0 };
}

/** Why this enemy may not make an opportunity attack, or null. */
export async function opportunityBlocked(sessionId, seq, enemy) {
  const s = shapeState((await readCfg(sessionId)).martialFeats, seq, null);
  const e = s.enemies[enemy.id] || {};
  const p = await clock(sessionId, seq);
  const on = (v) => v && live(v === true ? null : v, p);
  return on(e.noOpportunity) || on(e.shocked) ? `${enemy.name} is reeling and cannot make an opportunity attack` : null;
}

/** Speed as the feats leave it. */
export async function martialSpeed(sessionId, kind, id, speed) {
  if (kind === 'player' || kind === 'companion') {
    const row = await dbGet(`SELECT * FROM ${TABLE[kind]} WHERE id = ?`, [id]);
    const feats = martialKeys(row?.[FEATS_COL[kind]]);
    if (!feats.size) return speed;
    if (feats.has('turtle_dart_style')) {
      const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
      const seq = await getCurrentEncounterSeq(sessionId);
      const key = kind === 'player' ? await ledgerKeyForPlayer(id) : await ledgerKeyForCompanion(row);
      if (seq && turnOf(await readState(sessionId, seq), key).emplaced) return 0;
    }
    return speed + (feats.has('blowgun_and_scimitar_style') ? 5 : 0);
  }
  const cfg = await readCfg(sessionId);
  const seq = cfg.martialFeats?.seq;
  const shocked = cfg.martialFeats?.enemies?.[id]?.shocked;
  return shocked && live(shocked === true ? null : shocked, await clock(sessionId, seq)) ? Math.floor(speed / 2) : speed;
}

/** Quarterstaff in hand: difficult ground costs nothing extra. */
export async function ignoresDifficultGround(kind, id) {
  if (!TABLE[kind]) return false;
  const row = await dbGet(`SELECT * FROM ${TABLE[kind]} WHERE id = ?`, [id]);
  if (!row) return false;
  const w = wielder(kind, row, null);
  return w.feats.has('quarterstaff_mastery') && holds(w, 'quarterstaff');
}

/** Reach of what is in hand, with the feats: null when no feat changes it. */
export function martialReach(kind, row) {
  const w = wielder(kind, row, null);
  if (!w.feats.size || !w.eq.mainHand) return null;
  const fw = weaponWithFeats(w.eq.mainHand, lookupWeaponData(w.eq.mainHand.name), w.feats);
  return fw?.changed ? (fw.properties.includes('reach') ? 10 : 5) + fw.reachBonus : null;
}

/** Readied Defense: does a creature entering reach provoke this wielder? */
export function provokedOnEntry(kind, row) {
  const w = wielder(kind, row, null);
  return w.feats.has('turtle_dart_style') && holds(w, 'shortsword') && hasShield(w) && !!inHeavyArmor(w);
}

/** Braced: an enemy moved. Every spear wielder it came within reach of (or moved inside the reach of) hurts it. */
export async function enemyMoved(sessionId, seq, characterId, enemyId, path) {
  const { readZones, turnOrderEntries, resolveKey, positionOf, distanceBetweenZones } = await import('./movementService.js');
  const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  const data = await readZones(sessionId, seq);
  const lines = [];
  for (const entry of await turnOrderEntries(sessionId, seq)) {
    if (!entry?.key || entry.type === 'enemy') continue;
    const who = await resolveKey(sessionId, seq, entry.key);
    if (!TABLE[who?.kind]) continue;
    const row = await dbGet(`SELECT * FROM ${TABLE[who.kind]} WHERE id = ?`, [who.id]);
    const w = row ? wielder(who.kind, row, entry.key) : null;
    if (!w?.feats.has('spear_mastery') || !holds(w, 'spear') || w.mods.str <= 0) continue;
    const reached = path.slice(1).some((z) => { const d = distanceBetweenZones(data, positionOf(data, entry.key), z); return d.feet != null && d.feet <= 10; });
    if (!reached) continue;
    const enemy = await dbGet("SELECT * FROM combat_enemies WHERE id = ? AND status = 'active'", [enemyId]);
    if (!enemy) break;
    const r = await applyPartyDamageToEnemy(sessionId, seq, enemy.name, w.mods.str, characterId, { damageType: 'piercing', magical: false, attacker: { kind: who.kind, id: who.id, name: entry.name } });
    lines.push(`Braced: ${enemy.name} takes ${r?.damageDealt ?? 0} piercing damage from ${entry.name}'s spear${r?.killed ? ' and dies' : ''}`);
  }
  return lines;
}

/** Turn hook (combatTurnService.advanceTurn). Best-effort, like its neighbours. */
export async function martialTurnTick(sessionId, seq, outgoing, incoming) {
  const cfg = await readCfg(sessionId);
  const s = cfg.martialFeats;
  if (!s || s.seq !== seq) {
    if (incoming?.type !== 'enemy') await notePosition(sessionId, seq, incoming);
    return [];
  }
  const p = await clock(sessionId, seq);
  const lines = [];
  // An Attack action cut short still counts as finished when the turn ends.
  if (outgoing?.key && outgoing.type !== 'enemy' && s.turn?.by?.[outgoing.key]) {
    const row = await rowForEntry(sessionId, seq, outgoing);
    if (row) lines.push(...await armorDenting(sessionId, seq, outgoing.key, martialKeys(row.feats)));
  }
  const over = (s.conds || []).filter((c) => !live(c.until, p));
  if (over.length) {
    const { removeCondition } = await import('./conditionService.js');
    for (const c of over) await removeCondition(c.kind, c.id, c.key);
    await mutate(sessionId, seq, (st) => { st.conds = st.conds.filter((c) => !over.some((o) => o.kind === c.kind && o.id === c.id && o.key === c.key)); }, { keepTurn: true });
  }
  if (incoming?.type === 'enemy') {
    const id = Object.keys(s.enemies || {}).find((x) => combatFallbackId(sessionId, seq, Number(x)) === incoming.key);
    const shocked = id && s.enemies[id].shocked;
    if (shocked && live(shocked === true ? null : shocked, p)) {
      await burnReaction(sessionId, seq, incoming.name);
      await updateBudget(sessionId, seq, incoming.key, { bonusSpent: true, bonusSpentBy: 'reeling' });
      lines.push(`${incoming.name} is still reeling: no reactions, no bonus action, half speed this turn`);
    }
  } else if (incoming?.key) {
    await mutate(sessionId, seq, (st) => { for (const e of Object.values(st.enemies)) if (e.grapple?.by === incoming.key) e.grapple.turns += 1; });
    await notePosition(sessionId, seq, incoming);
  }
  return lines;
}

async function rowForEntry(sessionId, seq, entry) {
  const { resolveKey } = await import('./movementService.js');
  const who = await resolveKey(sessionId, seq, entry.key);
  if (!TABLE[who?.kind]) return null;
  return dbGet(`SELECT ${FEATS_COL[who.kind]} AS feats FROM ${TABLE[who.kind]} WHERE id = ?`, [who.id]);
}

/** Prepared Position: where the last turn started, by area, when areas are on record. */
async function notePosition(sessionId, seq, entry) {
  if (!entry?.key) return;
  const row = await rowForEntry(sessionId, seq, entry);
  if (!martialKeys(row?.feats).has('longbow_mastery')) return;
  const { readZones, positionOf } = await import('./movementService.js');
  const z = await readZones(sessionId, seq);
  if (!z?.zones?.length) return;
  const at = positionOf(z, entry.key);
  await mutate(sessionId, seq, (s) => { const a = actorOf(s, entry.key); a.sameSpot = a.startedAt === at ? s.turn.slot : null; a.startedAt = at; });
}

// ---------------------------------------------------------------------------
// Spells (Spellrazor)
// ---------------------------------------------------------------------------

/** Slice and Spark: a touch cantrip inside an Attack action that had a dagger attack at the same target. */
export async function cantripInAttackAction(sessionId, seq, kind, row, key, spell, targets) {
  if (!row || !seq) return false;
  const w = wielder(kind, row, key);
  const info = lookupSpell(spell);
  if (!w.feats.has('spellrazor_style') || info?.level !== 0 || !/^touch/i.test(String(info?.range || ''))) return false;
  const t = turnOf(await readState(sessionId, seq), key);
  if (!t.action.length || t.used['Slice and Spark']) return false;
  return targets.length > 0 && targets.every((n) => (t.daggers || []).includes(low(n)));
}

/** A spell was cast: its damage type for Spark the Slicer, its targets for Spark and Slice. */
export async function noteSpell(sessionId, seq, kind, row, key, spell, targets, inAttack = false) {
  if (!row || !sessionId) return;
  const w = wielder(kind, row, key);
  if (!w.feats.has('spellrazor_style')) return;
  if (inAttack) await mutate(sessionId, seq, (s) => { turnOf(s, key).used['Slice and Spark'] = 1; });
  const fx = spellEffectSpec(spell, { casterLevel: w.level });
  if (fx?.kind !== 'damage') return;
  if (holds(w, 'dagger') && fx.damageType) {
    const cfg = await readCfg(sessionId);
    cfg.martialLastSpell = { ...(cfg.martialLastSpell || {}), [key]: low(fx.damageType) };
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  }
  const feet = Number(String(lookupSpell(spell)?.range || '').match(/(\d+)\s*(?:feet|foot|ft)/i)?.[1]) || (/mile|sight/i.test(lookupSpell(spell)?.range || '') ? 5280 : 0);
  if (seq && feet > 10) await mutate(sessionId, seq, (s) => { turnOf(s, key).spark = targets.map(low); });
}

// ---------------------------------------------------------------------------
// Checks and falls
// ---------------------------------------------------------------------------

/** Is this check rider's weapon in hand? (featMechanicsService FEAT_CHECK_RIDERS) */
export async function riderWeaponHeld(characterId, rule) {
  const row = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!row) return false;
  const w = wielder('player', row, null);
  if (!w.feats.size) return false;
  if (rule === 'only daggers') return held(w).length > 0 && held(w).every((k) => k === 'dagger');
  return holds(w, rule);
}

export async function stealthAdvantage(characterId) {
  const row = await dbGet('SELECT feats FROM characters WHERE id = ?', [characterId]);
  return martialKeys(row?.feats).has('dagger_mastery') && riderWeaponHeld(characterId, 'only daggers');
}

/** Assisted Traversal: 1d6 off a fall. The player rolls it; a companion's is rolled here. */
export async function softenFall(sessionId, kind, id, amount) {
  if (!TABLE[kind] || !(amount > 0) || !(await ignoresDifficultGround(kind, id))) return 0;
  if (kind === 'companion') return Math.min(amount, roll(6, 1, { reason: 'Assisted Traversal' }).total);
  const { postReactionDie } = await import('./playerReactionDiceService.js');
  await postReactionDie(sessionId, { kind: 'martial', op: 'ease', characterId: id, label: 'Assisted Traversal', dice: '1d6', most: amount, prompt: '🎲 Roll 1d6 for Assisted Traversal (your staff takes that much off the fall) and send it.' });
  return 0;
}

// ---------------------------------------------------------------------------
// FEAT_USE: the features that are not an attack
// ---------------------------------------------------------------------------

const refuse = (reason) => ({ success: false, reason });
const ITEM_OPTIONS = {
  tinkeringtouch: { feat: 'light_crossbow_mastery', weapon: 'light crossbow', field: 'tinkered', line: 'The light crossbow is enhanced: +1 AC in hand, range 100/400.' },
  longhafted: { feat: 'morningstar_mastery', weapon: 'morningstar', field: 'longHafted', line: 'The morningstar has a longer haft: Versatile (1d12), Reach and Slow.' },
};

export async function useMartialFeat(context, reg, parsed) {
  const { sessionId, characterId } = context;
  const row = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  const w = wielder('player', row, await ledgerKeyForPlayer(characterId));
  if (!w.feats.has(reg.key)) return refuse(`${reg.name} is played from its text`);
  const known = Object.keys(FEATURES[reg.key]);
  const option = letters(parsed?.Option) || (known.length === 1 ? letters(known[0]) : '');
  if (!option) return refuse(`name the feature with Option= (${known.join(', ')})`);
  const { getCurrentEncounterSeq, getActiveEnemies, findActiveEnemy, applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  // The last fight keeps its number when it is over: one runs while an enemy stands.
  const last = await getCurrentEncounterSeq(sessionId).catch(() => null);
  const seq = last && ((await getActiveEnemies(sessionId, last)) || []).length ? last : null;
  const target = seq && parsed?.Target ? await findActiveEnemy(sessionId, seq, parsed.Target) : null;
  const type = low(parsed?.Type);
  const fact = (line, more = '') => ({ success: true, feat: reg.key, line: `⚙ ${line}`, systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${line}${more ? ` ${more}` : ''}` });
  const ask = async (a) => { const { postReactionDie } = await import('./playerReactionDiceService.js'); await postReactionDie(sessionId, { kind: 'martial', characterId, encounterSeq: seq || undefined, ...a }); };
  const is = (feat, ...opts) => reg.key === feat && opts.includes(option);

  /** Spend one attack of the Attack action. Returns a refusal, or null when it is spent. */
  const spendAttack = async (kind) => {
    if (!seq) return 'no fight is running';
    const turn = await checkTurnIdentity(sessionId, seq, w.key);
    if (!turn.allowed) return turn.reason;
    const o = { extraAttacks: extraAttackCount(w.className, w.level) };
    const budget = await getBudget(sessionId, seq, w.key);
    const d = attackBudgetDecision(budget || {}, o);
    if (!d.allowed) return d.reason;
    if (budget) await recordAttack(sessionId, seq, w.key, o);
    await mutate(sessionId, seq, (s) => { turnOf(s, w.key).action.push({ kind, enemy: null }); });
    return null;
  };
  const spendAction = async (label) => {
    if (!seq) return null;
    const turn = await checkTurnIdentity(sessionId, seq, w.key);
    if (!turn.allowed) return turn.reason;
    const d = await checkSpellEconomy(sessionId, seq, w.key, { castTime: 'action', level: 0 });
    if (!d.allowed) return d.reason;
    await spendSpellEconomy(sessionId, seq, w.key, { castTime: 'action', level: 0, spellName: label });
    return null;
  };
  const spendReaction = async () => {
    const st = seq ? await getTurnState(sessionId, seq).catch(() => null) : null;
    if (!st) return null;
    const me = (st.turnOrder || []).find((e) => e.key === w.key || e.type === 'player');
    const { hasReactionAvailable, useReaction } = await import('./reactionService.js');
    if (!(await hasReactionAvailable(sessionId, seq, me?.name || w.name))) return 'the reaction is already used';
    await useReaction(sessionId, seq, me?.name || w.name);
    return null;
  };

  // --- Weapons made ready ---
  const made = ITEM_OPTIONS[option];
  if (made && made.feat === reg.key) {
    if (seq) return refuse('it takes an hour of work, not a turn in a fight');
    const ok = await editEquipment(w, (eq) => { const slot = slotHolding(w, eq, made.weapon); if (slot) eq[slot][made.field] = true; return !!slot; });
    return ok ? fact(made.line, 'It takes 1 hour: write TIME_ADVANCE for it if you have not.') : refuse(`no ${made.weapon} is in hand`);
  }
  if (is('shielded_axe_style', 'strapshield', 'secureshielding', 'unstrapshield')) {
    if (option === 'unstrapshield') {
      const off = await editEquipment(w, (eq, inv) => { if (!eq.strappedShield) return false; inv.push({ ...eq.strappedShield, quantity: 1 }); delete eq.strappedShield; return true; });
      return off ? fact('The strapped shield comes off.') : refuse('no shield is strapped on');
    }
    if (w.eq.strappedShield) return refuse('a shield is already strapped on');
    if (!holds(w, 'battleaxe') && !holds(w, 'handaxe')) return refuse('it needs a battleaxe or handaxe in hand');
    const ok = await editEquipment(w, (eq, inv) => {
      const slot = slotHolding(w, eq, 'shield');
      if (slot) { eq.strappedShield = eq[slot]; delete eq[slot]; return true; }
      const i = inv.findIndex((x) => isShieldName(x?.name) && (x.quantity == null || Number(x.quantity) > 0));
      if (i < 0) return false;
      const { quantity, ...item } = inv[i];
      eq.strappedShield = { ...item, acBonus: Number(item.acBonus) || 2 };
      if (Number(quantity) > 1) inv[i].quantity = Number(quantity) - 1; else inv.splice(i, 1);
      return true;
    });
    return ok ? fact('The shield is strapped to the axe arm: half its AC bonus, and the hand stays free for the axe.') : refuse('no shield is carried');
  }
  if (is('pistol_mastery', 'improvisedreloader')) {
    if (seq) return refuse('it is done during a short rest');
    const better = type === 'fine' || type === 'body';
    if (type === 'fine') {
      const paid = await dbRun('UPDATE characters SET gold_gp = gold_gp - 100 WHERE id = ? AND gold_gp >= 100', [w.id]);
      if (!paid?.changes && !paid?.rowsAffected) return refuse('the better bullets cost 100 gold');
    }
    const n = w.pb * 10;
    await editEquipment(w, (eq, inv) => {
      let item = inv.find((i) => /^bullets?$/i.test(i?.name || ''));
      if (!item) { item = { name: 'Bullets', quantity: 0 }; inv.push(item); }
      item.quantity = (Number(item.quantity) || 0) + n;
      if (better) item.fine = (Number(item.fine) || 0) + n;
    });
    return fact(`${n} bullets made${better ? ', each good for 2 more damage from a pistol' : ''}.`, 'Once per short rest.');
  }
  if (is('morningstar_and_wand_style', 'derivedessence')) {
    if (!type) return refuse('Type= names the damage the wand dealt');
    if (!holdsWand(w)) return refuse('no wand is in hand');
    await editFeatEntry(w, reg.key, (e) => ({ ...e, essence: type }));
    return fact(`Derived Essence: the morningstar deals +1d8 ${type} until the next short rest.`);
  }
  if (is('greatclub_and_dart_style', 'reloaddarts', 'piercingclub')) {
    if (!holds(w, 'greatclub')) return refuse('no greatclub is in hand');
    if (!carriedItem(w, 'dart')) return refuse('no darts are carried');
    const no = await spendAction('Reload Darts');
    if (no) return refuse(no);
    const n = await editEquipment(w, (eq, inv) => {
      const club = eq[slotHolding(w, eq, 'greatclub')];
      const item = inv.find((i) => /^darts?$/i.test(i?.name || ''));
      const load = Math.min(w.pb - (Number(club.loadedDarts) || 0), Number(item?.quantity ?? 1));
      club.loadedDarts = (Number(club.loadedDarts) || 0) + Math.max(0, load);
      if (item?.quantity != null) item.quantity = Number(item.quantity) - Math.max(0, load);
      return club.loadedDarts;
    });
    return fact(`${n} darts are set in the greatclub.`);
  }

  // --- Reactions ---
  if (is('three_mountains_style', 'mountainsward')) {
    const { peekDamage } = await import('./lastDamageService.js');
    const hit = await peekDamage(sessionId, 'player', w.id);
    if (!hit?.amount) return refuse('there is no damage to reduce');
    const { spendOneHitDie } = await import('./restTimeService.js');
    const { hasReactionAvailable } = await import('./reactionService.js');
    const st = seq ? await getTurnState(sessionId, seq).catch(() => null) : null;
    const me = (st?.turnOrder || []).find((e) => e.key === w.key || e.type === 'player');
    if (st && !(await hasReactionAvailable(sessionId, seq, me?.name || w.name))) return refuse('the reaction is already used');
    const die = await spendOneHitDie(w.id);
    if (!die) return refuse('no Hit Dice are left');
    await spendReaction();
    const { takeDamage } = await import('./lastDamageService.js');
    await takeDamage(sessionId, 'player', w.id);
    await ask({ op: 'ease', label: "Mountain's Ward", dice: `1${die}`, most: hit.amount, prompt: `🎲 Roll 1${die} for Mountain's Ward (it comes off the ${hit.amount} damage you just took) and send it.` });
    return fact("Mountain's Ward: one Hit Die is spent.", 'The engine asks the player for the die and gives the HP back.');
  }
  if (!seq) return refuse('no fight is running');
  const p = await clock(sessionId, seq);
  if (is('shield_mastery', 'portablecover')) {
    if (!hasShield(w)) return refuse('no shield is in hand');
    const no = await spendReaction();
    if (no) return refuse(no);
    await mutate(sessionId, seq, (s) => { const a = actorOf(s, w.key); a.ac = (a.ac || []).filter((x) => x.why !== 'Portable Cover'); a.ac.push({ why: 'Portable Cover', amount: 2, until: nextTurn(p, w.key) }); });
    return fact('Portable Cover: half cover until the start of the next turn.');
  }
  if (is('three_mountains_style', 'threepoints')) {
    const s = await readState(sessionId, seq);
    const ready = s.actors[w.key]?.three;
    if (!ready || !live(ready.until, p)) return refuse('it needs three bludgeoning hits on one creature in a turn');
    if (!['necrotic', 'psychic', 'force'].includes(type)) return refuse('Type= is necrotic, psychic or force');
    const enemy = await dbGet("SELECT * FROM combat_enemies WHERE id = ? AND status = 'active'", [ready.enemy]);
    if (!enemy) return refuse('that creature is out of the fight');
    const no = await spendReaction();
    if (no) return refuse(no);
    await mutate(sessionId, seq, (st) => { delete actorOf(st, w.key).three; });
    const r = await applyPartyDamageToEnemy(sessionId, seq, enemy.name, w.pb * w.pb, characterId, { damageType: type, magical: true, attacker: { kind: 'player', id: w.id, name: w.name } });
    return fact(`Three Points: ${enemy.name} takes ${r?.damageDealt ?? 0} ${type} damage${r?.killed ? ' and dies' : ''}.`);
  }
  if (is('trident_mastery', 'swordcatcher')) {
    if (!target) return refuse('Target= names the attacker');
    if (!holds(w, 'trident')) return refuse('no trident is in hand');
    if (!usesLeft(w, reg.key)) return refuse('Sword Catcher has no uses left');
    const no = await spendReaction();
    if (no) return refuse(no);
    await spendUse(w, reg.key);
    const s = await enemySave(sessionId, seq, target, /^dex/.test(type) ? 'dex' : 'str', 8 + w.pb + w.best, 'Sword Catcher');
    return s.success ? fact(`Sword Catcher: ${target.name} keeps hold of its weapon.`)
      : fact(`Sword Catcher: ${target.name}'s weapon is torn from its hand.`, 'It lands within 15 feet where the player chooses, broken in two if it was mundane. Play the enemy without it.');
  }

  // --- On the player's turn ---
  if (is('anvil_of_thunder_style', 'thethunder')) {
    if (!holds(w, 'battleaxe', 'warhammer')) return refuse('it needs a battleaxe and a warhammer in hand');
    const enemies = await enemiesWithin(sessionId, seq, w.key, 5);
    const { findCompanionIdByName } = await import('./conditionService.js');
    const friends = [];
    for (const n of names(parsed?.Targets)) { const cid = enemies.some((e) => low(e.name) === low(n)) ? null : await findCompanionIdByName(characterId, n); if (cid) friends.push({ id: cid, name: n }); }
    if (!enemies.length && !friends.length) return refuse('no creature is within 5 feet');
    const no = await spendAttack('thunder');
    if (no) return refuse(no);
    await ask({ op: 'thunder', label: 'The Thunder', dice: '3d6', dc: 8 + w.pb + w.mods.str, enemies: enemies.map((e) => e.id), friends, actorKey: w.key, prompt: '🎲 Roll 3d6 for The Thunder and send the total. Everything within 5 feet of you saves, and takes half on a success.' });
    return fact(`The Thunder: ${[...enemies.map((e) => e.name), ...friends.map((f) => f.name)].join(', ')} must save.`, 'The engine asks the player for 3d6, then rolls the saves. It is heard 100 feet away. Do not state damage yet.');
  }
  if (is('musket_mastery', 'packedpowder') || is('sickle_mastery', 'sharpensickles')) {
    const powder = reg.key === 'musket_mastery';
    if (!holds(w, powder ? 'musket' : 'sickle')) return refuse(`no ${powder ? 'musket' : 'sickle'} is in hand`);
    const no = await spendAttack(powder ? 'musket' : 'sickle');
    if (no) return refuse(no);
    await mutate(sessionId, seq, (s) => { const a = actorOf(s, w.key); if (powder) a.packed = { until: p ? { round: p.round + 10, index: p.index, edge: 'start' } : null }; else a.sharp = nextTurn(p, w.key, 'end') || { round: 9999, index: 0, edge: 'end' }; });
    return powder ? fact('Packed Powder: the next musket shot within a minute deals +1d12.', 'Packing it is loud.') : fact('Sharpen Sickles: +2 damage with sickles until the end of the next turn.');
  }
  if (is('light_hammer_mastery', 'erectfortification')) {
    if (!holds(w, 'light hammer')) return refuse('no light hammer is in hand');
    const no = await spendAction('Erect Fortification');
    return no ? refuse(no) : fact('Erect Fortification: a 5-foot square of three-quarters cover goes up.', 'Write SET_COVER Cover="three-quarters" for whoever is behind it.');
  }
  if (is('pike_mastery', 'polevaulting')) {
    if (!holds(w, 'pike')) return refuse('no pike is in hand');
    const done = Number(turnOf(await readState(sessionId, seq), w.key).used['Pole Vaulting']) || 0;
    if (done >= w.pb) return refuse('no vaults are left this turn');
    const { moveBudget, speedFor } = await import('./movementService.js');
    const b = await moveBudget(sessionId, seq, w.key);
    if (b && (await speedFor(sessionId, 'player', w.id)) * (b.dashed ? 2 : 1) - b.spent < 10) return refuse('a vault takes 10 feet of movement');
    await giveMovement(sessionId, seq, w.key, 10);
    await mutate(sessionId, seq, (s) => { turnOf(s, w.key).used['Pole Vaulting'] = done + 1; });
    return fact('Pole Vaulting: 20 feet for 10 feet of movement, over whatever the ground holds.', 'Now write MOVE for the 20 feet, without Difficult=.');
  }
  if (is('hand_crossbow_and_greatsword_style', 'rappellingshot')) {
    if (!holds(w, 'hand crossbow') && !carriedItem(w, 'hand crossbow')) return refuse('no hand crossbow is carried');
    const { moveBudget, speedFor } = await import('./movementService.js');
    const b = await moveBudget(sessionId, seq, w.key);
    if (b?.spent > 0) return refuse('it takes the whole movement, and some is already spent');
    const { spendAmmo } = await import('./partyAttackService.js');
    const bolt = await spendAmmo('player', w.id, { label: 'Hand Crossbow', properties: ['ammunition'] });
    if (!bolt.ok) return refuse(bolt.reason);
    const base = (await speedFor(sessionId, 'player', w.id)) - 50;
    await updateBudget(sessionId, seq, w.key, { moveSpent: base });
    await disengage(sessionId, seq, w.key);
    await mutate(sessionId, seq, (s) => { actorOf(s, w.key).rappel = { base }; turnOf(s, w.key).rappel = true; });
    return fact('Rappelling Shot: 50 feet in a straight line, with no opportunity attacks.', 'Now write MOVE for the distance. After 30 feet or more, the first greatsword attack this turn deals +3d6.');
  }
  if (is('turtle_dart_style', 'deadlyemplacement')) {
    if (!holds(w, 'shortsword')) return refuse('no shortsword is in hand');
    if ((await movedFeet(sessionId, seq, w.key) ?? 0) > 10) return refuse('they already moved more than 10 feet this turn');
    await mutate(sessionId, seq, (s) => { turnOf(s, w.key).emplaced = true; });
    return fact('Deadly Emplacement: the shortsword deals 1d10 this turn, and there is no more moving.');
  }
  if (is('hammer_and_piton_style', 'recoverpitons')) {
    const s = await readState(sessionId, seq);
    const stuck = Object.entries(s.enemies).filter(([, e]) => e.pitons > 0);
    if (!stuck.length) return refuse('no piton is fixed in a creature');
    const no = await spendAttack('piton');
    if (no) return refuse(no);
    for (const [id, e] of stuck) {
      const enemy = await dbGet("SELECT * FROM combat_enemies WHERE id = ? AND status = 'active'", [Number(id)]);
      if (enemy) await ask({ kind: 'splash', label: 'Recover Pitons', dice: `${e.pitons}d6`, flat: e.pitons * w.mods.str, damageType: 'force', targetName: enemy.name, enemyName: enemy.name, attacker: { kind: 'player', id: w.id, name: w.name } });
    }
    await mutate(sessionId, seq, (st) => { for (const e of Object.values(st.enemies)) delete e.pitons; });
    return fact('Recover Pitons: the pitons tear free and come back.', 'The engine asks the player for the damage dice.');
  }
  if (is('greatclub_and_dart_style', 'dartsremoved') || is('hammer_and_piton_style', 'pitonremoved')) {
    if (!target) return refuse('Target= names the creature');
    const field = option === 'dartsremoved' ? 'nails' : 'pitons';
    await mutate(sessionId, seq, (s) => { const e = enemyOf(s, target.id); if (field === 'pitons' && e.pitons > 1) e.pitons -= 1; else delete e[field]; });
    return fact(`${target.name} pulls out ${field === 'nails' ? 'the darts' : 'a piton'}.`);
  }
  const f = featureNamed(w, parsed?.Option);
  return refuse(f ? `${f.name} is marked with ${FEATURES[f.feat][f.name].mark || 'nothing: it applies by itself, or you narrate it'}` : `${reg.name} has no feature called "${parsed?.Option}"`);
}

/** The player's die for one of these asks (playerReactionDiceService, kind 'martial'). */
export async function applyMartialDie(sessionId, a, total) {
  if (a.op === 'ease') {
    const back = Math.min(total, Number(a.most) || 0);
    const { applyHpChange } = await import('./characterHpService.js');
    await applyHpChange(a.characterId, back, a.label);
    const text = `${a.label}: ${back} of the ${a.most} damage never lands`;
    return { line: `⚙ ${text}.`, math: `${a.label}: rolled ${total}`, fact: `[${a.label.toUpperCase()}: system fact: ${text}. Narrate it.]`, endsTurn: false };
  }
  // The Thunder
  const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  const seq = a.encounterSeq;
  const row = await dbGet('SELECT name FROM characters WHERE id = ?', [a.characterId]);
  const attacker = { kind: 'player', id: a.characterId, name: row?.name };
  const until = nextTurn(await clock(sessionId, seq), a.actorKey, 'end');
  const said = [];
  for (const id of a.enemies || []) {
    const enemy = await dbGet("SELECT * FROM combat_enemies WHERE id = ? AND status = 'active'", [id]);
    if (!enemy) continue;
    const save = await enemySave(sessionId, seq, enemy, 'con', a.dc, 'The Thunder');
    const r = await applyPartyDamageToEnemy(sessionId, seq, enemy.name, damageAfterSave(total, save), a.characterId, { damageType: 'thunder', magical: true, attacker });
    let deaf = false;
    if (!save.success && !r?.killed) deaf = !!(await timedCondition(sessionId, seq, 'enemy', enemy.id, 'deafened', until))?.success;
    said.push(`${enemy.name} ${save.success ? 'makes' : 'fails'} the save: ${r?.damageDealt ?? 0} thunder damage${deaf ? ', deafened' : ''}${r?.killed ? ', dead' : ''}`);
  }
  for (const f of a.friends || []) {
    const { rollCompanionSave, damageToCompanion } = await import('./enemySpellService.js');
    const save = await rollCompanionSave(sessionId, a.characterId, f.name, 'con', a.dc, 'The Thunder');
    const r = await damageToCompanion(sessionId, seq, f.id, damageAfterSave(total, save), { type: 'thunder', attacker });
    if (!save.success) await timedCondition(sessionId, seq, 'companion', f.id, 'deafened', until);
    said.push(`${f.name} ${save.success ? 'makes' : 'fails'} the save: ${r?.applied ?? 0} thunder damage${save.success ? '' : ', deafened'}`);
  }
  const text = said.join('; ') || 'nothing is left to hit';
  return { line: `⚙ The Thunder: ${text}.`, math: `The Thunder: rolled ${total}. ${text}`, fact: `[THE THUNDER: system fact: ${text}. Narrate exactly this.]`, endsTurn: true, result: { said } };
}

/** The clause a held feature adds when the player names it (featActionDirective). */
export function martialDirective(featsRaw, action) {
  const said = letters(action);
  const out = [];
  for (const k of martialKeys(featsRaw)) {
    for (const [name, x] of Object.entries(FEATURES[k])) {
      const short = letters(name).replace(/^the/, '');
      if (x.mark && short.length > 6 && said.includes(short)) out.push(`The player is using ${name} (${MARTIAL_FEAT_DATA.get(k).name}): mark it with ${x.mark}.`);
    }
  }
  return out;
}
