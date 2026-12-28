/**
 * [LOOT_DROP]: an ordinary thing somebody hands over or picks up in plain sight
 * (Phase 3 SC-6.4b; loot-systems-review, 2026-12-24).
 *
 * Treasure does not come through here. What lies on a body, in a chest or a room is dealt by the engine
 * and found by [LOOT_SEARCH]; magic is found, bought, commissioned or promised, never made up in a reply. The
 * same thing from the same hands is given once.
 */
import { dbAll, dbGet } from '../database.js';
import { lookupItemByName } from '../data/merchantLootTables.js';
import { isMagicName } from '../data/magicItemFacts.js';
import { baseOf, plusOf } from '../data/lootLooks.js';
import { artifactNamed } from '../data/arcanaItems.js';
import { GIFT_CP, worthCp } from '../data/lootRules.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { addItem, addSource, itemNamed, meant, norm, sceneOf, takeRows } from './lootLedgerService.js';

const COIN = /^\s*(?:an? |some |the )?(?:\d[\d,]*\s*)?(?:gold|silver|copper|platinum|electrum|gp|sp|cp|pp|coins?)(?:\s+(?:pieces?|coins?))?\s*$|\b(?:coin ?purse|pouch of (?:coins?|gold|silver|copper)|bag of (?:coins?|gold|silver))\b/i;
/** Dear beyond any gift, and not all in the shops' own list. */
const DEAR = /\b(?:half[- ]plate|plate armou?r|full plate|splint|breastplate|warhorse|ship|deed)\b/i;
const GONE_THROUGH = /\b(?:bod(?:y|ies)|corpses?|remains|carcass|dead|slain|fallen|hoard|treasure|chest|coffer|strongbox|loot(?:ed)?|pockets?)\b/i;
const no = (item, source, reason) => ({ type: 'loot_drop', house: true, success: false, item, source, reason });

registerMarkerHandler('LOOT_DROP', async (parsed, context) => {
  if (!context?.characterId) return null;
  const scene = await sceneOf(context.characterId);
  if (!scene) return null;
  const said = String(parsed.Item).trim();
  const source = parsed.Source ? String(parsed.Source).trim() : null;
  if (COIN.test(said)) return no(said, source, 'coin is never written in like this: it is found by LOOT_SEARCH, paid for a job on record, or changes hands by LOOT_GIVE');
  // "Scroll of Fireball" is a spell scroll, and as magic as any; "Scroll of pedigree" is a scroll.
  const known = itemNamed(said);
  if (artifactNamed(said)) return no(said, source, 'an artifact is nowhere but where the world has put it. Nobody has it');
  if (known?.magic || plusOf(said) || isMagicName(said)) return no(said, source, 'nothing magic is made up in a reply: it is found by LOOT_SEARCH, bought, ordered, or promised for a job. Nobody has it');
  if (source && GONE_THROUGH.test(source)) return no(said, source, `what ${source} holds is on record already and is found by LOOT_SEARCH, once they look`);
  // "Plate Armor" is Plate, whatever it is called.
  const plain = known || lookupItemByName(baseOf(said) || '');
  if (DEAR.test(said) || (plain && worthCp(plain) > GIFT_CP)) return no(said, source, `a ${plain?.name || said} is worth too much to turn up for nothing; it is bought, or promised for a job (REWARD_SET)`);
  // Something the record has lying here is found where it lies, not handed over beside it.
  const lying = scene.place ? await dbAll("SELECT i.name, i.look FROM loot_items i JOIN loot_sources s ON s.id = i.source_id WHERE i.character_id = ? AND s.place_id = ? AND i.state = 'placed'", [scene.pc.id, scene.place.id]) : [];
  if (meant(lying.flatMap((l) => [{ name: l.name }, { name: l.look }]), said)) return no(said, source, 'that is lying here to be found by LOOT_SEARCH');
  const name = known ? known.name : said;
  const from = source || 'somebody';
  if (await dbGet(`SELECT 1 AS ok FROM loot_items i JOIN loot_sources s ON s.id = i.source_id
      WHERE i.character_id = ? AND s.kind = 'gift' AND LOWER(s.name) = ? AND LOWER(i.name) = ? AND COALESCE(s.made_day, -1) = COALESCE(?, -1)`, [scene.pc.id, norm(from), norm(name), scene.day])) {
    return no(name, source, 'they have it from there already');
  }
  const at = { campaignId: scene.campaignId, characterId: scene.pc.id };
  const sourceId = await addSource({ ...at, place: scene.place || { name: scene.placeName, id: null }, kind: 'gift', name: from, day: scene.day });
  await takeRows(scene.pc.id, [await addItem({ ...at, sourceId, kind: 'gear', item: known || { name, value_cp: 0 } })]);
  return { type: 'loot_drop', item: name, source, known: !!known, identified: true };
});
