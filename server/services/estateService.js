/**
 * What somebody leaves behind (LQ18, loot-systems-review). Gear and coin stay on the body, wherever it fell. What is in
 * a bank, or held by deed, goes to whoever was named. Titles, debts, allies and enemies go to the heir
 * whatever anybody says. Nobody has both the dead hero's goods and a new hero's purse.
 *
 * Banked money and deeds owe a death fee to a named official (Zach, 2026-12-24). Until the heir settles it by paying,
 * talking it down, slipping the assets past them or owing a favor, those assets are under seal. The claim is kept as
 * a debt whose detail names the official. Nothing physically carried is taxed.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { moveCoin, norm, packOf, purse, savePack, sceneOf } from './lootLedgerService.js';
import { check, no, settles } from './lootRollService.js';
import { DEATH_FEE } from '../data/lootRules.js';
import { pick } from '../utils/rng.js';
import { coinWords } from './campaignBuilder/serviceRules.js';
import { getXPForLevel, getXPToNextLevel } from '../config/levelProgression.js';
import { heirLevel } from '../../client/src/data/heirRules.js';

const ok = (o) => ({ type: 'loot', success: true, house: true, ...o });
const add = (scene, kind, name, cp = 0, more = {}) => dbRun('INSERT INTO estate_assets (campaign_id, character_id, kind, name, value_cp, detail_json, state, from_character_id, since_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  [scene.campaignId, scene.pc.id, kind, name, cp, JSON.stringify(more.detail || {}), more.state || 'held', more.from ?? null, scene.day]);
export const assetsOf = (characterId) => dbAll("SELECT * FROM estate_assets WHERE character_id = ? AND state = 'held' ORDER BY id", [characterId]);
const TAXED = ['bank', 'property', 'bastion'];
const detailOf = (a) => safeParse(a?.detail_json, {}) || {};
const feesOf = async (characterId) => (await assetsOf(characterId)).filter((a) => detailOf(a).levy);
const openBank = async (characterId) => (await assetsOf(characterId)).find((a) => a.kind === 'bank' && !detailOf(a).sealed);
const OFFICIALS = ['Aldous Penhallow', 'Maera Quist', 'Berrin Stoke', 'Ilsabet Crane', 'Teodric Vane', 'Oona Marrack', 'Gideon Ashby', 'Petronel Wick'];
const officeFor = (names) => (/temple|shrine|church|abbey/i.test(names) ? 'temple reeve' : /guild|counting|exchange|company/i.test(names) ? 'guild assessor' : 'magistrate');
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
    const row = await openBank(scene.pc.id);
    if (parsed.Do === 'bank') {
      if (!(await moveCoin('characters', scene.pc.id, -cp))) return no(`the player does not have ${coinWords(cp)}`);
      if (row) await dbRun('UPDATE estate_assets SET value_cp = value_cp + ? WHERE id = ?', [cp, row.id]); else await add(scene, 'bank', what, cp);
    } else {
      if (!row || !Number((await dbRun('UPDATE estate_assets SET value_cp = value_cp - ? WHERE id = ? AND value_cp >= ?', [cp, row.id, cp])).changes)) {
        const due = (await feesOf(scene.pc.id))[0];
        return no(`there is only ${coinWords(row?.value_cp || 0)} in the bank free to draw${due ? `; what was inherited is under seal until ${detailOf(due).levy.official}, the ${detailOf(due).levy.office}, is satisfied` : ''}`);
      }
      await moveCoin('characters', scene.pc.id, cp);
    }
    return ok({ fact: `${coinWords(cp)} ${parsed.Do === 'bank' ? 'is in the bank' : 'is out of the bank'}. The bank holds ${coinWords((await openBank(scene.pc.id))?.value_cp || 0)} for them to draw on.` });
  }
  if (parsed.Do === 'recover') return recoverBody(scene, what);
  if (parsed.Do === 'fee') return settleFee(context, scene, String(parsed.How || ''), what);
  const kind = parsed.Do === 'own' ? (KEEP.test(what) ? 'bastion' : 'property') : parsed.Do;
  if ((await assetsOf(scene.pc.id)).some((a) => a.kind === kind && norm(a.name) === norm(what))) return no('that is on record already');
  await add(scene, kind, what.slice(0, 200), cp);
  return ok({ fact: `${SAID[kind]}: ${what}.` });
});

/** The claim is met, one way or another. With none left open, the seal comes off and the bank is one account again. */
async function release(characterId, feeId) {
  if (!Number((await dbRun("UPDATE estate_assets SET state = 'passed' WHERE id = ? AND state = 'held'", [feeId])).changes)) return false;
  if ((await feesOf(characterId)).length) return true;
  for (const a of await assetsOf(characterId)) {
    const { sealed, ...rest } = detailOf(a);
    if (sealed) await dbRun('UPDATE estate_assets SET detail_json = ? WHERE id = ?', [JSON.stringify(rest), a.id]);
  }
  const [first, ...more] = (await assetsOf(characterId)).filter((a) => a.kind === 'bank');
  for (const a of more) {
    await dbRun('UPDATE estate_assets SET value_cp = value_cp + ? WHERE id = ?', [a.value_cp, first.id]);
    await dbRun("UPDATE estate_assets SET state = 'passed', value_cp = 0 WHERE id = ?", [a.id]);
  }
  return true;
}
const mark = (fee, more) => dbRun('UPDATE estate_assets SET detail_json = ? WHERE id = ?', [JSON.stringify({ levy: { ...detailOf(fee).levy, ...more } }), fee.id]);

/** ESTATE Do="fee": how the heir deals with the official. What= says what was agreed, and is the favor when one is owed. */
async function settleFee(context, scene, how, what) {
  const fee = (await feesOf(scene.pc.id))[0];
  if (!fee) return no('no death fee is owing');
  const { official, office, caught, argued } = detailOf(fee).levy;
  const who = `${official}, the ${office}`;
  const { placeNow } = await import('./worldAdditionService.js');
  const at = await placeNow(scene.campaignId);
  if (at && !['city', 'town'].includes(at.rank)) return no(`${who}, sits in a town or a city, and nothing can be settled from here`);
  if (how === 'pay') {
    const banked = (await assetsOf(scene.pc.id)).filter((a) => a.kind === 'bank').sort((a, b) => Number(!!detailOf(b).sealed) - Number(!!detailOf(a).sealed));
    const inBank = banked.reduce((n, a) => n + a.value_cp, 0);
    const own = await purse(scene.pc.id);
    if (inBank + own < fee.value_cp) return no(`the bank and the purse together hold ${coinWords(inBank + own)}, and ${who}, is owed ${coinWords(fee.value_cp)}`);
    let due = fee.value_cp;
    for (const a of banked) {
      const take = Math.min(due, a.value_cp);
      if (take) await dbRun('UPDATE estate_assets SET value_cp = value_cp - ? WHERE id = ?', [take, a.id]);
      due -= take;
    }
    if (due) await moveCoin('characters', scene.pc.id, -due);
    await release(scene.pc.id, fee.id);
    const left = (await openBank(scene.pc.id))?.value_cp || 0;
    return ok({ paidCp: fee.value_cp, fact: `${who}, is paid ${coinWords(fee.value_cp)}${fee.value_cp > due ? due ? `, ${coinWords(fee.value_cp - due)} of it from the bank and ${coinWords(due)} from the purse` : ', out of the banked money' : ' from the purse'}. The seal is off: what was inherited is theirs to use. With that already taken, the bank holds ${coinWords(left)} for them.` });
  }
  if (how === 'favor') {
    await release(scene.pc.id, fee.id);
    await add(scene, 'debt', `a favor owed to ${who}: ${what}`.slice(0, 200));
    return ok({ fact: `${who}, lets the fee go for a favor owed: ${what}. It is on record as a debt. The seal is off.` });
  }
  if (how !== 'negotiate' && how !== 'smuggle') return no('the fee is paid, argued down, slipped past or traded for a favor: How="pay|negotiate|smuggle|favor"');
  if (caught) return no(`${official} has caught them at it once and will hear of nothing but the sum or a favor`);
  if (how === 'negotiate' && argued) return no(`${official} has given their answer on the sum and will not reopen it`);
  const talk = how === 'negotiate';
  const asked = await check(context, { player: true, id: scene.pc.id, name: scene.pc.name }, { name: talk ? 'Persuasion' : 'Deception', dc: talk ? DEATH_FEE.negotiateDc : DEATH_FEE.smuggleDc,
    effect: { kind: talk ? 'fee_talk' : 'fee_smuggle', fee: fee.id }, why: talk ? `The sum is put to ${official}` : `Papers are moved under ${official}'s nose` });
  if (asked.success && talk) await mark(fee, { argued: true });
  return asked;
}
const feeRow = (context, id) => feesOf(context.characterId).then((all) => all.find((a) => a.id === id));
const told = (f, plain) => ({ fact: f, tell: { what: f, plain } });
settles('fee_talk', async ({ context, effect, made }) => {
  const fee = await feeRow(context, effect.fee);
  if (!fee) return { fact: 'The fee was settled already.' };
  const { official } = detailOf(fee).levy;
  if (!made) return told(`${official} has already written the figure into the register that others audit, and will not move it. ${coinWords(fee.value_cp)} is still owed; they may pay it or owe a favor.`, `${official} will not move: the figure is in the register.`);
  const cp = Math.round(fee.value_cp * (1 - DEATH_FEE.negotiateCut));
  await dbRun('UPDATE estate_assets SET value_cp = ? WHERE id = ?', [cp, fee.id]);
  return told(`${official} is brought to take ${coinWords(cp)} instead. It is still to be paid (ESTATE Do="fee" How="pay").`, `${official} agrees to take ${coinWords(cp)}. It is still to be paid.`);
});
settles('fee_smuggle', async ({ context, effect, made }) => {
  const fee = await feeRow(context, effect.fee);
  if (!fee) return { fact: 'The fee was settled already.' };
  const { official, office } = detailOf(fee).levy;
  if (made) {
    await release(context.characterId, fee.id);
    return told(`The money and papers are out from under ${official}'s hand before anybody compares the ledgers. No fee is paid, and the seal is off.`, `It is out before ${official} is any the wiser.`);
  }
  await mark(fee, { caught: true });
  await add(await sceneOf(context.characterId), 'enemy', `${official}, the ${office}, who caught them moving a dead hero's assets`);
  return told(`A clerk matches the seal on the papers against the register, and ${official} knows what was tried. ${coinWords(fee.value_cp)} is still owed, the seal stays, and ${official} will not forget it.`, `${official} has caught you at it.`);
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

/** Who an heir may have been to the hero before them (level-up-systems-review LQ6). */
export const CONNECTIONS = { companion: 'travelled with them', known: 'somebody they had met', unmet: 'somebody who had not come into the story yet', kin: 'family or a friend' };
const firstName = (n) => norm(n).split(' ')[0];
/** { words, npcId, companionId } or { error }. Without a connection the two are simply on record as one after the other. */
async function tieOf(dead, heir, { connection, words, personId } = {}) {
  if (!connection) return { words: null, npcId: null };
  if (!CONNECTIONS[connection]) return { error: 'that is not a way to have known somebody' };
  const said = String(words || '').replace(/[[\]{}<>]/g, '').trim().slice(0, 400);
  if (['companion', 'known'].includes(connection)) {
    const list = await peopleOf(dead.id);
    const who = list[connection === 'companion' ? 'companions' : 'people'].find((p) => p.npcId === Number(personId));
    if (!who) return { error: connection === 'companion' ? `nobody by that name travelled with ${dead.name}` : `${dead.name} never met anybody by that name` };
    if (firstName(who.name) !== firstName(heir.name)) return { error: `${who.name} has to be made under their own name, and this is ${heir.name}` };
    return { words: `${heir.name} ${CONNECTIONS[connection]}${said ? `. ${said}` : ''}`, npcId: who.npcId, companionId: who.companionId ?? null };
  }
  if (said.length < 8) return { error: `say who ${heir.name} was to ${dead.name}` };
  return { words: `${heir.name}, ${CONNECTIONS[connection]}. ${said}`, npcId: null };
}
/** Who the dead hero travelled with and who they had met: only what the player knows. */
async function peopleOf(deadId) {
  const companions = (await dbAll("SELECT c.id, c.npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status IN ('active', 'away') ORDER BY n.name", [deadId])).map((c) => ({ companionId: Number(c.id), npcId: Number(c.npc_id), name: c.name }));
  const met = await dbAll("SELECT r.npc_id, n.name FROM npc_relationships r JOIN npcs n ON n.id = r.npc_id WHERE r.character_id = ? AND r.first_met_date IS NOT NULL AND COALESCE(n.lifecycle_status, 'alive') = 'alive' ORDER BY n.name", [deadId]);
  return { companions, people: met.filter((m) => !companions.some((c) => c.npcId === Number(m.npc_id))).map((m) => ({ npcId: Number(m.npc_id), name: m.name })) };
}
const hasPlayed = async (id) => !!(await dbGet('SELECT 1 AS ok FROM dm_sessions WHERE character_id = ? LIMIT 1', [id]));
/**
 * The level a new heir begins at (`heirRules.js`: the hero before them, moved by the heir's age and experience). They
 * are made at level 1 in the creator like anybody, and take each level after it on the level-up page, with every choice
 * and the player's own hit dice.
 */
async function beginsAt(dead, heir, level) {
  if (await hasPlayed(heir.id)) return null; // a hero of their own already
  if (level <= (Number(heir.level) || 1)) return null;
  await dbRun('UPDATE characters SET heir_level = ?, experience = MAX(COALESCE(experience, 0), ?), experience_to_next_level = ? WHERE id = ?', [level, getXPForLevel(level), getXPToNextLevel(Number(heir.level) || 1), heir.id]);
  return level;
}

/**
 * The next hero takes up after the last (one world for every hero). Returns what passed and what did not, with why,
 * and the death fee claimed on what was banked or held by deed.
 */
export async function passOn(deadId, heirId, link = {}) {
  const dead = await dbGet('SELECT * FROM characters WHERE id = ?', [deadId]);
  const heir = await dbGet('SELECT * FROM characters WHERE id = ?', [heirId]);
  if (!dead || !heir) return { success: false, reason: 'both heroes have to be on record' };
  if (!dead.is_dead) return { success: false, reason: `${dead.name} is not dead` };
  if (Number(deadId) === Number(heirId) || heir.is_dead) return { success: false, reason: `${heir.name} cannot be the heir` };
  if (heir.heir_of != null) return { success: false, reason: `${heir.name} is an heir already` };
  if (await dbGet('SELECT 1 AS ok FROM characters WHERE heir_of = ?', [deadId])) return { success: false, reason: `${dead.name} has an heir already` };
  const tied = await tieOf(dead, heir, link);
  if (tied.error) return { success: false, reason: tied.error };
  const starts = heirLevel(dead.level, link.age || 'prime', link.experience || 'seasoned');
  if (starts == null) return { success: false, reason: 'that is not an age, or not an amount of fighting' };
  await dbRun('UPDATE characters SET heir_of = ?, heir_connection = ?, heir_npc_id = ? WHERE id = ? AND heir_of IS NULL', [deadId, tied.words, tied.npcId, heirId]);
  const level = await beginsAt(dead, heir, starts);
  // Somebody who travelled with the last hero is the hero now: nobody else plays them.
  if (tied.companionId) await dbRun("UPDATE companions SET status = 'departed', dismissed_at = CURRENT_TIMESTAMP, dismissed_reason = 'the player plays them now' WHERE id = ?", [tied.companionId]);
  const scene = await sceneOf(heirId);
  const late = (await sceneOf(deadId)).day;
  const passed = []; const kept = [];
  let taxed = 0;
  const kin = String(dead.next_of_kin || '').trim();
  const named = !kin || norm(kin).includes(norm(heir.name).split(' ')[0]) || norm(heir.name).includes(norm(kin));
  for (const a of await assetsOf(deadId)) {
    if (a.kind === 'body') continue;
    // A claim on the estate stays with the estate it is made against.
    if ((TAXED.includes(a.kind) || detailOf(a).levy) && !named) { kept.push({ name: a.name, why: `${kin} was named, not ${heir.name}` }); continue; }
    // A bastion with no orders for as many weeks as its lord had levels is left and looted.
    if (a.kind === 'bastion' && scene.day - late > 7 * (Number(dead.level) || 1)) { await dbRun("UPDATE estate_assets SET state = 'lost' WHERE id = ?", [a.id]); kept.push({ name: a.name, why: 'it stood too long without orders; its people have gone, and taken what they could' }); continue; }
    if (!Number((await dbRun("UPDATE estate_assets SET state = 'passed' WHERE id = ? AND state = 'held'", [a.id])).changes)) continue;
    const taxable = TAXED.includes(a.kind) && a.value_cp > 0;
    if (taxable) taxed += a.value_cp;
    await add(scene, a.kind, a.name, a.value_cp, { from: deadId, detail: taxable ? { ...detailOf(a), sealed: true } : detailOf(a) });
    passed.push({ kind: a.kind, name: a.name, cp: a.value_cp });
  }
  // A deed with no value on record has nothing to take a tenth of.
  let fee = null;
  const cp = Math.round(taxed * DEATH_FEE.rate);
  if (cp > 0) {
    const official = pick(OFFICIALS, 'who holds the death register');
    const office = officeFor(passed.filter((x) => TAXED.includes(x.kind)).map((x) => x.name).join(' '));
    await add(scene, 'debt', `the death fee on ${dead.name}'s estate, owed to ${official}, the ${office}`, cp, { from: deadId, detail: { levy: { official, office, dead: dead.name } } });
    fee = { cp, official, office };
  } else {
    // Nothing new is claimed: anything still marked sealed with no claim behind it is free.
    for (const a of await assetsOf(heirId)) {
      const { sealed, ...rest } = detailOf(a);
      if (sealed && !(await feesOf(heirId)).length) await dbRun('UPDATE estate_assets SET detail_json = ? WHERE id = ?', [JSON.stringify(rest), a.id]);
    }
  }
  // Only what was brought away from where they fell.
  const body = await dbGet("SELECT id FROM estate_assets WHERE kind = 'body' AND from_character_id = ?", [deadId]);
  let gear = null;
  if (body) gear = await handOver(dead, heirId); else kept.push({ name: `what ${dead.name} carried`, why: `it lies with the body${dead.current_location ? `, at ${dead.current_location}` : ''}` });
  return { success: true, heir: heir.name, passed, gear, kept, fee, level };
}

const GOES = { bank: 'in the bank; goes to next of kin', property: 'by deed; goes to next of kin', bastion: 'by deed; goes to next of kin', title: 'goes to whoever comes after', debt: 'a debt; goes to whoever comes after', ally: 'owed to them; goes to whoever comes after', enemy: 'an enemy; goes to whoever comes after' };
/** For the sheet: what is theirs, who it goes to, and which dead heroes nobody has taken up after. */
export async function estateOf(characterId) {
  const pc = await dbGet('SELECT id, is_dead, heir_of, next_of_kin FROM characters WHERE id = ?', [characterId]);
  if (!pc) return null;
  const free = pc.heir_of == null && !pc.is_dead;
  return {
    nextOfKin: pc.next_of_kin || '', fresh: !(await hasPlayed(characterId)), // only a hero never played is given levels to take
    heirOf: pc.heir_of == null ? null : (await dbGet('SELECT name FROM characters WHERE id = ?', [pc.heir_of]))?.name || null,
    assets: (await assetsOf(characterId)).filter((a) => a.kind !== 'body').map((a) => ({ id: a.id, name: a.name, cp: a.value_cp, says: detailOf(a).levy ? 'owed before what was inherited can be used; settle it in play' : detailOf(a).sealed ? 'under seal until the death fee is settled' : GOES[a.kind] || a.kind })),
    dead: free ? await Promise.all((await dbAll('SELECT id, name, level FROM characters d WHERE d.is_dead = 1 AND NOT EXISTS (SELECT 1 FROM characters h WHERE h.heir_of = d.id) ORDER BY id DESC', [])).map(async (d) => ({ id: d.id, name: d.name, level: Number(d.level) || 1, ...await peopleOf(d.id) }))) : [],
  };
}

/** For the live block. */
export async function estateLines(characterId) {
  const pc = await dbGet('SELECT next_of_kin, heir_of FROM characters WHERE id = ?', [characterId]);
  const words = { bank: (a) => `${coinWords(a.value_cp)} in the bank (${a.name})`, debt: (a) => `owes: ${a.name}${a.value_cp ? `, ${coinWords(a.value_cp)}` : ''}`, ally: (a) => `owed to them: ${a.name}`, enemy: (a) => `an enemy: ${a.name}` };
  const rows = (await assetsOf(characterId)).filter((a) => a.kind !== 'body' && !detailOf(a).levy);
  const said = (a) => `${words[a.kind] ? words[a.kind](a) : a.name}${detailOf(a).sealed ? ' [under seal]' : ''}`;
  const out = rows.length ? [`On record as the player's: ${rows.map(said).join('; ')}.`] : [];
  for (const f of await feesOf(characterId)) {
    const { official, office, dead, caught, argued } = detailOf(f).levy;
    out.push(`${official}, the ${office}, claims a death fee of ${coinWords(f.value_cp)} on what came from ${dead}, and holds it under seal until satisfied. ${official} is a person to be talked with in a town or city: the player may pay, argue the sum down, slip it past them, or owe them a favor, and each happens ONLY by [ESTATE: Do="fee" How="pay|negotiate|smuggle|favor" What="..."]. When they argue or try to slip it past, write How="negotiate" or "smuggle" and stop there: the engine asks that roll itself, so never ask for it yourself, and never name a lower sum or waive any of it unless the record here shows it.${argued ? ' Their answer on the sum is given.' : ''}${caught ? ' They have caught the player trying to slip it past: only the sum or a favor will do now.' : ''} What was carried off the body is free of any fee.`);
  }
  if (pc?.next_of_kin) out.push(`Next of kin: ${pc.next_of_kin}.`);
  const last = pc?.heir_of != null && await dbGet("SELECT name, current_location FROM characters WHERE id = ? AND NOT EXISTS (SELECT 1 FROM estate_assets WHERE kind = 'body' AND from_character_id = ?)", [pc.heir_of, pc.heir_of]);
  if (last) out.push(`${last.name}, whose heir the player is, still lies${last.current_location ? ` at ${last.current_location}` : ' where they fell'}, with everything they carried.`);
  return out;
}
export default { passOn, assetsOf, estateLines };
