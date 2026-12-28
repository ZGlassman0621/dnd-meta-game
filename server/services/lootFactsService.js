/**
 * What the DM is told every turn of loot as it stands (loot-systems-review): what stands here unopened, what was left lying,
 * what is damaged, unknown, owed, on order or for sale. Never what is in anything that has not been
 * opened, that a thing is trapped, or that anything is held back.
 */
import { dbAll, dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { inWords } from '../data/lootLooks.js';
import { isMagicGear, wearOf } from '../data/gearMarks.js';
import { packOf, purse, sceneOf } from './lootLedgerService.js';
import { coinWords } from './campaignBuilder/serviceRules.js';
import { hookNews, planLoot } from './lootPlanService.js';
import { legendLines } from './artifactService.js';
import { dealerLines, orderLines } from './lootTradeService.js';
import { partyLines } from './lootPartyService.js';
import { assetsOf, estateLines } from './estateService.js';
import { discoveryPromptSection } from './magicItemDiscoveryService.js';
import { gearOf } from './durabilityService.js';

const LEADS = { place: 'the place', person: 'somebody', debt: 'a debt owed by', falsehood: 'a lie told of' };
const tried = async (what, fn) => { try { return await fn() || []; } catch (e) { console.error(`[loot] ${what} not told (non-fatal):`, e.message); return []; } };

/** Asked what they have, the DM reads the sum off the record and does not add it up. '' when nobody asks. */
const ASKS = /\b(?:how much|what|count|check|do i|have i|am i)\b[^.!]*\b(?:gold|coins?|money|purse|gp|have on me|do i have|carrying|own|afford)\b/i;
export async function purseNote(characterId, action) {
  if (!ASKS.test(String(action || ''))) return '';
  const held = Number((await dbGet('SELECT party_cp FROM characters WHERE id = ?', [characterId]))?.party_cp) || 0;
  const banked = (await assetsOf(characterId)).filter((a) => a.kind === 'bank');
  const bank = banked.length ? ` The bank holds ${coinWords(banked.reduce((n, a) => n + a.value_cp, 0))} for them, every fee and draft already taken off.` : '';
  return `[ENGINE FACT, binding: the player's purse holds ${coinWords(await purse(characterId))} at this moment, every find, sale and payment so far counted.${bank}${held ? ` Apart from that the party holds ${coinWords(held)} that is nobody's yet.` : ''} If the purse comes up, say that sum and no other. Do not speak of this note.]`;
}
export async function lootLines(characterId, { sessionId = null } = {}) {
  await planLoot(characterId);
  const scene = await sceneOf(characterId);
  if (!scene) return [];
  const { fighting } = await import('./lootRollService.js');
  const inFight = await fighting({ sessionId });
  const out = [];
  // All of it, as it is now: what the DM is not told of, it tells the player they do not have.
  out.push(...await tried('the pack', async () => {
    const pack = await packOf(characterId);
    const said = pack.slice(0, 60).map((i) => `${i.identified === false ? (i.loot_id == null ? 'something nobody knows' : `${inWords(i.name)} (unknown)`) : i.name}${Number(i.quantity) > 1 ? ` ×${i.quantity}` : ''}`);
    const unknown = discoveryPromptSection(pack.filter((i) => i.loot_id != null || i.identified !== false));
    return [...(unknown ? [unknown] : []), pack.length ? `The pack, all of it: ${said.join(', ')}${pack.length > 60 ? `, and ${pack.length - 60} things more` : ''}.` : 'The pack is empty.'];
  }));
  out.push(...await tried('worn gear', async () => {
    const worn = (await gearOf(characterId)).map((i) => ({ i, w: wearOf(i) })).filter(({ w }) => w.notches > 0);
    return worn.length ? [`Damaged gear: ${worn.map(({ i, w }) => `${i.name}${i.wornBy ? ` (${i.wornBy})` : ''}, ${w.broken ? isMagicGear(i) ? 'gone dull, its magic asleep until a smith has it' : 'broken' : `${w.notches} notch${w.notches > 1 ? 'es' : ''}`}`).join('; ')}.`] : [];
  }));
  out.push(...await tried('the powers of what they carry', async () => (await import('./arcanaItemService.js')).itemLines(characterId, { inFight })));
  if (inFight) return out;
  if (scene.place) {
    out.push(...await tried('what stands here', async () => {
      const here = await dbAll("SELECT name, detail_json FROM loot_sources WHERE character_id = ? AND place_id = ? AND planned = 1 AND state = 'unsearched' AND kind IN ('container', 'hoard') ORDER BY id", [characterId, scene.place.id]);
      const left = await dbAll("SELECT i.look, i.name, i.kind FROM loot_items i JOIN loot_sources s ON s.id = i.source_id WHERE i.character_id = ? AND s.place_id = ? AND i.state = 'left' ORDER BY i.id DESC LIMIT 6", [characterId, scene.place.id]);
      return [
        ...(here.length ? [`Standing in this place, unopened: ${here.map((h) => `${h.name}${safeParse(h.detail_json, {}).locked ? ' (locked)' : ''}`).join('; ')}. It may be seen; nobody, you included, knows what is in it.`] : []),
        ...(left.length ? [`Left lying here, theirs to take (LOOT_TAKE): ${left.map((l) => (l.kind === 'coin' ? `coin, ${l.name}` : inWords(l.look))).join('; ')}.`] : []),
      ];
    }));
  }
  out.push(...await tried('the party\'s terms', () => partyLines(characterId)));
  out.push(...await tried('clues', async () => (await hookNews(characterId)).map((h) => `A clue they carry, ${h.says}. It leads to ${LEADS[h.points_kind]} ${h.points_name}, which is on record${h.here ? ': and that is HERE. Let it come to something now' : ''}.`)));
  out.push(...await tried('an old legend', () => legendLines(scene)));
  out.push(...await tried('dealers', async () => { const d = await dealerLines(characterId); return d.length ? [`Deals in magic here: ${d.join('. ')}.`] : []; }));
  out.push(...await tried('orders', () => orderLines(characterId)));
  out.push(...await tried('the estate', () => estateLines(characterId)));
  if (sessionId) {
    const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
    if (cfg.theft) out.push(`${cfg.theft.thief} is running with ${cfg.theft.item ? `the ${cfg.theft.item}` : 'the player\'s pouch'} and can still be chased (THEFT Do="chase").`);
  }
  return out;
}
export default { lootLines };
