/**
 * What the DM may add to the world in play, and what the engine lets a place
 * offer (docs/pm/dm-worldbuilding, 2026-12-22). Pure: no database, no model. The
 * dice go through utils/rng.js.
 *
 * Every number here is a starting proposal, to be tuned by play. The two kinds
 * that are not: a level-4 break that is Zach's ruling, and the ceilings marked
 * "book", which are the 2024 free rules' Spellcasting Services table (3rd to 5th
 * level spells in a town or city, 6th and up in a city only).
 *
 * Zach's test for what is too late to add: if this had always been here, would we
 * have heard of it already? The engine holds the parts it can see: size, what has
 * been settled, who is famous. The rest is the DM's judgment, taught by worldRule().
 */
import { roll } from '../../utils/rng.js';

/** Levels 1-3 are the tutorial section; the change at 4 is sharp (Zach, 2026-12-22). */
export const FORGIVING_TO = 3;
export const bandOf = (level) => ((Number(level) || 1) <= FORGIVING_TO ? 'forgiving' : 'seasoned');

export const SETTLEMENTS = ['hamlet', 'village', 'small town', 'town', 'city'];
export const SITES = ['inn', 'shop', 'shrine', 'temple', 'farm', 'landmark', 'wild'];
const SITE_SIZES = ['small', 'ordinary', 'major'];

// ── How far ────────────────────────────────────────────────────────────────
/** nearShare: chance in 100 that a new place lies within a day. near: hours; far: days. `needOpen`: chance in 100 that one may be added at a moment of need. */
export const GROUND = {
  forgiving: { nearShare: 80, near: () => roll(8, 1, { reason: 'how far a new place lies' }).total, far: () => 1 + roll(2, 1, { reason: 'how far a new place lies' }).total, needOpen: 100 },
  seasoned: { nearShare: 25, near: () => 4 + roll(8, 1, { reason: 'how far a new place lies' }).total, far: () => 1 + roll(6, 1, { reason: 'how far a new place lies' }).total, needOpen: 40 },
};
/** A city nobody has spoken of is never close by. */
export const CITY_MIN_HOURS = 96;
const chance = (share, reason) => share > 0 && roll(100, 1, { reason }).total <= share;

/** What a new place would find now: rolled before anybody tells of one. */
export function rollGround(level, day) {
  const band = bandOf(level);
  const g = GROUND[band];
  return { day, band, hours: chance(g.nearShare, 'is a new place near') ? g.near() : g.far() * 24, need: chance(g.needOpen, 'may a place be added at need') };
}

// ── What it offers ─────────────────────────────────────────────────────────
/** Chances in 100: an inn, a healer (ordinary care), a simple shop, somebody who can raise the dead, and that such help is asked for in favors or debts more than gold. */
export const OFFERS = {
  forgiving: {
    hamlet: { inn: 25, healer: 30, shop: 10, raise: 0 },
    village: { inn: 75, healer: 60, shop: 50, raise: 0 },
    'small town': { inn: 100, healer: 100, shop: 100, raise: 35 },
    town: { inn: 100, healer: 100, shop: 100, raise: 50 },
    city: { inn: 100, healer: 100, shop: 100, raise: 95 },
    temple: { healer: 90, raise: 25 },
    shrine: { healer: 40, raise: 0 },
    favor: 60,
  },
  seasoned: {
    hamlet: { inn: 10, healer: 10, shop: 5, raise: 0 },
    village: { inn: 50, healer: 25, shop: 30, raise: 0 },
    'small town': { inn: 80, healer: 60, shop: 80, raise: 5 },
    town: { inn: 95, healer: 80, shop: 95, raise: 15 },
    city: { inn: 100, healer: 100, shop: 100, raise: 80 },
    temple: { healer: 60, raise: 5 },
    shrine: { healer: 15, raise: 0 },
    favor: 10,
  },
};
/** From level 4, a place first told of when it is needed has less to offer: every chance is multiplied by this. */
export const SEASONED_NEED_FACTOR = 0.5;
/** The highest spell anybody there casts for others (book): a town to 5th level, a city to 9th. */
const HIGHEST = { city: 9 };

/**
 * What a place has, rolled once and kept. `within`: it stands inside a place
 * already on record, whose own roll speaks for everybody in it.
 */
export function rollOffers({ kind, size, level, atNeed = false, within = false }) {
  const band = bandOf(level);
  const row = OFFERS[band][kind === 'settlement' ? size : kind === 'temple' && size === 'small' ? 'shrine' : kind] || {};
  const factor = band === 'seasoned' && atNeed ? SEASONED_NEED_FACTOR : 1;
  const has = (what) => chance(Math.round((row[what] || 0) * factor), `does the place have: ${what}`);
  const offers = { inn: kind === 'inn' || has('inn'), healer: has('healer'), shop: kind === 'shop' || has('shop'), raises: 0, favor: false, band };
  if (within) return { ...offers, healer: false };
  if (has('raise')) {
    offers.raises = HIGHEST[size] || 5;
    offers.favor = chance(OFFERS[band].favor, 'is help paid in favors');
  }
  return offers;
}

/** The engine's word on a place, for the DM. */
export function offerWords({ inside, offers }) {
  if (!offers) return '';
  const have = [offers.inn && 'an inn', offers.healer && 'somebody who tends the hurt', offers.shop && 'a simple shop'].filter(Boolean);
  const list = have.length ? `It has ${have.length > 1 ? `${have.slice(0, -1).join(', ')} and ${have.at(-1)}` : have[0]}.` : '';
  if (inside) return list;
  return [list || 'It has no inn, healer or shop.', offers.raises
    ? 'Somebody there has the power to raise the dead; whether they would, and for what, is theirs to say.'
    : 'Nobody there can raise the dead.'].join(' ');
}

// ── Words ──────────────────────────────────────────────────────────────────
const GRAND = /\b(?:cathedrals?|basilicas?|minster|palaces?|citadels?|grand (?:temple|library|market|shrine|hall|church)|(?:great|high|major|vast|mighty) (?:temple|library|shrine|church|hall)|university|academy|archmages?|high priest(?:ess)?|grandmasters?|renowned|famed|famous|legendary|celebrated|known (?:across|throughout|far)|far and wide)\b/i;
/** Trades whose sudden presence answers a need: fine in a town, too neat in a wayside inn. */
const RARE_TRADE = /\b(?:alchemists?|wizards?|mages?|sorcerers?|sorceress|warlocks?|enchant(?:er|ress)|artificers?|sages?|oracles?|seers?|diviners?|necromancers?|spellcasters?|bishops?)\b/i;
const VILLAIN = /\b(?:villains?|overlords?|warlords?|dark lord|masterminds?|crime lord|lich(?:es)?|vampires?|dragons?|demons?|devils?|archfiends?|necromancers?)\b/i;
const OUT = [
  ['treasure', /\b(?:treasures?|hoards?|gold(?: pieces)?|gems?|jewels?|coins?|riches|loot|magic(?:al)? (?:items?|swords?|weapons?|rings?|staffs?|wands?|armou?r|blades?)|enchanted|artifacts?|relics?|potions?|spell scrolls?|spellbooks?)\b/i],
  ['service', /\b(?:rais(?:e|es|ing)|return(?:s|ing)?|bring(?:s|ing)?|call(?:s|ing)?|restor(?:e|es|ing))\b[^.]*\b(?:the dead|the fallen|back to life|from death)\b|\bresurrect|\brevivif|\b(?:cures?|heals?) (?:any|all|every)|\bteleport/i],
  ['secret', /\bsecret(?:s|ly)?\b|\bconspir|\bhidden (?:passages?|vaults?|doors?|cults?|lairs?|chambers?)\b|\bcults?\b/i],
  ['story', /\bquests?\b|\bjobs?\b|\bbount(?:y|ies)\b|\brewards?\b|\b(?:asks?|begs?|wants?|needs?|hires?) (?:you|the party|the player|help|heroes|adventurers|somebody|someone)\b|\bbehind (?:it all|the attacks|the rats)\b/i],
];
const WHY = { treasure: 'treasure, magic or gold', service: 'what a place can do for the party', secret: 'a secret', story: 'a job or a main enemy', grand: 'something so great it would have been heard of' };
export const droppedWords = (dropped) => [...new Set(dropped)].map((d) => WHY[d]).join('; ');

const oneLine = (text, max) => String(text ?? '').replace(/[<>[\]{}`"“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
export const cleanName = (text) => oneLine(text, 60).replace(/[.,;:!?]+$/, '');
export const bareName = (text) => cleanName(text).toLowerCase().replace(/^the\s+/, '');

/** What may be written of a new place or person: its ordinary sentences. The rest is left out and named. `secret(text)`: does it touch something kept back? */
export function ordinaryWords(text, { grand = false, secret = () => false } = {}) {
  const kept = [];
  const dropped = [];
  for (const s of oneLine(text, 400).split(/(?<=[.!?;])\s+/).filter(Boolean)) {
    const out = OUT.find(([, re]) => re.test(s))?.[0] || (VILLAIN.test(s) && 'story') || (secret(s) && 'secret') || (!grand && GRAND.test(s) && 'grand');
    if (out) dropped.push(out);
    else if (kept.length < 3) kept.push(/[.!?]$/.test(s) ? s : `${s.replace(/;$/, '')}.`);
  }
  return { text: kept.join(' '), dropped };
}

// ── Is it jarring? ─────────────────────────────────────────────────────────

/** What sort of place this is for the ceilings: a settlement's size, or 'site' for anything smaller. */
export function rankOf(place) {
  const word = String(place?.size || place?.type || '').toLowerCase();
  return SETTLEMENTS.includes(word) ? word : 'site';
}
const atLeast = (rank, size) => SETTLEMENTS.indexOf(rank) >= SETTLEMENTS.indexOf(size);

/** The largest thing that may stand in a place: what it could always have had, and what only its first telling may give it. */
export function siteCeiling(rank, defining) {
  if (rank === 'city') return defining ? 'major' : 'ordinary';
  if (rank === 'town') return 'ordinary';
  if (rank === 'small town') return defining ? 'ordinary' : 'small';
  return 'small';
}
/** The best-known sort of person who may be found in a place. */
export function standingCeiling(rank, defining) {
  if (atLeast(rank, 'town')) return defining ? 'renowned' : 'notable';
  if (rank === 'small town') return defining ? 'notable' : 'ordinary';
  return 'ordinary';
}

/** The size a site really claims: its words can only raise it. */
export const siteSize = ({ size, name, detail, kind }) => (GRAND.test(`${name} ${detail}`) ? 'major' : SITE_SIZES.includes(size) ? size : kind === 'temple' ? 'ordinary' : 'small');

/**
 * May this site stand there? `at`: the place on record it is put by, `where`: in |
 * beside | road | away, `defining`: is `at` being described for the first time.
 */
export function judgeSite({ kind, size }, { at, where, defining }) {
  const rank = rankOf(at);
  const max = where === 'in' ? siteCeiling(rank, defining) : where === 'beside' ? 'small' : 'ordinary';
  if (SITE_SIZES.indexOf(size) > SITE_SIZES.indexOf(max)) return `${size === 'major' ? 'something so great' : `a ${kind} of that size`} ${where === 'in' ? `in ${at.name}` : 'there'} would have been heard of before now`;
  if (where === 'in' && ['inn', 'shop'].includes(kind) && at.offers && !at.inside && rank !== 'site' && !at.offers[kind]) return `${at.name} has no ${kind}`;
  return null;
}

/** May this person be found there? */
export function judgePerson({ standing, trade, detail }, { at, defining, atNeed }) {
  const rank = rankOf(at);
  const order = ['ordinary', 'notable', 'renowned'];
  const claims = GRAND.test(`${trade} ${detail}`) ? 'renowned' : order.includes(standing) ? standing : 'ordinary';
  if (order.indexOf(claims) > order.indexOf(standingCeiling(rank, defining))) return `somebody of that name and fame at ${at.name} would have been heard of before now`;
  if (atNeed && RARE_TRADE.test(trade) && !atLeast(rank, 'small town')) return `nobody of that craft would be at ${at.name} just when they are needed`;
  return null;
}
export const isVillain = (text) => VILLAIN.test(String(text || ''));

// ── Need, and the player's say-so ──────────────────────────────────────────
const SEEKING = /\b(?:need|look(?:s|ing)? for|search(?:es|ing)?|seek(?:s|ing)?|try|trying|hop(?:e|ing)|until|if|whether|to find|where (?:can|is|are|might|could)|is there|are there|any(?:one|body) who|some(?:one|body) who)\b|\?/i;
const CLAIMING = /\b(?:go|walk|head|ride|travel|return|run|enter|visit|step|make (?:my|our) way|hurry|carry \w+)\b[^.?!]*\b(?:to|into|in|toward|towards|for|inside)?\b|\bthere(?:['’]s| is| are)\b|\b(?:I|we) (?:know|remember|recall|see|spot|notice|find|reach|arrive|enter|visit)\b/i;
const KIND_WORDS = {
  settlement: /\b(?:town|village|city|hamlet|settlement)\b/i, inn: /\b(?:inn|tavern|alehouse|taproom)\b/i, shop: /\b(?:shop|store|smithy|forge|market)\b/i,
  shrine: /\b(?:shrine|temple|church|chapel|abbey|priory)\b/i, temple: /\b(?:shrine|temple|church|chapel|abbey|priory|cathedral)\b/i,
  farm: /\b(?:farm|farmstead|mill)\b/i, landmark: /\b(?:tower|statue|monument|ruins?)\b/i, // a hill or a ford is only country: nobody's say-so is in it
};
/** Words for plain country: saying one is not saying a name. */
const COUNTRY = /^(?:hills?|woods?|ford|cave|grove|spring|lake|river|road|bridge|valley|moor|marsh|stones?|field|keep)$/i;
/** Nothing but a kind of place: "the inn" is not a name. */
export const isBareKind = (name) => /^(?:(?:the|a|an|small|little|nearby|local|old|roadside|town|village)\s+)*(?:town|village|city|hamlet|settlement|inn|tavern|shop|store|smithy|shrine|temple|church|chapel|farm|mill|landmark)$/i.test(cleanName(name));

export const seeks = (action) => SEEKING.test(String(action || ''));
const nameWords = (name) => (bareName(name).match(/[\p{L}'’]{4,}/gu) || []).filter((w) => !COUNTRY.test(w) && !Object.values(KIND_WORDS).some((re) => re.test(w)));

/**
 * Is it there only because the player says so? `told`: what the DM has said before
 * and what the character's own story holds; a thing already spoken of there is not
 * the player's invention. Naming it counts for places and people; for a place, so does going to "the temple" when nobody has mentioned one.
 */
export function onlyPlayersWord(action, { name, kind = null }, told = '') {
  const said = String(action || '');
  const names = nameWords(name);
  const holds = (text) => names.length > 0 && names.every((w) => text.toLowerCase().includes(w));
  if (holds(said) && !holds(told)) return true;
  const word = KIND_WORDS[kind];
  if (!word || holds(told)) return false;
  const claims = said.split(/(?<=[.!?])\s+/).some((s) => word.test(s) && CLAIMING.test(s) && !SEEKING.test(s));
  const spokenOf = told.split(/(?<=[.!?])\s+/).some((s) => word.test(s) && !/\b(?:no|not|never|nor|without)\b|n['’]t\b/i.test(s));
  return claims && !spokenOf;
}

// ── What the DM is told ────────────────────────────────────────────────────
export const farWords = (hours) => (hours == null ? '' : hours < 24 ? `about ${Math.max(1, hours)} hour${hours > 1 ? 's' : ''}` : `about ${Math.round(hours / 24)} day${Math.round(hours / 24) === 1 ? '' : 's'}`);

/**
 * The rule in the chapter block. It says what may be done and how it is kept, and
 * never asks for anything: whether the DM builds unasked is what Zach wants to see
 * (2026-12-22). Do not add an invitation here.
 */
export function worldRule(ground) {
  return `ADDING TO THE WORLD: what this record says is so, and nothing you write may contradict it. Where it is silent, the world is yours to fill, as anybody who runs a game fills it. Nothing has to be added. A place or a person your reply brings into the story that is not in this record is kept only if you write it down, on its own line in that same reply:
[PLACE_ADDED: Name="its own name" Kind="settlement|inn|shop|shrine|temple|farm|landmark|wild" Size="hamlet|village|small town|town|city, or for anything else small|ordinary|major" Near="a place in this record" Where="in|beside|road|away" Detail="one or two plain sentences: what anybody there would see"]
[PERSON_MET: Name="their name" Race="..." Gender="male|female" Trade="what they do" Standing="ordinary|notable|renowned" Place="a place in this record; leave out for here" Detail="one plain sentence anybody there would know of them"]
Then [PLACE_ENTERED] as ever if the party is there. The test: if this had always been here, would they have heard of it already? If so, it is too late to add. A village may have a woman who knows herbs; it does not turn out to have a great temple, nor a wayside inn a famous alchemist because one is wanted. What a place is known for is settled when it is first described; after that only ordinary things are added to it.
You decide that a place exists. The engine decides what it can offer, says so in this record, and tells you when a new one is written down: until then promise no healing, goods or raising of the dead there. A new place away from here lies ${farWords(ground.hours)} off.${ground.need ? '' : ' Just now, nothing new is to be found at the moment it is needed.'} Never write into one: treasure, gold, magic, a secret, a job, a new main enemy; nor anything that is there only because the player said it was.`;
}
