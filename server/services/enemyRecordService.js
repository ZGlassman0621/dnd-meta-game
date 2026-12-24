/**
 * Met once, the same creature ever after (Q22; combat-systems-review, 2026-12-23).
 *
 * When a fight ends, every enemy in it is written down as it is: its wounds,
 * what it has spent, where it was and how it left. When a fight starts, anybody
 * on record who is there again comes as they are, whatever numbers were written
 * for them. Wounds mend as the party's do: a long rest's worth of hours, or
 * something somebody really did about them (ENEMY_HEALED), rolled here.
 *
 * Somebody with a name of their own is found wherever they turn up. "Bandit 2"
 * is only that bandit in the place that bandit was.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { registerHandler } from './markerPipeline.js';
import { lookupBestiaryFull, abilityMod } from './bestiaryLookupService.js';
import { absoluteHour, clockFor } from './healersKitService.js';
import { getEnemySlots, setEnemySlots } from './enemyEconomyService.js';
import { rollTending } from './campaignBuilder/serviceRules.js';
import { placeNow } from './meetingService.js';
import { currentChapter, peopleInChapter } from './campaignChapterService.js';

/** Hours of peace that amount to a long rest, as for the party. */
const LONG_REST = 8;
const base = (n) => String(n || '').replace(/\s+\d+$/, '').trim();
const hourNow = async (characterId) => { try { return absoluteHour(await clockFor(characterId)); } catch { return null; } };
/** "Bandit 2" and "Giant Rat" are kinds; "Captain Vosk" is somebody. */
export async function isSomebody(name) {
  return !/\s\d+$/.test(String(name)) && !(await lookupBestiaryFull(base(name)).catch(() => null)) && /^[A-Z]/.test(String(name));
}

async function npcIdOf(characterId, name) {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const chapter = await currentChapter(pc?.campaign_id);
  const p = chapter ? (await peopleInChapter(chapter.id)).find((x) => String(x.name).toLowerCase() === String(name).toLowerCase()) : null;
  return p?.npc_id ?? null;
}

/** Write down everybody in a fight that has just ended. */
export async function recordEnemies(sessionId, encounterSeq, characterId) {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const place = await placeNow(characterId);
  const hour = await hourNow(characterId);
  for (const e of await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq])) {
    const dead = e.status === 'dead' || Number(e.current_hp) <= 0 && e.out_reason !== 'unconscious';
    const spent = { ...(safeParse(e.spent_json, {}) || {}), slots: await getEnemySlots(e.id), ammo: safeParse(e.ammo_json, null), ac: e.armor_class, attack: e.attack_bonus, damage: e.damage_dice, dex: e.dex_mod };
    const values = [Number(e.max_hp), Math.max(0, Number(e.current_hp)), JSON.stringify(spent), dead ? 'dead' : 'alive', e.out_reason || e.status, hour, place];
    if (e.record_id) {
      await dbRun("UPDATE enemy_records SET max_hp = ?, current_hp = ?, spent_json = ?, state = ?, how_left = ?, seen_hour = ?, place = ?, healed_json = '[]' WHERE id = ?", [...values, e.record_id]);
      continue;
    }
    const r = await dbRun(`INSERT INTO enemy_records (max_hp, current_hp, spent_json, state, how_left, seen_hour, place, character_id, campaign_id, name, npc_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...values, characterId, pc?.campaign_id ?? null, e.name, await npcIdOf(characterId, e.name)]);
    await dbRun('UPDATE combat_enemies SET record_id = ? WHERE id = ?', [Number(r.lastInsertRowid), e.id]);
  }
}

/** Time alone: a long rest's worth of it since they were last seen mends everything. */
function rested(rec, hour) {
  return hour != null && rec.seen_hour != null && hour - rec.seen_hour >= LONG_REST;
}

/**
 * Before the rows of a new fight are made: put every listed enemy who is on
 * record back as they were. Returns { specs, back: [names], dead: [names] };
 * a named person on record as dead is taken off the list.
 */
export async function recallEnemies(characterId, specs, { places = true } = {}) {
  const hour = await hourNow(characterId);
  const place = await placeNow(characterId);
  const rows = await dbAll("SELECT * FROM enemy_records WHERE character_id = ? AND state IN ('alive', 'dead') ORDER BY id", [characterId]);
  const used = new Set();
  const out = []; const back = []; const dead = [];
  for (const s of specs) {
    const somebody = await isSomebody(s.name);
    const mine = (r) => !used.has(r.id) && (somebody
      ? String(r.name).toLowerCase() === s.name.toLowerCase()
      : places && r.state === 'alive' && r.place === place && place && base(r.name).toLowerCase() === base(s.name).toLowerCase());
    const rec = [...rows].reverse().find((r) => mine(r) && (somebody || r.name === s.name)) || rows.find(mine);
    if (!rec) { out.push(s); continue; }
    used.add(rec.id);
    if (rec.state === 'dead') { dead.push(s.name); continue; }
    const mended = rested(rec, hour);
    const spent = safeParse(rec.spent_json, {}) || {};
    back.push(s.name);
    out.push({ ...s, maxHp: rec.max_hp, armorClass: spent.ac ?? s.armorClass, attackBonus: spent.attack ?? s.attackBonus, damageDice: spent.damage ?? s.damageDice, dexMod: spent.dex ?? s.dexMod,
      recall: { id: rec.id, hp: mended ? rec.max_hp : Math.max(1, rec.current_hp), spent, mended } });
  }
  return { specs: out, back, dead };
}

/** After the rows exist: their wounds, and what they had used up. */
export async function applyRecall(rowId, recall) {
  if (!recall) return;
  const { slots, ammo } = recall.spent;
  const kept = recall.mended ? {} : Object.fromEntries(Object.entries(recall.spent).filter(([k]) => k === 'legendaryResistance'));
  await dbRun('UPDATE combat_enemies SET current_hp = ?, record_id = ?, spent_json = ?, ammo_json = ? WHERE id = ?', [recall.hp, recall.id, JSON.stringify(kept), ammo ? JSON.stringify(ammo) : null, rowId]);
  if (!recall.mended && slots && Object.keys(slots).length) await setEnemySlots(rowId, slots);
}

const HOW = {
  potion: () => { const r = roll(4, 2, { reason: 'an enemy drinks a healing potion' }); return r.total + 2; },
  spell: (block) => roll(8, 2, { reason: 'an enemy is healed by a spell' }).total + Math.max(0, abilityMod(block?.abilities?.wis ?? 10)),
  first_aid: () => rollTending().amount,
  // A short rest spends its own Hit Dice, half of them, as somebody who means to fight again would keep some.
  short_rest: (block) => { const m = String(block?.hitDice || '').match(/(\d+)d(\d+)/); if (!m) return 0; const n = Math.max(1, Math.floor(Number(m[1]) / 2)); return roll(Number(m[2]), n, { reason: 'an enemy takes a short rest' }).total + n * abilityMod(block.abilities?.con ?? 10); },
};

/** Somebody on record did something about their wounds since they were last seen; each way counts once. */
registerHandler('ENEMY_HEALED', async (parsed, context) => {
  if (!context?.characterId) return null;
  const no = (reason) => ({ type: 'enemy_healed', success: false, reason });
  const name = String(parsed?.Enemy || '').trim();
  const how = String(parsed?.How || '').trim().toLowerCase().replace(/[\s-]+/g, '_').replace(/^healing_|^rest$/, (m) => (m === 'rest' ? 'short_rest' : ''));
  if (!HOW[how]) return no('ENEMY_HEALED needs How= potion, spell, first_aid or short_rest');
  const rec = await dbGet("SELECT * FROM enemy_records WHERE character_id = ? AND state = 'alive' AND LOWER(name) = LOWER(?) ORDER BY id DESC LIMIT 1", [context.characterId, name]);
  if (!rec) return no(`${name} is not on record from an earlier fight`);
  const done = safeParse(rec.healed_json, []) || [];
  if (done.some((d) => d.how === how)) return no(`${name} has had that since they were last seen`);
  const hour = await hourNow(context.characterId);
  if (['first_aid', 'short_rest'].includes(how) && !(hour != null && rec.seen_hour != null && hour - rec.seen_hour >= 1)) return no('there has not been the hour that takes');
  if (rec.current_hp >= rec.max_hp) return no(`${name} is not hurt`);
  const block = await lookupBestiaryFull(base(name)).catch(() => null);
  const got = Math.max(0, HOW[how](block));
  await dbRun('UPDATE enemy_records SET current_hp = MIN(max_hp, current_hp + ?), healed_json = ? WHERE id = ?', [got, JSON.stringify([...done, { how, hour }]), rec.id]);
  return { type: 'enemy_healed', success: true, enemy: rec.name, how };
});

export default { recordEnemies, recallEnemies, applyRecall, isSomebody };
