/**
 * Looking for it (LQ1, LQ2, LQ7, LQ14, LQ15, LQ19, LQ20): nothing is found until somebody looks.
 *
 * [LOOT_SEARCH] goes through a body, a chest, a room. The engine knows what was planned there,
 * rolls the pockets of whoever was nobody in particular, writes each find down once and moves the
 * clock. The DM is told what was found only after it is found, and tells it (route: tellFinds).
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { pick, roll } from '../utils/rng.js';
import { registerHandler } from './markerPipeline.js';
import { lookupItemByName } from '../data/merchantLootTables.js';
import { baseOf, inWords, isArmorBase } from '../data/lootLooks.js';
import { addItem, addSource, chance, COIN_CP, companionsOf, lootRow, meant, norm, packOf, receiveCoin, rollSpec, sceneOf, takeRows } from './lootLedgerService.js';
import { check, doer, fighting, hurt, no, passMinutes, settles } from './lootRollService.js';
import { planLoot, roomSource, surfaceFloating } from './lootPlanService.js';
import { coinWords } from './campaignBuilder/serviceRules.js';
import { BAG, COIN_FREE, COINS_PER_LB, HARVEST_BOTCH, HIDDEN, MINUTES, NO_POCKETS, partsOf, POCKETS, socialTier, tierOf } from '../data/lootRules.js';

const listed = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const words = (s) => norm(s).replace(/['’]s?\b/g, ' ').split(/[^a-z]+/).filter((w) => w.length > 2 && !['the', 'and', 'body', 'bodies', 'corpse', 'corpses', 'dead', 'pockets', 'remains', 'his', 'her', 'their', 'its', 'fallen', 'all', 'both', 'search'].includes(w)).map((w) => w.replace(/s$/, ''));
const bare = (name) => norm(name).replace(/\s+\d+$/, '');
const BODY = /\b(?:bod(?:y|ies)|corpses?|pockets?|dead|remains|carcass|fallen)\b/i;
const OUT = "('dead', 'surrendered')";

/** The dead of this session that these words mean, not yet gone through. */
async function theDead(context, where, { all = false } = {}) {
  const rows = (await dbAll(`SELECT * FROM combat_enemies WHERE session_id = ? AND status IN ${OUT} ORDER BY id DESC LIMIT 40`, [context.sessionId ?? -1]));
  const want = words(where);
  const numbered = /\b(\d+)\b/.exec(where)?.[1];
  const hit = rows.filter((e) => (want.length ? want.some((w) => words(e.name).includes(w) || words(safeParse(e.stats_json, {})?.name).includes(w)) : BODY.test(where)) && (!numbered || norm(e.name).endsWith(` ${numbered}`)));
  if (all) return hit;
  const last = hit.length ? hit[0].encounter_seq : null;
  const fresh = [];
  for (const e of hit.filter((x) => want.length || x.encounter_seq === last)) if (!(await dbGet("SELECT 1 AS ok FROM loot_sources WHERE carrier = ? AND state != 'unsearched'", [`enemy:${e.id}`]))) fresh.push(e);
  return { any: hit.length > 0, fresh };
}

/** The arms a stat block fights with, as they would be found: used, bloodied, sized for somebody else. */
const armsOf = (stats) => [...new Set((stats?.actions || []).map((a) => baseOf(a.name)).filter((b) => b && !isArmorBase(b)))].slice(0, 2);
const armorOf = (stats) => { const b = baseOf(String(stats?.acNote || '').replace(/\barmor\b/i, 'armor')); return b && isArmorBase(b) ? b : null; };

/** Pockets of somebody nobody planned for: rolled now, by who they were. */
async function rollPockets(at, sourceId, who, stats) {
  const tier = socialTier(`${who} ${stats?.name || ''}`);
  const p = POCKETS[tier];
  const coins = {};
  const add = ([spec, coin]) => { coins[coin] = (coins[coin] || 0) + rollSpec(spec, `${tier} pockets`); };
  p.coin.forEach(add);
  if (p.maybe && chance(p.maybe.chance, 'a silver piece or two')) add(p.maybe.coin);
  await addItem({ ...at, sourceId, kind: 'coin', item: { name: Object.entries(coins).map(([c, n]) => `${n} ${c}`).join(', '), value_cp: Object.entries(coins).reduce((n, [c, k]) => n + k * COIN_CP[c], 0) }, data: { coins } });
  const thing = pick(p.things, 'what else is in the pockets');
  await addItem({ ...at, sourceId, kind: 'gear', item: lookupItemByName(thing) || { name: thing, value_cp: { 'Signet Ring': 500, 'Fine Cloak': 1500, Pocketknife: 20 }[thing] || 0 } });
  for (const b of armsOf(stats)) await addItem({ ...at, sourceId, kind: 'gear', item: lookupItemByName(b) || { name: b }, state: 'left', data: { battered: true } });
  const worn = armorOf(stats);
  if (worn) await addItem({ ...at, sourceId, kind: 'gear', item: lookupItemByName(worn) || { name: worn }, state: 'left', data: { battered: true } });
  if (chance(HIDDEN.chance, 'is something hidden')) {
    const where = pick(HIDDEN.where, 'where it is hidden');
    await addItem({ ...at, sourceId, kind: tier === 'merchant' ? 'gem' : 'coin', item: tier === 'merchant' ? { name: 'Onyx', value_cp: 5000 } : { name: 'a few coins', value_cp: 100 * roll(6, 1, { reason: 'coins sewn away' }).total }, hidden: true, data: { where, ...(tier === 'merchant' ? {} : { coins: {} }) } });
  }
  return tier;
}

const coinCount = (coins) => Object.values(coins || {}).reduce((a, b) => a + b, 0);
/** How many coins can go with them now: a thousand on each person, and five hundred pounds in a bag of holding, less what is in it. */
export async function coinRoom(characterId) {
  const people = 1 + (await companionsOf(characterId)).length;
  const pack = await packOf(characterId);
  const bag = pack.some((i) => i.name === BAG.name);
  const wagon = pack.some((i) => /\b(?:wagon|cart|carriage|mule|donkey|draft horse|pony)\b/i.test(i.name));
  return { free: people * COIN_FREE, bag: bag ? BAG.lb * COINS_PER_LB : 0, wagon };
}

/** What a source holds goes to them: coin by the party's terms, the rest into the pack, what is too much left lying. */
async function gather(scene, sourceIds, { hidden = false } = {}) {
  const { pc } = scene;
  const got = []; const left = []; const clues = []; let coin = 0; const coinSaid = []; let haul = null;
  for (const sourceId of sourceIds) {
    for (const raw of await dbAll(`SELECT id FROM loot_items WHERE source_id = ? AND state = 'placed' AND hidden = ? ORDER BY id`, [sourceId, hidden ? 1 : 0])) {
      const row = await lootRow(raw.id);
      if (row.kind === 'coin') {
        const n = coinCount(row.data.coins);
        const room = await coinRoom(pc.id);
        if (n > COIN_FREE && n > room.free) {
          await dbRun("UPDATE loot_items SET state = 'left' WHERE id = ?", [row.id]);
          haul = { id: row.id, coins: n, pounds: Math.round(n / COINS_PER_LB), room, name: row.name };
          left.push(`${row.name}, ${n} coins in all, about ${Math.round(n / COINS_PER_LB)} pounds`);
          continue;
        }
        const taken = await takeRows(pc.id, [row.id]);
        if (taken.length) { coin += row.value_cp; coinSaid.push(row.name); }
        continue;
      }
      const [entry] = await takeRows(pc.id, [row.id]);
      if (!entry) continue;
      if (row.kind === 'hook') {
        await dbRun("UPDATE loot_hooks SET state = 'found' WHERE loot_item_id = ? AND state = 'planted'", [row.id]);
        clues.push(row.data.says);
      } else got.push({ entry, row });
    }
    for (const row of await dbAll("SELECT * FROM loot_items WHERE source_id = ? AND state = 'left' AND kind != 'coin'", [sourceId])) left.push(`${inWords(row.look)}, the worse for wear`);
  }
  const share = coin ? await receiveCoin(pc.id, coin) : null;
  return { got, left, clues, coin, coinSaid, haul, share };
}

/** What the DM is told was found, and what it may not say. */
function findsFact(g, { where, minutes = 0, room = null } = {}) {
  const things = g.got.map(({ entry }) => (entry.identified === false ? `${inWords(entry.name)}${entry.quantity > 1 ? ` (${entry.quantity} of them)` : ''} [something about it is out of the ordinary, and nobody knows what it is]` : `${entry.quantity > 1 ? `${entry.quantity} × ` : ''}${entry.name}`));
  const parts = [];
  if (g.coinSaid.length) parts.push(`coin: ${g.coinSaid.join('; ')}`);
  if (things.length) parts.push(...things);
  if (g.clues.length) parts.push(...g.clues);
  const bits = [`Searched: ${where}. ${parts.length ? `FOUND, and already with the party: ${parts.join('; ')}.` : 'Nothing worth taking.'}`];
  if (g.left.length) bits.push(`Lying there to be taken if they want it: ${[...new Set(g.left)].join('; ')}.`);
  if (g.haul) bits.push(`The coin is too much to carry: it stays where it is until they settle how to move it (a wagon and beasts, a bag that holds more than it should, several trips with somebody left on guard, or only what they can carry).`);
  if (g.share?.held) bits.push(`The coin belongs to the party and to nobody in particular yet, because ${g.share.why}: a companion may bring up how it is to be split.`);
  if (g.share?.to?.length > 1) bits.push(`By what was agreed: ${g.share.to.map((t) => `${coinWords(t.cp)} to ${t.name === 'player' ? 'the player' : t.name}`).join(', ')}.`);
  if (minutes) bits.push(`It took ${minutes} minutes.`);
  if (room) bits.push(room);
  return bits.join(' ');
}
/** The same in the engine's own plain words, for when the DM cannot be asked. */
function findsPlain(g) {
  const things = [...g.coinSaid, ...g.got.map(({ entry }) => (entry.identified === false ? inWords(entry.name) : entry.quantity > 1 ? `${entry.quantity} ${entry.name}` : entry.name.toLowerCase())), ...g.clues];
  return `${things.length ? `You find ${listed(things)}.` : 'You find nothing worth taking.'}${g.left.length ? ` There ${g.left.length === 1 ? 'is' : 'are'} also ${listed([...new Set(g.left)])}.` : ''}`;
}
const finds = (g, o) => ({ type: 'loot', success: true, house: true, found: g.got.length + g.coinSaid.length + g.clues.length, coinCp: g.coin, fact: findsFact(g, o), tell: { what: findsFact(g, o), plain: findsPlain(g) }, items: g.got.map(({ entry }) => ({ item: entry.name, identified: entry.identified !== false })) });

const AD_HOC_ROOM = 2;
export async function search(parsed, context) {
  if (!context?.characterId) return null;
  if (await fighting(context)) return no('a fight is running, and nobody goes through pockets in the middle of one');
  const where = String(parsed.Where || '').trim();
  const scene = await sceneOf(context.characterId);
  await planLoot(context.characterId);
  const who = await doer(context, parsed.By);
  if (!who) return no(`${parsed.By} is not with the party`);
  const at = { campaignId: scene.campaignId, characterId: scene.pc.id };
  const careful = parsed.Careful === true || parsed.Careful === 'true';

  // Bodies.
  const dead = parsed.Kind && parsed.Kind !== 'body' ? { any: false, fresh: [] } : await theDead(context, where);
  if (dead.any) {
    const ids = []; const said = []; let beasts = 0;
    for (const e of dead.fresh) {
      const stats = safeParse(e.stats_json, null);
      let source = await dbGet("SELECT * FROM loot_sources WHERE carrier = ? AND state = 'unsearched'", [`enemy:${e.id}`]);
      if (!source) {
        const id = await addSource({ ...at, place: scene.place, kind: 'body', name: e.name, carrier: `enemy:${e.id}`, tier: tierOf(scene.level), day: scene.day });
        source = { id };
        if (NO_POCKETS.test(stats?.type || '')) beasts += 1;
        else await rollPockets(at, id, e.name, stats);
      }
      const claimed = await dbRun("UPDATE loot_sources SET state = 'searched', searched_day = ? WHERE id = ? AND state = 'unsearched'", [scene.day, source.id]);
      if (!Number(claimed.changes)) continue;
      ids.push(source.id); said.push(e.name);
    }
    if (ids.length > beasts) await surfaceFloating(scene, ids[0]);
    if (ids.length) {
      const g = await gather(scene, ids);
      if (careful) await lookCloser(context, who, ids, listed(said));
      const o = { where: listed(said), room: beasts ? 'A beast carries nothing. What its body is good for is cut from it (HARVEST), if they choose to.' : null };
      return { ...finds(g, o), ...(careful ? { pending: true } : {}) };
    }
    // Gone through already: only a closer look has anything left to give.
    if (careful) {
      const rows = await theDead(context, where, { all: true });
      const ids2 = (await Promise.all(rows.map((e) => dbGet('SELECT id FROM loot_sources WHERE carrier = ?', [`enemy:${e.id}`])))).filter(Boolean).map((s) => s.id);
      return (await lookCloser(context, who, ids2, where)) || no('there is nothing to look closer at');
    }
    return no(`${where}: gone through already, and what was there has been found`);
  }
  if (parsed.Kind === 'body' || (!parsed.Kind && BODY.test(where))) {
    const standing = context.sessionId ? await dbGet("SELECT name FROM combat_enemies WHERE session_id = ? AND status IN ('active', 'fled') AND LOWER(name) LIKE ? ORDER BY id DESC LIMIT 1", [context.sessionId, `%${words(where)[0] || '~'}%`]) : null;
    if (standing) return no(`${standing.name} is not lying there to be searched`);
  }

  // A chest, a hoard, a room: what was planned for this place first.
  const planned = scene.place ? await dbAll("SELECT * FROM loot_sources WHERE character_id = ? AND place_id = ? AND planned = 1 AND carrier IS NULL ORDER BY id", [scene.pc.id, scene.place.id]) : [];
  const room = await roomSource(context.sessionId, scene.pc.id);
  if (room && !planned.some((s) => s.id === room.id)) planned.push(room);
  const want = words(where);
  const named = planned.filter((s) => want.some((w) => words(s.name).includes(w)) || (s.kind === 'container' && /chest|box|coffer|cabinet|trunk|niche|cache/i.test(where)) || (s.kind === 'hoard' && /hoard|treasure|heap|pile|vault/i.test(where)));
  const minutes = parsed.Kind === 'hoard' || named.some((s) => s.kind === 'hoard') ? MINUTES.hoard : MINUTES.room;
  const whole = parsed.Kind === 'room' || (!named.length && !/chest|box|coffer|trunk/i.test(where));
  const targets = (named.length ? named : whole || planned.length === 1 ? planned : []).filter((s) => s.state === 'unsearched');
  const spent = named.length > 0 && !targets.length;
  if (spent && !careful) return no(`${where}: gone through already, and what was there has been found`);

  // A chest that bites (LQ15): whoever has a number banked may see it first; then it goes off.
  for (const s of targets) {
    const d = safeParse(s.detail_json, {});
    if (d.locked) {
      const f = `${s.name[0].toUpperCase()}${s.name.slice(1)} is locked. Thieves' tools could open it (LOCK_OPEN), or it could be broken, with noise.`;
      return { type: 'loot', success: true, house: true, locked: true, fact: f, tell: { what: f, plain: `${s.name[0].toUpperCase()}${s.name.slice(1)} is locked.` } };
    }
    if (d.trap && !d.trap.done && !d.trap.seen) {
      if (await spotted(context, d.trap.dc, s.name)) {
        d.trap.seen = true;
        await dbRun('UPDATE loot_sources SET detail_json = ? WHERE id = ?', [JSON.stringify(d), s.id]);
        const f = `Before anybody opens it, ${s.name} is seen to be rigged: a fine wire, a pinhole, something that waits for the lid. Nothing has gone off. Thieves' tools could make it safe (LOCK_OPEN), or they may open it and take what comes.`;
        return { type: 'loot', success: true, house: true, trap: 'seen', fact: f, tell: { what: f, plain: `Something about ${s.name} is wrong: a fine wire runs under the lid.` } };
      }
    }
    if (d.trap && !d.trap.done) return springs(context, who, s, d);
  }

  const time = await passMinutes(context, minutes, `searching ${where}`);
  const ids = [];
  for (const s of targets) if (Number((await dbRun("UPDATE loot_sources SET state = 'searched', searched_day = ? WHERE id = ? AND state = 'unsearched'", [scene.day, s.id])).changes)) ids.push(s.id);
  if (!ids.length && !spent) {
    const key = norm(where);
    const before = await dbGet("SELECT id FROM loot_sources WHERE character_id = ? AND planned = 0 AND kind = 'found' AND COALESCE(place, '') = COALESCE(?, '') AND LOWER(name) = ?", [scene.pc.id, scene.placeName, key]);
    if (before) return no(`${where}: gone through already, and what was there has been found`);
    // Somewhere nobody planned for. It may hold one of the small rewards held back, never something made up now.
    const tried = Number((await dbGet("SELECT COUNT(*) AS n FROM loot_sources WHERE character_id = ? AND planned = 0 AND kind = 'found' AND COALESCE(place, '') = COALESCE(?, '')", [scene.pc.id, scene.placeName])).n);
    const id = await addSource({ ...at, place: scene.place || { name: scene.placeName, id: null }, kind: 'found', name: where, tier: tierOf(scene.level), day: scene.day });
    await dbRun("UPDATE loot_sources SET state = 'searched' WHERE id = ?", [id]);
    ids.push(id);
    if (tried < AD_HOC_ROOM) await surfaceFloating(scene, id);
  } else if (ids.length) await surfaceFloating(scene, ids[0]);
  const g = await gather(scene, ids);
  if (careful) await lookCloser(context, who, ids, where);
  return { ...finds(g, { where, minutes }), minutes, time, ...(careful ? { pending: true } : {}) };
}
registerHandler('LOOT_SEARCH', search);

/** Investigation, whether or not there is anything: the asking gives nothing away. */
async function lookCloser(context, who, sources, where) {
  if (!sources.length) return null;
  return check(context, who, { name: 'Investigation', dc: HIDDEN.dc, effect: { kind: 'closer', sources, where } });
}
settles('closer', async ({ context, effect, made }) => {
  const scene = await sceneOf(context.characterId);
  if (!made) { const f = `${effect.by} looks closer at ${effect.where} and finds nothing more.`; return { found: 0, fact: f, tell: { what: f, plain: 'A closer look turns up nothing more.' } }; }
  const rows = await dbAll(`SELECT * FROM loot_items WHERE hidden = 1 AND state = 'placed' AND source_id IN (${effect.sources.map(() => '?').join(', ')})`, effect.sources);
  const places = rows.map((r) => safeParse(r.data_json, {}).where).filter(Boolean);
  const g = await gather(scene, effect.sources, { hidden: true });
  if (!g.got.length && !g.coin) { const f = `${effect.by} looks closer at ${effect.where}: there is nothing more, and they can be sure of it.`; return { found: 0, fact: f, tell: { what: f, plain: 'There is nothing more to find.' } }; }
  return finds(g, { where: `${effect.where}, more closely; it was hidden in ${listed(places) || 'a place nobody would look'}` });
});

async function spotted(context, dc, what) {
  try {
    const P = await import('./perceptionPreRollService.js');
    if (context.sessionId && await P.getActiveDungeon(context.sessionId)) {
      const pc = await dbGet('SELECT name FROM characters WHERE id = ?', [context.characterId]);
      const r = await P.useBankedPerception({ sessionId: context.sessionId, characterId: context.characterId, target: pc.name, trigger: 'trap', dc });
      if (r?.success) return /success/.test(r.outcome);
    }
  } catch (e) { console.warn('[loot] banked Perception could not be used:', e.message); }
  const { checkPassive } = await import('./rollRequestService.js');
  const r = await checkPassive({ sessionId: context.sessionId ?? null, characterId: context.characterId, skillName: 'Perception', dc, context: `a trap on ${what}` });
  return r?.outcome === 'passive_success';
}
async function springs(context, who, source, d) {
  d.trap.done = true;
  await dbRun('UPDATE loot_sources SET detail_json = ? WHERE id = ?', [JSON.stringify(d), source.id]);
  const r = await check(context, who, { kind: 'save', name: 'Dexterity', dc: d.trap.dc, effect: { kind: 'trap', trap: d.trap, source: source.name } });
  return r.pending ? { ...r, trap: 'sprung', fact: `As ${source.name} is opened, a trap goes off (${d.trap.type}). The player is rolling to get clear. Stop there: do not say how badly it goes or what is inside.` } : { ...r, trap: 'sprung' };
}
settles('trap', async ({ context, effect, made }) => {
  const [n, s] = effect.trap.dice.split('d').map(Number);
  const full = roll(s, n, { reason: 'a trapped chest' }).total;
  const dmg = made ? Math.floor(full / 2) : full;
  const who = effect.player ? { player: true, id: effect.characterId } : await doer(context, effect.by);
  // A Thief's Thimble takes it in their place.
  const shield = await (await import('./arcanaItemService.js')).trapShield(who.player ? 'player' : 'companion', who.id, dmg);
  if (shield.left > 0) await hurt(who, shield.left, 'a trapped chest');
  const f = `The trap on ${effect.source} has gone off: ${effect.player ? 'the player takes' : `${effect.by} takes`} ${shield.left} ${effect.trap.type} damage${made ? ', having got half clear' : ''}.${shield.line ? ` ${shield.line}.` : ''} It is on record already. ${effect.source} stands open now and has not been searched.`;
  return { damage: shield.left, fact: f, tell: { what: f, plain: `The trap catches ${effect.player ? 'you' : effect.by} for ${shield.left} damage.${shield.line ? ` ${shield.line}.` : ''} The lid stands open.` } };
});

const CLOSED = /\b(?:lock(?:ed)?|unlock|trap|wire|mechanism|pick|chest|box|strongbox|coffer|cabinet|trunk|lid|latch|niche)\b/i;
/** What is shut or rigged here on record, that these words could mean; else null. */
async function shutHere(context, said) {
  if (!CLOSED.test(said) || /\b(?:door|gate|manacles|shackles|cell)\b/i.test(said)) return null;
  const scene = await sceneOf(context.characterId);
  if (!scene?.place) return null;
  const rows = (await dbAll("SELECT * FROM loot_sources WHERE character_id = ? AND place_id = ? AND planned = 1 AND state = 'unsearched' AND carrier IS NULL ORDER BY id", [scene.pc.id, scene.place.id])).map((s) => ({ s, d: safeParse(s.detail_json, {}) }));
  return { rows };
}
/**
 * The DM asked for a plain roll at a lock, a seen trap or a chest to be forced. The record has that
 * chest, so the roll is made there: else the tale has it open and the record has it shut.
 */
export async function lockFromRoll({ name, dc, actor, looks }, context) {
  const tools = /^(?:sleight of hand|dexterity|thieves['’]? tools)$/i.test(String(name).trim());
  const force = /^(?:athletics|strength)$/i.test(String(name).trim());
  if (!context?.characterId || !(tools || force) || await fighting(context)) return null;
  const said = `${context.playerAction || ''} ${looks || ''}`;
  const hit = (await shutHere(context, said))?.rows.find(({ d }) => d.locked || (tools && d.trap?.seen && !d.trap.done));
  if (!hit) return null;
  if (tools) return lockOpen({ What: hit.s.name, By: actor }, context);
  const who = await doer(context, actor);
  if (!who) return null;
  await passMinutes(context, MINUTES.lock, 'a lock');
  return check(context, who, { name: 'Athletics', dc: Math.min(25, Math.max(10, Number(dc) || 15)), effect: { kind: 'lock', source: hit.s.id, name: hit.s.name, forced: true } });
}
/** The DM had a trap go off as a chest was opened: it is that chest's own trap, once. */
export async function trapFromHarm(context) {
  if (!context?.characterId || await fighting(context)) return null;
  const hit = (await shutHere(context, String(context.playerAction || '')))?.rows.find(({ d }) => d.trap && !d.trap.done && !d.locked);
  return hit ? springs(context, await doer(context, 'Player'), hit.s, hit.d) : null;
}

async function lockOpen(parsed, context) {
  if (!context?.characterId) return null;
  const scene = await sceneOf(context.characterId);
  const who = await doer(context, parsed.By);
  if (!who) return no(`${parsed.By} is not with the party`);
  const rows = scene.place ? await dbAll("SELECT * FROM loot_sources WHERE character_id = ? AND place_id = ? AND planned = 1 AND state = 'unsearched' AND carrier IS NULL ORDER BY id", [scene.pc.id, scene.place.id]) : [];
  const s = rows.find((r) => words(parsed.What).some((w) => words(r.name).includes(w))) || rows.find((r) => { const d = safeParse(r.detail_json, {}); return d.locked || (d.trap && !d.trap.done); });
  const d = safeParse(s?.detail_json, {});
  if (!s || !(d.locked || (d.trap?.seen && !d.trap.done))) return no('nothing here is locked or rigged on record');
  if (!(await packOf(scene.pc.id)).some((i) => /thieves['’]? tools/i.test(i.name))) return no("nobody has thieves' tools, and it takes them");
  await passMinutes(context, MINUTES.lock, 'a lock');
  // 2024 Player's Handbook, Thieves' Tools: Dexterity, DC 15 to pick a lock or disarm a trap.
  return check(context, who, { name: 'Sleight of Hand', dc: 15, effect: { kind: 'lock', source: s.id, name: s.name, trap: !d.locked } });
}
registerHandler('LOCK_OPEN', lockOpen);
settles('lock', async ({ effect, made }) => {
  const s = await dbGet('SELECT * FROM loot_sources WHERE id = ?', [effect.source]);
  const d = safeParse(s.detail_json, {});
  if (!made) { const f = `${effect.by} works at ${effect.name} ${effect.forced ? 'by main strength' : "with thieves' tools"} and cannot ${effect.trap ? 'make it safe' : 'open it'}. It is as it was; they may try again.`; return { fact: f, tell: { what: f, plain: `The ${effect.trap ? 'mechanism' : 'lock'} does not give.` } }; }
  if (effect.trap) d.trap.done = true; else d.locked = false;
  await dbRun('UPDATE loot_sources SET detail_json = ? WHERE id = ?', [JSON.stringify(d), s.id]);
  if (effect.trap) {
    const { logTrap, openSession } = await import('./experienceLogService.js');
    await logTrap({ characterId: s.character_id, sessionId: await openSession(s.character_id), sourceId: s.id, name: s.name, dice: d.trap.dice }).catch((e) => console.error('[loot] the trap was not written in the session log:', e.message));
  }
  const f = `${effect.by} ${effect.trap ? `makes ${effect.name} safe` : `${effect.forced ? 'breaks open' : 'opens'} the lock of ${effect.name}${effect.forced ? ', and anybody near heard it' : ''}. The lid is still down`}. It has not been searched yet.`;
  return { fact: f, tell: { what: f, plain: effect.trap ? 'The trap is disarmed.' : effect.forced ? 'The lock breaks with a crack.' : 'The lock clicks open.' } };
});

/** Taking what was left lying: gear off a body, or coin by the load (LQ7). */
registerHandler('LOOT_TAKE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const scene = await sceneOf(context.characterId);
  const rows = await dbAll(`SELECT i.*, s.place_id, s.place FROM loot_items i JOIN loot_sources s ON s.id = i.source_id WHERE i.character_id = ? AND i.state = 'left' ORDER BY i.id DESC`, [scene.pc.id]);
  const here = rows.filter((r) => (scene.place ? Number(r.place_id) === Number(scene.place.id) : norm(r.place) === norm(scene.placeName) || !r.place));
  if (/coin|gold|silver|copper|platinum|hoard|treasure/i.test(parsed.Item) && here.some((r) => r.kind === 'coin')) {
    const row = await lootRow(here.find((r) => r.kind === 'coin').id);
    const n = coinCount(row.data.coins);
    const room = await coinRoom(scene.pc.id);
    const how = parsed.How || 'pack';
    if (how === 'bag' && !room.bag) return no('nobody has a bag of holding');
    if (how === 'wagon' && !room.wagon) return no('there is no wagon, cart or pack beast on record for them; one has to be bought or borrowed first');
    const max = how === 'wagon' ? n : how === 'bag' ? room.bag + room.free : room.free;
    // The dearest coins first.
    const taken = {}; let left = max;
    for (const c of ['pp', 'gp', 'sp', 'cp']) { const k = Math.min(left, row.data.coins[c] || 0); if (k > 0) { taken[c] = k; row.data.coins[c] -= k; left -= k; } }
    const cp = Object.entries(taken).reduce((s, [c, k]) => s + k * COIN_CP[c], 0);
    const rest = coinCount(row.data.coins);
    const claimed = await dbRun('UPDATE loot_items SET state = ?, value_cp = value_cp - ?, name = ?, data_json = ? WHERE id = ? AND state = ? AND value_cp = ?', [rest ? 'left' : 'held', cp, Object.entries(row.data.coins).filter(([, k]) => k > 0).map(([c, k]) => `${k} ${c}`).join(', ') || row.name, JSON.stringify(row.data), row.id, 'left', row.value_cp]);
    if (!Number(claimed.changes) || !cp) return no('that coin has been taken already');
    await passMinutes(context, MINUTES.hoard, 'loading coin');
    if (how === 'bag') {
      const bag = (await packOf(scene.pc.id)).find((i) => i.name === BAG.name);
      const { bite } = await import('./magicItemDiscoveryService.js');
      const eaten = bag && await bite(context, { player: true, id: scene.pc.id, name: scene.pc.name }, bag, 'store');
      if (eaten) { const f = `${Object.entries(taken).map(([c, k]) => `${k} ${c}`).join(', ')} went into the bag, and is gone: it has been eaten. ${eaten.fact}`; return { type: 'loot', success: true, house: true, coinCp: 0, eaten: cp, fact: f, tell: { what: f, plain: 'The coin goes into the bag, and the bag closes on it like a mouth. It is gone.' } }; }
    }
    const share = await receiveCoin(scene.pc.id, cp);
    const f = `Taken: ${Object.entries(taken).map(([c, k]) => `${k} ${c}`).join(', ')}${rest ? `. ${rest} coins stay behind, where anybody could find them` : ', all of it'}.${share.held ? ` It is the party's until it is agreed how to split it (${share.why}).` : ''}`;
    return { type: 'loot', success: true, house: true, coinCp: cp, left: rest, fact: f };
  }
  const it = meant(here.filter((r) => r.kind !== 'coin').map((r) => ({ ...r, name: r.look })), parsed.Item);
  if (!it) return no(`no ${parsed.Item} was left lying here on record`);
  const suits = (await packOf(scene.pc.id)).filter((i) => ['Plate', 'Splint', 'Chain Mail', 'Ring Mail', 'Half Plate', 'Scale Mail'].includes(baseOf(i.name))).reduce((n, i) => n + (Number(i.quantity) || 1), 0);
  if (isArmorBase(baseOf(it.name)) && suits >= 1 + (await companionsOf(scene.pc.id)).length && !(await coinRoom(scene.pc.id)).wagon) return no('they already carry a heavy suit for every back in the party; another needs a wagon or a beast');
  const [entry] = await takeRows(scene.pc.id, [it.id]);
  return entry ? { type: 'loot', success: true, house: true, item: entry.name, fact: `${entry.name} is in the pack now: battered, and worth half its price at best.` } : no('it has been taken already');
});

/** Cutting a carcass (LQ19). Each part of it is tried once. */
/** One thing under several names. */
const SKIN = /\b(?:hide|pelt|fur|skin|leather|scales?|coat)\b/i;
const GLAND = /\b(?:venom|poison|gland|sac)\b/i;
registerHandler('HARVEST', async (parsed, context) => {
  if (!context?.characterId) return null;
  if (await fighting(context)) return no('a fight is running');
  const scene = await sceneOf(context.characterId);
  const who = await doer(context, parsed.By);
  if (!who) return no(`${parsed.By} is not with the party`);
  const all = await theDead(context, parsed.Body, { all: true });
  const beasts = all.filter((e) => NO_POCKETS.test(safeParse(e.stats_json, {})?.type || ''));
  if (!beasts.length) return no(all.length ? 'that body is no beast to be cut up' : `no carcass of ${parsed.Body} is on record here`);
  let body = null; let part = null; let known = [];
  for (const e of beasts) {
    const stats = safeParse(e.stats_json, {});
    const parts = partsOf(`${e.name} ${stats.name || ''}`);
    const done = (await dbAll("SELECT name FROM loot_sources WHERE carrier = ? AND kind = 'carcass'", [`carcass:${e.id}`])).map((r) => r.name);
    const open = parts.filter((p) => !done.includes(p.name));
    known = parts.map((p) => p.name);
    const asked = parsed.Part ? open.find((p) => words(parsed.Part).some((w) => words(p.name).includes(w)) || (p.meat && /food|meat|flesh/i.test(parsed.Part)) || (SKIN.test(parsed.Part) && SKIN.test(p.name)) || (GLAND.test(parsed.Part) && GLAND.test(p.name))) : open[0];
    if (asked) { body = e; part = asked; break; }
  }
  if (!body) return no(`nothing${parsed.Part ? ` like ${parsed.Part}` : ''} is left to cut from ${parsed.Body}${known.length ? `; such a beast gives ${listed(known)}, each once` : ''}`);
  await addSource({ campaignId: scene.campaignId, characterId: scene.pc.id, place: scene.place, kind: 'carcass', name: part.name, carrier: `carcass:${body.id}`, day: scene.day }).then((id) => dbRun("UPDATE loot_sources SET state = 'searched' WHERE id = ?", [id]));
  await passMinutes(context, MINUTES.harvest, `cutting up ${body.name}`);
  const skill = /nature/i.test(parsed.Skill || '') ? 'Nature' : 'Survival';
  return check(context, who, { name: skill, dc: part.dc, effect: { kind: 'harvest', part, beast: bare(body.name) } });
});
settles('harvest', async ({ context, effect, made, die }) => {
  const { part, beast } = effect;
  if (made && die !== 1) {
    const scene = await sceneOf(context.characterId);
    const id = await addItem({ campaignId: scene.campaignId, characterId: scene.pc.id, kind: 'harvest', item: { name: part.name, value_cp: part.cp }, quantity: part.meat || 1, data: { beast, ...(part.meat ? { meat: 1 } : {}), ...(part.use ? { use: part.use } : {}) } });
    const [entry] = await takeRows(scene.pc.id, [id]);
    const f = `${effect.by} cuts it cleanly: ${entry.quantity > 1 ? `${entry.quantity} days of ` : ''}${part.name} from the ${beast}, in the pack now.${part.meat ? ' Cooked, a day of it does for a day of rations.' : part.use ? ` Craftsmen want it for ${part.use}.` : ' It can be sold.'}`;
    return { item: part.name, fact: f, tell: { what: f, plain: `You take ${part.name.toLowerCase()} from the ${beast}.` } };
  }
  let more = '';
  if (die === 1) {
    const b = /venom|gland/i.test(part.name) ? HARVEST_BOTCH.venom : HARVEST_BOTCH.other;
    const [n, s] = b.dice.split('d').map(Number);
    const dmg = roll(s, n, { reason: 'a botched harvest' }).total;
    const who = effect.player ? { player: true, id: effect.characterId } : await doer(context, effect.by);
    await hurt(who, dmg, 'a botched harvest');
    more = ` Worse, ${b.says}: ${dmg} ${b.type} damage to ${effect.player ? 'the player' : effect.by}, on record already.`;
  }
  const f = `${effect.by} ruins it: the ${part.name.toLowerCase()} of the ${beast} is spoiled and good for nothing.${more}`;
  return { ruined: true, botch: die === 1, fact: f, tell: { what: f, plain: `The ${part.name.toLowerCase()} is ruined.` } };
});

export default { search, coinRoom };
