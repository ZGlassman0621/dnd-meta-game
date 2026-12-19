/**
 * Protected factual turns (docs/pm/invention-fix, 2026-12-16).
 *
 * When the player asks a direct factual question about something the record can name,
 * the engine decides the answer before the model writes: from the records, an evasion,
 * or not knowing. The model adds voice around it and nothing else
 * (campaignBuilder/protectedVoice.js). Every other turn is left alone.
 *
 * Read only, and no model call. A locked payload is never read here. A campaign that
 * is not row-built has no scene, and so no protected turns.
 */
import { dbAll } from '../database.js';
import { factsOf, knows, masksFor, promptFacts, PC } from './campaignKnowledgeService.js';
import { readLedger } from './campaignLedgerService.js';
import { agoWords, dueWords } from './campaignRecallService.js';
import { keyWords } from './campaignBuilder/senseChecks.js';
import { speaksOf, topicWords } from './campaignBuilder/masks.js';
import { plainReply } from './campaignBuilder/replyGuard.js';
import { judgeVoice } from './campaignBuilder/protectedVoice.js';
import { getClock } from './scheduleService.js';
import { heardAbout } from './factIntakeService.js';

/** Facts one answer may hold. Builder's number. */
const MAX_FACTS = 4;

const OBJECTS = [
  ['sword', 'blade', 'hilt', 'weapon', 'scabbard'], ['dagger', 'knife'], ['bow'], ['axe'], ['staff'], ['shield'], ['armour', 'armor'],
  ['ring'], ['amulet', 'pendant', 'locket', 'necklace'], ['collar'], ['crown'], ['cloak'], ['bell'], ['book', 'ledger', 'journal'], ['letter'], ['key'], ['map'], ['seal'],
];
const TITLES = new Set(['sister', 'brother', 'father', 'mother', 'sir', 'lady', 'lord', 'captain', 'master', 'mistress', 'old', 'young', 'the', 'of']);

const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const has = (text, word) => new RegExp(`(?<![\\p{L}])${escape(word)}(?![\\p{L}])`, 'iu').test(text);
const clean = (text) => String(text ?? '').replace(/[<>[\]{}`]/g, '').replace(/\s+/g, ' ').trim();
const sentence = (text) => (/[.!?…]["”']?$/.test(text) ? text : `${text}.`);

// ── Is it a question of fact? ──────────────────────────────────────────────

const ASKING = /\?|\b(?:tell me|i ask|i press|i demand|answer me|explain to me)\b/i;
const CUE = /\b(?:what|who|whom|whose|when|where|why|which|how (?:many|much|long|old|far)|have|has|did|does|is|are|was|were|tell me|know|remember)\b/i;
const NOT_FACT = /^\W*(?:what do you (?:think|say we|want)|how are you|how do you feel|do you want|would you|can you|could you|will you|shall (?:we|i)|may i|are you (?:ready|well|all right|alright|going|coming|with)|is \w+ (?:coming|ready|with us)|should (?:we|i)|what if|do you (?:like|trust)|what(?:'s| is) wrong)\b/i;

/** The words that do the asking: what is quoted, else the whole message. */
function asked(action) {
  const quoted = (String(action).match(/["“][^"”]+["”]/g) || []).join(' ').replace(/["“”]/g, ' ');
  return quoted.includes('?') || /\btell me\b/i.test(quoted) ? quoted : String(action);
}

export function isFactQuestion(action) {
  const text = String(action || '');
  if (!ASKING.test(text)) return false;
  const q = asked(text).trim();
  return CUE.test(q) && !(NOT_FACT.test(q) && !/\btell me\b/i.test(q));
}

const MET = /\b(?:have we met|met before|did we (?:first )?meet|have we (?:been introduced|spoken)|do you (?:know|remember|recogni[sz]e) me|seen me before)\b/i;
const OWED = /\b(?:promise[sd]?|owe[sd]?|debts?|due|deadline|repay)\b/i;
const JOB = /\b(?:jobs?|quest|task|contract|commission)\b/i;
const DEATH = /\b(?:dead|died|die|alive|killed)\b/i;
const HIDDEN = /\b(?:hid(?:e|es|ing|den)|secrets?|keep(?:s|ing)? (?:quiet|back|from))\b/i;
/** The player asks what they themselves said. */
/** Or what somebody else said. */
const SAID = /\bwhat did [\w' ]{1,40}? (?:say|tell|mention|claim)\b|\bwhat (?:has|have) [\w' ]{1,40}? (?:said|told|claimed)\b/i;
const TOLD = /\b(?:did|have) I (?:ever )?(?:tell|told|say|said|mention(?:ed)?)\b|\bwhat I (?:told|said)\b|\bI (?:told|said to) you\b|\bremind me\b/i;
const SELF = /\b(?:where (?:were|are) you (?:born|from)|who are you|your (?:family|past|father|mother|home|name|age)|how old are you|where did you (?:grow up|come from))\b/i;

// ── Resolution ─────────────────────────────────────────────────────────────

/** Who the words name. A name two people answer to is ambiguous, never guessed. */
function namedIn(text, cast) {
  const full = cast.filter((p) => has(text, p.name));
  const byToken = new Map();
  for (const p of cast) {
    for (const token of [...p.name.split(/\s+/), p.nickname].filter(Boolean)) {
      const t = token.toLowerCase();
      if (t.length < 3 || TITLES.has(t) || !has(text, t)) continue;
      byToken.set(t, [...(byToken.get(t) || []), p]);
    }
  }
  const found = new Map();
  const ambiguous = [];
  for (const p of full) found.set(p.npcId, p);
  for (const [token, list] of byToken) {
    if (list.some((p) => full.includes(p))) {
      // One full name said settles the token, unless two people carry that very name.
      if (new Set(full.filter((p) => list.includes(p)).map((p) => p.name)).size === 1 && full.filter((p) => list.includes(p)).length > 1) ambiguous.push({ token, list });
      continue;
    }
    if (list.length === 1) found.set(list[0].npcId, list[0]);
    else ambiguous.push({ token, list });
  }
  const unsure = new Set(ambiguous.flatMap((a) => a.list.map((p) => p.npcId)));
  return { people: [...found.values()].filter((p) => !unsure.has(p.npcId)), ambiguous };
}

/** The object the words are about, when the record has something to say of it or it is somebody's. */
function objectIn(text, people, recorded) {
  for (const group of OBJECTS) {
    const word = group.find((w) => has(text, w) || has(text, `${w}s`));
    if (!word) continue;
    const owner = people.find((p) => [p.name, p.name.split(/\s+/)[0]].some((n) => new RegExp(`${escape(n)}['’]s\\s+(?:\\w+\\s+)?${word}`, 'i').test(text))) || null;
    if (owner || group.some((w) => has(recorded, w))) return { word, group, owner };
  }
  return null;
}

async function castOf(campaignId, company) {
  const rows = await dbAll('SELECT npc_id, name FROM chapter_people WHERE campaign_id = ? ORDER BY id', [campaignId]);
  const cast = new Map();
  for (const p of rows) cast.set(Number(p.npc_id), { npcId: Number(p.npc_id), name: p.name });
  for (const c of company) cast.set(c.npcId, { npcId: c.npcId, name: c.name, nickname: c.nickname });
  return [...cast.values()];
}

/** Events everybody speaking may know; with nobody speaking, what the player knows. */
async function eventsFor(campaignId, voices) {
  return (await readLedger(campaignId, { engine: true })).filter((e) => e.audience === 'public'
    || (e.audience === 'person' && (voices.length ? voices.every((v) => e.knownTo.includes(v)) : e.knownTo.includes(PC))));
}

// ── The verdict ────────────────────────────────────────────────────────────

/**
 * The engine's word on one turn, before the model writes. Null when the turn is open.
 *
 * Returns { verdict: 'answer'|'evade'|'unknown', core, directive, claimed, voice
 * (what the voice check needs), diagnostics (keys only, never text of a record) }.
 */
export async function protectedTurn(campaignId, scene, action) {
  if (!campaignId || !scene?.here || !isFactQuestion(action)) return null;
  const { voices, here } = scene;
  const q = asked(action);
  const cast = await castOf(campaignId, here.company);
  const speakers = cast.filter((p) => voices.includes(p.npcId));
  const name = speakers.map((p) => p.name).join(' and ');

  // Named in the question itself; the one addressed counts only when the words are about them.
  const { people, ambiguous } = namedIn(q, cast);
  const others = people.filter((p) => !voices.includes(p.npcId) || new RegExp(`${escape(p.name.split(/\s+/)[0])}['’]s`, 'i').test(q));
  const open = ambiguous.filter((a) => !a.list.every((p) => voices.includes(p.npcId)));

  const events = await eventsFor(campaignId, voices);
  const allFacts = await factsOf(campaignId, { claims: true });
  const listeners = here.ids;
  // Every topic a mask or an item or a promise gives, so an object can be recognised.
  const allMasks = await masksFor(campaignId, cast.map((p) => p.npcId));
  const promises = events.filter((e) => e.type === 'promise_made');
  const items = events.filter((e) => e.type === 'item_acquired' || e.type === 'item_lost');
  const recorded = [...allMasks.map((m) => m.mask_topic), ...promises.map((e) => e.detail.words), ...items.map((e) => e.subject_name), ...allFacts.filter((f) => f.text).map((f) => f.text)].join(' \n ');
  const object = objectIn(q, cast, recorded);

  // A mask of those asked (of anybody here when the DM is asked) whose subject the words name.
  const masks = (await masksFor(campaignId, voices.length ? voices : here.ids))
    .filter((m) => speaksOf(q, m.mask_topic) || (HIDDEN.test(q) && (voices.includes(Number(m.npc_id)) || others.some((p) => p.npcId === Number(m.npc_id)))));
  const ownMask = masks.find((m) => !others.length || others.some((p) => p.npcId === Number(m.npc_id)) || voices.includes(Number(m.npc_id)));

  const quests = await dbAll('SELECT id, title, state, beginning FROM chapter_quests WHERE chapter_id = ? ORDER BY id', [here.chapter?.id ?? -1]);
  const said = keyWords(q);
  const shared = (text) => [...keyWords(text)].filter((w) => said.has(w)).length;
  const jobs = ownMask || object ? [] : quests.filter((x) => JOB.test(q) || shared(x.title) >= 1 || shared(x.beginning) >= 2);
  const owed = promises.filter((e) => OWED.test(q) || shared(e.detail.words) >= 1);
  const debts = OWED.test(q) ? events.filter((e) => e.type === 'debt_incurred') : [];
  const met = MET.test(q);
  const self = voices.length > 0 && SELF.test(q);

  if (!(others.length || open.length || object || ownMask || met || self || jobs.length || owed.length || debts.length)) return null;

  const today = (await getClock(campaignId)).day;
  const when = (e) => agoWords(e.game_day, today);
  const askedWhen = /\bwhen\b|\bhow long\b|\bwhat day\b/i.test(q);
  const topics = [
    ...others.map((p) => `person:${p.npcId}`), ...open.map((a) => `ambiguous:${a.list.map((p) => p.npcId).join('+')}`),
    ...(object ? [`object:${object.word}`] : []), ...(ownMask ? [`mask:${ownMask.id}`] : []), ...(met ? ['met'] : []), ...(self ? ['self'] : []),
    ...jobs.map((j) => `quest:${j.id}`), ...owed.map((e) => `promise:${e.detail.promiseId}`), ...debts.map((e) => `debt:${e.detail.costId}`),
  ];

  const facts = [];
  const claimed = [];
  const put = (key, text) => { if (!facts.some((f) => f.text === text)) facts.push({ key, text }); };
  const toSpeaker = (npcId) => voices.length === 1 && voices[0] === Number(npcId);
  const nameOf = (id, fallback) => cast.find((p) => p.npcId === Number(id))?.name || clean(fallback);

  if (!ownMask && !open.length) {
    if (met) {
      const who = voices.length ? voices : others.map((p) => p.npcId);
      for (const e of events.filter((x) => x.type === 'person_met' && who.includes(Number(x.npc_id)))) {
        const ago = when(e);
        const timed = askedWhen && ago;
        if (voices.length) put(`event:${e.id}`, timed ? `We first met ${ago}.` : 'We have met.');
        else put(`event:${e.id}`, timed ? `You first met ${nameOf(e.npc_id, e.subject_name)} ${ago}.` : `You have met ${nameOf(e.npc_id, e.subject_name)} before.`);
      }
    }
    for (const e of owed) {
      const id = e.detail.promiseId;
      const done = events.find((x) => ['promise_kept', 'promise_broken'].includes(x.type) && x.detail.promiseId === id);
      const whom = toSpeaker(e.npc_id) ? 'me' : nameOf(e.npc_id, e.subject_name);
      const state = done ? (done.type === 'promise_kept' ? 'It was kept.' : 'It was broken.') : dueWords(e.detail.due, today).trim() || 'It is still owed, with no day set.';
      put(`event:${e.id}`, `You promised ${whom}, in these words: “${clean(e.detail.words)}”. ${state}`);
    }
    for (const e of debts) put(`event:${e.id}`, `You are under a ${clean(e.detail.kind)} to ${toSpeaker(e.npc_id) ? 'me' : nameOf(e.npc_id, e.subject_name)}, and nothing settles it yet.`);
    for (const j of jobs) {
      const state = { offered: 'has been asked and not yet taken', accepted: 'is taken and not yet done', resolved: 'is done and finished', failed: 'failed and is closed', refused: 'was refused for good', lapsed: 'was never answered and is closed' }[j.state];
      if (state) put(`quest:${j.id}`, `The job “${clean(j.title)}” ${state}.`);
    }
    for (const p of others) {
      const dead = events.find((e) => e.type === 'person_died' && Number(e.npc_id) === p.npcId);
      if (dead && (DEATH.test(q) || !object)) put(`event:${dead.id}`, `${p.name} is dead${askedWhen && when(dead) ? `; it happened ${when(dead)}` : ''}.`);
    }
    if (object) {
      const mine = items.filter((e) => object.group.some((w) => has(e.subject_name, w)) && (!object.owner || has(e.subject_name, object.owner.name.split(/\s+/)[0])));
      const last = mine.at(-1);
      if (last) put(`event:${last.id}`, last.type === 'item_acquired' ? `You have the ${clean(last.subject_name)}.` : `You no longer have the ${clean(last.subject_name)}, and who does is not recorded.`);
    }

    // Recorded facts and claims about the topic, held by everybody speaking.
    const { usable } = await promptFacts(campaignId, { voices, here });
    const mayHear = (f) => f.kind !== 'secret' || listeners.every((id) => knows(f, id, allFacts));
    const holds = (f) => (voices.length ? voices : [PC]).every((v) => knows(f, v, allFacts));
    const claims = allFacts.filter((f) => f.basis !== 'fact' && f.audience !== 'locked' && f.text && holds(f));
    const about = [...others, ...(self ? speakers : [])].map((p) => p.npcId);
    const bears = (f) => {
      if (f.on !== 'person') return false;
      if (object) {
        const whose = object.owner ? f.subjectId === object.owner.npcId || has(f.text, object.owner.name.split(/\s+/)[0]) : !about.length || about.includes(f.subjectId);
        return whose && object.group.some((w) => has(f.text, w));
      }
      return about.includes(f.subjectId) && (!HIDDEN.test(q) || f.kind === 'secret');
    };
    // A lie is told in place of the fact it covers.
    const covered = new Set(claims.filter((f) => f.basis === 'lie' && bears(f) && f.coreFactId !== null).map((f) => f.coreFactId));
    for (const f of usable.filter((x) => mayHear(x) && bears(x) && !covered.has(x.id))) put(`fact:${f.id}`, `${clean(f.subject)}: ${sentence(clean(f.text))}`);
    for (const f of claims.filter(bears)) {
      const lead = { rumor: 'I have heard it said', gossip: 'People say', lie: null }[f.basis];
      const told = sentence(clean(f.text));
      put(`claim:${f.basis}:${f.id}`, lead ? `${voices.length ? lead : 'You have heard it said'}: ${told}` : told);
      claimed.push(f.id);
    }

    // fact-intake-build (Zach's ruling on the in-session-memory open item): what was
    // only said in talk may answer, always as whose word it was, never as fact. After
    // the record, unless the player asked what they themselves said. Otherwise only
    // where the record has nothing: talk that merely names the topic is not an answer
    // to "is Hal a good sort?" (first live run of this build).
    const aboutTalk = TOLD.test(q) || SAID.test(q);
    if (scene.sessionId != null && (aboutTalk || !facts.length)) {
      const terms = [...others.flatMap((p) => [p.name, p.name.split(/\s+/)[0]]), ...(object ? object.group : [])].filter((t) => t.length >= 3 && !TITLES.has(t.toLowerCase()));
      const heard = await heardAbout(campaignId, { voices, terms: [...new Set(terms)] });
      if (heard.length) {
        const own = heard.filter((h) => h.own);
        const rest = heard.filter((h) => !h.own);
        if (aboutTalk) {
          // Asked what was said: what was said comes first, the player's own words first
          // when they asked about those; the record follows.
          const first = TOLD.test(q) ? [...own, ...rest] : [...rest, ...own];
          const recorded = facts.splice(0);
          for (const h of first.slice(0, 2)) put(h.key, h.text);
          for (const f of recorded) put(f.key, f.text);
          for (const h of first.slice(2)) put(h.key, h.text);
        } else for (const h of [...own, ...rest]) put(h.key, h.text);
      }
    }
  }

  const kept = facts.slice(0, MAX_FACTS);
  const verdict = ownMask ? 'evade' : kept.length ? 'answer' : 'unknown';
  const masked = ownMask ? cast.find((p) => p.npcId === Number(ownMask.npc_id))?.name || ownMask.name : null;
  let core;
  if (verdict === 'evade') core = plainReply({ names: masked, masks: [{ behavior: ownMask.mask_behavior }], speaking: true });
  else if (verdict === 'answer') {
    const text = kept.map((f) => f.text).join(' ');
    core = name ? `${name} answers: “${text.replace(/[“”]/g, '\'')}”` : text;
  } else if (open.length) core = name ? `“Which ${titled(open[0].token)} do you mean?” ${name} asks.` : `There is more than one ${titled(open[0].token)}.`;
  else core = name ? `“That I do not know,” ${name} says.` : 'Nothing you know settles that.';

  const terms = [...new Set([
    ...[...others, ...open.flatMap((a) => a.list)].flatMap((p) => [p.name, p.name.split(/\s+/)[0]]),
    ...(object ? object.group : []), ...masks.flatMap((m) => [...topicWords(m.mask_topic)]),
    ...(owed.length ? ['promise'] : []), ...(debts.length ? ['debt'] : []), ...(jobs.length ? ['job'] : []),
  ])];
  const show = name || 'the narrator';
  const directive = `[ENGINE, for this reply: the engine itself states the answer to what was asked, after your words. You (${show}) write only one or two short sentences of plain gesture, expression or the room around you: no spoken answer, no names, numbers, dates, materials, history or anything about what was asked.${verdict === 'evade' ? ' If the player is plainly working on them, also write [ROLL_REQUEST: Skill="Persuasion" DC=15 Looks="what is at stake"] (or Skill="Intimidation").' : ''}]`;

  return {
    verdict, core, directive, claimed,
    voice: { terms, affirms: verdict === 'answer', speakers: speakers.map((p) => p.name), others: cast.filter((p) => !voices.includes(p.npcId)).flatMap((p) => [p.name, p.name.split(/\s+/)[0]]).filter((n) => !TITLES.has(n.toLowerCase())) },
    diagnostics: { protected: true, topics, verdict, factKeys: kept.map((f) => f.key) },
  };
}

const titled = (word) => word[0].toUpperCase() + word.slice(1);

/**
 * The reply a protected turn gives: whatever of the model's voice is only voice, then
 * the engine's core. Markers the model wrote are kept for the engine to read. No model
 * call, whatever the voice did. When anything was cut, the model's markers go with it,
 * all but a roll it asks for: what a made-up reply does must not happen either.
 */
export function composeProtected(fence, reply, strip) {
  const text = String(reply || '');
  // A bracketed note goes whole, before the sentences are judged: none of it is voice.
  const seen = strip(text);
  const spoken = seen.replace(/\[[^\]]*(?:\]|$)/g, ' ');
  const judged = judgeVoice(spoken, fence.voice);
  if (spoken !== seen) {
    judged.reasons = [...judged.reasons, 'made_up_note'];
    if (judged.outcome === 'pass') judged.outcome = 'trimmed';
  }
  // Only what the display hides is a marker. gemma4 also writes notes of its own in
  // brackets ("[SYSTEM: the key was forged by ...]"), and those are invention.
  const markers = (text.match(/\[[A-Z][A-Z_]{2,}(?:[:\s][^\]\n]*)?\]/g) || [])
    .filter((m) => strip(m).trim() === '' && (judged.outcome === 'pass' || m.startsWith('[ROLL_REQUEST')));
  return {
    reply: [judged.voice, fence.core, markers.join('\n')].filter(Boolean).join('\n\n'),
    diagnostics: { ...fence.diagnostics, voice: judged.outcome, reasons: judged.reasons, fallback: !judged.voice, extraModelCalls: 0 },
  };
}
