/**
 * What already changed hands during a session (audit W1).
 *
 * Loot, purchases, spent potions and paid quests are applied during play. At
 * session end the model lists what was gained, used and spent, and that list
 * is applied too. This takes out of the list whatever play already did, so
 * nothing is given or charged twice.
 *
 * The record is session_holdings_log, written by a database trigger on every
 * change to the pack or purse while the session is active (migration 135).
 * When a match is in doubt the entry is dropped: a missed item can be added on
 * the sheet, a doubled one is a silent gift or theft.
 */
import { dbAll } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { DISCOVERY_IDENTIFIED, discoveryStateOf } from './magicItemDiscoveryService.js';

const SMALL_WORDS = new Set(['a', 'an', 'the', 'of', 'some', 'his', 'her', 'their', 'and']);

const singular = (w) => (w.length > 3 ? w.replace(/(ch|sh|x|ss)es$/, '$1').replace(/(?<=[^s])s$/, '') : w);
const words = (name) => String(name || '').toLowerCase().replace(/['’]s\b/g, '').split(/[^a-z0-9+]+/)
  .filter((w) => w && !SMALL_WORDS.has(w))
  .map(singular);

/** "2 Potions of Healing", "Rope x2", "Rope (x2)" → { name, quantity } */
export function parseItemEntry(entry) {
  let name = String(entry ?? '').trim();
  let quantity = 1;
  const after = /^(.+?)\s*\(?\s*[x×]\s*(\d+)\s*\)?$/i.exec(name);
  const before = /^(\d+)\s*[x×]?\s+(.+)$/i.exec(name);
  if (after) { name = after[1].trim(); quantity = Number(after[2]); }
  else if (before) { name = before[2].trim(); quantity = Number(before[1]); }
  return { name, quantity: Math.max(1, quantity || 1) };
}

/** Coin listed as if it were an item ("12 gp", "30 gold pieces"), in copper; else null. */
function coinValue(entry) {
  const m = /^([\d,]+)\s*(gp|sp|cp|gold|silver|copper)(?:\s+(?:pieces?|coins?))?$/i.exec(String(entry).trim());
  if (!m) return null;
  return Number(m[1].replace(/,/g, '')) * { g: 100, s: 10, c: 1 }[m[2][0].toLowerCase()];
}

/** 2 = the same name, 1 = one name's words are all in the other's, 0 = different things. */
export function likeness(a, b) {
  const x = words(a); const y = words(b);
  if (!x.length || !y.length) return 0;
  const [small, big] = x.length <= y.length ? [x, y] : [y, x];
  if (!small.every((w) => big.includes(w))) return 0;
  return small.length === big.length ? 2 : 1;
}

function countItems(raw) {
  const counts = new Map();
  const list = safeParse(raw, []);
  for (const it of Array.isArray(list) ? list : []) {
    const name = typeof it === 'string' ? it : it?.name;
    if (!name) continue;
    const key = String(name).toLowerCase();
    const had = counts.get(key) || { name, quantity: 0, unknown: false };
    had.quantity += Math.max(1, Number(it?.quantity) || 1);
    had.unknown = had.unknown || discoveryStateOf(it) !== DISCOVERY_IDENTIFIED;
    counts.set(key, had);
  }
  return counts;
}

/** Everything that came and went during the session, gross in each direction. */
export async function sessionHoldings(sessionId) {
  const rows = await dbAll('SELECT * FROM session_holdings_log WHERE session_id = ? ORDER BY id', [sessionId]);
  const out = { tracked: true, gained: new Map(), lost: new Map(), inCp: 0, outCp: 0 };
  const add = (map, key, item, quantity) => {
    const had = map.get(key) || { name: item.name, quantity: 0, unknown: item.unknown };
    had.quantity += quantity;
    map.set(key, had);
  };
  for (const r of rows) {
    if (r.kind === 'untracked') { out.tracked = false; continue; }
    if (r.kind === 'trade') { out.inCp += Number(r.old_cp); out.outCp += Number(r.old_cp); continue; }
    const diff = Number(r.new_cp) - Number(r.old_cp);
    if (diff > 0) out.inCp += diff; else out.outCp -= diff;
    const before = countItems(r.old_inventory);
    const after = countItems(r.new_inventory);
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const change = (after.get(key)?.quantity || 0) - (before.get(key)?.quantity || 0);
      if (change > 0) add(out.gained, key, after.get(key), change);
      else if (change < 0) add(out.lost, key, before.get(key), -change);
    }
  }
  return out;
}

/** The entries of `list` that `done` does not already account for. */
function outstanding(list, done, { unknownAbsorbs = false } = {}) {
  const pool = [...done.values()].map((d) => ({ ...d }));
  const claims = (list || []).map((entry) => ({ entry, ...parseItemEntry(entry) })).map((c) => ({ ...c, asked: c.quantity }));
  const take = (claim, matches) => {
    for (const p of pool) {
      if (!claim.quantity) return;
      if (!p.quantity || !matches(p)) continue;
      const n = Math.min(p.quantity, claim.quantity);
      p.quantity -= n;
      claim.quantity -= n;
    }
  };
  for (const c of claims) take(c, (p) => likeness(p.name, c.name) === 2);
  for (const c of claims) take(c, (p) => likeness(p.name, c.name) === 1);
  // An unidentified find is in the pack under its true name, which the story
  // never says: "a strange blade" is that item, not a second one.
  if (unknownAbsorbs) for (const c of claims) take(c, (p) => p.unknown);
  return claims.filter((c) => c.quantity > 0)
    .map((c) => (c.quantity === c.asked ? c.entry : c.quantity > 1 ? `${c.name} x ${c.quantity}` : c.name));
}

/**
 * The part of the model's session-end list that play has not applied.
 * A session whose early changes were never recorded applies nothing.
 */
export async function reconcileInventoryChanges(sessionId, changes) {
  if (!changes) return changes;
  const nothing = { consumed: [], gained: [], goldSpent: { gp: 0, sp: 0, cp: 0 } };
  const held = await sessionHoldings(sessionId);
  if (!held.tracked) return nothing;

  let coinIn = held.inCp;
  const gained = (changes.gained || []).filter((entry) => {
    const cp = coinValue(entry);
    if (cp == null) return true;
    if (cp > coinIn) return true;
    coinIn -= cp;
    return false;
  });
  const spent = changes.goldSpent || {};
  const left = Math.max(0, (Number(spent.gp) || 0) * 100 + (Number(spent.sp) || 0) * 10 + (Number(spent.cp) || 0) - held.outCp);
  return {
    consumed: outstanding(changes.consumed, held.lost),
    gained: outstanding(gained, held.gained, { unknownAbsorbs: true }),
    goldSpent: { gp: Math.floor(left / 100), sp: Math.floor((left % 100) / 10), cp: left % 10 },
  };
}
