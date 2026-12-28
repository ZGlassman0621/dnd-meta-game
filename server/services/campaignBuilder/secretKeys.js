/**
 * Which key a secret answers to, and how much of it (roleplaying-systems-review RQ6). Dealt by
 * seed at build, like the mask and the traces. Pure: no model, no database. What the party has
 * done toward it is secretKeyService.js.
 */
export const KEYS = ['trust', 'pressure', 'time'];
export const BONDS_OF = { trust: ['favor', 'common_cause', 'evening'], pressure: ['protection', 'leverage'], time: ['watch', 'evening'] };
/** The approaches a turned key opens the talk to. */
export const FITS = { trust: ['Persuasion'], pressure: ['Persuasion', 'Intimidation', 'Deception'], time: ['Persuasion', 'Deception'] };
/** How many things on record turn it. Defaults. */
const NEED = { minor: { trust: 1, pressure: 1, time: 2 }, significant: { trust: 2, pressure: 1, time: 3 } };
/** What the right key takes off the number, and each thing past what was needed. Defaults. */
export const TURNED = 5;
export const EACH_MORE = 2;
/** Counted once a day: an evening is an evening, however many cups. */
export const DAILY = ['evening', 'watch'];

/** Which key a kind of person usually answers to. Three times in ten it is another. Defaults. */
const LEANS = { patron: 'trust', ally: 'trust', mentor: 'trust', companion_candidate: 'trust', merchant: 'pressure', rival: 'pressure', enemy: 'pressure', guide: 'time', neutral: 'time' };

const needOf = (tier, kind) => (NEED[tier] || NEED.significant)[kind];

/** Deal a key at build, by seed. */
export function dealKey({ role, tier, roller, at }) {
  const usual = LEANS[role] || 'trust';
  const kind = roller.die(at('key'), 10) <= 7 ? usual : roller.pick(at('other-key'), KEYS.filter((k) => k !== usual));
  return { kind, need: needOf(tier, kind) };
}

/** A secret's key. One dealt before there were keys is read from its own row, the same every time. */
export function keyOf(secret) {
  const kind = KEYS.includes(secret.key_kind) ? secret.key_kind : KEYS[Number(secret.id) % KEYS.length];
  return { kind, need: Number(secret.key_need) || needOf(secret.tier, kind) };
}

/** For somebody with nothing to hide: pressing them has to look the same. */
export function noKey(npcId) {
  const kind = KEYS[Number(npcId) % KEYS.length];
  return { kind, need: needOf('minor', kind) };
}
