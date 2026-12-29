/**
 * Who is bound to whom (companions-systems-review CQ6; Zach 2026-12-28): attraction, courting, partners,
 * a betrothal, a marriage, kin; and children. Between the hero and anybody, between companions, and between
 * a companion and somebody in the world. The record and the behavior are here; households, estates and the
 * raising of families as something to manage are after the MVP.
 *
 *   Both have to be willing. The hero's side is the player's own words, never the DM's. The other side is
 *     who they are and how they stand with the hero, and they may refuse; a refusal is on record with why.
 *   Only grown people. Somebody the record calls a child, or gives fewer than 18 years, is bound as kin only.
 *   One marriage at a time. A second needs the end of the first on record: a death, or a parting.
 *   What a tie changes: who is next of kin, who grieves, who has reason to stay, go, or run a risk.
 *   Who knows is written down. What is private is told to nobody it was not told to.
 *
 * What people feel is weather: a tie is what they have said to one another or done, not a number.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { PC, presence } from './campaignKnowledgeService.js';
import { restsOn } from './socialCheckService.js';
import { COLD, clean, companyOf, forVoices, heroOf, isChild, listed, nameOf, no, personNamed, regardOf, saidLately, today } from './companyRecordService.js';

export const KINDS = ['attraction', 'courting', 'partners', 'betrothed', 'married', 'kin'];
const RANK = { attraction: 1, courting: 2, partners: 3, betrothed: 4, married: 5 };
/** Days from the word that a child is coming to its birth. A default. */
export const TERM_DAYS = 280;
/** How many days early the birth may be told. */
const EARLY = 28;

const ofRow = (t) => t && { ...t, known: safeParse(t.known_json, []) || [] };
const other = (t, who) => (t.a_who === String(who) ? t.b_who : t.a_who);
export const tiesOf = async (characterId, who, { state = 'open' } = {}) => (await dbAll('SELECT * FROM relationship_ties WHERE character_id = ? AND state = ? AND (a_who = ? OR b_who = ?) ORDER BY id', [characterId, state, String(who), String(who)])).map(ofRow);
const between = async (characterId, a, b) => (await tiesOf(characterId, a)).filter((t) => other(t, a) === String(b));

/** Everybody a tie or its news is known to: the two, and whoever is here, unless it is kept between them. */
async function knowers(characterId, whos, privately) {
  if (privately) return [...new Set(whos.map(String))];
  const hero = await heroOf(characterId);
  const here = hero?.campaign_id ? await presence(hero.campaign_id) : { ids: [], chapter: null };
  const mates = here.chapter ? here.ids : (await companyOf(characterId, ['active'])).map((c) => Number(c.npc_id));
  return [...new Set([...whos.map(String), PC, ...mates.map(String)])];
}

/** Whom they are married to, by any record there is: a tie, or a fact of the campaign. The name, or null. */
export async function marriedTo(characterId, who) {
  const tie = (await tiesOf(characterId, who)).find((t) => t.kind === 'married');
  if (tie) return nameOf(characterId, other(tie, who));
  if (String(who) === PC) return null;
  const hero = await heroOf(characterId);
  if (!hero?.campaign_id) return null;
  const { marriageOnRecord } = await import('./lifeEventService.js');
  return marriageOnRecord(hero.campaign_id, Number(who));
}

/** What an ending is: next of kin was theirs because of the tie, and no longer. */
async function kinAfter(characterId, tie, name) {
  if (![tie.a_who, tie.b_who].includes(PC)) return;
  await dbRun('UPDATE characters SET next_of_kin = NULL WHERE id = ? AND next_of_kin = ?', [characterId, name]);
}
export async function endTie(tie, how) {
  await dbRun("UPDATE relationship_ties SET state = 'ended', ended_day = ?, ended_how = ? WHERE id = ? AND state = 'open'", [await today(tie.campaign_id), clean(how, 200), tie.id]);
  if (tie.kind === 'married') await kinAfter(tie.character_id, tie, await nameOf(tie.character_id, other(tie, PC)));
}

/** Why this tie cannot be, or null. Reads only. */
export async function tieRefused({ characterId, a, b, kind, said = '', because = '' }) {
  if (a.who === b.who) return 'it takes two people';
  if (kind === 'kin') return null;
  for (const p of [a, b]) {
    if (p.who === PC) {
      if (isChild(await dbGet('SELECT age FROM characters WHERE id = ?', [characterId]))) return `${p.name} is not grown`;
    } else {
      const n = await dbGet("SELECT age, occupation, COALESCE(lifecycle_status, 'alive') AS life FROM npcs WHERE id = ?", [p.npcId]);
      if (isChild(n)) return `${p.name} is not grown, and nothing of that kind is possible with them`;
      if (n?.life === 'deceased') return `${p.name} is dead`;
    }
  }
  const pc = a.who === PC ? b : b.who === PC ? a : null;
  // What somebody feels for the hero is theirs. What the hero feels or agrees to is the player's to say.
  if (pc && kind !== 'attraction') {
    if (!restsOn(because, said)) return "the player's own words have to say it (Because=): nobody courts, promises or marries for them";
    if (COLD.includes((await regardOf(characterId, pc.npcId)).label)) return `${pc.name} wants nothing of the kind from the player`;
  }
  const now = (await between(characterId, a.who, b.who)).filter((t) => t.kind !== 'kin');
  if (now.some((t) => RANK[t.kind] >= RANK[kind])) return 'that is so between them already';
  if ((await between(characterId, a.who, b.who)).some((t) => t.kind === 'kin')) return `${a.name} and ${b.name} are kin`;
  if (['betrothed', 'married'].includes(kind)) {
    for (const p of [a, b]) {
      const spouse = await marriedTo(characterId, p.who);
      if (spouse) return `${p.name} is married to ${spouse}, and no end to that is on record`;
    }
  }
  return null;
}

export async function makeTie({ characterId, a, b, kind, why = null, detail = null, promise = null, privately = false, sessionId = null, state = 'open' }) {
  const hero = await heroOf(characterId);
  if (state === 'open' && RANK[kind]) for (const t of (await between(characterId, a.who, b.who)).filter((x) => RANK[x.kind])) await dbRun("UPDATE relationship_ties SET state = 'ended', ended_day = ?, ended_how = ? WHERE id = ?", [await today(hero?.campaign_id), `became ${kind}`, t.id]);
  const known = kind === 'attraction' ? [a.who] : await knowers(characterId, [a.who, b.who], privately);
  const id = Number((await dbRun(`INSERT INTO relationship_ties (campaign_id, character_id, a_who, b_who, kind, detail, promise, state, why, since_day, known_json, session_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [hero?.campaign_id ?? null, characterId, a.who, b.who, kind, clean(detail, 120) || null, clean(promise, 240) || null, state, clean(why, 240) || null, await today(hero?.campaign_id), JSON.stringify(known), sessionId])).lastInsertRowid);
  // A husband or wife is next of kin, unless the player has named somebody.
  if (state === 'open' && kind === 'married' && [a.who, b.who].includes(PC)) {
    await dbRun("UPDATE characters SET next_of_kin = ? WHERE id = ? AND (next_of_kin IS NULL OR TRIM(next_of_kin) = '')", [a.who === PC ? b.name : a.name, characterId]);
  }
  return id;
}

const IS = { attraction: (a, b) => `${a} is drawn to ${b}`, courting: (a, b) => `${a} and ${b} are courting`, partners: (a, b) => `${a} and ${b} are together`, betrothed: (a, b) => `${a} and ${b} are betrothed`, married: (a, b) => `${a} and ${b} are married`, kin: (a, b, d) => `${a} and ${b} are kin${d ? ` (${d})` : ''}` };

/** [TIE: Who= With= Kind= Do="begins|refused|ends" Why= Because= Promise= Detail= Private=] */
registerHandler('TIE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const type = 'tie'; const id = context.characterId;
  const a = await personNamed(id, parsed.Who); const b = await personNamed(id, parsed.With);
  if (!a || !b) return no(type, `nobody called ${clean(a ? parsed.With : parsed.Who, 60)} is on record`);
  const kind = parsed.Kind; const act = parsed.Do || 'begins';
  if (act === 'ends') {
    const now = (await between(id, a.who, b.who)).filter((t) => t.kind !== 'kin' && (!kind || t.kind === kind || RANK[t.kind]));
    if (!now.length) return no(type, `nothing of the kind is between ${a.name} and ${b.name}`);
    if ([a.who, b.who].includes(PC) && clean(parsed.Why).length < 6) return no(type, 'say in Why= how it ended');
    for (const t of now) await endTie(t, parsed.Why || 'they parted');
    return { type, success: true, house: true, ended: true, who: a.name, with: b.name };
  }
  if (!kind) return no(type, 'say what kind of tie in Kind=');
  if (act === 'refused') {
    // Who asked is Who; who would not is With. It is an answer to an asking, and stands with its reason.
    if (clean(parsed.Why).length < 6) return no(type, 'a refusal has a reason: say it in Why=');
    await makeTie({ characterId: id, a, b, kind, why: parsed.Why, privately: parsed.Private === true, sessionId: context.sessionId ?? null, state: 'refused' });
    return { type, success: true, house: true, refused: true, who: a.name, with: b.name };
  }
  const reason = await tieRefused({ characterId: id, a, b, kind, said: await saidLately(context.sessionId, context.playerAction || ''), because: parsed.Because });
  if (reason) return { type, success: false, house: true, reason, why: `${a.name} and ${b.name} are not ${kind === 'attraction' ? 'drawn to one another' : kind}: ${reason}` };
  await makeTie({ characterId: id, a, b, kind, why: parsed.Why, detail: parsed.Detail, promise: parsed.Promise, privately: parsed.Private === true, sessionId: context.sessionId ?? null });
  return { type, success: true, house: true, kind, who: a.name, with: b.name };
});

// ── Children ───────────────────────────────────────────────────────────────
const parentsOf = (k) => [k.parent_a, k.parent_b].filter(Boolean);
export const childrenOf = async (characterId, who) => (await dbAll("SELECT * FROM children WHERE character_id = ? AND state != 'lost' ORDER BY id", [characterId])).filter((k) => !who || parentsOf(k).includes(String(who)));

/** [CHILD: Do="expected|born|adopted|lost" Parent= Other= Name= Because= Raised_By= Private=] */
registerHandler('CHILD', async (parsed, context) => {
  if (!context?.characterId) return null;
  const type = 'child'; const id = context.characterId;
  const a = await personNamed(id, parsed.Parent); const b = parsed.Other ? await personNamed(id, parsed.Other) : null;
  if (!a || (parsed.Other && !b)) return no(type, `nobody called ${clean(a ? parsed.Other : parsed.Parent, 60)} is on record`);
  const hero = await heroOf(id); const day = await today(hero?.campaign_id);
  const parents = [a, b].filter(Boolean); const mine = parents.some((p) => p.who === PC);
  const expected = (await childrenOf(id, a.who)).find((k) => k.state === 'expected' && (!b || parentsOf(k).includes(b.who)));
  const known = JSON.stringify(await knowers(id, parents.map((p) => p.who), parsed.Private === true));
  if (parsed.Do === 'lost') {
    const child = expected || (await childrenOf(id, a.who)).find((k) => k.name && clean(parsed.Name).toLowerCase() === k.name.toLowerCase());
    if (!child) return no(type, 'no such child is on record');
    await dbRun("UPDATE children SET state = 'lost' WHERE id = ?", [child.id]);
    return { type, success: true, house: true, state: 'lost' };
  }
  for (const p of parents) {
    const row = p.who === PC ? await dbGet('SELECT age FROM characters WHERE id = ?', [id]) : await dbGet('SELECT age, occupation FROM npcs WHERE id = ?', [p.npcId]);
    if (isChild(row)) return no(type, `${p.name} is not grown`);
  }
  if (parsed.Do === 'born') {
    if (!expected) return no(type, `no child of ${a.name}'s is on record as expected`);
    if (day != null && expected.due_day != null && day < expected.due_day - EARLY) return { type, success: false, house: true, reason: `the child is not due for ${expected.due_day - day} days`, why: `The child has not been born: it is not due for ${expected.due_day - day} days` };
    return { type, success: true, house: true, state: 'living', name: await welcome({ id, hero, child: expected, name: parsed.Name, raisedBy: parsed.Raised_By, day }) };
  }
  // The hero becomes a parent by the player's own word, never by the DM's.
  if (mine && !restsOn(parsed.Because, await saidLately(context.sessionId, context.playerAction || ''))) return no(type, "the player's own words have to say they mean it (Because=)");
  if (parsed.Do === 'expected') {
    if (expected) return no(type, 'that is on record already');
    if (!b) return no(type, 'say who the other parent is in Other=');
    await dbRun("INSERT INTO children (campaign_id, character_id, parent_a, parent_b, state, since_day, due_day, known_json, session_id) VALUES (?, ?, ?, ?, 'expected', ?, ?, ?, ?)",
      [hero?.campaign_id ?? null, id, a.who, b.who, day, day == null ? null : day + TERM_DAYS, known, context.sessionId ?? null]);
    return { type, success: true, house: true, state: 'expected', due: TERM_DAYS };
  }
  const row = await dbRun("INSERT INTO children (campaign_id, character_id, parent_a, parent_b, state, adopted, since_day, known_json, session_id) VALUES (?, ?, ?, ?, 'expected', 1, ?, ?, ?)", [hero?.campaign_id ?? null, id, a.who, b?.who ?? null, day, known, context.sessionId ?? null]);
  const child = await dbGet('SELECT * FROM children WHERE id = ?', [Number(row.lastInsertRowid)]);
  const already = await personNamed(id, parsed.Name);
  return { type, success: true, house: true, state: 'living', name: await welcome({ id, hero, child, name: parsed.Name, raisedBy: parsed.Raised_By, day, npcId: already?.npcId ?? null }) };
});

/** In the world: a person of their own on record, and kin to both. */
async function welcome({ id, hero, child, name, raisedBy, day, npcId = null }) {
  const called = clean(name, 60) || 'the child';
  const race = child.parent_a === PC ? hero?.race : (await dbGet('SELECT race FROM npcs WHERE id = ?', [Number(child.parent_a)]))?.race;
  const who = npcId ?? Number((await dbRun("INSERT INTO npcs (name, race, age, occupation, relationship_to_party, campaign_availability, background_notes) VALUES (?, ?, ?, 'child', 'ally', 'unavailable', ?)",
    [called, race || 'Human', child.adopted ? 'child' : '0 years', `A child of ${listed(await Promise.all(parentsOf(child).map((p) => nameOf(id, p))))}.`])).lastInsertRowid);
  await dbRun("UPDATE children SET state = 'living', npc_id = ?, name = ?, born_day = ?, raised_by = ? WHERE id = ?", [who, called, child.adopted ? null : day, clean(raisedBy, 160) || null, child.id]);
  for (const p of parentsOf(child)) await makeTie({ characterId: id, a: { who: p, name: await nameOf(id, p) }, b: { who: String(who), name: called }, kind: 'kin', detail: child.adopted ? 'parent and taken-in child' : 'parent and child' });
  return called;
}

// ── Death ──────────────────────────────────────────────────────────────────
/** Who they were bound to, nearest first: whom their things go to, and who grieves. */
export async function nearestTo(characterId, who) {
  const order = ['married', 'betrothed', 'partners', 'kin', 'courting'];
  const ties = (await tiesOf(characterId, who)).filter((t) => order.includes(t.kind)).sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
  return Promise.all(ties.map(async (t) => ({ who: other(t, who), name: await nameOf(characterId, other(t, who)), kind: t.kind, detail: t.detail })));
}
/** A death ends what stood between them, all but kinship. A return takes that up again, where nobody has bound themselves since. */
export async function partedByDeath(characterId, who) {
  for (const t of await tiesOf(characterId, who)) if (t.kind !== 'kin') await endTie(t, 'death');
}
export async function restoredFromDeath(characterId, who) {
  for (const t of await tiesOf(characterId, who, { state: 'ended' })) {
    if (t.ended_how !== 'death') continue;
    const free = t.kind !== 'married' || !(await marriedTo(characterId, other(t, who)));
    if (free) await dbRun("UPDATE relationship_ties SET state = 'open', ended_day = NULL, ended_how = NULL WHERE id = ?", [t.id]);
  }
}

// ── For the DM, and for the player ─────────────────────────────────────────
/** What is between them, with who does not know it. */
export async function tieLines(characterId, { voices = null } = {}) {
  const mates = new Set([PC, ...(await companyOf(characterId)).map((c) => String(c.npc_id))]);
  const out = [];
  for (const t of (await dbAll("SELECT * FROM relationship_ties WHERE character_id = ? AND state = 'open' ORDER BY id", [characterId])).map(ofRow)) {
    if (!mates.has(t.a_who) && !mates.has(t.b_who)) continue;
    if (!forVoices(voices, [t.a_who, t.b_who, ...t.known])) continue;
    const [a, b] = [await nameOf(characterId, t.a_who), await nameOf(characterId, t.b_who)];
    const secret = !t.known.includes(PC) ? ' THE PLAYER DOES NOT KNOW THIS: it shows in small things and is never said for them.' : [t.a_who, t.b_who].includes(PC) && t.known.length <= 2 ? ' It is between the two of them: nobody else knows, or says so.' : '';
    out.push(`${IS[t.kind](a, b, t.detail)}.${t.promise ? ` Promised: ${t.promise}.` : ''}${secret}`);
  }
  for (const t of (await dbAll("SELECT * FROM relationship_ties WHERE character_id = ? AND state = 'refused' AND (a_who = 'pc' OR b_who = 'pc') ORDER BY id DESC LIMIT 3", [characterId])).map(ofRow)) {
    if (!forVoices(voices, [t.a_who, t.b_who])) continue;
    out.push(`${await nameOf(characterId, t.a_who)} asked ${await nameOf(characterId, t.b_who)} for more than friendship and was refused: ${t.why}. It stands until something between them changes.`);
  }
  const hero = await heroOf(characterId); const day = await today(hero?.campaign_id);
  for (const k of await childrenOf(characterId)) {
    if (!parentsOf(k).some((p) => mates.has(p))) continue;
    const of = listed(await Promise.all(parentsOf(k).map((p) => nameOf(characterId, p))));
    if (k.state === 'expected') out.push(day != null && k.due_day != null && day >= k.due_day - EARLY ? `The child of ${of} is due about now. When it is born: [CHILD: Do="born" Parent="${await nameOf(characterId, k.parent_a)}" Name="..." Raised_By="..."].` : `${of} are expecting a child${day != null && k.due_day != null ? `, in about ${Math.max(1, Math.round((k.due_day - day) / 30))} months` : ''}.`);
    else out.push(`${k.name} is the child of ${of}${k.raised_by ? `, in the care of ${k.raised_by} while they are on the road` : ''}.`);
  }
  return out;
}
/** What the player knows of who is bound to whom. Nothing kept from them is in it. */
export async function tiesKnownToPlayer(characterId) {
  const out = [];
  for (const t of (await dbAll("SELECT * FROM relationship_ties WHERE character_id = ? AND state = 'open' ORDER BY id", [characterId])).map(ofRow)) {
    if (!t.known.includes(PC)) continue;
    out.push({ kind: t.kind, sessionId: t.session_id, who: [t.a_who, t.b_who], says: IS[t.kind](await nameOf(characterId, t.a_who), await nameOf(characterId, t.b_who), t.detail) });
  }
  return out;
}
export default { tiesOf, makeTie, endTie, marriedTo, nearestTo, partedByDeath, restoredFromDeath, tieLines, tiesKnownToPlayer };
