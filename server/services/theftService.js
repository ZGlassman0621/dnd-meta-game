/**
 * Theft is fair or it does not happen (house rule LQ23, Zach 2026-12-24). The thief's Sleight of Hand is rolled
 * against the mark's passive Perception, or their own roll when they are on their guard. What is worn,
 * wielded, attuned or prized is never lifted. A lift is felt as it happens: there is always a thief to run after.
 */
import { dbGet, dbRun } from '../database.js';
import { roll } from '../utils/rng.js';
import { registerHandler } from './markerPipeline.js';
import { monsterByKey } from './campaignBuilder/catalogs.js';
import { attunedTo, companionsOf, lootRow, meant, moveCoin, norm, packOf, purse, removeFromPack, sceneOf } from './lootLedgerService.js';
import { check, doer, fighting, no, settles } from './lootRollService.js';
import { wornBy } from './durabilityService.js';
import { coinWords } from './campaignBuilder/serviceRules.js';

const LOOSE = /potion|vial|flask|\bkey|letter|note|map|iou|ring\b|gem|onyx|agate|jade|pearl|amber|quartz|scroll|pouch|trinket|charm|dice|rations?\b|packet/i;
/** The thief's Dexterity: their own block's, else the Spy's (2024 Monster Manual). */
const dexOf = (name) => { const b = monsterByKey(norm(name).replace(/\s+\d+$/, '')) || monsterByKey('spy'); return Math.floor(((b?.abilities?.dex ?? 15) - 10) / 2); };
/** Loose coin at a belt. PROPOSAL: 2d6 gp of it, never the whole purse. */
const pouch = async (characterId) => Math.min(await purse(characterId), roll(6, 2, { reason: 'what was in the pouch' }).total * 100);

registerHandler('THEFT', async (parsed, context) => {
  if (!context?.characterId) return null;
  if (parsed.Do === 'chase') return chase(parsed, context);
  if (await fighting(context)) return no('a fight is running, and nobody is picking pockets');
  const thief = String(parsed.Thief).trim();
  const mark = await doer(context, parsed.From);
  if (!mark) return no(`${parsed.From} is not with the party`);
  if (norm(mark.name) === norm(thief)) return no('nobody robs themselves');
  const said = String(parsed.Item || '').trim();
  const coin = !said || /coin|purse|pouch|gold|money/i.test(said);
  let item = null;
  if (!coin) {
    item = meant(await packOf(context.characterId), said);
    if (!item) return no(`nobody is carrying ${said}`);
    const eq = (await Promise.all([wornBy('player', context.characterId), ...(await companionsOf(context.characterId)).map((c) => wornBy('companion', c.id))])).flatMap((w) => Object.values(w.eq));
    if (eq.some((e) => norm(e?.name) === norm(item.name)) || await attunedTo(context.characterId, item.name)) return no(`the ${item.name} is on the body, and no hand could have it off without everybody knowing`);
    if (!LOOSE.test(item.name)) return no(`the ${item.name} is no thing to slip out of a pack unseen; a pouch, a key or a letter is what such hands go for`);
  } else if (!mark.player || !(await purse(context.characterId))) return no('there is no loose coin there to be had');
  const effect = { kind: 'lift', thief, item: item?.name || null, mark: mark.name };
  const dex = dexOf(thief);
  const total = roll(20, 1, { reason: `${thief} goes for a pocket` }).total + dex + 2;
  if (parsed.OnGuard === true || parsed.OnGuard === 'true') return check(context, mark, { name: 'Perception', dc: total, effect, why: 'Somebody is too close in the crowd' });
  const { getNpcCheckModifier, getPcPassive } = await import('./rollRequestService.js');
  const passive = mark.player ? await getPcPassive(mark.id, 'Perception') : 10 + ((await getNpcCheckModifier(mark.name, 'skill', 'Perception', context.characterId))?.modifier || 0);
  return { type: 'loot', success: true, house: true, ...(await lifted({ context, effect, made: total < passive })) };
});
/** `made`: the mark was quicker. */
async function lifted({ context, effect, made }) {
  if (made) { const f = `${effect.thief} is caught with a hand on ${effect.item ? `the ${effect.item}` : 'the purse'} and has taken nothing. The hand is still there; what happens now is for the player to say.`; return { caught: true, fact: f, tell: { what: f, plain: `You catch ${effect.thief} with a hand where it should not be.` } }; }
  const scene = await sceneOf(context.characterId);
  let cp = 0; let lootId = null;
  if (effect.item) {
    const gone = await removeFromPack(context.characterId, effect.item, 1, 'stolen');
    if (!gone) return { caught: true, fact: 'The hand comes away empty.' };
    lootId = gone.loot_id || null;
  } else { cp = await pouch(context.characterId); await moveCoin('characters', context.characterId, -cp); }
  await dbRun("UPDATE dm_sessions SET session_config = json_set(COALESCE(session_config, '{}'), '$.theft', json(?)) WHERE id = ?", [JSON.stringify({ thief: effect.thief, item: effect.item, lootId, cp, day: scene.day }), context.sessionId]);
  const f = `A tug at the belt: ${effect.thief} has ${effect.item ? `the ${effect.item}` : `a pouch of ${coinWords(cp)}`} and is seen making off with it, right now, a few strides ahead. The player may give chase (THEFT Do="chase").`;
  return { lifted: true, cp, fact: f, tell: { what: f, plain: `A tug at your belt: ${effect.thief} is making off with ${effect.item ? `your ${effect.item}` : 'your pouch'}.` } };
}
settles('lift', lifted);

async function chase(parsed, context) {
  const cfg = JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [context.sessionId]))?.session_config || '{}');
  if (!cfg.theft) return no('there is no thief to run after');
  const who = await doer(context, parsed.From);
  if (!who) return no(`${parsed.From} is not with the party`);
  return check(context, who, { name: 'Athletics', dc: 10 + dexOf(cfg.theft.thief), effect: { kind: 'thief', ...cfg.theft }, why: `The chase after ${cfg.theft.thief} is on` });
}
settles('thief', async ({ context, effect, made }) => {
  await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.theft') WHERE id = ?", [context.sessionId]);
  const what = effect.item ? `the ${effect.item}` : `the pouch of ${coinWords(effect.cp)}`;
  if (!made) {
    const scene = await sceneOf(context.characterId);
    if (scene.campaignId) await dbRun("INSERT INTO estate_assets (campaign_id, character_id, kind, name, value_cp, since_day) VALUES (?, ?, 'enemy', ?, ?, ?)", [scene.campaignId, scene.pc.id, `${effect.thief}, who got away with ${what}`, effect.cp || 0, scene.day]);
    const f = `${effect.thief} gets away with ${what}. They are on record: they can be looked for, and found.`;
    return { fact: f, tell: { what: f, plain: `${effect.thief} is gone, and ${what} with them.` } };
  }
  if (effect.cp) await moveCoin('characters', context.characterId, effect.cp);
  if (effect.item) {
    const row = await lootRow(effect.lootId);
    const { savePack, packEntry } = await import('./lootLedgerService.js');
    const pack = await packOf(context.characterId);
    if (row) await dbRun("UPDATE loot_items SET state = 'held' WHERE id = ?", [row.id]);
    const same = pack.find((i) => norm(i.name) === norm(effect.item));
    if (same) same.quantity = (Number(same.quantity) || 1) + 1; else pack.push(row ? packEntry(row, 1) : { name: effect.item, quantity: 1 });
    await savePack(context.characterId, pack);
  }
  const f = `${effect.by} runs ${effect.thief} down and has ${what} back. ${effect.thief} is in reach, and theirs to deal with.`;
  return { back: true, fact: f, tell: { what: f, plain: `You run ${effect.thief} down and get ${what} back.` } };
});
export default { lifted };
