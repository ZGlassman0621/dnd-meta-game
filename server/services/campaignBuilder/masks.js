/**
 * The public half of a secret (docs/pm/campaign-secrets-knowledge, 2026-11-30).
 *
 *   mask     { topic, behavior }: the subject somebody avoids, and what others
 *            notice when it comes up. Public, and it holds no content.
 *   payload  what is kept back. Held by the engine (campaignRevealService.js).
 *
 * The planner writes a mask before its payload exists, so it cannot hold any of
 * it. A payload that came first (an outline's, a document's, one stored before this
 * job) gets its mask here, by rule: no model is shown a payload to write one.
 * Pure: no model, no database.
 */
import { keyWords, namesIn } from './senseChecks.js';
import { dealKey } from './secretKeys.js';

const T = '[template]';

/** What is noticed, when a rule writes it. Plain enough to share nothing with any payload. */
const BEHAVIORS = [
  'Turns curt and changes the subject whenever it comes up.',
  'Goes quiet, then finds an excuse to be elsewhere.',
  'Answers with a shrug and a different question.',
  'Laughs it off and looks away.',
];
const NO_SUBJECT = 'the past';

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const asList = (v) => (Array.isArray(v) ? v : []);
const raw = (text) => new Set(String(text ?? '').toLowerCase().match(/\p{L}{3,}/gu) || []);
const FILLER = new Set(['the', 'and', 'for', 'his', 'her', 'their', 'its', 'own', 'about', 'what', 'who', 'why', 'how', 'from', 'with', 'that', 'this']);

/** Words of a topic the player's own words can match. */
export function topicWords(topic) {
  const key = keyWords(topic);
  return key.size ? key : new Set([...raw(topic)].filter((w) => !FILLER.has(w)));
}

/** Do these words of the player's name the subject of this mask? */
export function speaksOf(words, topic) {
  const want = topicWords(topic);
  const said = new Set([...keyWords(words), ...raw(words)]);
  return [...want].some((w) => said.has(w));
}

/** Key words a mask shares with a payload. `drop`: words everything may use. */
export function maskSpill(mask, payload, drop = new Set()) {
  const said = keyWords(`${mask?.topic ?? ''} ${mask?.behavior ?? ''}`, drop);
  return [...keyWords(payload, drop)].filter((w) => said.has(w));
}

/**
 * A mask for a payload that already exists: a place or a person of the chapter
 * the payload names, else a word of it that is already public, else the past.
 *
 * @param {object} input
 *   names   [{ name, kind }] of the chapter, the holder left out
 *   publicText  everything the chapter says openly
 */
export function maskFor(payload, { names = [], publicText = '', seed = 0, drop = new Set() } = {}) {
  const chapter = { names };
  const named = ['place', 'person'].flatMap((kind) => names.filter((n) => n.kind === kind)).find((n) => namesIn(String(payload), n.name, chapter, n.kind));
  const open = keyWords(publicText);
  const word = named ? null : (String(payload).toLowerCase().match(/[a-z][a-z']{3,}/g) || []).find((w) => {
    const [stem] = keyWords(w, drop);
    return stem && open.has(stem);
  });
  const topic = named?.name || (word ? `the ${word}` : NO_SUBJECT);
  const tries = BEHAVIORS.map((_, i) => BEHAVIORS[(seed + i) % BEHAVIORS.length]);
  const behavior = tries.find((b) => maskSpill({ topic, behavior: b }, payload, drop).length < 2) || tries[0];
  return { topic, behavior };
}

/** The floor for a mask the planner could not write. */
export const templateMask = () => ({ topic: `${T} the past`, behavior: `${T} Changes the subject.` });

/** A mask in the DM's words. */
export function maskLine(name, { topic, behavior }, hardened = 0) {
  const clean = (s) => String(s).replace(/^\[template\]\s*/, '').trim();
  return `${name} avoids the subject of ${clean(topic)}. ${clean(behavior)}${hardened ? ' They know the player has been asking, and are colder and more careful about it now.' : ''}`;
}

export const maskUsable = (mask) => isText(mask?.topic) && isText(mask?.behavior) && topicWords(mask.topic).size > 0;

// ── What unlocks a payload: dealt by seed, beside the mask ─────────────────

/** Resistance: what the player's roll must reach. Builder's numbers. */
export const RESISTANCE = { minor: 15, significant: 20 };
/** Added for each time they were pressed on it and gave nothing. */
export const HARDEN_STEP = 2;
export const MAX_RESISTANCE = 30;
/** A subject with nothing behind it is pressed against this, so the ask gives nothing away. */
export const NOTHING_THERE = RESISTANCE.minor;

export const resistance = (tier, presses) => Math.min(MAX_RESISTANCE, (RESISTANCE[tier] ?? RESISTANCE.significant) + HARDEN_STEP * (presses || 0));

/**
 * How a secret may come out besides being told under pressure. Code decides; an
 * outline may fix any of it.
 *   evidence   a place to search (and how hard), or an item to come by
 *   backup     a second trace of it somewhere else, for whatever the main story leans on
 *              (roleplaying-systems-review RQ6: never behind one person's word)
 *   deathbed   said to whoever is there when the holder dies
 *   confess    said once the job they gave is done
 *   key        what could ever move them to tell it, and how much of that (secretKeyService)
 *
 * `plot` is true for a significant secret, and for any kept by somebody the main job rests on.
 */
export function dealReveals({ slot, secretSlot, chapter, pieces, roller, fixed = {} }) {
  const at = (what) => `c${chapter.number}|${secretSlot.id}|${what}`;
  const places = chapter.places.filter((p) => p.id !== pieces.people.find((x) => x.slotId === slot.id)?.placeId);
  const { min, max } = chapter.checkBand;
  const dc = Math.max(min, Math.min(max, 15));
  const mainOnes = chapter.quests.filter((q) => q.kind === 'main').map((q) => pieces.quests.find((p) => p.slotId === q.id)).filter(Boolean);
  const plot = secretSlot.tier === 'significant' || mainOnes.some((q) => q.giverId === slot.id || asList(q.resolution).some((r) => r.personId === slot.id));
  const evidence = fixed.evidence !== undefined ? fixed.evidence
    : plot && places.length
      ? { kind: 'place', placeId: roller.pick(at('evidence'), places).id, dc } : null;
  const elsewhere = places.filter((p) => p.id !== evidence?.placeId);
  const backup = fixed.backup !== undefined ? fixed.backup
    : plot && elsewhere.length ? { kind: 'place', placeId: roller.pick(at('backup'), elsewhere).id, dc } : null;
  const gives = pieces.quests.find((q) => q.giverId === slot.id);
  return {
    evidence,
    backup,
    plot,
    key: fixed.key ?? dealKey({ role: slot.role, tier: secretSlot.tier, roller, at }),
    deathbed: fixed.deathbed ?? roller.die(at('deathbed'), 2) === 1,
    confess: fixed.confess !== undefined ? fixed.confess
      : gives && roller.die(at('confess'), 2) === 1 ? { kind: 'quest_resolved', questId: gives.slotId } : null,
  };
}

/** Every mask of a chapter's pieces. */
export const masksOf = (pieces) => asList(pieces?.people).filter((p) => p?.mask).map((p) => ({ slotId: p.slotId, mask: p.mask }));
