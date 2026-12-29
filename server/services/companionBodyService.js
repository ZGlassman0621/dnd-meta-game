/**
 * After a companion's death (companions-systems-review CQ5, Zach 2026-12-28): the body, their things, who
 * they go to, who grieves, and the slower ways back.
 *
 *   The death goes on record at once and everywhere: the person, the company, the promises made to them.
 *   The body lies where they fell until somebody carries it, buries it or leaves it. Their pack, arms and
 *     coin lie with it until somebody takes them, or hands them to whoever they go to.
 *   Whom they go to and who grieves is read from who was bound to them (tieService), never made up.
 *   The way back is the book's, as for the hero: a spell in its time, a diamond out of the party's own pack or
 *     bought with its own gold, and somebody who can cast it. The party carries the body there by the
 *     ordinary road, and the hero, who is alive, is the one who asks and pays.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { isDeadCompanion, momentNow, runningFight } from './companionDeathService.js';
import { clean, companyOf, heroOf, listed, no, saidLately, today } from './companyRecordService.js';
import { nearestTo, partedByDeath, restoredFromDeath } from './tieService.js';
import { moveCoin, norm, packOf, removeFromPack, savePack } from './lootLedgerService.js';
import { coinWords } from './campaignBuilder/serviceRules.js';
import { restsOn } from './socialCheckService.js';
import { check, settles } from './lootRollService.js';

/** How long the company's record keeps a death before the DM's eyes. A default. */
const MOURNED_DAYS = 30;
const type = 'companion_death';
const done = (o) => ({ type, success: true, house: true, ...o });
const HOW = { married: 'married to them', betrothed: 'betrothed to them', partners: 'their partner', kin: 'their kin', courting: 'courting them' };

// ── Before it comes to that ────────────────────────────────────────────────
/** The book's: a Wisdom (Medicine) check to stabilize somebody at 0 hit points with bare hands. */
const FIRST_AID_DC = 10;
const aid = (o) => ({ type: 'healers_kit', check: true, house: true, ...o });
/** No kit, or none left in it: hands and a Medicine check, whoever is down. */
export async function firstAid({ characterId, sessionId, user, target }) {
  const r = await check({ characterId, sessionId }, { player: user.kind === 'player', id: user.id, name: user.name }, { name: 'medicine', dc: FIRST_AID_DC, effect: { kind: 'first_aid', target } });
  if (r.success === false && !r.said) return { type: 'healers_kit', success: false, reason: r.reason };
  return aid({ success: true, pending: !!r.pending, stable: !!r.stable, said: r.said || null, fact: r.fact, user: user.name, target: target.name, targetKind: target.kind, recovery: r.recovery || null });
}
settles('first_aid', async ({ context, effect, made }) => {
  const { makeStable, memberState } = await import('./healersKitService.js');
  const { target, by } = effect;
  const now = await memberState(target);
  if (!now || now.dead || now.hp > 0 || now.stable) return { stable: false, said: `${by} kneels by ${target.name}.`, fact: `${target.name} is no longer dying, and there was nothing to do.` };
  if (!made) return { stable: false, said: `${by} works on ${target.name}, and the bleeding does not stop.`, fact: `${by} tried to stabilize ${target.name} and could not. ${target.name} is STILL DYING at 0 hit points.` };
  const recovery = await makeStable(target, context);
  return { stable: true, recovery, said: `${by} stops the bleeding: ${target.name} will live.`, fact: `${by} has stabilized ${target.name}: still at 0 hit points and unconscious, no more death saves.` };
});

/** The death, on record and everywhere it matters. Once for each death. */
export async function recordCompanionDeath(companionId, { cause = null, sessionId = null } = {}) {
  const c = await dbGet('SELECT c.*, n.name, n.death_cause, n.death_location FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [companionId]);
  if (!c || await dbGet('SELECT 1 AS ok FROM companion_deaths WHERE companion_id = ? AND returned = 0', [companionId])) return;
  const heroId = Number(c.recruited_by_character_id); const npcId = Number(c.npc_id);
  const hero = await heroOf(heroId);
  const here = ['away', 'absent', 'departed'].includes(c.status) ? null : hero?.current_location;
  const how = cause || c.death_cause || 'wounds';
  const place = c.death_location || here || c.whereabouts || null;
  const nearest = await nearestTo(heroId, npcId);
  const heir = nearest.find((t) => t.kind !== 'courting') || null;
  const mourners = new Map(nearest.map((t) => [t.name, HOW[t.kind]]));
  for (const m of [hero?.name, ...(await companyOf(heroId)).filter((x) => Number(x.id) !== Number(companionId)).map((x) => x.name)]) if (m && !mourners.has(m)) mourners.set(m, 'travelled with them');
  await dbRun(`INSERT INTO companion_deaths (campaign_id, character_id, companion_id, npc_id, cause, place, game_day, session_id, body_place, heir, heir_how, grievers_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [hero?.campaign_id ?? null, heroId, companionId, npcId, how, place, await today(hero?.campaign_id), sessionId, place, heir?.name ?? null, heir ? heir.detail || HOW[heir.kind] : null, JSON.stringify([...mourners].map(([name, why]) => ({ name, why })))]);
  await dbRun("UPDATE companions SET status = 'deceased', dismissed_at = COALESCE(dismissed_at, CURRENT_TIMESTAMP) WHERE id = ?", [companionId]);
  await partedByDeath(heroId, npcId);
  await dbRun("UPDATE companion_terms SET state = 'past' WHERE character_id = ? AND npc_id = ? AND state = 'open'", [heroId, npcId]);
  await dbRun("UPDATE companion_strains SET state = 'past' WHERE character_id = ? AND npc_id = ? AND state = 'open'", [heroId, npcId]);
  if (hero?.campaign_id) {
    const { propagateNpcDeath } = await import('./npcLifecycleService.js');
    await propagateNpcDeath(npcId, hero.campaign_id, heroId, { cause: how, location: place, gameDay: await today(hero.campaign_id), sessionId });
  }
}
/** Brought back: what the death ended is taken up again where it can be. */
export async function companionReturned(companionId) {
  const d = await dbGet('SELECT * FROM companion_deaths WHERE companion_id = ? AND returned = 0 ORDER BY id DESC LIMIT 1', [companionId]);
  if (!d) return;
  await dbRun('UPDATE companion_deaths SET returned = 1 WHERE id = ?', [d.id]);
  await restoredFromDeath(d.character_id, d.npc_id);
}

const fallen = (characterId) => dbAll('SELECT d.*, n.name FROM companion_deaths d JOIN npcs n ON n.id = d.npc_id WHERE d.character_id = ? AND d.returned = 0 ORDER BY d.id DESC', [characterId]);
const named = async (characterId, said) => { const all = await fallen(characterId); return all.find((d) => norm(d.name) === norm(said) || norm(d.name.split(' ')[0]) === norm(said)) || null; };
const isHere = (d, hero) => d.body === 'with the party' || !d.body_place || norm(d.body_place) === norm(hero?.current_location);

/** Their pack, what they wore and their coin, off the body. */
async function stripBody(companionId) {
  const c = await dbGet('SELECT inventory, equipment, gold_gp, gold_sp, gold_cp FROM companions WHERE id = ?', [companionId]);
  const worn = safeParse(c.equipment, {}) || {};
  const items = [...(safeParse(c.inventory, []) || []), ...(Array.isArray(worn) ? worn : Object.values(worn))].map((i) => (typeof i === 'string' ? { name: i, quantity: 1 } : i)).filter((i) => i?.name);
  const cp = (Number(c.gold_gp) || 0) * 100 + (Number(c.gold_sp) || 0) * 10 + (Number(c.gold_cp) || 0);
  await dbRun("UPDATE companions SET inventory = '[]', equipment = '{}', gold_gp = 0, gold_sp = 0, gold_cp = 0 WHERE id = ?", [companionId]);
  return { items, cp };
}

/** [BODY: Who= Do="carry|leave|bury|take|pass" Where= To=] */
registerHandler('BODY', async (parsed, context) => {
  if (!context?.characterId) return null;
  const heroId = context.characterId;
  const d = await named(heroId, parsed.Who);
  if (!d) return no(type, `nobody called ${clean(parsed.Who, 60)} lies dead on the company's record`);
  if (await runningFight(context.sessionId)) return no(type, 'not while the fight is on');
  const hero = await heroOf(heroId);
  if (!isHere(d, hero)) return no(type, `${d.name} lies at ${d.body_place}, and the party is not there`);
  if (d.body === 'buried' && parsed.Do !== 'pass') return no(type, `${d.name} is buried`);
  const at = clean(parsed.Where, 120) || hero?.current_location || d.body_place;
  if (['carry', 'leave', 'bury'].includes(parsed.Do)) {
    const body = { carry: 'with the party', leave: 'left', bury: 'buried' }[parsed.Do];
    await dbRun('UPDATE companion_deaths SET body = ?, body_place = ? WHERE id = ?', [body, parsed.Do === 'carry' ? null : at, d.id]);
    return done({ person: d.name, body, place: parsed.Do === 'carry' ? null : at });
  }
  if (parsed.Do === 'take') {
    if (d.gear !== 'on the body') return no(type, `there is nothing left on ${d.name} to take`);
    const got = await stripBody(d.companion_id);
    await savePack(heroId, [...await packOf(heroId), ...got.items]);
    if (got.cp) await moveCoin('characters', heroId, got.cp);
    await dbRun("UPDATE companion_deaths SET gear = 'taken', gear_json = ? WHERE id = ?", [JSON.stringify(got), d.id]);
    const what = [...got.items.map((i) => i.name), ...(got.cp ? [coinWords(got.cp)] : [])];
    return done({ person: d.name, gear: 'taken', what });
  }
  // Handed to whoever they go to.
  if (d.gear === 'passed on') return no(type, `${d.name}'s things have gone where they were to go`);
  const to = clean(parsed.To, 80) || d.heir;
  if (!to) return no(type, 'say in To= who is given their things');
  if (d.gear === 'on the body') await stripBody(d.companion_id);
  else {
    const had = safeParse(d.gear_json, {}) || {};
    for (const i of had.items || []) await removeFromPack(heroId, i.name, Number(i.quantity) || 1, 'sold');
    if (had.cp) await moveCoin('characters', heroId, -had.cp);
  }
  await dbRun("UPDATE companion_deaths SET gear = 'passed on', heir = ?, heir_how = CASE WHEN heir = ? THEN heir_how ELSE 'given them by the company' END WHERE id = ?", [to, to, d.id]);
  return done({ person: d.name, gear: 'passed on', to });
});

/** Where the party is, who could raise the dead there, and the spell that still reaches: { place, level, spell } or { why }. */
export async function helpFor(characterId, d) {
  const slow = await import('./slowRevivalService.js');
  const known = await slow.recordedPlaces(characterId);
  if (!known.here) return { why: 'nobody here can raise the dead' };
  const outer = known.here.inside ? known.places.find((p) => Number(p.place_row) === Number(known.here.near_place_id)) : null;
  const place = [known.here, outer].filter(Boolean).sort((a, b) => slow.helpAt(b) - slow.helpAt(a))[0];
  if (!place.open || !slow.helpAt(place)) return { why: `nobody at ${known.here.name} can raise the dead` };
  const stamp = safeParse((await dbGet('SELECT death_stamp FROM companions WHERE id = ?', [d.companion_id]))?.death_stamp, null);
  if (stamp?.unwilling) return { why: `${d.name}'s spirit has refused to return` };
  const since = stamp?.hour == null ? Infinity : (await momentNow(null, characterId)).hour - stamp.hour;
  const spell = slow.inReach(since + 1, slow.helpAt(place));
  return spell ? { place, spell } : { why: `${d.name} has been dead too long for anybody at ${place.name} to reach` };
}

/** [RAISE_THE_DEAD: Who= Choice="cast|refuse" Payment="gold|debt|service" Gold= Reason= Because=]: what the priest who was asked has decided. */
registerHandler('RAISE_THE_DEAD', async (parsed, context) => {
  if (!context?.characterId) return null;
  const heroId = context.characterId;
  const d = await named(heroId, parsed.Who);
  if (!d) return no(type, `nobody called ${clean(parsed.Who, 60)} lies dead on the company's record`);
  const hero = await heroOf(heroId);
  if (hero?.is_dead) return no(type, 'the player is dead');
  if (!isHere(d, hero) || ['left', 'where they fell'].includes(d.body) && norm(d.body_place) !== norm(hero?.current_location)) return no(type, `${d.name}'s body is not here`);
  if (parsed.Choice === 'refuse') return done({ person: d.name, refused: true, reason: clean(parsed.Reason, 200) });
  if (!restsOn(parsed.Because, await saidLately(context.sessionId, context.playerAction || ''))) return no(type, "the player's own words have to ask for it and take the price (Because=)");
  const slow = await import('./slowRevivalService.js');
  const { checkSpellMaterial, spendSpellMaterial } = await import('./spellMaterialService.js');
  const { spellMaterial } = await import('../data/spellCatalog.js');
  const { returnToLife, returnedAs, revivalTarget } = await import('./revivalService.js');
  const help = await helpFor(heroId, d);
  const fails = (why) => ({ type, success: false, house: true, reason: why, tell: { what: `${d.name} was not called back: ${why}. The rite did not take place, and nothing was paid.`, plain: `It cannot be done: ${why}.` } });
  if (help.why) return fails(help.why);
  const { place, spell } = help;
  const favor = !!(place.origin && place.offers?.favor);
  const list = await slow.purses(heroId, []);
  const cost = spellMaterial(spell.name).costGp;
  const have = (await checkSpellMaterial(heroId, spell.name)).ok;
  const lent = !have && favor && slow.goldIn(list) < cost;
  if (!have && !lent && slow.goldIn(list) < cost) return fails(`the rite takes a diamond worth ${cost.toLocaleString('en-US')} gold, and the party has neither the stone nor the gold`);
  if (!have) await slow.buyDiamond(heroId, list, cost, { lent });
  await spendSpellMaterial(heroId, await checkSpellMaterial(heroId, spell.name));
  const fee = slow.feeFor(spell, favor);
  const priest = await slow.priestAt(heroId, place);
  const paid = [lent ? `a debt of ${cost.toLocaleString('en-US')} gold for the diamond` : have ? 'the diamond' : `${cost.toLocaleString('en-US')} gold for the diamond`,
    ...await slow.settle({ characterId: heroId, hero: d.name, answer: parsed, list, fee, place, priest, lent: lent ? cost : 0 })];
  const target = await revivalTarget(context.sessionId, heroId, d.name);
  await returnToLife(context.sessionId, heroId, spell, target);
  const { advanceClockForSession } = await import('./restTimeService.js');
  await advanceClockForSession({ sessionId: context.sessionId, characterId: heroId, hours: 1, reason: 'time_advance' });
  const what = `${d.name} IS ALIVE AGAIN ${returnedAs(spell)}: ${priest?.name || `those who serve at ${place.name}`} cast ${spell.name} over an hour's rite. Paid: ${listed(paid)}. Tell the end of the rite and ${d.name}'s first breath.`;
  return done({ person: d.name, raised: true, paid, tell: { what, plain: `${d.name} draws a breath, and then another. It cost ${listed(paid)}.` } });
});

/** Things a rescued companion left where they fell, got back where they lie. */
export async function recoverLeftBehind(characterId) {
  const hero = await heroOf(characterId); const names = [];
  for (const r of await dbAll(`SELECT l.rowid AS id, l.cost, l.companion_id, n.name, c.inventory, c.equipment FROM companion_last_chances l JOIN companions c ON c.id = l.companion_id JOIN npcs n ON n.id = c.npc_id
      WHERE c.recruited_by_character_id = ? AND l.saved = 1 AND l.cost IS NOT NULL`, [characterId])) {
    const left = safeParse(r.cost, {}) || {};
    if (left.recovered || (left.place && hero?.current_location && norm(left.place) !== norm(hero.current_location))) continue;
    const pack = safeParse(r.inventory, []) || []; const worn = safeParse(r.equipment, {}) || {};
    for (const [slot, i] of Object.entries(left.worn || {})) { if (Array.isArray(worn) || worn[slot]?.name) pack.push(i); else worn[slot] = i; names.push(i.name); }
    for (const i of left.items || []) { pack.push(i); names.push(i?.name || String(i)); }
    await dbRun('UPDATE companions SET inventory = ?, equipment = ? WHERE id = ?', [JSON.stringify(pack), JSON.stringify(worn), r.companion_id]);
    if (left.cp) { await moveCoin('companions', r.companion_id, left.cp); names.push(`${r.name}'s coin`); }
    await dbRun('UPDATE companion_last_chances SET cost = ? WHERE rowid = ?', [JSON.stringify({ ...left, recovered: true }), r.id]);
  }
  return names;
}

/** For the DM: the dead of the company, what became of them, and who feels it. */
export async function deathLines(characterId) {
  const hero = await heroOf(characterId); const day = await today(hero?.campaign_id);
  const out = [];
  for (const d of await fallen(characterId)) {
    const ago = day != null && d.game_day != null ? day - d.game_day : null;
    const open = d.body === 'with the party' || d.gear === 'taken';
    if (ago != null && ago > MOURNED_DAYS && !open) continue;
    const c = await dbGet('SELECT * FROM companions WHERE id = ?', [d.companion_id]);
    if (!isDeadCompanion(c)) continue;
    const body = { 'with the party': 'The party carries the body.', buried: `Buried at ${d.body_place}.`, left: `The body was left at ${d.body_place}.`, 'where they fell': `The body lies where they fell${d.body_place ? `, at ${d.body_place}` : ''}.` }[d.body];
    const gear = { 'on the body': 'Their things are on them still.', taken: 'The player has their things.', 'passed on': `Their things went to ${d.heir}.` }[d.gear];
    const mourners = (safeParse(d.grievers_json, []) || []).filter((g) => g.name !== hero?.name).map((g) => `${g.name} (${g.why})`);
    out.push(`${d.name} is DEAD${ago == null ? '' : ago < 1 ? ', today' : `, ${ago} day${ago === 1 ? '' : 's'} ago`}, of ${d.cause}. ${body} ${gear}${d.heir && d.gear !== 'passed on' ? ` By right they go to ${d.heir}, ${d.heir_how}.` : ''}${mourners.length ? ` Who grieves: ${mourners.join('; ')}. Grief is as each of them is, for as long as it takes, and never told as a number or a stage.` : ''}`);
    if (d.body === 'with the party' || isHere(d, hero) && d.body !== 'buried') {
      const help = await helpFor(characterId, d);
      if (!help.why) out.push(`Somebody at ${help.place.name} could still try to call ${d.name} back, if the party asks. Play them as themselves: they may refuse, and they have a price. When they have decided and the player has taken the price: [RAISE_THE_DEAD: Who="${d.name}" Choice="cast" Payment="gold" Gold=200 Because="the player's words"]. Tell no outcome: the engine says what came of it.`);
    }
  }
  for (const r of await dbAll(`SELECT l.cost, n.name FROM companion_last_chances l JOIN companions c ON c.id = l.companion_id JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND l.saved = 1 AND l.cost IS NOT NULL ORDER BY l.rowid DESC LIMIT 4`, [characterId])) {
    const left = safeParse(r.cost, {}) || {};
    const things = [...Object.values(left.worn || {}), ...(left.items || [])].map((i) => i?.name || String(i));
    out.push(`${r.name} owes ${left.owedTo} their life, and does not forget it.${!left.recovered && things.length ? ` Still lying at ${left.place}: ${things.join(', ')} (theirs again with [GEAR_RECOVERED] when the party is there and has them).` : ''}`);
  }
  return out;
}
export default { recordCompanionDeath, companionReturned, deathLines, helpFor, recoverLeftBehind };
