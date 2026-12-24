/**
 * What somebody leaves behind (LQ18, loot-systems-review). Gear and coin stay on the body, wherever it fell. What is in
 * a bank, or held by deed, goes to whoever was named. Titles, debts, allies and enemies go to the heir
 * whatever anybody says. Nobody has both the dead hero's goods and a new hero's purse.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { moveCoin, norm, packOf, purse, savePack, sceneOf } from './lootLedgerService.js';
import { no } from './lootRollService.js';
import { coinWords } from './campaignBuilder/serviceRules.js';

const ok = (o) => ({ type: 'loot', success: true, house: true, ...o });
const add = (scene, kind, name, cp = 0, more = {}) => dbRun('INSERT INTO estate_assets (campaign_id, character_id, kind, name, value_cp, detail_json, state, from_character_id, since_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  [scene.campaignId, scene.pc.id, kind, name, cp, JSON.stringify(more.detail || {}), more.state || 'held', more.from ?? null, scene.day]);
export const assetsOf = (characterId) => dbAll("SELECT * FROM estate_assets WHERE character_id = ? AND state = 'held' ORDER BY id", [characterId]);
const KEEP = /bastion|stronghold|keep\b|tower|castle|fort/i;
const SAID = { property: 'It is theirs by deed', bastion: 'It is theirs by deed, with its people to pay', title: 'The title is theirs', debt: 'The debt is on record', ally: 'It is remembered that they are owed', enemy: 'It is on record who has it in for them' };

registerHandler('ESTATE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const scene = await sceneOf(context.characterId);
  const what = String(parsed.What).trim();
  const cp = Math.round((Number(parsed.Gold) || 0) * 100);
  if (parsed.Do === 'kin') {
    await dbRun('UPDATE characters SET next_of_kin = ? WHERE id = ?', [what.slice(0, 120), scene.pc.id]);
    return ok({ fact: `${what} is named next of kin now: what is banked or held by deed would go to them.` });
  }
  if (parsed.Do === 'bank' || parsed.Do === 'withdraw') {
    if (cp <= 0) return no('say how much (Gold=)');
    const { placeNow } = await import('./worldAdditionService.js');
    const at = await placeNow(scene.campaignId);
    if (at && !['city', 'town'].includes(at.rank)) return no('there is no bank in a place this size');
    const row = (await assetsOf(scene.pc.id)).find((a) => a.kind === 'bank');
    if (parsed.Do === 'bank') {
      if (!(await moveCoin('characters', scene.pc.id, -cp))) return no(`the player does not have ${coinWords(cp)}`);
      if (row) await dbRun('UPDATE estate_assets SET value_cp = value_cp + ? WHERE id = ?', [cp, row.id]); else await add(scene, 'bank', what, cp);
    } else {
      if (!row || !Number((await dbRun('UPDATE estate_assets SET value_cp = value_cp - ? WHERE id = ? AND value_cp >= ?', [cp, row.id, cp])).changes)) return no(`there is only ${coinWords(row?.value_cp || 0)} in the bank`);
      await moveCoin('characters', scene.pc.id, cp);
    }
    return ok({ fact: `${coinWords(cp)} ${parsed.Do === 'bank' ? 'is in the bank' : 'is out of the bank'}. The bank holds ${coinWords((await assetsOf(scene.pc.id)).find((a) => a.kind === 'bank')?.value_cp || 0)} for them.` });
  }
  if (parsed.Do === 'recover') return recoverBody(scene, what);
  const kind = parsed.Do === 'own' ? (KEEP.test(what) ? 'bastion' : 'property') : parsed.Do;
  if ((await assetsOf(scene.pc.id)).some((a) => a.kind === kind && norm(a.name) === norm(what))) return no('that is on record already');
  await add(scene, kind, what.slice(0, 200), cp);
  return ok({ fact: `${SAID[kind]}: ${what}.` });
});

/** The dead of this story whose things nobody has fetched. */
const fallen = async (scene) => dbAll("SELECT c.* FROM characters c WHERE c.is_dead = 1 AND (c.id = ? OR c.id = (SELECT heir_of FROM characters WHERE id = ?)) AND NOT EXISTS (SELECT 1 FROM estate_assets a WHERE a.kind = 'body' AND a.from_character_id = c.id)", [scene.pc.id, scene.pc.id]);
async function recoverBody(scene, what) {
  const dead = (await fallen(scene)).find((c) => norm(what).includes(norm(c.name).split(' ')[0])) || (await fallen(scene))[0];
  if (!dead) return no('nobody of theirs lies waiting to be brought back');
  if (dead.id !== scene.pc.id && dead.current_location && scene.placeName && norm(dead.current_location) !== norm(scene.placeName)) return no(`${dead.name} fell at ${dead.current_location}, and lies there still`);
  await add(scene, 'body', dead.name, 0, { from: dead.id });
  if (dead.id !== scene.pc.id) { const got = await handOver(dead, scene.pc.id); return ok({ fact: `${dead.name}'s body is found and brought away, and with it: ${got}.` }); }
  return ok({ fact: `${dead.name}'s body is brought away. What they carried is kept for whoever comes after them.` });
}
/** The dead one's pack and purse to the heir, whole. The heir's own starting purse is not added to it: no double wealth. */
async function handOver(dead, heirId) {
  const cp = await purse(dead.id);
  const pack = await packOf(dead.id);
  const own = await purse(heirId);
  if (cp > 0) { await moveCoin('characters', dead.id, -cp); await moveCoin('characters', heirId, Math.max(0, cp - own)); }
  const mine = await packOf(heirId);
  for (const i of pack) { const s = mine.find((m) => norm(m.name) === norm(i.name) && !m.loot_id && !i.loot_id && !i.notches && !m.notches); if (s) s.quantity = (Number(s.quantity) || 1) + (Number(i.quantity) || 1); else mine.push(i); }
  await savePack(heirId, mine); await savePack(dead.id, []);
  const theirs = Number(dead.party_cp) || 0;
  await dbRun("UPDATE characters SET equipment = '{}', party_cp = 0 WHERE id = ?", [dead.id]);
  if (theirs) await dbRun('UPDATE characters SET party_cp = party_cp + ? WHERE id = ?', [theirs, heirId]);
  await dbRun("UPDATE loot_items SET character_id = ? WHERE character_id = ? AND state = 'held'", [heirId, dead.id]);
  return [pack.length ? pack.map((i) => i.name).join(', ') : '', cp ? coinWords(cp) : ''].filter(Boolean).join('; ') || 'nothing of worth';
}

/**
 * The next hero takes up after the last (one world for every hero). Returns what passed and what did not, with why.
 * A death tax is a proposal (section G2) and none is taken.
 */
export async function passOn(deadId, heirId) {
  const dead = await dbGet('SELECT * FROM characters WHERE id = ?', [deadId]);
  const heir = await dbGet('SELECT * FROM characters WHERE id = ?', [heirId]);
  if (!dead || !heir) return { success: false, reason: 'both heroes have to be on record' };
  if (!dead.is_dead) return { success: false, reason: `${dead.name} is not dead` };
  if (Number(deadId) === Number(heirId) || heir.is_dead) return { success: false, reason: `${heir.name} cannot be the heir` };
  if (heir.heir_of != null) return { success: false, reason: `${heir.name} is an heir already` };
  if (await dbGet('SELECT 1 AS ok FROM characters WHERE heir_of = ?', [deadId])) return { success: false, reason: `${dead.name} has an heir already` };
  await dbRun('UPDATE characters SET heir_of = ? WHERE id = ? AND heir_of IS NULL', [deadId, heirId]);
  const scene = await sceneOf(heirId);
  const late = (await sceneOf(deadId)).day;
  const passed = []; const kept = [];
  const kin = String(dead.next_of_kin || '').trim();
  const named = !kin || norm(kin).includes(norm(heir.name).split(' ')[0]) || norm(heir.name).includes(norm(kin));
  for (const a of await assetsOf(deadId)) {
    if (a.kind === 'body') continue;
    if (['bank', 'property', 'bastion'].includes(a.kind) && !named) { kept.push({ name: a.name, why: `${kin} was named, not ${heir.name}` }); continue; }
    // A bastion with no orders for as many weeks as its lord had levels is left and looted.
    if (a.kind === 'bastion' && scene.day - late > 7 * (Number(dead.level) || 1)) { await dbRun("UPDATE estate_assets SET state = 'lost' WHERE id = ?", [a.id]); kept.push({ name: a.name, why: 'it stood too long without orders; its people have gone, and taken what they could' }); continue; }
    if (!Number((await dbRun("UPDATE estate_assets SET state = 'passed' WHERE id = ? AND state = 'held'", [a.id])).changes)) continue;
    await add(scene, a.kind, a.name, a.value_cp, { from: deadId, detail: safeParse(a.detail_json, {}) });
    passed.push({ kind: a.kind, name: a.name, cp: a.value_cp });
  }
  // Only what was brought away from where they fell.
  const body = await dbGet("SELECT id FROM estate_assets WHERE kind = 'body' AND from_character_id = ?", [deadId]);
  let gear = null;
  if (body) gear = await handOver(dead, heirId); else kept.push({ name: `what ${dead.name} carried`, why: `it lies with the body${dead.current_location ? `, at ${dead.current_location}` : ''}` });
  return { success: true, heir: heir.name, passed, gear, kept };
}

const GOES = { bank: 'in the bank; goes to next of kin', property: 'by deed; goes to next of kin', bastion: 'by deed; goes to next of kin', title: 'goes to whoever comes after', debt: 'a debt; goes to whoever comes after', ally: 'owed to them; goes to whoever comes after', enemy: 'an enemy; goes to whoever comes after' };
/** For the sheet: what is theirs, who it goes to, and which dead heroes nobody has taken up after. */
export async function estateOf(characterId) {
  const pc = await dbGet('SELECT id, is_dead, heir_of, next_of_kin FROM characters WHERE id = ?', [characterId]);
  if (!pc) return null;
  const free = pc.heir_of == null && !pc.is_dead;
  return {
    nextOfKin: pc.next_of_kin || '', heirOf: pc.heir_of == null ? null : (await dbGet('SELECT name FROM characters WHERE id = ?', [pc.heir_of]))?.name || null,
    assets: (await assetsOf(characterId)).filter((a) => a.kind !== 'body').map((a) => ({ id: a.id, name: a.name, cp: a.value_cp, says: GOES[a.kind] || a.kind })),
    dead: free ? await dbAll('SELECT id, name FROM characters d WHERE d.is_dead = 1 AND NOT EXISTS (SELECT 1 FROM characters h WHERE h.heir_of = d.id) ORDER BY id DESC', []) : [],
  };
}

/** For the live block. */
export async function estateLines(characterId) {
  const pc = await dbGet('SELECT next_of_kin, heir_of FROM characters WHERE id = ?', [characterId]);
  const words = { bank: (a) => `${coinWords(a.value_cp)} in the bank (${a.name})`, debt: (a) => `owes: ${a.name}${a.value_cp ? `, ${coinWords(a.value_cp)}` : ''}`, ally: (a) => `owed to them: ${a.name}`, enemy: (a) => `an enemy: ${a.name}` };
  const rows = (await assetsOf(characterId)).filter((a) => a.kind !== 'body');
  const out = rows.length ? [`On record as the player's: ${rows.map((a) => (words[a.kind] ? words[a.kind](a) : a.name)).join('; ')}.`] : [];
  if (pc?.next_of_kin) out.push(`Next of kin: ${pc.next_of_kin}.`);
  const last = pc?.heir_of != null && await dbGet("SELECT name, current_location FROM characters WHERE id = ? AND NOT EXISTS (SELECT 1 FROM estate_assets WHERE kind = 'body' AND from_character_id = ?)", [pc.heir_of, pc.heir_of]);
  if (last) out.push(`${last.name}, whose heir the player is, still lies${last.current_location ? ` at ${last.current_location}` : ' where they fell'}, with everything they carried.`);
  return out;
}
export default { passOn, assetsOf, estateLines };
