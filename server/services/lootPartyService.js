/**
 * Whose it is (LQ8, LQ9, LQ13; loot-systems-review). People settle it by talking, and the engine writes down
 * what they settled: who has a thing [LOOT_GIVE], how coin is shared [PARTY_TERMS], what a job will
 * pay before it is taken [REWARD_SET]. It never shares anything out by a rule of its own.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { isGeneric } from '../data/magicItemFacts.js';
import { plusOf } from '../data/lootLooks.js';
import { AGREE_EVERY, HAGGLE_MOST, RARITIES, tierOf } from '../data/lootRules.js';
import { addItem, agreementOf, blankScroll, calledBy, claimUnique, COIN_CP, companionsOf, dealMagic, itemNamed, meant, moveCoin, norm, offBody, packOf, receiveCoin, savePack, sceneOf, settleKind, shareOut, takeRows } from './lootLedgerService.js';
import { doer, no } from './lootRollService.js';
import { coinWords } from './campaignBuilder/serviceRules.js';

const ok = (o) => ({ type: 'loot', success: true, house: true, ...o });
const coinIn = (s) => { const m = [...String(s).matchAll(/(\d[\d,]*)\s*(gp|sp|cp|pp|gold|silver|copper|platinum)/gi)]; return m.reduce((n, [, a, u]) => n + Number(a.replace(/,/g, '')) * COIN_CP[{ gold: 'gp', silver: 'sp', copper: 'cp', platinum: 'pp' }[u.toLowerCase()] || u.toLowerCase()], 0); };

registerHandler('LOOT_GIVE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const party = /^(?:the )?(?:party|everyone|all|common)$/i.test(String(parsed.To).trim());
  const who = party ? null : await doer(context, parsed.To);
  if (!party && !who) return no(`${parsed.To} is not with the party`);
  const cp = coinIn(parsed.Item);
  if (cp) {
    if (party) return no('coin the party holds in common is found or agreed, not given');
    // What is nobody's yet goes first; then the player's own.
    const held = Number((await dbGet('SELECT party_cp FROM characters WHERE id = ?', [context.characterId]))?.party_cp) || 0;
    const fromHeld = Math.min(held, cp);
    if (who.player && fromHeld < cp) {
      const early = held ? null : await wonAdvance(context, cp);
      if (early) return early;
      return no(held ? `the party holds only ${coinWords(held)} that is nobody's yet` : 'the party is holding no coin that is nobody\'s yet');
    }
    if (fromHeld && !Number((await dbRun('UPDATE characters SET party_cp = party_cp - ? WHERE id = ? AND party_cp >= ?', [fromHeld, context.characterId, fromHeld])).changes)) return no('that coin is not there');
    if (cp > fromHeld && !(await moveCoin('characters', context.characterId, -(cp - fromHeld)))) {
      await dbRun('UPDATE characters SET party_cp = party_cp + ? WHERE id = ?', [fromHeld, context.characterId]);
      return no(`the player does not have ${coinWords(cp - fromHeld)} to give`);
    }
    await moveCoin(who.player ? 'characters' : 'companions', who.id, cp);
    return ok({ to: who.name, cp, fact: `${coinWords(cp)} ${who.player ? 'is the player\'s' : `is ${who.name}'s`} now.` });
  }
  const pack = await packOf(context.characterId);
  const it = meant(pack, parsed.Item);
  if (!it) return no(`the party is not carrying ${parsed.Item}`);
  const owner = party ? null : who.player ? 'player' : who.name;
  const n = Math.max(1, Math.min(Number(parsed.Count) || Number(it.quantity) || 1, Number(it.quantity) || 1));
  const { heldFast } = await import('./magicItemDiscoveryService.js');
  if (await heldFast(context.characterId, it.name)) return no(`the ${it.name} will not leave whoever is attuned to it until Remove Curse is cast`);
  const left = (Number(it.quantity) || 1) - n;
  const given = { ...it, quantity: n, ...(owner ? { owner } : {}) };
  if (!owner) delete given.owner;
  if (left > 0) it.quantity = left; else pack.splice(pack.indexOf(it), 1);
  const same = pack.find((i) => norm(i.name) === norm(given.name) && (i.owner || null) === owner && !i.notches && !given.notches && !given.plus);
  if (same) same.quantity = (Number(same.quantity) || 1) + n; else pack.push(given);
  await savePack(context.characterId, pack);
  if (owner && owner !== 'player' && left <= 0) await offBody(context.characterId, it.name);
  return ok({ to: owner || 'party', item: it.name, count: n, fact: `${n > 1 ? `${n} × ` : 'The '}${it.name} ${party ? 'is held in common now' : `${n > 1 ? 'are' : 'is'} ${who.player ? "the player's" : `${who.name}'s`} now`}.` });
});

registerHandler('PARTY_TERMS', async (parsed, context) => {
  if (!context?.characterId) return null;
  const mates = await companionsOf(context.characterId);
  if (!mates.length) return no('there is nobody in the party to agree with');
  const shares = {};
  if (parsed.Split === 'shares') {
    for (const [, n, p] of String(parsed.Shares || '').matchAll(/([A-Za-z][A-Za-z '’-]*?)\s*[:=]?\s*(\d{1,3})\s*%?(?=\s*(?:,|;|and\b|$))/g)) {
      const who = await doer(context, n);
      if (who && !who.player) shares[who.name] = Number(p); else if (!who) return no(`${n} is not with the party`);
    }
    if (!Object.keys(shares).length) return no('say each companion\'s share of a hundred (Shares="Wren 25, Brann 25"); the rest is the player\'s');
    if (Object.values(shares).reduce((a, b) => a + b, 0) > 100) return no('those shares come to more than the whole');
  }
  const scene = await sceneOf(context.characterId);
  const deal = { mode: parsed.Split, ...(parsed.Split === 'shares' ? { shares } : {}) };
  await dbRun('UPDATE party_agreements SET active = 0 WHERE character_id = ?', [context.characterId]);
  await dbRun('INSERT INTO party_agreements (character_id, terms, shares_json, members_json, made_day, session_id) VALUES (?, ?, ?, ?, ?, ?)',
    [context.characterId, String(parsed.Terms).slice(0, 400), JSON.stringify(deal), JSON.stringify(mates.map((m) => m.name)), scene.day, context.sessionId ?? null]);
  const held = Number((await dbGet('SELECT party_cp FROM characters WHERE id = ?', [context.characterId]))?.party_cp) || 0;
  let shared = '';
  if (held && Number((await dbRun('UPDATE characters SET party_cp = 0 WHERE id = ? AND party_cp = ?', [context.characterId, held])).changes)) {
    const s = await shareOut(context.characterId, held, deal, mates);
    shared = ` The ${coinWords(held)} the party was holding goes by it now: ${s.common ? 'the player keeps it for all of them' : s.to.map((t) => `${coinWords(t.cp)} to ${t.name === 'player' ? 'the player' : t.name}`).join(', ')}.`;
  }
  return ok({ split: parsed.Split, shared: held, fact: `Agreed between them, and it holds until they talk of it again: ${parsed.Terms}.${shared}` });
});

/** For the live block: what is held in common, the terms, and when it is time to talk. */
export async function partyLines(characterId) {
  const mates = await companionsOf(characterId);
  if (!mates.length) return [];
  const out = [];
  const held = Number((await dbGet('SELECT party_cp FROM characters WHERE id = ?', [characterId]))?.party_cp) || 0;
  if (held) out.push(`Held by the party and nobody's yet: ${coinWords(held)}.`);
  const deal = await agreementOf(characterId);
  const { n } = await dbGet('SELECT COUNT(*) AS n FROM dm_sessions WHERE character_id = ? AND id > ?', [characterId, deal?.session_id ?? 0]);
  const talk = 'In a quiet moment one of them brings it up, as a person would, and what they settle is written down with PARTY_TERMS';
  if (!deal) out.push(`How finds and coin are shared has never been settled between them. ${talk}.`);
  else if (deal.missing.length) out.push(`Their terms (${deal.terms}) were settled before ${deal.missing.join(' and ')} joined, who has agreed to nothing. ${talk}.`);
  else out.push(`Agreed on finds and coin: ${deal.terms}.${deal.session_id && n >= AGREE_EVERY ? ` That was a good while ago. ${talk}, or let stand.` : ''}`);
  const own = (await packOf(characterId)).filter((i) => i.owner && i.owner !== 'player');
  if (own.length) out.push(`Belongs to a companion: ${own.map((i) => `${i.name} (${i.owner})`).join(', ')}.`);
  return out;
}

// ── What a job pays (LQ13) ─────────────────────────────────────────────────
/** Whoever promises a scroll knows its spell: it is named as it is promised, not as it is paid. */
const named = (said) => { const it = itemNamed(said); return it && (blankScroll(it) ? settleKind(it) : it); };
export const rewardWords = (q) => { const items = safeParse(q.reward_items_json, []); const early = Number(q.reward_gold_early) || 0; return [Number(q.reward_gold_each) ? `${q.reward_gold_each} gp for each of them${early ? ` (${early} of it handed over already)` : ''}` : '', ...items].filter(Boolean).join(', ') || 'nothing but thanks'; };

/** Part of a job's pay before the work (roleplaying-systems-review): the same coin, sooner. It comes off what is paid at the end. */
async function payEarly(context, q, each) {
  if (!['offered', 'accepted'].includes(q.state)) return no(`${q.title} is ${q.state}: there is no more pay to come from it`);
  const n = Math.trunc(Number(each));
  if (n < 0) return handBack(context, q, -n);
  const left = Number(q.reward_gold_each || 0) - Number(q.reward_gold_early || 0);
  if (!(n > 0)) return no('say how much of the pay is handed over now');
  if (n > left) return no(left > 0 ? `only ${left} gp for each is still to come from ${q.title}` : `all the gold ${q.title} pays has been handed over`);
  if (!Number((await dbRun("UPDATE chapter_quests SET reward_gold_early = reward_gold_early + ? WHERE id = ? AND state IN ('offered', 'accepted') AND reward_gold_early + ? <= reward_gold_each", [n, q.id, n])).changes)) return no('that has been settled already');
  const heads = 1 + (await companionsOf(context.characterId)).length;
  await receiveCoin(context.characterId, n * heads * 100);
  return ok({ quest: q.title, early: n, cp: n * heads * 100, fact: `${n} gp for each of them has been handed over now, out of what ${q.title} pays; ${left - n} gp for each is still to come when it is done.` });
}

/** Handed back before the job has ended: it was never kept. Out of the player's own purse. */
async function handBack(context, q, n) {
  if (n > Number(q.reward_gold_early || 0)) return no(Number(q.reward_gold_early) ? `only ${q.reward_gold_early} gp for each was handed over ahead` : `nothing was handed over ahead for ${q.title}`);
  const cp = n * (1 + (await companionsOf(context.characterId)).length) * 100;
  if (!(await moveCoin('characters', context.characterId, -cp))) return no(`the player does not have ${coinWords(cp)} to hand back`);
  if (!Number((await dbRun("UPDATE chapter_quests SET reward_gold_early = reward_gold_early - ? WHERE id = ? AND state IN ('offered', 'accepted') AND reward_gold_early >= ?", [n, q.id, n])).changes)) {
    await moveCoin('characters', context.characterId, cp);
    return no('that has been settled already');
  }
  return ok({ quest: q.title, early: -n, cp: -cp, fact: `The player has handed back ${coinWords(cp)} of what was paid ahead for ${q.title}.` });
}

/** Coin the DM gave the player just as they won somebody over to paying ahead, written as if it were found: it is the pay. */
async function wonAdvance(context, cp) {
  if (!context.sessionId || !/^\s*\d/.test(String(context.playerAction || ''))) return null;
  const social = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [context.sessionId]))?.session_config, {})?.lastResolvedPcRoll?.social;
  const won = social?.attemptId && await dbGet("SELECT npc_id FROM social_attempts WHERE id = ? AND band = 'success'", [social.attemptId]);
  const scene = won ? await sceneOf(context.characterId) : null;
  if (!scene?.chapter) return null;
  const jobs = (await dbAll("SELECT q.*, p.npc_id AS giver FROM chapter_quests q LEFT JOIN chapter_people p ON p.id = q.giver_person_id WHERE q.chapter_id = ? AND q.state IN ('offered', 'accepted') AND q.reward_gold_each > q.reward_gold_early ORDER BY q.id", [scene.chapter.id]));
  const theirs = jobs.filter((q) => Number(q.giver) === Number(won.npc_id));
  const q = theirs.length === 1 ? theirs[0] : jobs.length === 1 ? jobs[0] : null;
  const heads = 1 + (await companionsOf(context.characterId)).length;
  const each = cp / 100 / heads;
  if (!q || !Number.isInteger(each) || each > Number(q.reward_gold_each) - Number(q.reward_gold_early)) return null;
  return payEarly(context, q, each);
}
registerHandler('REWARD_SET', async (parsed, context) => {
  if (!context?.characterId) return null;
  const scene = await sceneOf(context.characterId);
  const quests = scene.chapter ? await dbAll('SELECT * FROM chapter_quests WHERE chapter_id = ? ORDER BY id', [scene.chapter.id]) : [];
  const q = meant(quests.map((x) => ({ ...x, name: x.title })), parsed.Quest);
  if (!q) return no(`no job called ${parsed.Quest} is on record`);
  if (parsed.Now != null && parsed.Gold == null && !parsed.Item) return payEarly(context, q, parsed.Now);
  if (parsed.Now != null) return no('settle what the job pays first, and hand over a part of it in a marker of its own');
  if (q.state !== 'offered') return no(`what ${q.title} pays was settled when it was ${q.state}: ${rewardWords(q)}`);
  const base = Number(q.reward_gold_first ?? q.reward_gold_each) || 0;
  const most = Math.max(Math.floor(base * HAGGLE_MOST), base);
  const gold = parsed.Gold == null ? Number(q.reward_gold_each) || 0 : Math.floor(Number(parsed.Gold));
  if (gold < 0) return no('a reward is not less than nothing');
  if (gold < Number(q.reward_gold_early || 0)) return no(`${q.reward_gold_early} gp for each of them has been handed over already`);
  if (gold > most) return no(`they cannot go above ${most} gp for each: it is all they have`);
  const items = safeParse(q.reward_items_json, []);
  if (parsed.Item) {
    const it = named(parsed.Item);
    if (!it || it.cursed) return no(`they have no ${parsed.Item} to offer`);
    if (RARITIES.indexOf(it.rarity || 'common') > Math.max(0, RARITIES.indexOf(q.reward_tier))) return no(`a ${it.name} is far more than this job is worth to anybody`);
    if (items.some((x) => norm(x) === norm(calledBy(it)))) return no('that is part of it already');
    if (items.length >= 2) return no('they have put everything they can on the table');
    if (it.magic && !isGeneric(it) && !(await claimUnique(it.name, scene.campaignId, `promised for ${q.title}`))) return no(`there is only one ${it.name} in the world, and they do not have it`);
    items.push(calledBy(it));
  }
  await dbRun('UPDATE chapter_quests SET reward_gold_each = ?, reward_items_json = ?, reward_gold_first = COALESCE(reward_gold_first, ?) WHERE id = ? AND state = \'offered\'', [gold, JSON.stringify(items), base, q.id]);
  return ok({ quest: q.title, fact: `What ${q.title} pays is settled, if they take it: ${rewardWords({ reward_gold_each: gold, reward_items_json: JSON.stringify(items) })}.` });
});

/** Named things promised for this chapter's jobs are one of a kind like any other (LQ16): one already in the world is swapped for another of its rarity. */
export async function claimRewards(chapter, level) {
  for (const q of await dbAll('SELECT * FROM chapter_quests WHERE chapter_id = ?', [chapter.id])) {
    const items = safeParse(q.reward_items_json, []);
    let changed = false;
    for (let i = 0; i < items.length; i++) {
      const it = named(items[i]);
      if (it?.spell && calledBy(it) !== items[i]) { items[i] = calledBy(it); changed = true; }
      if (!it?.magic || isGeneric(it) || await claimUnique(it.name, chapter.campaign_id, `promised for ${q.title}`)) continue;
      const other = await dealMagic({ tier: tierOf(level), level: 20, campaignId: chapter.campaign_id, rarity: it.rarity, cursed: false, how: `promised for ${q.title}` });
      if (other) { items[i] = calledBy(settleKind(other)); changed = true; }
    }
    if (changed) await dbRun('UPDATE chapter_quests SET reward_items_json = ? WHERE id = ?', [JSON.stringify(items), q.id]);
  }
}
/** Paid once, when the job is done: what the record says, the coin by the party's terms. */
export async function payReward(quest, chapter) {
  const mates = await companionsOf(chapter.character_id);
  // What was handed over before the work has been paid.
  const gold = Math.max(0, Number(quest.reward_gold_each || 0) - Number(quest.reward_gold_early || 0)) * (1 + mates.length);
  const share = gold ? await receiveCoin(chapter.character_id, gold * 100) : null;
  const items = safeParse(quest.reward_items_json, []);
  for (const name of items) {
    const it = itemNamed(name) || { name };
    const id = await addItem({ campaignId: chapter.campaign_id, characterId: chapter.character_id, kind: it.magic || plusOf(name) ? 'magic' : 'gear', item: it });
    // Whoever promised it said what it was.
    await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]);
    await takeRows(chapter.character_id, [id]);
  }
  return { gold, items, held: !!share?.held };
}
export default { partyLines, payReward, claimRewards, rewardWords };
