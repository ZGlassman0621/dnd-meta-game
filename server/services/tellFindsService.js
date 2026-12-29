/**
 * What was found, said in the DM's own voice (loot-systems-review). The engine's results that carry
 * `tell: { what, plain }` came about after the DM had stopped speaking: they are given to the DM as fact,
 * to tell now. If the DM cannot be asked, the engine's plain words stand in: a find is never left unsaid.
 */
import { dbAll } from '../database.js';
import { magicCatalogue } from '../data/magicItemFacts.js';
import { inWords } from '../data/lootLooks.js';
import { packOf } from './lootLedgerService.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lower = (s) => String(s)[0].toLowerCase() + String(s).slice(1);
const heldUnknown = (characterId) => dbAll("SELECT name, look, known, data_json FROM loot_items WHERE character_id = ? AND state = 'held' AND kind = 'magic' AND (known = 0 OR (json_extract(data_json, '$.cursed') = 1 AND json_extract(data_json, '$.curseKnown') IS NULL))", [characterId]);
/** Do they carry a thing nobody knows? Then a reply is read before it is shown. */
export const carriesUnknown = async (characterId) => (await heldUnknown(characterId)).length > 0;
/**
 * The DM is never told what an unknown thing is, and sometimes guesses from its look, rightly or not. A name
 * that nobody gave it is taken out of the reply and the look put in its place. `given`: what was said at the
 * table and to the DM for this reply (not its standing rules, whose examples name things too).
 */
export async function withoutGuesses(text, { characterId, given = '' }) {
  if (!text || !characterId) return text;
  const rows = await heldUnknown(characterId);
  if (!rows.length) return text;
  const { lootLines } = await import('./lootFactsService.js');
  const allowed = `${given}\n${(await packOf(characterId)).filter((i) => i.identified !== false).map((i) => i.name).join('\n')}\n${(await lootLines(characterId).catch(() => [])).join('\n')}`.toLowerCase();
  let out = text;
  const swap = (name, look, proper = false) => {
    if (!name || name.toLowerCase() === look.toLowerCase() || allowed.includes(name.toLowerCase())) return;
    out = out.replace(new RegExp(`(^|[.!?]["”*]*\\s+|\\n)?(\\b(?:an?|the|your|his|her|their|my|this|that)\\s+)?(?<![\\w+])${esc(name)}(?!\\w)`, 'gi'), (_, start, article) => {
      const said = proper ? `${article || ''}${look}` : article && !/^an?\s/i.test(article) ? `${article}${lower(look)}` : inWords(look);
      return start !== undefined ? start + said[0].toUpperCase() + said.slice(1) : said;
    });
  };
  const names = magicCatalogue().map((i) => i.name.replace(/\s*\(.*\)$/, '')).filter((n) => / /.test(n));
  for (const r of rows) {
    const d = JSON.parse(r.data_json || '{}');
    const look = Number(r.known) ? d.passes || r.look : r.look;
    swap(d.spell ? `Scroll of ${d.spell}` : r.name, look, !!(Number(r.known) && d.passes));
    if (Number(r.known)) continue;
    if (d.passes) swap(d.passes, look);
    const kinds = new Set(look.toLowerCase().split(/[^a-z]+/));
    for (const n of names) if (n.toLowerCase().split(/[^a-z]+/).slice(0, 1).some((w) => kinds.has(w)) && out.toLowerCase().includes(n.toLowerCase())) swap(n, look);
  }
  return out;
}

/** `unless`: what the reply says already when it needs no second telling. */
export const tellsOf = (handlerResults, reply = '') => (handlerResults || []).filter((hr) => hr?.ok && hr.result?.tell?.plain && !hr.result.tell.unless?.test(reply)).map((hr) => hr.result.tell);
export function tellDirective(tells) {
  return `[ENGINE FACT, binding: what came of it just now.\n${tells.map((t) => `- ${t.what}`).join('\n')}\nGo on from where you stopped and tell the player this, in two to four sentences, as they see and feel it. Say every thing and every number of coins that is listed, and nothing that is not: no other find, no guess at what an unknown thing is or does. Do not speak of the engine, of rolls or of what number was needed. Do not decide who gets what. Write no markers.]`;
}
const COINS = /\b(\d[\d,]*) (cp|sp|gp|pp)\b/g;
const SPOKEN = { cp: /copper|\bcp\b/i, sp: /silver|\bsp\b/i, gp: /gold|\bgp\b/i, pp: /platinum|\bpp\b/i };
/** The DM's words if they are fit to be shown, else null: not empty, no engine talk, and every coin of the plain words in them. */
export function settleTell(reply, tells, strip) {
  const text = String(strip(String(reply || ''))).replace(/\[[^\]]*\]/g, '').trim();
  if (text.length < 15) return null;
  if (/\b(?:engine|DC ?\d+|LOOT_|ITEM_|unidentified|marker)\b/i.test(text)) return null;
  for (const t of tells) for (const [, n, c] of t.plain.matchAll(COINS)) if (Number(n.replace(/,/g, '')) > 0 && !SPOKEN[c].test(text)) return null;
  return text;
}

// ── What the reply said and is not so ──────────────────────────────────────
// The DM writes a sale and its marker in one breath. When the engine settles it otherwise (refused, or at
// another price), the player must not read the first telling: the DM writes the reply again, over the facts.
const MONEY = new Set(['MAGIC_SALE', 'MAGIC_BUY', 'MAGIC_ORDER']);
const SHARING = new Set(['LOOT_GIVE', 'PARTY_TERMS']);
const DEALINGS = new Set([...MONEY, ...SHARING, 'REWARD_SET', 'GEAR', 'LOOT_TAKE', 'LOOT_SEARCH', 'LOCK_OPEN', 'HARVEST', 'ITEM_IDENTIFY', 'ITEM_REVEAL_ONE', 'ATTUNE', 'UNATTUNE', 'SCROLL_READ', 'ESTATE', 'LOOT_DROP']);
const SMALL = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** Refusals the reply told as done: a night slept too soon, a road of days walked in a breath. */
const RETOLD = { REST: (r) => r.tooSoon, PLACE_ENTERED: (r) => r.onTheRoad, ERRAND: () => true, COMPANION_LEAVES: () => true, TIE: () => true, CHILD: () => true, RAISE_THE_DEAD: (r) => !r.tell };
const COIN_OF = { gold: 100, gp: 100, silver: 10, sp: 10, copper: 1, cp: 1, platinum: 1000, pp: 1000 };
const NUM = `(?:\\d[\\d,]*|(?:(?:${Object.keys(SMALL).join('|')}|hundred|thousand|and)[\\s-]+)+)`;
const SUMS = new RegExp(`\\b(${NUM})\\s*(?:more |good |whole )?(gold|silver|copper|platinum|gp|sp|cp|pp)\\b`, 'gi');
function numberIn(words) {
  if (/^\d/.test(words)) return Number(words.replace(/,/g, ''));
  let whole = 0; let part = 0;
  for (const w of words.toLowerCase().split(/[\s-]+/)) { if (w === 'hundred') part = (part || 1) * 100; else if (w === 'thousand') { whole += (part || 1) * 1000; part = 0; } else part += SMALL[w] || 0; }
  return whole + part;
}
/** Every sum of coin said in a text, in copper. */
export const sumsIn = (text) => [...String(text || '').matchAll(SUMS)].map(([, n, c]) => numberIn(n.trim()) * COIN_OF[c.toLowerCase()]);
/** Is this many copper said, whole or coin by coin? */
function saysSum(text, cp) {
  const said = sumsIn(text);
  if (said.includes(cp)) return true;
  const parts = [Math.floor(cp / 100) * 100, Math.floor((cp % 100) / 10) * 10, cp % 10].filter(Boolean);
  return parts.every((p) => said.includes(p));
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** For the player's eye, when the DM cannot be asked. */
const toYou = (s) => cap(String(s).replace(/\s*\([^)]*(?:[A-Z]{3,}|=)[^)]*\)/g, '').replace(/\bthe player does not\b/g, 'you do not').replace(/\bthe player's\b/g, 'your').replace(/\bthe player\b/g, 'you').replace(/\[ENGINE FACT, binding: |\]$/g, '').trim());
/** [{ what, plain }]: what the engine settled against this reply. */
export function notSo(handlerResults, reply) {
  const mine = (handlerResults || []).filter((hr) => hr?.ok && hr.result && (DEALINGS.has(hr.schemaKey) || (hr.result.success === false && RETOLD[hr.schemaKey]?.(hr.result))));
  const shared = mine.some((hr) => SHARING.has(hr.schemaKey) && hr.result.success);
  const out = [];
  for (const { schemaKey: k, result: r } of mine) {
    if (r.success === false) {
      if (SHARING.has(k) && shared) continue;
      const why = r.why || r.reason;
      out.push({ what: `This did not happen: ${why}. Nothing changed hands and nothing was done by it.`, plain: `${toYou(why)}.` });
    } else if ((MONEY.has(k) || (k === 'ESTATE' && r.paidCp)) && !r.tell) {
      const cp = r.soldCp ?? r.paidCp;
      if (cp && !saysSum(reply, cp)) out.push({ what: r.fact, plain: `${toYou(r.fact)}` });
    }
  }
  return out;
}
/** In a fight the reply stands (blows have landed on it), and what was refused is said after it. */
export const refusedInFight = (handlerResults) => notSo((handlerResults || []).filter((hr) => hr?.result?.success === false && !hr.result.tell), '');
/** `stands`: who has just agreed to what, by the player's own roll. A second telling carries it out otherwise; it never takes it back. */
export function againDirective(wrong, tells = [], stands = null) {
  const kept = stands ? `\n- ${stands.person} was won over to this, and it stands: "${stands.ask}". They do not take it back, put it off behind a new condition, or find a reason they never could have. If the thing itself has not changed hands, they say yes to it and it is still owed.` : '';
  return `[ENGINE FACT, binding: your last reply said something that is not so. What is so:\n${[...wrong, ...tells].map((t) => `- ${t.what}`).join('\n')}${kept}\nThe player has not read that reply. Write it again, whole, in its place: the same moment and the same people, and everything in it that these facts leave alone, but true to them, sums and all. Whoever refuses, refuses for the reason given, in their own words. Do not mention a first telling, the engine, rolls or numbers needed. Write no markers.]`;
}
/** The second telling if it is fit to be shown, else null. */
export function settleAgain(reply, wrong, tells, strip) {
  const text = settleTell(reply, tells, strip);
  if (!text) return null;
  const sums = wrong.flatMap((w) => sumsIn(w.what));
  return !sums.length || sumsIn(text).some((s) => sums.includes(s)) ? text : null;
}
export const plainTell = (tells) => [...new Set(tells.map((t) => t.plain))].join(' ');
export default { withoutGuesses, carriesUnknown, notSo, refusedInFight, againDirective, settleAgain, tellsOf, tellDirective, settleTell, plainTell };
