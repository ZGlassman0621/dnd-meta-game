/**
 * What wear and magic do to a thing in the hand (loot-systems-review). Pure.
 * HOMEBREW "Notched & Dented" (house rule LQ22, Zach 2026-12-24): three notches break a
 * mundane arm, shield or suit; five dull a magic one, which is never destroyed.
 * A magic bonus counts once the thing is known and, where it asks for that, attuned to.
 */
import { arcanaItem } from './arcanaItems.js';
import { NOTCHES, PERKS } from './lootRules.js';
import { baseOf, isArmorBase, plainOf } from './lootLooks.js';
import { effectOf, isMagicName, needsAttunement } from './magicItemFacts.js';

const low = (s) => String(s || '').trim().toLowerCase();
export const isMagicGear = (item) => !!item && (item.magic === true || item.identified === false || isMagicName(item.name));
/** The plain weapon, armor or shield a thing is, by its own record or its name. */
export const kindUnder = (item) => item?.base || arcanaItem(item?.name)?.base || plainOf(item?.name) || (isMagicName(item?.name) ? baseOf(item.name) : null);

/** { notches, limit, broken, dulled, penalty, word } */
export function wearOf(item) {
  const notches = Math.max(0, Number(item?.notches) || 0);
  const magic = isMagicGear(item);
  const limit = magic ? NOTCHES.magic : NOTCHES.mundane;
  const spent = notches >= limit;
  return {
    notches, limit, broken: spent && !magic, dulled: spent && magic, penalty: notches >= NOTCHES.worn ? NOTCHES.penalty : 0,
    word: !notches ? null : spent ? (magic ? 'dulled' : 'broken') : notches >= NOTCHES.worn ? 'damaged' : 'worn',
  };
}

/** The slot's thing with the marks its twin in the pack carries: the sheet writes a slot by name alone. */
export function withMarks(item, inventory) {
  if (!item?.name) return item || null;
  const twin = (Array.isArray(inventory) ? inventory : []).find((i) => i && typeof i === 'object' && low(i.name) === low(item.name) && (i.loot_id === item.loot_id || item.loot_id == null));
  if (!twin) return item;
  const { quantity, ...marks } = twin;
  // One of a stack is unmarked; the marked one stands by itself.
  return { ...item, ...marks };
}

/** What it adds beyond the plain thing: { bonus, dice, strike, magic }. `attuned`: names the holder is attuned to. */
export function gearEffect(item, attuned = []) {
  const wear = wearOf(item);
  const none = { bonus: -wear.penalty, dice: null, strike: null, magic: false };
  if (!item?.name || item.identified === false) return none;
  const known = effectOf(item.name);
  const plus = Number(item.plus ?? known.plus) || 0;
  const hit = item.hit || known.hit;
  const magic = isMagicGear(item);
  const asks = item.attunement ?? needsAttunement(item.name);
  if (!magic || wear.dulled || (asks && !attuned.some((n) => low(n) === low(item.name)))) return none;
  const strike = (item.perks || []).map((p) => PERKS[p]).find((p) => p?.dice);
  return { bonus: plus - wear.penalty, dice: hit?.dice || null, strike: strike ? { dice: strike.dice, damageType: strike.type } : null, magic: true };
}

export const KINDS_WORN = (item) => { const b = kindUnder(item) || item?.name; return isArmorBase(b) ? 'armor' : /shield|buckler/i.test(b || '') ? 'shield' : 'weapon'; };
export default { wearOf, withMarks, gearEffect, kindUnder, isMagicGear };
