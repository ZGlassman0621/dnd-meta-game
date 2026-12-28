/**
 * Light and sight (light-and-components, 2026-12-03).
 *
 * The light level belongs to the ROOM: assigned to it, the same for everyone
 * in it (Zach, 2026-12-03). What a character sees is worked out from their own
 * senses, and the penalty lands on their Perception, never on the room.
 *
 * 2024 PHB: dim light is Lightly Obscured (Disadvantage on Wisdom (Perception)
 * checks that rely on sight, so −5 passive); darkness is Heavily Obscured (a
 * creature trying to see into it has the Blinded condition: sight checks fail).
 * Darkvision treats darkness as dim light, in shades of gray, and dim light as
 * bright, out to its range. Ordinary Darkvision does not help in magical
 * darkness.
 *
 * Where the party's light comes from, in order: the dungeon or scene room a
 * running fight is linked to; else the room or place last set by [ROOM_LIGHT]
 * or entered by [PLACE_ENTERED]. Nothing assigned reads as bright light.
 * Carried light is "lit or not": no burn time and nothing is consumed.
 */
import { dbGet, dbRun, dbAll } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { isPlayerRef } from '../utils/playerName.js';
import { packContents } from '../data/equipment2024.js';
import { loadSpeciesActor, darkvisionFeet } from './speciesTraitService.js';
import { ancestrySight } from './ancestryFeatEngineService.js';
import { featuresAtLevel } from './subclassService.js';
import { parseInvocations } from './warlockInvocationService.js';
import { getCurrentEncounterSeq } from './enemyCombatService.js';
import { getEncounterRoom } from './dungeonSceneStorageService.js';

export const ROOM_LIGHT_LEVELS = ['bright', 'dim', 'dark', 'magical_dark'];

const LEVEL_WORDS = { bright: 'BRIGHTLY LIT', dim: 'DIM LIGHT', dark: 'PITCH DARK', magical_dark: 'MAGICAL DARKNESS' };

/** Passive Perception, and a banked number read for sight, in dim light. */
export const DIM_PASSIVE_PENALTY = 5;

/** Light sources the party can carry (2024 PHB Ch. 6 and spell text), in feet:
 *  bright radius, then dim for that much further. The bullseye lantern's cone
 *  is read as a radius. `item` must be carried to light it. */
export const LIGHT_SOURCES = {
  torch: { name: 'Torch', bright: 20, dim: 20, item: 'Torch' },
  candle: { name: 'Candle', bright: 5, dim: 5, item: 'Candle' },
  lamp: { name: 'Lamp', bright: 15, dim: 30, item: 'Lamp' },
  hooded_lantern: { name: 'Hooded Lantern', bright: 30, dim: 30, item: 'Lantern, Hooded' },
  bullseye_lantern: { name: 'Bullseye Lantern', bright: 60, dim: 60, item: 'Lantern, Bullseye' },
  light: { name: 'Light (spell)', bright: 20, dim: 20, spell: true },
  daylight: { name: 'Daylight (spell)', bright: 60, dim: 60, spell: true },
  continual_flame: { name: 'Continual Flame', bright: 20, dim: 20, spell: true },
  diamond_staff: { name: 'Diamond Staff', bright: 40, dim: 40, spell: true },
};

const SPELL_SOURCES = { light: 'light', daylight: 'daylight', 'continual flame': 'continual_flame' };
/** 2024 Darkvision spell: 150 feet for 8 hours (ends here on a long rest). */
const DARKVISION_SPELL_FEET = 150;

export function lightSourceKey(raw) {
  const t = String(raw || '').toLowerCase();
  if (/bullseye/.test(t)) return 'bullseye_lantern';
  if (/lantern/.test(t)) return 'hooded_lantern';
  if (/torch/.test(t)) return 'torch';
  if (/candle/.test(t)) return 'candle';
  if (/\blamp\b/.test(t)) return 'lamp';
  if (/daylight/.test(t)) return 'daylight';
  if (/continual/.test(t)) return 'continual_flame';
  if (/\blight\b/.test(t)) return 'light';
  return null;
}

const roomKeyOf = (name) => String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

async function readState(characterId) {
  const row = await dbGet('SELECT light_json FROM characters WHERE id = ?', [characterId]);
  const s = safeParse(row?.light_json, null) || {};
  return { here: s.here || null, carried: Array.isArray(s.carried) ? s.carried : [], darkvision: s.darkvision || {} };
}

async function writeState(characterId, state) {
  await dbRun('UPDATE characters SET light_json = ? WHERE id = ?', [JSON.stringify(state), characterId]);
}

async function campaignOf(characterId) {
  return Number((await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]))?.campaign_id || 0);
}

async function sceneRoom(sceneId, roomKey) {
  return dbGet('SELECT label, light_level FROM scene_rooms WHERE scene_id = ? AND room_key = ?', [sceneId, roomKey]);
}

/** The room a running fight is linked to, or null. */
async function fightRoom(sessionId) {
  if (!sessionId) return null;
  const seq = await getCurrentEncounterSeq(sessionId);
  if (!seq) return null;
  const running = await dbGet('SELECT 1 AS x FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, seq]);
  return running ? getEncounterRoom(sessionId, seq) : null;
}

/** The party moved to a named place: its own assigned light applies. */
export async function enterPlace(characterId, name) {
  const state = await readState(characterId);
  state.here = { key: roomKeyOf(name), name: String(name).trim() };
  await writeState(characterId, state);
}

/** The light of the room the party is in: { level, name, assigned, carried }. */
export async function currentLight(characterId, sessionId = null) {
  const state = await readState(characterId);
  let level = null;
  let name = state.here?.name || null;
  const linked = await fightRoom(sessionId);
  if (linked) {
    const row = await sceneRoom(linked.sceneId, linked.roomKey);
    if (row?.light_level) { level = row.light_level; name = row.label; }
  }
  if (!level && state.here) {
    if (state.here.sceneId) level = (await sceneRoom(state.here.sceneId, state.here.roomKey))?.light_level || null;
    else level = (await dbGet('SELECT light_level FROM room_lights WHERE campaign_id = ? AND room_key = ?', [await campaignOf(characterId), state.here.key]))?.light_level || null;
  }
  const carried = state.carried.map((k) => ({ key: k, ...LIGHT_SOURCES[k] })).filter((c) => c.name);
  return { level: ROOM_LIGHT_LEVELS.includes(level) ? level : 'bright', assigned: !!level, name, carried };
}

/** One party member's senses. kind: 'player' | 'companion'. */
export async function sensesFor(characterId, kind, id) {
  const actor = await loadSpeciesActor(kind, id);
  if (!actor) return { name: null, darkvision: 0, magicNormal: 0, darkNormal: 0, throughMagic: false, dimAsBright: false, from: [] };
  const raw = kind === 'player'
    ? await dbGet('SELECT class, subclass, level, invocations FROM characters WHERE id = ?', [id])
    : await dbGet('SELECT companion_class AS class, companion_subclass AS subclass, companion_level AS level FROM companions WHERE id = ?', [id]);
  const sight = ancestrySight(actor, darkvisionFeet(actor));
  const out = { name: actor.name, darkvision: sight.darkvision, magicNormal: sight.magicNormal, darkNormal: 0, throughMagic: false, dimAsBright: sight.dimAsBright, from: sight.from };
  const keys = new Set((featuresAtLevel(raw?.class, raw?.subclass, raw?.level) || []).map((f) => f.key));
  const sub = String(raw?.subclass || '').toLowerCase();
  // 2024 / source-book subclass features (server/data/subclasses/*).
  if (keys.has('umbral_sight')) { out.darkvision = out.darkvision ? out.darkvision + 60 : 60; out.from.push('Umbral Sight'); }
  if (keys.has('eyes_of_the_dark')) { out.darkvision = Math.max(out.darkvision, 120); out.from.push('Eyes of the Dark'); }
  if (keys.has('shadow_arts')) { out.darkvision = out.darkvision ? out.darkvision + 60 : 60; out.from.push('Shadow Arts'); }
  if (keys.has('darkvision') && sub.includes('nightgaunt')) {
    out.darkvision = out.darkvision ? out.darkvision + 30 : 60;
    if (Number(raw?.level) >= 13) out.throughMagic = true;
    out.from.push('Nightgaunt Darkvision');
  }
  if (parseInvocations(raw?.invocations).some((i) => i.key === 'devils_sight')) { out.darkNormal = 120; out.magicNormal = Math.max(out.magicNormal, 120); out.from.push("Devil's Sight"); }
  if (await (await import('./arcanaSubclassService.js')).stoneDarkvision(kind, id)) { out.darkvision = out.darkvision ? out.darkvision + 60 : 60; out.from.push("Transmuter's Stone"); }
  const state = await readState(characterId);
  if (state.darkvision[String(out.name || '').toLowerCase()]) { out.darkvision = Math.max(out.darkvision, DARKVISION_SPELL_FEET); out.from.push('Darkvision (spell)'); }
  return out;
}

/**
 * Pure: what these eyes see `distance` feet away.
 * Returns { sees: 'bright' | 'dim' | 'unseen', grayscale }.
 */
export function sightAt(senses, light, distance = 5) {
  const d = Math.max(0, Number(distance) || 0);
  const within = (range) => Number(range) > 0 && d <= Number(range);
  const bright = { sees: 'bright', grayscale: false };
  if (light.level === 'magical_dark') {
    // Carried flame and ordinary Darkvision do nothing here.
    if (within(senses.magicNormal)) return bright;
    if (senses.throughMagic && within(senses.darkvision)) return { sees: 'dim', grayscale: true };
    return { sees: 'unseen', grayscale: false };
  }
  let ambient = light.level;
  for (const c of light.carried || []) {
    if (d <= c.bright) ambient = 'bright';
    else if (d <= c.bright + c.dim && ambient === 'dark') ambient = 'dim';
  }
  if (ambient === 'bright' || within(senses.darkNormal)) return bright;
  if (ambient === 'dim') return within(senses.darkvision) || senses.dimAsBright ? bright : { sees: 'dim', grayscale: false };
  return within(senses.darkvision) ? { sees: 'dim', grayscale: true } : { sees: 'unseen', grayscale: false };
}

/** Is a Perception check one the eyes do? Hearing and smell are untouched. */
export function reliesOnSight({ hearing = false, sense = null, feat = null } = {}) {
  if (hearing) return false;
  if (/^\s*(hear|smell|scent|touch|tremor)/i.test(String(sense || ''))) return false;
  return !/^\s*hound\b/i.test(String(feat || ''));
}

/** What the light does to one party member's sight-based Perception:
 *  { sees, effect: 'none' | 'disadvantage' | 'unseen', reason }. */
export async function perceptionLight({ characterId, sessionId = null, kind = 'player', id = null, distance = null }) {
  const light = await currentLight(characterId, sessionId);
  if (light.level === 'bright') return { sees: 'bright', effect: 'none', reason: null, light };
  const senses = await sensesFor(characterId, kind, id ?? characterId);
  const { sees, grayscale } = sightAt(senses, light, distance ?? 5);
  const effect = sees === 'bright' ? 'none' : sees === 'dim' ? 'disadvantage' : 'unseen';
  const reason = effect === 'disadvantage'
    ? `dim light${grayscale ? ' (darkness seen by Darkvision, in grayscale)' : ''}`
    : effect === 'unseen' ? 'too dark to see' : null;
  return { sees, grayscale, effect, reason, light };
}

// ── Carried light ───────────────────────────────────────────────────────────

async function partyCarries(characterId, itemName) {
  const row = await dbGet('SELECT inventory FROM characters WHERE id = ?', [characterId]);
  const inv = safeParse(row?.inventory, []);
  const wanted = itemName.toLowerCase();
  const alt = wanted.includes(', ') ? wanted.split(', ').reverse().join(' ') : wanted;
  const is = (n) => { const t = String(n || '').toLowerCase().replace(/\s*\(.*\)\s*$/, '').replace(/(torch|candle|lamp)(es|s)$/, '$1'); return t === wanted || t === alt; };
  for (const it of Array.isArray(inv) ? inv : []) {
    if (is(it?.name)) return true;
    if ((packContents(it?.name) || []).some((c) => is(c.name))) return true;
  }
  return false;
}

export async function setCarriedLight(characterId, key, on) {
  const state = await readState(characterId);
  const rest = state.carried.filter((k) => key && k !== key);
  state.carried = on && key ? [...rest, key] : rest;
  await writeState(characterId, state);
}

/** What a successful party cast changes about light and sight. */
export async function noteSpellLight(characterId, spellName, targetName = null) {
  const key = String(spellName || '').toLowerCase().trim();
  if (SPELL_SOURCES[key]) return setCarriedLight(characterId, SPELL_SOURCES[key], true);
  if (key !== 'darkvision') return null;
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [characterId]);
  const who = !targetName || isPlayerRef(targetName, pc?.name, pc?.nickname) ? pc?.name : targetName;
  if (!who) return null;
  const state = await readState(characterId);
  state.darkvision[String(who).toLowerCase()] = true;
  return writeState(characterId, state);
}

/** A long rest outlasts the Darkvision spell and every flame. */
export async function endLightOnLongRest(characterId) {
  const state = await readState(characterId);
  state.darkvision = {};
  state.carried = state.carried.filter((k) => k === 'continual_flame');
  await writeState(characterId, state);
}

/** The note for the DM when the player says they light or douse something. */
export function lightActionDirective(action) {
  const t = String(action || '');
  const what = /\b(torch|lantern|candle|lamp)(es|s)?\b/i.exec(t)?.[0];
  if (!what) return '';
  const source = LIGHT_SOURCES[lightSourceKey(what)].name;
  if (/\b(douse|put(s|ting)? out|snuff|extinguish|blow(s|ing)? out)\w*\b/i.test(t)) return `\n\n[LIGHT — system note: the player is putting out a light. Write [LIGHT_SOURCE: Source="${source}" End="true"].]`;
  if (/\b(light|lights|lit|ignite|ignites|kindle|kindles|strike|strikes)\b[^.!?]*\b(torch|lantern|candle|lamp)/i.test(t)) return `\n\n[LIGHT — system note: the player is lighting a ${source}. Write [LIGHT_SOURCE: Source="${source}"].]`;
  return '';
}

// ── The DM's block ──────────────────────────────────────────────────────────

const SEES_WORDS = {
  bright: 'sees clearly',
  dim: 'sees only dimly (sight Perception at disadvantage, passive −5)',
  unseen: 'sees NOTHING (sight Perception fails)',
};

function describeSight(senses, light) {
  const reach = Math.max(0, ...(light.carried || []).map((c) => c.bright));
  const near = sightAt(senses, light, 5);
  const parts = [`within ${reach || 5} ft ${SEES_WORDS[near.sees]}${near.grayscale ? ', in shades of gray' : ''}`];
  // Walk outward and say where their sight changes.
  const edges = [...new Set([senses.darkvision, senses.magicNormal, senses.darkNormal, ...(light.carried || []).flatMap((c) => [c.bright, c.bright + c.dim])])]
    .filter((e) => e >= (reach || 5)).sort((a, b) => a - b);
  let last = near;
  for (const e of edges) {
    const next = sightAt(senses, light, e + 1);
    if (next.sees === last.sees && next.grayscale === last.grayscale) continue;
    parts.push(`beyond ${e} ft ${SEES_WORDS[next.sees]}${next.grayscale ? ', in shades of gray' : ''}`);
    last = next;
  }
  return parts.join('; ');
}

/** Re-appended fresh each turn. '' while nothing is assigned or lit. */
export async function formatLightBlock(characterId, sessionId = null) {
  const light = await currentLight(characterId, sessionId);
  if (!light.assigned && !light.carried.length) return '';
  const party = [{ kind: 'player', id: characterId }];
  const comps = await dbAll("SELECT id FROM companions WHERE recruited_by_character_id = ? AND status = 'active'", [characterId]);
  for (const c of comps) party.push({ kind: 'companion', id: c.id });
  const { getPcPassive, getNpcCheckModifier } = await import('./rollRequestService.js');
  const lines = [];
  for (const p of party) {
    const senses = await sensesFor(characterId, p.kind, p.id);
    const sense = senses.darkvision ? `Darkvision ${senses.darkvision} ft` : 'no Darkvision';
    const extra = senses.from.length ? `; ${senses.from.join(', ')}` : '';
    let passive = null;
    try {
      passive = p.kind === 'player' ? await getPcPassive(characterId, 'Perception')
        : 10 + (await getNpcCheckModifier(senses.name, 'skill', 'Perception', characterId)).modifier;
    } catch { /* the sight line stands without a number */ }
    const near = sightAt(senses, light, 5);
    const now = passive == null ? '' : near.sees === 'unseen' ? ' Passive sight Perception: none.' : ` Passive Perception here: ${near.sees === 'dim' ? passive - DIM_PASSIVE_PENALTY : passive}.`;
    lines.push(`${senses.name} (${sense}${extra}): ${describeSight(senses, light)}.${now}`);
  }
  const carried = light.carried.length
    ? `Carried light: ${light.carried.map((c) => `${c.name} (bright ${c.bright} ft, dim ${c.dim} ft more)`).join(', ')}.`
    : 'No light is carried.';
  return `\n\n══════════════════════════════════════════════════════════════\n` +
    `LIGHT HERE (engine — narrate exactly this; never describe a dark room as bright)\n` +
    `══════════════════════════════════════════════════════════════\n` +
    `${light.name || 'This place'}: ${light.assigned ? `${LEVEL_WORDS[light.level]} (the room's own light)` : 'no light level assigned (treated as bright)'}.\n` +
    `${carried}\n${lines.join('\n')}\n` +
    `The engine applies these to the dice; do not add Disadvantage= for light yourself.\n`;
}

// ── Markers ─────────────────────────────────────────────────────────────────

registerMarkerHandler('ROOM_LIGHT', async (parsed, context) => {
  if (!context?.characterId) return null;
  try {
    const level = parsed?.Level ? String(parsed.Level).toLowerCase() : null;
    const state = await readState(context.characterId);
    const fail = (reason) => ({ type: 'room_light', success: false, reason });
    if (parsed?.Scene && parsed?.Room) {
      const roomKey = String(parsed.Room).trim();
      const row = await sceneRoom(Number(parsed.Scene), roomKey);
      if (!row) return fail(`no room "${roomKey}" in scene ${parsed.Scene}`);
      if (level) await dbRun('UPDATE scene_rooms SET light_level = ? WHERE scene_id = ? AND room_key = ?', [level, Number(parsed.Scene), roomKey]);
      state.here = { sceneId: Number(parsed.Scene), roomKey, name: row.label };
      await writeState(context.characterId, state);
      return { type: 'room_light', success: true, room: row.label, level: level || row.light_level };
    }
    if (!level) return fail('ROOM_LIGHT needs Level= (or Scene= and Room= of a stored room)');
    const linked = !parsed?.Place ? await fightRoom(context.sessionId) : null;
    if (linked) {
      await dbRun('UPDATE scene_rooms SET light_level = ? WHERE scene_id = ? AND room_key = ?', [level, linked.sceneId, linked.roomKey]);
      return { type: 'room_light', success: true, room: linked.roomKey, level };
    }
    let name = parsed?.Place ? String(parsed.Place).trim() : state.here?.name;
    if (!name) name = String((await dbGet('SELECT current_location FROM characters WHERE id = ?', [context.characterId]))?.current_location || '').trim() || 'this place';
    const key = roomKeyOf(name);
    await dbRun(
      `INSERT INTO room_lights (campaign_id, room_key, name, light_level) VALUES (?, ?, ?, ?)
       ON CONFLICT(campaign_id, room_key) DO UPDATE SET light_level = excluded.light_level, name = excluded.name`,
      [await campaignOf(context.characterId), key, name, level]);
    state.here = { key, name };
    await writeState(context.characterId, state);
    return { type: 'room_light', success: true, room: name, level };
  } catch (e) {
    console.error('[lightService] ROOM_LIGHT handler failed:', e.message);
    return null;
  }
});

registerMarkerHandler('LIGHT_SOURCE', async (parsed, context) => {
  if (!context?.characterId) return null;
  try {
    const raw = String(parsed?.Source || '').trim();
    const key = lightSourceKey(raw);
    const end = parsed?.End === true || /^(true|yes|1)$/i.test(String(parsed?.End || ''));
    if (end) {
      // No recognised source ("all") puts out everything.
      await setCarriedLight(context.characterId, key, false);
      return { type: 'light_source', success: true, ended: true, source: key ? LIGHT_SOURCES[key].name : 'every light' };
    }
    if (!key) return { type: 'light_source', success: false, reason: `unknown light source "${raw}"` };
    const src = LIGHT_SOURCES[key];
    if (src.spell) return { type: 'light_source', success: false, reason: `${src.name} comes from casting the spell (SPELL_CAST)` };
    if (!(await partyCarries(context.characterId, src.item))) {
      return { type: 'light_source', success: false, lightRefusal: true, reason: `the party carries no ${src.name}` };
    }
    await setCarriedLight(context.characterId, key, true);
    return { type: 'light_source', success: true, source: src.name };
  } catch (e) {
    console.error('[lightService] LIGHT_SOURCE handler failed:', e.message);
    return null;
  }
});
