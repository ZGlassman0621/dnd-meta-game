/**
 * Asking something of somebody (roleplaying-systems-review RQ2, RQ3, RQ5, RQ9; Zach 2026-12-28).
 *
 *   The DM reads what the player actually said and names two numbers: DC, what the bare ask
 *   would take, and With, what it takes given what they offered, threatened or reasoned, with
 *   the player's own words it rests on (Because). The engine lets the second number stand only
 *   when those words are really the player's, and bounds how far it moves. The character's
 *   modifier is never touched. A clumsy line costs nothing: it is the ordinary number.
 *
 *   How it comes out is read from the margin, which nobody but the engine sees:
 *     success     they have it
 *     near miss   by 1 or 2: they have it at a cost, or are asked one thing more. Never a pass.
 *     minor       by 3 or 4: refused as it stands, and what stands in the way is on the table
 *     major       by 5 or more, or a natural 1: a door closes, and it is on record
 *
 *   The same ask is not rolled again until something has changed.
 *
 *   Insight is a reading of a person, not of the truth. It is set against passive Deception
 *   (10 + modifier) for honest and lying alike, and a low roll says the same words for both.
 *
 * 2024 rules where the book speaks (Influence: willing and unwilling need no roll; friendly has
 * Advantage, hostile Disadvantage). The bands and what they cost are HOMEBREW (Zach). The
 * numbers marked default are DEFAULTS AWAITING ZACH.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { registerHandler } from './markerPipeline.js';
import { safeParse } from '../utils/safeParse.js';
import { words } from './factIntakeService.js';
import { presence } from './campaignKnowledgeService.js';
import { getClock } from './scheduleService.js';
import { NEAR } from './neededCheckService.js';
import { adjustDisposition, adjustTrust, NPC_DISPOSITION_CONFIG } from './npcRelationshipService.js';

export const SOCIAL_SKILLS = ['Persuasion', 'Deception', 'Intimidation'];
/** The furthest an argument may bring the number down, and the least it may be. Defaults. */
export const MOST_MOVED = 10;
export const LEAST = 5;
/** Past this there is no chance at all, and so no roll. */
export const BEYOND = 30;
/** Of the words an argument is said to rest on, the share that must be the player's. Default. */
const GROUND = 0.6;
/** What a called bluff costs in regard, and being caught lying in trust. Defaults. */
const BLUFF = -5;
const CAUGHT_TRUST = -20;

const clean = (s, n = 300) => String(s ?? '').replace(/[<>[\]{}`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const won = (o) => ['success', 'critical_success'].includes(o?.outcome);
export const socialSkill = (name) => SOCIAL_SKILLS.find((s) => s.toLowerCase() === String(name || '').trim().toLowerCase()) || null;
export const isInsight = (kind, name) => kind === 'skill' && /^insight$/i.test(String(name || '').trim());

/** How it came out, from the margin. Pure. */
export function bandOf(outcome) {
  if (won(outcome)) return 'success';
  if (outcome?.outcome === 'critical_failure') return 'major';
  const short = Number(outcome?.dc) - Number(outcome?.total);
  return short <= NEAR ? 'near_miss' : short <= 4 ? 'minor' : 'major';
}

/** Do these words rest on what the player said? Pure. */
export function restsOn(because, said) {
  const b = words(because);
  const s = words(said);
  return b.size >= 2 && [...b].filter((w) => s.has(w)).length / b.size >= GROUND;
}

/**
 * The number for an ask. `bare` what it would take with nothing behind it, `given` what the DM
 * says it takes with what the player put behind it. Never higher for a poor line. Pure.
 */
export function difficulty({ bare, given, because, said }) {
  const start = Math.max(LEAST, Math.min(BEYOND, Math.round(bare)));
  const to = Number(given);
  const heard = given != null && Number.isFinite(to) && to < start && restsOn(because, said);
  return { dc: heard ? Math.max(LEAST, start - MOST_MOVED, Math.round(to)) : start, moved: heard };
}

// ── Who is asked ───────────────────────────────────────────────────────────

const campaignOf = async (characterId) => (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]))?.campaign_id ?? null;
const cfgOf = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
const today = async (campaignId) => (campaignId ? (await getClock(campaignId)).day : null);

/** Who a check is aimed at: { npcId|null, name }, or null when nobody is named and it is not plain. */
export async function aimedAt({ sessionId, characterId, target }) {
  const campaignId = await campaignOf(characterId);
  const said = clean(target, 80);
  const here = campaignId ? await presence(campaignId) : { people: [], company: [] };
  const around = [...here.people, ...here.company];
  if (said) {
    const low = said.toLowerCase();
    const near = around.filter((p) => p.name.toLowerCase() === low || p.name.split(/\s+/)[0].toLowerCase() === low);
    if (near.length === 1) return { npcId: near[0].npcId, name: near[0].name };
    const { npcNamed } = await import('./consequenceService.js');
    const npc = await npcNamed(said, campaignId);
    return npc ? { npcId: Number(npc.id), name: npc.name } : { npcId: null, name: said };
  }
  const voices = (await cfgOf(sessionId)).sceneVoices?.npcIds || [];
  const one = voices.length === 1 ? around.find((p) => p.npcId === Number(voices[0])) : null;
  return one ? { npcId: one.npcId, name: one.name } : null;
}

/** What the player has said to them lately: this message, and their own lines just before it. */
async function lately(sessionId, action) {
  const messages = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sessionId]))?.messages, []) || [];
  const mine = messages.filter((m) => m?.role === 'user' && !/^\[|^[\d\s,+]+$/.test(String(m.content || ''))).slice(-3).map((m) => m.content);
  return [...mine, action].join('\n');
}

const regardOf = async (characterId, npcId) => (npcId ? dbGet('SELECT disposition, disposition_label FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [characterId, npcId]) : null);

/** One step down in how they regard the player, as a change to the number on record. Pure. */
export function oneStepDown(score) {
  const bands = NPC_DISPOSITION_CONFIG.labelBands;
  const at = bands.findIndex((b) => score >= b.atOrAbove);
  return at < 0 || at === bands.length - 1 ? 0 : bands[at].atOrAbove - 1 - score;
}

// ── Asking for the roll ────────────────────────────────────────────────────

const sameAsk = (a, b) => {
  const x = words(a); const y = words(b);
  if (!x.size || !y.size) return clean(a).toLowerCase() === clean(b).toLowerCase();
  return [...x].filter((w) => y.has(w)).length / Math.min(x.size, y.size) >= 0.5;
};

/**
 * Was this asked already, and has nothing changed since? The last try at the same thing, or
 * null. What changes it: words with something new in them, another day, or the terms being met.
 */
export async function askedBefore({ characterId, person, skill, ask, because, action, day }) {
  const rows = await dbAll('SELECT * FROM social_attempts WHERE character_id = ? AND person = ? ORDER BY id DESC LIMIT 12', [characterId, person.name]);
  const last = rows.find((r) => !/^to talk about /.test(r.ask) && sameAsk(r.ask, ask)); // a press is its own (campaignRevealService)
  if (!last || !['near_miss', 'minor', 'major'].includes(last.band) || ['taken', 'reopened'].includes(last.state)) return null;
  const had = words(`${last.words || ''} ${last.because || ''}`);
  const fresh = restsOn(because, action) && [...words(because)].filter((w) => !had.has(w)).length >= 2;
  const shut = last.until_day != null && day != null && day < last.until_day && last.band === 'major';
  if (shut) return skill !== last.skill && fresh ? null : last;
  if (last.game_day != null && day != null && day > last.game_day) return null;
  return fresh ? null : last;
}

const SAID_BEFORE = {
  major: (p) => `${p} has closed that subject for today.`,
  minor: (p) => `${p} has already answered that. It would take something new to move them.`,
  near_miss: (p) => `${p} has already said what it would take.`,
};

/**
 * The DM asked for Persuasion, Deception or Intimidation. Returns { refused } when there is
 * nothing to roll, else { dc, advantage, social } for the pending roll. Null when it is aimed at nobody.
 */
export async function openAsk({ sessionId, characterId, skill, parsed, action }) {
  const said = await lately(sessionId, action);
  const bare = Number(parsed?.DC);
  const person = await aimedAt({ sessionId, characterId, target: parsed?.Target });
  const ask = clean(parsed?.Ask || action, 240);
  if (bare > BEYOND) return { refused: true, person: person?.name || null, line: null, note: `There is no chance at all of that, so there is no roll. ${person?.name || 'The person asked'} refuses in character, out of who they are and what it would cost them. Play the refusal now.` };
  if (!person) return null;
  const campaignId = await campaignOf(characterId);
  const day = await today(campaignId);
  const because = clean(parsed?.Because, 300);
  const before = await askedBefore({ characterId, person, skill, ask, because, action, day });
  if (before) {
    return { refused: true, person: person.name, line: SAID_BEFORE[before.band](person.name),
      note: `No roll was called: ${person.name} was asked this already and nothing has changed since. ${before.terms ? `What they said it would take: ${before.terms}. ` : ''}They hold to their answer. What could change it is something new: other terms, proof, a hold over them, another day, another way of going at it. Let that be felt in how they answer, and do not list it.` };
  }
  const { dc, moved } = difficulty({ bare, given: parsed?.With, because, said });
  const regard = (await regardOf(characterId, person.npcId))?.disposition_label || 'neutral';
  return {
    dc,
    // 2024 Influence: a friend listens with half a yes, an enemy with half a no.
    advantage: ['friendly', 'allied', 'devoted'].includes(regard) ? 'advantage' : ['hostile', 'nemesis'].includes(regard) ? 'disadvantage' : null,
    advantageReason: ['friendly', 'allied', 'devoted'].includes(regard) ? `${person.name} is on good terms with you` : ['hostile', 'nemesis'].includes(regard) ? `${person.name} wants nothing to do with you` : null,
    social: { npcId: person.npcId, person: person.name, skill, ask, words: clean(action, 600), because: moved ? because : null, bare: Math.max(LEAST, Math.min(BEYOND, Math.round(bare))), campaignId, day, attemptId: null },
  };
}

/**
 * Before a reply that asks for a roll goes out: is there nothing to roll? The words to write it
 * again by, or null. It settles nothing and asks for nothing (the turn route calls it first).
 */
export async function askRefused({ sessionId, characterId, reply, action }) {
  if (!/\[ROLL_REQUEST\b/.test(String(reply || ''))) return null;
  const { validateDmMarkers } = await import('./markerSchemas.js');
  const got = validateDmMarkers(reply).validByKey?.ROLL_REQUEST;
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [characterId]);
  const { isPlayerRef } = await import('../utils/playerName.js');
  for (const r of Array.isArray(got) ? got : got ? [got] : []) {
    const skill = socialSkill(r.Skill);
    if (!isPlayerRef(String(r.Actor || 'Player').trim(), pc?.name, pc?.nickname)) continue;
    if (isInsight('skill', r.Skill)) {
      const read = await openInsight({ sessionId, characterId, parsed: r, action });
      if (read.refused) return `[SYSTEM FACT: ${read.note}]`;
    }
    if (!skill) continue;
    const { pressFromCheck } = await import('./campaignRevealService.js');
    const press = await pressFromCheck({ sessionId, characterId, skill, playerAction: action, target: r.Target, dry: true });
    if (press?.shut) return press.facts[0];
    if (press) continue;
    const asked = await openAsk({ sessionId, characterId, skill, parsed: r, action });
    if (asked?.refused) return `[SYSTEM FACT: ${asked.note}]`;
  }
  return null;
}

// ── What kind of person ────────────────────────────────────────────────────

const HARD = /\b(?:guards?|soldiers?|captain|sergeant|knight|warrior|mercenar\w*|bandit|brigand|thug|enforcer|pirate|hunter|veteran|duel\w*|assassin|warlord|champion|proud|fierce|hot[- ]?headed|quick[- ]?tempered|ruthless|violent|cruel|fearless|bold|stubborn|aggressive|arrogant)\b/i;
const SOFT = /\b(?:coward\w*|timid|meek|nervous|anxious|fearful|gentle|shy|frail|jumpy|soft[- ]?spoken|clerk|scribe|child|servant|beggar|scholar|apprentice)\b/i;
const OFFICIAL = /\b(?:guards?|soldiers?|captain|sergeant|magistrate|mayor|reeve|bailiff|steward|noble|lord|lady|baron\w*|count\w*|official|harbou?r ?master|tax\w*|priest\w*|judge|constable|warden|banker|guild\w*)\b/i;

/** What of somebody's nature is on record: their work and how they are. */
async function natureOf(npcId) {
  const n = npcId ? await dbGet('SELECT * FROM npcs WHERE id = ?', [npcId]) : null;
  const text = n ? [n.occupation, n.personality_trait_1, n.personality_trait_2, n.mannerism, n.voice].filter(Boolean).join('; ') : '';
  return { hard: HARD.test(text) && !SOFT.test(text), soft: SOFT.test(text) && !HARD.test(text), official: OFFICIAL.test(text) };
}

// ── Settling it ────────────────────────────────────────────────────────────

const TERMS = 'Write what it is with [SOCIAL_TERMS: Person="{p}" Kind="{k}" Terms="one plain sentence"], and Price_GP=5 when it is coin.';
const FITS = 'It comes from who they are and what they need, and it was already so before the roll.';
const terms = (p, k) => TERMS.replace('{p}', p).replace('{k}', k);

/** What each way of failing does: { consequence, state, until, step, trust, regard, directive }. Pure. */
export function costOf({ skill, band, person: p, nature = {}, friendly = false }) {
  if (band === 'near_miss') {
    const kind = friendly ? 'cost' : 'counter_offer';
    return { consequence: kind, state: 'terms_due', directive: skill === 'Deception'
      ? `This very nearly held, and it is not a clean win. ${p} half believes it: they go along with it, but want one thing first that would settle their doubt, or they let it pass at a cost to the player. ${FITS} ${terms(p, kind)}`
      : skill === 'Intimidation'
        ? `This very nearly held, and it is not a clean win. ${p} gives ground, and it costs the player something: they do only part of it, or for a short while, or they want one thing in return for keeping quiet. ${FITS} ${terms(p, kind)}`
        : `This very nearly held, and it is not a clean win. ${friendly ? `${p} says yes, with a string to it: a higher price, a condition, a short time, or something left with them until it is done.` : `${p} meets the player halfway, and names one small thing that would settle it.`} ${FITS} ${terms(p, kind)}` };
  }
  if (skill === 'Persuasion') {
    if (band === 'minor') return { consequence: 'terms', state: 'terms_due', directive: `${p} refuses it as it stands, and is still talking. They say what it would take instead: a higher price, or a favor done first. ${FITS} ${terms(p, 'price')} (or Kind="favor")` };
    return { consequence: 'door_closed', until: 1, step: true, directive: `${p}'s patience is gone. They end it here and will not hear of this again today, and they think less of the player for it: the engine has written both down. Show the moment it goes, and the reason that was there before the player ever spoke: their pride, their duty, a thing they were already sick of.` };
  }
  if (skill === 'Deception') {
    if (band === 'minor') return { consequence: 'suspicion', until: 2, directive: `${p} does not buy it. They accuse nobody. They ask the question the story cannot easily answer, and keep an eye on the party from here on: the engine has written it down. Wait for the player's answer.` };
    return { consequence: nature.official ? 'caught_guards' : 'caught', until: 1, step: true, trust: CAUGHT_TRUST, directive: `The player is caught in the lie, and ${p} says so to their face, by the thing that gave it away. Their trust is gone: the engine has written it down. ${nature.official ? 'They are somebody who would call for help or for the guard over this, and they do, if there is any within call.' : 'They do what they would do to somebody who lied to them: put them out, send for whoever keeps order, or turn on them.'}` };
  }
  if (band === 'minor') return { consequence: 'bluff_called', regard: BLUFF, directive: `${p} calls the bluff: laughs, or goes very still and asks what the player means to do about it. The room is tenser than it was. The same threat again will do nothing: the engine has written it down.` };
  const draws = nature.hard; const breaks = nature.soft;
  return { consequence: draws ? 'draws' : breaks ? 'flees' : 'snaps', until: 1, step: true, directive: `The threat goes wrong, badly. ${draws ? `${p} is not somebody who is threatened: they reach for a weapon.`
    : breaks ? `${p} breaks: they scream for help, or run for it.` : `${p} snaps. If they are easily frightened they scream for help or run; if they are proud or dangerous they reach for a weapon. Take it from who they are.`}${breaks ? '' : ' If weapons come out, write [ATTITUDE_CHANGE] with Now="hostile" and Why="insulted", and then COMBAT_START.'} The engine has written down what they think of the player now.` };
}

/**
 * The player's die is in. Writes down how it came out and what it cost; asked again for the
 * same roll (a reroll), it takes back what the first reading did. Returns { band, directive, line }.
 */
export async function settleAsk({ sessionId, characterId, social, outcome }) {
  const band = bandOf(outcome);
  const { npcId, person: p, skill, campaignId, day } = social;
  if (social.attemptId) await undo(characterId, social.attemptId);
  const rel = await regardOf(characterId, npcId);
  const cost = band === 'success' ? { consequence: null, state: 'settled' } : costOf({ skill, band, person: p, nature: await natureOf(npcId), friendly: Number(rel?.disposition) >= 25 });
  const known = campaignId && npcId;
  const lost = !known ? 0 : cost.step ? oneStepDown(Number(rel?.disposition) || 0) : cost.regard || 0;
  if (lost) await adjustDisposition(characterId, npcId, lost, `${skill}: ${social.ask}`.slice(0, 160));
  if (known && cost.trust) await adjustTrust(characterId, npcId, cost.trust);
  const id = Number((await dbRun(
    `INSERT INTO social_attempts (campaign_id, character_id, session_id, npc_id, person, skill, ask, words, because, dc_bare, dc, margin, band, consequence, state, disposition_change, trust_change, game_day, until_day)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [campaignId ?? null, characterId, sessionId, npcId ?? null, p, skill, social.ask, social.words, social.because, social.bare, outcome.dc, Number(outcome.total) - Number(outcome.dc), band,
      cost.consequence, cost.state || 'settled', lost, known ? cost.trust || 0 : 0, day ?? null, cost.until && day != null ? day + cost.until : null])).lastInsertRowid);
  // A reroll of this die is the same asking.
  await dbRun("UPDATE dm_sessions SET session_config = json_set(session_config, '$.lastResolvedPcRoll.social.attemptId', ?) WHERE id = ? AND json_extract(session_config, '$.lastResolvedPcRoll.social') IS NOT NULL", [id, sessionId]);
  const sheet = safeParse((await dbGet('SELECT ability_scores FROM characters WHERE id = ?', [characterId]))?.ability_scores, {}) || {};
  const delivery = `Tell how it lands: ${bearing(sheet.cha ?? sheet.charisma)}${outcome.outcome === 'critical_success' ? '; it goes better than they had any right to expect' : ''}. Their voice, bearing and timing are yours to tell. What they asked for, offered or threatened is only what the player wrote: add no word, no reason, no promise and no apology to it.`;
  const what = band === 'success' ? `${p} is moved: they agree to what was asked, and to no more than that.` : cost.directive;
  return { band, attemptId: id, directive: `${skill}, aimed at ${p}: "${social.ask}". ${what} ${delivery} Speak no number and no name of a skill.` };
}

/** The sheet says how it is said, the player what is said (RQ2). Where the lines fall is a default. */
export function bearing(charisma) {
  const mod = Math.floor(((Number(charisma) || 10) - 10) / 2);
  if (mod >= 2) return 'the character has presence, and it shows whatever came of it: however the player\'s line stumbled, they say it surely and well, and it is never told as halting, clumsy or shy';
  if (mod < 0) return 'the character has no gift for this and says it plainly or stiffly: what moves anybody is what they offered, not how it sounded';
  return 'the character says what the player wrote, plainly, and as well as the die went';
}

async function undo(characterId, attemptId) {
  const was = await dbGet("SELECT * FROM social_attempts WHERE id = ? AND state != 'replaced'", [attemptId]);
  if (!was) return;
  if (was.npc_id && was.disposition_change) await adjustDisposition(characterId, Number(was.npc_id), -Number(was.disposition_change), 'the die was rolled again');
  if (was.npc_id && was.trust_change) await adjustTrust(characterId, Number(was.npc_id), -Number(was.trust_change));
  await dbRun("DELETE FROM social_attempts WHERE id = ?", [attemptId]);
}

/** A press for a secret that very nearly worked, or did not: kept beside the other askings, so it is not rolled again unchanged. */
export async function notePress({ campaignId, characterId, sessionId, npcId, person, skill, topic, outcome, words: said = '' }) {
  const band = bandOf(outcome);
  const day = await today(campaignId);
  const id = Number((await dbRun(`INSERT INTO social_attempts (campaign_id, character_id, session_id, npc_id, person, skill, ask, words, dc, margin, band, consequence, state, game_day, until_day, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [campaignId, characterId, sessionId ?? null, npcId, person, skill, `to talk about ${topic}`, clean(said, 600), outcome.dc, Number(outcome.total) - Number(outcome.dc), band,
    band === 'success' ? null : band === 'near_miss' ? 'counter_offer' : 'pressed', band === 'near_miss' ? 'terms_due' : 'settled', day, band === 'success' ? null : day + 1, new Date().toISOString()])).lastInsertRowid);
  return { id, band };
}

// ── What it would take ─────────────────────────────────────────────────────

/**
 * [SOCIAL_TERMS: Person= Kind= Terms= Price_GP=] puts what somebody wants on record;
 * [SOCIAL_TERMS: Person= Taken="yes|no"] closes it. Kind="my_error" is the one exception (RQ9):
 * the DM had set the number too high for how this person really is. Only on a near miss, once a
 * session, and it is counted.
 */
registerHandler('SOCIAL_TERMS', async (parsed, context) => {
  if (!context?.characterId) return null;
  const no = (reason) => ({ type: 'social_terms', success: false, house: true, reason });
  const person = await aimedAt({ sessionId: context.sessionId, characterId: context.characterId, target: parsed?.Person });
  if (!person) return no('SOCIAL_TERMS needs Person=');
  const last = await dbGet("SELECT * FROM social_attempts WHERE character_id = ? AND person = ? AND state IN ('terms_due', 'offered') ORDER BY id DESC LIMIT 1", [context.characterId, person.name]);
  if (!last) return no(`nothing is being bargained for with ${person.name}`);
  const taken = String(parsed?.Taken || '').toLowerCase();
  if (taken) {
    if (last.state !== 'offered') return no('they have not said yet what they want');
    const yes = ['yes', 'true'].includes(taken);
    await dbRun('UPDATE social_attempts SET state = ? WHERE id = ?', [yes ? 'taken' : 'declined', last.id]);
    if (yes && last.consequence === 'counter_offer' && /^to talk about /.test(last.ask)) await metForSecret(last, context);
    return { type: 'social_terms', success: true, person: person.name, taken: yes, terms: last.terms };
  }
  const kind = String(parsed?.Kind || 'cost').toLowerCase();
  const words2 = clean(parsed?.Terms || parsed?.Why, 300);
  if (kind === 'my_error') {
    if (last.band !== 'near_miss' || last.state !== 'terms_due') return no('only a near miss can have been set too high');
    if (words2.length < 8) return no('say in Terms= why this person would have been easier than you set');
    const again = await dbGet("SELECT 1 AS ok FROM social_attempts WHERE session_id = ? AND terms_kind = 'my_error'", [context.sessionId ?? null]);
    if (again) return no('that has been done once this session already: this one stands at a cost');
    await dbRun("UPDATE social_attempts SET terms_kind = 'my_error', why = ?, consequence = NULL, state = 'settled' WHERE id = ?", [words2, last.id]);
    console.log(`[social] session ${context.sessionId}: the DM corrected a number it had set too high (attempt ${last.id})`);
    return { type: 'social_terms', success: true, person: person.name, corrected: true };
  }
  if (words2.length < 6) return no('Terms= has to say what they want');
  const price = Number(parsed?.Price_GP);
  await dbRun("UPDATE social_attempts SET terms = ?, terms_kind = ?, price_gp = ?, state = 'offered' WHERE id = ?", [words2, kind, Number.isFinite(price) && price > 0 ? price : null, last.id]);
  return { type: 'social_terms', success: true, person: person.name, terms: words2 };
});

async function metForSecret(last, context) {
  const { BONDS_OF, keyOf, noKey, recordBond } = await import('./secretKeyService.js');
  const secret = await dbGet("SELECT id, tier, key_kind, key_need FROM campaign_secrets WHERE campaign_id = ? AND npc_id = ? AND state = 'locked' ORDER BY id LIMIT 1", [last.campaign_id, last.npc_id]);
  const key = secret ? keyOf(secret) : noKey(last.npc_id);
  await recordBond({ campaignId: last.campaign_id, npcId: Number(last.npc_id), kind: BONDS_OF[key.kind][0], what: `Did what they asked: ${last.terms}`, sessionId: context.sessionId ?? null });
}

/** What stands between the player and the people here, for the DM, every turn. */
export async function socialLines(characterId) {
  const campaignId = await campaignOf(characterId);
  if (!campaignId) return [];
  const here = await presence(campaignId);
  const day = await today(campaignId);
  const rows = await dbAll("SELECT * FROM social_attempts WHERE character_id = ? AND game_day >= ? ORDER BY id DESC LIMIT 30", [characterId, day - 7]);
  const out = [];
  const done = new Set();
  for (const r of rows) {
    if (here.ids.length && r.npc_id != null && !here.ids.includes(Number(r.npc_id))) continue;
    const key = `${r.person}|${r.consequence}`;
    if (done.has(key)) continue;
    done.add(key);
    if (r.consequence === 'shop_shut' && r.until_day != null && day < r.until_day) out.push(`${r.person} has shut the shop to the player until tomorrow, over the haggling.`);
    else if (r.state === 'terms_due') out.push(`${r.person} has not yet said what it would take ("${r.ask}"): have them say it, and write SOCIAL_TERMS.`);
    else if (r.state === 'offered') out.push(`${r.person} wants this for "${r.ask}": ${r.terms}${r.price_gp ? ` (${r.price_gp} gp)` : ''}. If the player meets it there is no roll: it is done, and you write [SOCIAL_TERMS: Person="${r.person}" Taken="yes"]. If they turn it down, Taken="no".`);
    else if (r.until_day != null && day < r.until_day) {
      if (r.consequence === 'suspicion') out.push(`${r.person} suspects the player of lying about "${r.ask}", and is watching them.`);
      else if (r.consequence !== 'pressed') out.push(`${r.person} will hear no more today of "${r.ask}". No roll moves them on it before tomorrow, unless the player comes at it another way with something new behind it.`);
    } else if (r.consequence === 'bluff_called' && r.game_day === day) out.push(`${r.person} has called the player's bluff over "${r.ask}": the same threat does nothing.`);
  }
  const regard = [];
  for (const p of [...here.people, ...here.company]) {
    const rel = await regardOf(characterId, p.npcId);
    if (rel && rel.disposition_label && rel.disposition_label !== 'neutral') regard.push(`${p.name} is ${rel.disposition_label}`);
  }
  const { keptPayLines } = await import('./keptPayService.js');
  if (here.chapter) out.push(...await keptPayLines(campaignId, here));
  if (regard.length) out.push(`How people here stand towards the player now, whatever an older note says: ${regard.join('; ')}.`);
  return out.length ? [`BETWEEN THE PLAYER AND THE PEOPLE HERE (never told as such): ${out.join(' ')}`] : [];
}

// ── Insight ────────────────────────────────────────────────────────────────

const LEAD_ASK = /\bI (?:\w+ly )?(?:ask|say|tell|call|shout|whisper|reply|answer|demand)\b/i;
const READS = [
  /\binsight\b/i,
  /\b(?:is|are|was|were) (?:he|she|they|[A-Z][\w'’]+) (?:being )?(?:lying|honest|truthful|sincere|straight|genuine|(?:telling|speaking) (?:me |us )?the truth|hiding (?:something|anything)|holding (?:something |anything )?back)\b/i,
  /\b(?:to|try to|I) (?:read|size up|gauge|get a read on|take the measure of) (?:him|her|them|his|their|[A-Z][\w'’]+)\b/,
  /\b(?:see|tell|judge|sense|know) (?:if|whether) (?:he|she|they|[A-Z][\w'’]+)(?:['’]s|['’]re| is| are| means?| really| might be)\b/i,
];

/**
 * Is the player reading somebody, and not asking them anything? "Are they being straight with
 * me?" is put to nobody; the same words said aloud are a question. Pure.
 */
export function isReading(action) {
  const told = String(action || '').replace(/["“][^"”]*["”]?/g, ' ');
  return READS.some((r) => r.test(told)) && (/\binsight\b/i.test(told) || !LEAD_ASK.test(told));
}

export const READING_NOTE = '[ENGINE, for this reply: the player is reading somebody, and asks them nothing. Show in a sentence or two what that person is doing, with nothing in it of how they seem, then write [ROLL_REQUEST: Skill="Insight" Target="their name" About="what is being read" Lying="yes or no" DC=10 Looks="a face that gives little away"] and stop there. A reading always gets its roll, whatever else is said here of rolls.]';

/** Put on record that somebody was read, and how it came out: the same reading is not rolled for again that day. */
export async function noteReading(sessionId, insight, band) {
  const cfg = await cfgOf(sessionId);
  const all = [...(cfg.readings || []), { who: insight.npcId ?? insight.name, about: insight.about || '', topic: insight.topic?.about || null, day: insight.day ?? null, band }].slice(-12);
  await dbRun("UPDATE dm_sessions SET session_config = json_set(COALESCE(session_config, '{}'), '$.readings', json(?)) WHERE id = ?", [JSON.stringify(all), sessionId]);
}

/** The low roll, honest and lying alike. The engine says it itself, so nothing round it can differ. */
export const hardToRead = (name) => `${name || 'They'} ${name ? 'is' : 'are'} hard to read. You get no clear sense of them, one way or the other.`;

/**
 * Insight at somebody. The number is their passive Deception whether or not they are lying, so
 * neither the asking nor the number says which. Whether they are is settled now, before the die.
 */
export async function openInsight({ sessionId, characterId, parsed, action }) {
  const person = await aimedAt({ sessionId, characterId, target: parsed?.Target });
  const { getNpcCheckModifier } = await import('./rollRequestService.js');
  const mod = person ? await getNpcCheckModifier(person.name, 'skill', 'Deception', characterId).catch(() => null) : null;
  const campaignId = await campaignOf(characterId);
  let lying = /^(?:yes|true)$/i.test(String(parsed?.Lying ?? '')) ? true : /^(?:no|false)$/i.test(String(parsed?.Lying ?? '')) ? false : null;
  let topic = null;
  if (person?.npcId && campaignId) {
    const { speaksOf } = await import('./campaignBuilder/masks.js');
    const masks = await dbAll("SELECT mask_topic, mask_behavior FROM campaign_secrets WHERE campaign_id = ? AND npc_id = ? AND state = 'locked' AND mask_topic IS NOT NULL", [campaignId, person.npcId]);
    const on = masks.find((m) => speaksOf(`${parsed?.About || ''} ${action || ''}`, m.mask_topic));
    if (on) { lying = true; topic = { about: on.mask_topic.replace(/^\[template\]\s*/, ''), shows: String(on.mask_behavior || '').replace(/^\[template\]\s*/, '') }; }
  }
  const about = clean(parsed?.About, 160);
  const day = await today(campaignId);
  // Read once is read: a face that gave nothing away does not give it to a second look (default).
  const before = person && ((await cfgOf(sessionId)).readings || []).find((r) => r.who === (person.npcId ?? person.name) && r.day === day
    && ((r.topic && r.topic === topic?.about) || (!r.topic && !topic && sameAsk(r.about, about))));
  if (before) {
    return { refused: true, person: person.name, line: `You have taken the measure of ${person.name} on that already.`,
      note: `No roll was called: the player has read ${person.name} on this already today, and what they made of it stands. Show ${person.name} going on as they were, with nothing in it of how they seem, and say neither that they are honest nor that they are not.` };
  }
  return { dc: 10 + (Number(mod?.modifier) || 0), insight: { npcId: person?.npcId ?? null, name: person?.name || null, lying, topic, about, day } };
}

/** What the player's page gets of a settled or asked-for roll: nothing to beat, and nothing of what lies behind it. */
export function forThePlayer(o) {
  if (!o || typeof o !== 'object') return o;
  const { dc, social, insight, needed, told, contest, rerolledFrom, systemNote, reason, ...rest } = o;
  return { ...rest, ...(contest ? { contest: true } : {}) };
}

/** What a reading gives. `speaks` is the whole of it, when the roll was low. Pure. */
export function readInsight(insight, outcome) {
  const name = insight.name || 'they';
  const who = insight.name || 'the person';
  if (!won(outcome)) return { band: 'low', speaks: hardToRead(insight.name) };
  const strong = outcome.outcome === 'critical_success' || Number(outcome.total) - Number(outcome.dc) >= 5;
  const honest = `${who} seems entirely sincere: the way they stand, their eyes, their voice all agree with what they say. Show that. Do not say that it is true, or that the player knows it is: they can only tell how it seems.`;
  const at = insight.topic ? ` The subject it comes at is ${insight.topic.about}, which the player has already brought up.` : '';
  const tell = `Something is off, and it shows in the body: one small thing that belongs to ${who} and to this moment (their hands, breath, voice, where they put their weight), at the very words that brought it on.${at} It shows the player where to press next. It does not say what is wrong, or that it is a lie.`;
  const deep = `The player sees what is under it: the feeling or the want that drives ${who} here, such as fear of somebody, shame, grief, or a loyalty that pulls the other way, so that they know how to go at it: to press, to promise, or to leave it.${at} Name the feeling, never its cause, and nobody it is about. Say neither that they are being truthful nor that they are not.`;
  const lying = strong ? `${tell} ${deep}` : tell;
  const text = insight.lying === true ? lying : insight.lying === false ? honest
    : `If ${name} meant every word: ${honest} If ${name} was holding something back or lying: ${lying}`;
  return { band: insight.lying === false ? 'sincere' : strong ? 'strong' : 'narrow', directive: `Reading ${who}. ${text} It is what the player notices, told as what they see and hear. It is never the thing kept back, never a fact about it, and never a thought of theirs read out. Speak no number and no name of a skill.` };
}

export default { openAsk, settleAsk, openInsight, readInsight, socialLines };
