/**
 * Factual turns: who answers a question of fact (docs/pm/invention-fix, 2026-12-16;
 * docs/pm/character-voices, 2026-12-22).
 *
 * character-voices (Zach: "Adding detail is fine. Changing details about the world
 * isn't."): on an ordinary question the engine gives the DM what is on record and the
 * limits, and the DM answers in the person's own voice (`voiced: true`; the route sends
 * `directive` and leaves the reply alone). What stays locked (`lockOf`) is answered by the
 * engine as before: secrets, deaths, debts, promises, a person's own unrecorded life, and
 * what the one asked could not know. The rest of this comment is about those.
 *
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
import { ADD_NEVER_CHANGE, ASKS_THE_DM, factsOf, knewOf, knows, masksFor, promptFacts, voicesIn, PC } from './campaignKnowledgeService.js';
import { readLedger } from './campaignLedgerService.js';
import { agoWords, dueWords } from './campaignRecallService.js';
import { keyWords } from './campaignBuilder/senseChecks.js';
import { speaksOf, topicWords } from './campaignBuilder/masks.js';
import { plainReply } from './campaignBuilder/replyGuard.js';
import { judgeVoice } from './campaignBuilder/protectedVoice.js';
import { getClock } from './scheduleService.js';
import { heardAbout } from './factIntakeService.js';
import { bandRead, classifyMeaning, deflection, secretBand, witnessed } from './selfKnowledgeService.js';
import { lifeHistory, linkBetween, PAST_ASKED } from './lifeEventService.js';
import { notKnown, rotate, UNHEARD } from './campaignBuilder/notKnowing.js';
import { asAsked, goesElsewhere, requestsIn } from './campaignBuilder/requests.js';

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

/** Status asked with "do you", which holds none of the question words above. */
const STATUS_OF_YOU = /\bdo you (?:still )?(?:have (?:a (?:wife|husband|spouse)\b|(?:any |a )?(?:children|family|kin|brothers?|sisters?|sons?|daughters?)\b)|work for\b|belong to\b)/i;

/** The words that do the asking: what is quoted, else the whole message. */
function asked(action) {
  const quoted = (String(action).match(/["“][^"”]+["”]/g) || []).join(' ').replace(/["“”]/g, ' ');
  return quoted.includes('?') || /\btell me\b/i.test(quoted) ? quoted : String(action);
}

/** The question without the name it was called out to: in "Mara, is Garrick married?" nothing is asked about Mara. */
function unaddressed(q, speakers) {
  const names = speakers.flatMap((p) => [p.name, p.name.split(/\s+/)[0], p.nickname]).filter((n) => n && !TITLES.has(n.toLowerCase())).map(escape);
  if (!names.length) return q;
  const who = `(?:${names.join('|')})(?![\\p{L}'’])`;
  const out = q.replace(new RegExp(`(^\\s*|[.!?;]\\s+)${who}\\s*[,!:]\\s*`, 'giu'), '$1').replace(new RegExp(`,\\s*${who}(?=\\s*(?:[.!?,;]|$))`, 'giu'), '');
  return /[\p{L}]/u.test(out) ? out : q;
}

export function isFactQuestion(action) {
  const text = String(action || '');
  if (!ASKING.test(text)) return false;
  const q = asked(text).trim();
  return (CUE.test(q) && !(NOT_FACT.test(q) && !/\btell me\b/i.test(q))) || STATUS_OF_YOU.test(q);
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

/**
 * A person asked about their own life (self-knowledge-invention, Zach 2026-12-20):
 * what is asked, the words a record must hold to answer it, and whether the person
 * may decide it when nothing is recorded. Age is a number the engine cannot verify;
 * a name the engine already has. Neither is invented.
 */
const KIN_RECORD = /\b(?:brothers?|sisters?|father|mother|sons?|daughters?|cousins?|uncle|aunt|kin|family|heir|related|child(?:ren)?|parents?|orphan(?:ed)?)\b/i;
const KIN_OR_SPOUSE = new RegExp(`${KIN_RECORD.source}|\\b(?:wife|husband|spouse|married|widow(?:ed|er)?)\\b`, 'i');
const SELF_TOPICS = [
  { topic: 'home', label: 'where they come from', invent: true,
    asks: /\b(?:where (?:were|are) you (?:born|from)|where did you (?:grow up|come from)|where do you (?:come|hail) from|where is your home|your (?:home|homeland|birthplace))\b/i,
    record: /\b(?:born|birth(?:place)?|grew up|raised|hails?|hailed|(?:is|was|comes?|came) from|home(?:land)?|native)\b/i,
    third: /\bwhere (?:was|is) § (?:born|from)\b|\bwhere did § (?:grow up|come from)\b|\bwhere does § (?:come|hail) from\b|§'s (?:home|homeland|birthplace)\b/ },
  // life-fact-changes: where somebody lives now is part of their home, and it can change
  // (a move) without touching where they were born. Its own topic, so a move never
  // supersedes a birthplace.
  { topic: 'abode', label: 'where they live', invent: true,
    asks: /\b(?:where do you (?:live|lodge|dwell|stay)(?: now)?(?=\W*$)|where are you (?:living|lodging|staying)(?: now)?(?=\W*$)|where(?:'s| is) your home now)\b/i,
    record: /\b(?:lives?|lived|living|dwells?|resides?|lodges?|lodging|moved|settled|keeps house|makes (?:his|her|their) home)\b/i,
    says: /\bI(?:['’]m| am)? (?:\w+ )?(?:live|lodge|dwell|stay|keep house|rent|sleep)\w*\b/i,
    third: /\bwhere does § (?:live|lodge|dwell|stay)(?: now)?(?=\W*$)|\bwhere is § (?:living|lodging|staying)(?: now)?(?=\W*$)/ },
  { topic: 'kin', label: 'their family', invent: true,
    asks: /\byour (?:family|father|mother|parents|kin|people|wife|husband|children|sons?|daughters?|brothers?|sisters?)\b/i, record: KIN_OR_SPOUSE,
    third: /§'s (?:family|father|mother|parents|kin|people|wife|husband|children|sons?|daughters?|brothers?|sisters?)\b/ },
  { topic: 'past', label: 'their past', invent: true,
    asks: /\b(?:your past|tell me about yourself|what did you do before)\b/i,
    record: /\b(?:once|used to|before|served|came|left|grew|lived|worked|was an?|were an?)\b/i,
    third: /§'s past\b|\bwhat did § do before\b/ },
  { topic: 'trade', label: 'their trade', invent: true,
    asks: /\b(?:what do you do(?: for (?:a living|work|coin|your bread))?(?=\W*$)|what(?: is|'s) your (?:trade|work|craft|line of work|calling)|your (?:trade|craft)|how do you (?:make|earn) (?:a|your) living)\b/i,
    // "Whistles when he works" is not a trade (live probe): the work must be named.
    record: /\b(?:trade|craft|apprentice(?:d)?|calling|works? as|worked as|(?:makes?|made|earns?|earned) (?:a|his|her|their) living)\b|\b(?:is|was) an? [a-z]{3,}\b/i,
    // Said of one's own work: "I make and mend barrels" answers it (live probe).
    says: /\bI(?:['’]m| am)? (?:\w+ )?(?:make|makes|mend|work|keep|sell|brew|build|fix|repair|tend|guard|serve|hunt|farm|fish|haul|forge|cook|teach|heal|carry|craft|trade|run|ride|sail|herd|dig|mine|weave|sew|bake|labou?r)\w*\b/i,
    third: /\bwhat does § do(?: for (?:a living|work|coin))?(?=\W*$)|§'s (?:trade|craft|work|line of work|calling)\b|\bhow does § (?:make|earn) (?:a|his|her|their) living\b/ },
  { topic: 'name', label: 'their name', invent: false,
    asks: /\b(?:who are you|your name|what are you called|what do they call you)\b/i, record: /\b(?:name|named|called|known as)\b/i },
  { topic: 'age', label: 'their age', invent: false,
    asks: /\b(?:how old are you|your age)\b/i, record: /\b(?:age|aged|years old)\b/i, third: /\bhow old is §\b|§'s age\b/ },
];
const SELF = { test: (q) => SELF_TOPICS.some((t) => t.asks.test(q)) };

// ── Feelings and plans, or status? ────────────────────────────────────────
// feelings-and-plans (Zach, 2026-12-16): a question whose point is a person's
// feeling, opinion, plan or desire is left to roleplay. The whole question must
// be one of the shapes below, with nothing but people in it, so a feelings word
// never opens a factual topic: a word not listed here leaves the turn protected.
// Read on a line where each person named is written §.

const WHO = '(?<who>§|you)';
const WHOM = '(?:me and §|§ and (?:me|§)|me|us|myself|him|her|them|§)';
const ADV = '(?:(?:still|really|truly|even|actually|very|so|not) )*';
const FEELING = '(?:angry|cross|upset|annoyed|mad|furious|afraid|scared|frightened|worried|nervous|anxious|uneasy|happy|unhappy|glad|sad|sorry|jealous|proud|ashamed|disappointed|suspicious|fond|pleased|bored|lonely|grateful|calm|hopeful|content|relieved|offended|resentful|bitter|in love)';
const FEELS = '(?:trust|distrust|mistrust|hate|like|love|fear|resent|respect|admire|envy|miss|blame|forgive|care about|care for)';
const DOING = `(?:leave|stay|go|come|help|join|fight|flee|run|return|rest|wait|leaving|staying|going|coming|helping|joining|fighting)(?: (?:with (?:me|us|§)|me|us|§|here|home|away|on))*`;
const LATER = '(?: (?:next|now|soon|lately|at all))?';
const JUDGED = '(?:(?:did|do|was|were|am|are|have done) (?:the right thing|right|wrong|a fool|foolish|brave|a coward|rash)|(?:am|are|was|were) doing the right thing)';
const FEELING_SHAPES = [
  `(?:why )?(?:is|are|was|were)(?:n't)? ${WHO} ${ADV}${FEELING}(?: (?:with|at|of|about|by|for|to) ${WHOM})?`,
  `how ${FEELING} (?:is|are) ${WHO}(?: (?:with|at|of|about) ${WHOM})?`,
  `(?:why |how much )?(?:does|do|did)(?:n't)? ${WHO} ${ADV}${FEELS} ${WHOM}`,
  `how (?:is|are) ${WHO} feeling(?: about ${WHOM})?`,
  `how (?:does|do|did) ${WHO} feel(?: about ${WHOM})?`,
  `what (?:does|do|did) ${WHO} (?:really )?(?:think|feel|make) (?:of|about) ${WHOM}`,
  `what (?:is|are) (?:(?<who>§)'s|your) (?:opinion|view) (?:of|on|about) ${WHOM}`,
  `(?:does|do|did) ${WHO} think (?:that )?(?:i|we) ${JUDGED}`,
  `what (?:is|are) ${WHO} (?:planning|plotting|intending|hoping|going)(?: on doing| to do)?(?: about ${WHOM})?`,
  `what (?:does|do|did) ${WHO} (?:really )?(?:want|intend|plan|hope|wish|mean)(?: to do)?(?: (?:from|of|with|for) ${WHOM})?`,
  `what (?:is|are) (?:(?<who>§)'s|your) (?:plans?|intentions?)(?: for ${WHOM})?`,
  `(?:is|are|was|were) ${WHO} ${ADV}(?:planning|going|thinking of|thinking about|hoping|intending|meaning|wanting) (?:(?:on )?to )?${DOING}`,
  `(?:does|do|did) ${WHO} ${ADV}(?:want|intend|plan|mean|hope|wish) to ${DOING}`,
].map((shape) => new RegExp(`^${shape}${LATER}$`));

/**
 * Status of record: protected whoever is asked, the person themselves included.
 * Each pairs how it is asked with the words a record must hold to answer it.
 */
// self-knowledge-invention: `topic` names what is asked; `invent` says whether the person
// asked about themselves decides it when nothing is recorded. Alive or dead is the
// engine's (a death is an event); membership would write a faction tie, and "are you
// really ..." would invent round a secret: those are never invented.
const STATUS = [
  { topic: 'married', label: 'whether they are married', invent: true,
    asks: '(?:(?:is|are|was|were) # (?:still )?(?:married|wed|betrothed|engaged|widowed|single)(?![\\p{L}-]| in )|(?:has|have) # (?:ever )?(?:married|wed)|(?:does|do) # have a (?:wife|husband|spouse)|who (?:is|are) # married to)',
    record: /\b(?:married|marries|marriage|wed|wedded|wedding|wife|husband|spouse|betrothed|engaged|widow(?:ed|er)?|bachelor|unmarried|unwed|single)\b/i },
  { topic: 'alive', label: 'whether they are alive', invent: false,
    asks: '(?:(?:is|are|was|were) # (?:still )?(?:dead|alive|living)(?![\\p{L}-]| (?:tired|on|set|certain|serious|drunk|sure|right)\\b)|(?:did|has|have) # (?:die|died))',
    record: /\b(?:dead|died|dies|death|alive|killed|slain)\b/i },
  { topic: 'kin', label: 'their family', invent: true,
    asks: "(?:(?:is|are|was|were) # (?:(?:§'s|my|your|his|her|their) (?:own )?(?:brother|sister|father|mother|son|daughter|cousin|uncle|aunt|wife|husband|kin|heir)|related to (?:§|me|him|her|them))|(?:does|do) # (?:still )?have (?:any |a )?(?:children|family|kin|brothers?|sisters?|sons?|daughters?))",
    record: KIN_RECORD },
  { topic: 'member', label: 'whom they serve', invent: false,
    asks: '(?:(?:is|are|was|were) # (?:still )?(?:a member of|one of|employed by|working for|in the service of|sworn to)\\b|(?:does|do|did) # (?:still )?(?:work for|belong to|serve (?=§))\\b)',
    record: /\b(?:member|belongs?|serves?|service|works? for|employ(?:ed|er|s)?|sworn|joined|guild|order)\b/i },
  { topic: 'identity', label: 'who they are', invent: false,
    asks: '(?:(?:is|are) # (?:really|truly|actually) (?:§|who (?:he|she|they|you) says?)\\b)',
    record: /\b(?:name|named|known as|disguise[sd]?|impostor)\b/i },
];

/** The asking words, lower case, with each person named written §. */
function marked(q, people) {
  let line = q.toLowerCase().replace(/[’‘]/g, '\'');
  // "the" and "of" are not said before a name in a question ("think of Garrick").
  const titles = [...TITLES].filter((t) => t !== 'the' && t !== 'of').join('|');
  for (const p of people) {
    const tokens = [p.name, ...p.name.split(/\s+/), p.nickname].filter(Boolean).map((t) => t.toLowerCase())
      .filter((t) => t.length >= 3 && !TITLES.has(t)).map(escape).join('|');
    if (tokens) line = line.replace(new RegExp(`(?<![\\p{L}])(?:(?:${titles}) )*(?:${tokens})(?: (?:${tokens}))*(?![\\p{L}])`, 'gu'), '§');
  }
  return line.replace(/\s+/g, ' ').trim();
}

/** The first shape that asks of a plan or intention; those before it ask of a feeling or an opinion. */
const FIRST_PLAN = 8;

/**
 * The feelings read of a line: null, or { kind: 'feeling'|'plan', who } where `who`
 * lists, per sentence, whose inner life is asked: 'you' (the one spoken to) or '§' (a
 * person named).
 */
function feelingRead(line) {
  const sentences = line.split(/[.?!…]+/).map((x) => x
    .replace(/^[\s"“”]+|[\s"“”]+$/g, '')
    .replace(/^(?:(?:(?:so|and|but|well|then|honestly|truly|tell me|be honest|sister|friend)\b|i (?:ask|say to|whisper to) §|§(?= ?[,:]))[\s,:]*)+/, '')
    .replace(/, ?(?:§|sister|friend)$/, '')).filter(Boolean);
  if (!sentences.length) return null;
  const who = [];
  let plan = false;
  for (const x of sentences) {
    const i = FEELING_SHAPES.findIndex((shape) => shape.test(x));
    if (i < 0) return null;
    who.push(x.match(FEELING_SHAPES[i]).groups?.who === '§' ? '§' : 'you');
    if (i >= FIRST_PLAN) plan = true;
  }
  return { kind: plan ? 'plan' : 'feeling', who };
}

/**
 * Whose inner life a question asks about, when it names somebody: the first person
 * named who is not only called to ("Garrick, is Jakob angry?"). Pure.
 */
function firstNamed(q, people) {
  const text = String(q).replace(/[’‘]/g, '\'');
  let best = null;
  for (const p of people) {
    for (const t of [p.name, ...p.name.split(/\s+/), p.nickname].filter((x) => x && x.length >= 3 && !TITLES.has(x.toLowerCase()))) {
      const re = new RegExp(`(?<![\\p{L}])${escape(t)}(?![\\p{L}])`, 'giu');
      for (const m of text.matchAll(re)) {
        const after = text.slice(m.index + m[0].length);
        const before = text.slice(0, m.index);
        // Called to, at the start of a sentence or after "I ask": not the subject.
        if (/^\s*[,:]/.test(after) && /(?:^|[.!?"“]\s*|\bI (?:ask|say to|whisper to)\s*)$/i.test(before)) continue;
        if (!best || m.index < best.at) best = { at: m.index, person: p };
        break;
      }
    }
  }
  return best?.person || null;
}

/** The status asked of a person, or null. `someone`: somebody is spoken to, so "you" is a person. */
function statusAsked(line, someone) {
  const who = someone ? '(?:§|you)' : '§';
  return STATUS.find((st) => new RegExp(`(?<![\\p{L}])${st.asks.replaceAll('#', who)}`, 'u').test(line)) || null;
}

/** Asked what somebody is like, or passes for: a neighbour's view, not a look inside them. */
const REPUTATION = /\bwhat (?:is|are|was) § like\b|\bwhat (?:sort|kind|manner) of (?:man|woman|person|fellow|creature|neighbou?r|[a-z]+) (?:is|was) §|\b(?:is|was) § (?:an? )?(?:(?:good|honest|fair|decent|hard|trustworthy|reliable|kind|generous|respected|well liked)\b)/;

/**
 * What keeps the engine's own answer (character-voices, Zach 2026-12-22): null when the
 * question is an ordinary one and the DM may voice it. In doubt, it is locked.
 */
function lockOf({ q, verdict, status, thirdTopic, object, unwitnessed, beyond, aloud, masks, dead, owed, told }) {
  if (verdict === 'evade' || masks || HIDDEN.test(q) || told) return 'secret';
  if (DEATH.test(q) || status?.topic === 'alive' || dead) return 'death';
  if (OWED.test(q) || owed) return 'promise_or_debt';
  // Their own life with nothing on record: they decide it, checked by the engine, as before.
  if (verdict === 'invent' || verdict === 'deflect') return 'own_life';
  if (unwitnessed || beyond) return 'could_not_know';
  // Nothing on record of somebody else's life, of a particular thing, of what was said, or of what the player knows.
  if (verdict === 'unknown' && (status || thirdTopic || object || TOLD.test(q) || SAID.test(q) || !aloud)) return 'could_not_know';
  return null;
}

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
  const rows = await dbAll('SELECT p.npc_id, p.name, n.gender FROM chapter_people p LEFT JOIN npcs n ON n.id = p.npc_id WHERE p.campaign_id = ? ORDER BY p.id', [campaignId]);
  const cast = new Map();
  for (const p of rows) cast.set(Number(p.npc_id), { npcId: Number(p.npc_id), name: p.name, gender: p.gender });
  for (const c of company) cast.set(c.npcId, { npcId: c.npcId, name: c.name, nickname: c.nickname });
  return [...cast.values()];
}

/** Events everybody speaking may know; with nobody speaking, what the player knows. */
function eventsFor(ledger, voices) {
  return ledger.filter((e) => e.audience === 'public'
    || (e.audience === 'person' && (voices.length ? voices.every((v) => e.knownTo.includes(v)) : e.knownTo.includes(PC))));
}

// ── The verdict ────────────────────────────────────────────────────────────

/**
 * The engine's word on one turn, before the model writes. Null when the turn is open.
 *
 * Returns { verdict: 'answer'|'evade'|'unknown', core, directive, claimed, voice
 * (what the voice check needs), diagnostics (keys only, never text of a record) }.
 */
export async function protectedTurn(campaignId, scene, action, { classify = classifyMeaning, band = bandRead, before = '' } = {}) {
  // engine-gaps: "I listen at the door. What do I hear?" is an act, and its check answers it.
  if (!campaignId || !scene?.here || scene.acting || !isFactQuestion(action)) return null;
  const { voices, here } = scene;
  const cast = await castOf(campaignId, here.company);
  const speakers = cast.filter((p) => voices.includes(p.npcId));
  const q = unaddressed(asked(action), speakers);
  // Whom the player means is not plain: nothing is said in anybody's name.
  const name = scene.unsure ? '' : speakers.map((p) => p.name).join(' and ');
  // Said aloud to somebody, whoever it is; else the player asks the DM.
  const aloud = voices.length > 0 || !!scene.unsure || /["“]/.test(String(action)) || /\byou(?:r|rs)?\b/i.test(q);

  // Named in the question itself; the one addressed counts only when the words are about them.
  const { people, ambiguous } = namedIn(q, cast);
  const line = marked(q, people);
  const status = statusAsked(line, voices.length > 0);
  // A person's own life asked of in the third person ("where was Jakob born?"): like a status.
  const thirdTopic = status ? null : SELF_TOPICS.find((t) => t.third && t.third.test(line)) || null;
  // Asked of the person themselves, they are still the subject of a question of status.
  const others = people.filter((p) => !voices.includes(p.npcId) || status || thirdTopic || new RegExp(`${escape(p.name.split(/\s+/)[0])}['’]s`, 'i').test(q));
  if ((status || thirdTopic) && !others.length) others.push(...speakers);
  const open = ambiguous.filter((a) => !a.list.every((p) => voices.includes(p.npcId)));
  // self-knowledge-invention: what of a person's own life is asked, when somebody is spoken to.
  const selfTopic = status || (voices.length ? SELF_TOPICS.find((t) => t.asks.test(q)) || null : null) || thirdTopic;
  const subject = voices.length === 1 && !scene.unsure ? speakers[0] || null : null;

  const ledger = await readLedger(campaignId, { engine: true });
  const events = eventsFor(ledger, voices);
  // per-knower-replacement (Zach, 2026-12-20): read with history; `knows` gives each person the newest
  // version they know. What the record holds now (`current`) is only for recognising what is asked of.
  const allFacts = await factsOf(campaignId, { claims: true, history: true });
  const current = allFacts.filter((f) => f.supersededBy == null);
  const listeners = here.ids;
  // Every topic a mask or an item or a promise gives, so an object can be recognised.
  const allMasks = await masksFor(campaignId, cast.map((p) => p.npcId));
  const promises = events.filter((e) => e.type === 'promise_made');
  const items = events.filter((e) => e.type === 'item_acquired' || e.type === 'item_lost');
  const recorded = [...allMasks.map((m) => m.mask_topic), ...promises.map((e) => e.detail.words), ...items.map((e) => e.subject_name), ...current.filter((f) => f.text).map((f) => f.text)].join(' \n ');
  const object = objectIn(q, cast, recorded);

  // A mask of those asked (of anybody here when the DM is asked) whose subject the words name.
  const masks = (await masksFor(campaignId, voices.length ? voices : here.ids))
    .filter((m) => speaksOf(`${before} ${q}`, m.mask_topic) || (HIDDEN.test(q) && (voices.includes(Number(m.npc_id)) || others.some((p) => p.npcId === Number(m.npc_id))))
      // A secret whose mask is about the very part of their life asked of them: nothing is invented round it.
      || (selfTopic && subject && subject.npcId === Number(m.npc_id) && (others.length === 0 || others.every((p) => p.npcId === subject.npcId)) && selfTopic.record.test(String(m.mask_topic))));
  const ownMask = masks.find((m) => !others.length || others.some((p) => p.npcId === Number(m.npc_id)) || voices.includes(Number(m.npc_id)));

  const quests = await dbAll('SELECT id, title, state, beginning FROM chapter_quests WHERE chapter_id = ? ORDER BY id', [here.chapter?.id ?? -1]);
  const said = keyWords(q);
  const shared = (text) => [...keyWords(text)].filter((w) => said.has(w)).length;
  const jobs = ownMask || object ? [] : quests.filter((x) => JOB.test(q) || shared(x.title) >= 1 || shared(x.beginning) >= 2);
  const owed = promises.filter((e) => OWED.test(q) || shared(e.detail.words) >= 1);
  const debts = OWED.test(q) ? events.filter((e) => e.type === 'debt_incurred') : [];
  const met = MET.test(q);
  const self = voices.length > 0 && SELF.test(q);

  const otherTopic = open.length || object || masks.length || met || self || jobs.length || owed.length || debts.length;
  if (!(others.length || otherTopic)) return null;
  // Only a person is in it, and what is asked is how they feel or what they mean to do.
  let meaning = null;
  let unwitnessed = null;
  let positioned = null;
  if (!otherTopic && !status && !thirdTopic) {
    let read = feelingRead(line);
    let whose = read ? (read.who.every((w) => w === 'you') ? 'you' : 'named') : null;
    if (!read && others.length) {
      // Amendment 2026-12-20: by meaning, not by word list. Every factual check above
      // came first; a question that names or presumes anything the record holds stays
      // protected whatever the read says.
      const t0 = Date.now();
      const m = await Promise.resolve(classify(q, { sessionId: scene.sessionId ?? null })).catch(() => null);
      const names = new Set(cast.flatMap((p) => [p.name, ...p.name.split(/\s+/), p.nickname]).filter(Boolean).flatMap((n) => [...keyWords(n)]));
      const places = await dbAll('SELECT name FROM chapter_places WHERE campaign_id = ?', [campaignId]);
      const recordWords = keyWords([recorded, ...places.map((p) => p.name), ...quests.map((x) => x.title)].join(' \n '));
      // A question that presumes a status, a death, a debt or a hidden thing is a question of fact in disguise.
      const presumes = STATUS.some((st) => st.record.test(q)) || DEATH.test(q) || OWED.test(q) || HIDDEN.test(q);
      const things = [...keyWords(q, names)].filter((w) => recordWords.has(w)).concat(presumes ? ['presumes'] : []);
      meaning = { point: m?.point ?? null, thing: m ? m.thing : null, recordWords: things.length, ms: Date.now() - t0 };
      if (m && m.point !== 'fact' && !m.thing && !things.length) {
        read = { kind: ['plan', 'intention', 'desire'].includes(m.point) ? 'plan' : 'feeling' };
        whose = m.subject === 'addressee' ? 'you' : 'named';
      }
      meaning.opened = !!read;
    }
    if (read) {
      // Nobody spoken to: the narrator plays it, as shipped.
      if (!voices.length) return null;
      const about = whose === 'you' ? null : firstNamed(q, people);
      // Their own inner life: theirs to say (selfStateAsk remembers it).
      if (!about || voices.includes(about.npcId)) return null;
      // Somebody else's (amendment 2026-12-20): presence is the licence.
      // What somebody is like, or passes for, is not their inner life: any neighbour has a view.
      const reputation = REPUTATION.test(line);
      const seen = reputation ? [] : await Promise.all(voices.map((v) => witnessed(campaignId, { sessionId: scene.sessionId ?? null, witness: v, subject: about.npcId, hereIds: here.ids })));
      if (!reputation && seen.every((s) => s.witnessed)) return null;
      // knowledge-scoping (Zach, 2026-12-20): not witnessed, but positioned to know how
      // they are. Who knows something of them not everybody knows (news they told or
      // heard) answers from what they know; a close recorded link may speak for itself,
      // on an open turn, and what they guess stays their word (fact intake), never fact.
      const placed = reputation ? [] : await Promise.all(voices.map(async (v) => {
        if (allFacts.some((f) => f.on === 'person' && f.subjectId === about.npcId && f.kind === 'fact' && f.basis === 'fact' && f.audience === 'flagged' && f.text && knows(f, v, allFacts))) return 'record';
        return (await linkBetween(campaignId, v, about.npcId).catch(() => null))?.kind === 'close' ? 'link' : null;
      }));
      if (reputation) meaning = { ...meaning, reputation: true };
      else if (placed.every((p) => p === 'record')) positioned = { about, by: 'record' };
      else if (placed.every(Boolean)) return null;
      else unwitnessed = about;
    }
  }

  const today = (await getClock(campaignId)).day;
  const when = (e) => agoWords(e.game_day, today);
  const askedWhen = /\bwhen\b|\bhow long\b|\bwhat day\b/i.test(q);
  const topics = [
    ...others.map((p) => `person:${p.npcId}`), ...open.map((a) => `ambiguous:${a.list.map((p) => p.npcId).join('+')}`),
    ...(object ? [`object:${object.word}`] : []), ...(ownMask ? [`mask:${ownMask.id}`] : []), ...(met ? ['met'] : []), ...(self ? ['self'] : []),
    ...jobs.map((j) => `quest:${j.id}`), ...owed.map((e) => `promise:${e.detail.promiseId}`), ...debts.map((e) => `debt:${e.detail.costId}`),
    ...(unwitnessed ? [`unwitnessed:${unwitnessed.npcId}`] : []),
    ...(positioned ? [`positioned:${positioned.about.npcId}:${positioned.by}`] : []),
  ];
  // A question of status or of somebody's own life is answered only by a record that speaks to it.
  const topicRecord = status?.record || ((self || thirdTopic) ? selfTopic?.record : null) || null;
  // Asked of the one person spoken to, about their own life and nothing else.
  const pureSelf = !!(subject && selfTopic && others.every((p) => p.npcId === subject.npcId)
    && !open.length && !object && !met && !jobs.length && !owed.length && !debts.length);
  const aboutSpeaker = !!(subject && selfTopic && (self || others.some((p) => p.npcId === subject.npcId)));

  const facts = [];
  const claimed = [];
  // `plain`: the same for the DM to put in somebody's words, where the engine's own line is a stock one.
  const put = (key, text, plain = null) => { if (!facts.some((f) => f.text === text)) facts.push({ key, text, plain }); };
  const toSpeaker = (npcId) => !scene.unsure && voices.length === 1 && voices[0] === Number(npcId);
  const nameOf = (id, fallback) => cast.find((p) => p.npcId === Number(id))?.name || clean(fallback);

  if (!ownMask && !open.length && !unwitnessed) {
    if (met) {
      const who = voices.length ? voices : others.map((p) => p.npcId);
      for (const e of events.filter((x) => x.type === 'person_met' && who.includes(Number(x.npc_id)))) {
        const ago = when(e);
        const timed = askedWhen && ago;
        if (voices.length) put(`event:${e.id}`, timed ? `We first met ${ago}.` : 'We have met.', `${nameOf(e.npc_id, e.subject_name)} and the player have met before${ago ? ` (first ${ago})` : ''}, and know each other by sight; what passed between them is in the record and the talk.`);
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
      if (state) put(`quest:${j.id}`, `The job “${clean(j.title)}” ${state}.`, `There is a job on record: ${clean(j.beginning)} It ${state}.`);
    }
    for (const p of others) {
      const dead = events.filter((e) => ['person_died', 'person_returned'].includes(e.type) && Number(e.npc_id) === p.npcId).at(-1);
      if (dead?.type === 'person_died' && (DEATH.test(q) || !object)) put(`event:${dead.id}`, `${p.name} is dead${askedWhen && when(dead) ? `; it happened ${when(dead)}` : ''}.`);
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
      // A question of status, or of somebody's own life, is answered only by a record that speaks to it.
      if (topicRecord && !topicRecord.test(f.text)) return false;
      // What somebody wants is not what is so about them: an agenda never answers a question
      // about a person, of status or general (self-knowledge-invention: recited for "are you
      // married?"; open-turn-news: recited for "how is she doing these days?").
      if (f.kind === 'motivation') return false;
      if (object) {
        const whose = object.owner ? f.subjectId === object.owner.npcId || has(f.text, object.owner.name.split(/\s+/)[0]) : !about.length || about.includes(f.subjectId);
        return whose && object.group.some((w) => has(f.text, w));
      }
      return about.includes(f.subjectId) && (!HIDDEN.test(q) || f.kind === 'secret');
    };
    // A lie is told in place of the fact it covers.
    const covered = new Set(claims.filter((f) => f.basis === 'lie' && bears(f) && f.coreFactId !== null).map((f) => f.coreFactId));
    // Asked how somebody is, by one who knows news of them: that news first, newest first.
    const answering = usable.filter((x) => mayHear(x) && bears(x) && !covered.has(x.id));
    const isNews = (f) => !!positioned && f.audience === 'flagged' && f.subjectId === positioned.about.npcId;
    const ordered = positioned ? [...answering.filter(isNews).reverse(), ...answering.filter((f) => !isNews(f))] : answering;
    for (const f of ordered) put(`fact:${f.id}`, recordLine(f, toSpeaker(f.subjectId)));
    for (const f of claims.filter(bears)) {
      const lead = { rumor: 'I have heard it said', gossip: 'People say', lie: null }[f.basis];
      const told = f.basis === 'lie' && f.origin && toSpeaker(f.subjectId) && f.provenance?.says ? sentence(clean(f.provenance.says)) : sentence(clean(f.text));
      put(`claim:${f.basis}:${f.id}`, lead ? `${voices.length ? lead : 'You have heard it said'}: ${told}` : told);
      claimed.push(f.id);
    }
    // Asked of somebody about their own life: another person's record that speaks of them on it answers too.
    if (pureSelf && topicRecord && !facts.length) {
      for (const f of usable.filter((x) => mayHear(x) && x.on === 'person' && x.kind !== 'motivation' && x.subjectId !== subject.npcId && x.text && topicRecord.test(x.text)
        && [subject.name, subject.name.split(/\s+/)[0]].some((n) => has(x.text, n)))) put(`fact:${f.id}`, recordLine(f, false));
    }

    // fact-intake-build (Zach's ruling on the in-session-memory open item): what was
    // only said in talk may answer, always as whose word it was, never as fact. After
    // the record, unless the player asked what they themselves said. Otherwise only
    // where the record has nothing: talk that merely names the topic is not an answer
    // to "is Hal a good sort?" (first live run of this build).
    const aboutTalk = TOLD.test(q) || SAID.test(q);
    if (scene.sessionId != null && (aboutTalk || !facts.length)) {
      const terms = [...others.flatMap((p) => [p.name, p.name.split(/\s+/)[0]]), ...(aboutSpeaker ? [subject.name, subject.name.split(/\s+/)[0]] : []), ...(object ? object.group : [])].filter((t) => t.length >= 3 && !TITLES.has(t.toLowerCase()));
      const heard = (await heardAbout(campaignId, { voices, terms: [...new Set(terms)] })).filter((h) => !topicRecord || topicRecord.test(h.text));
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

  let kept = facts.slice(0, MAX_FACTS);
  // life-fact-changes: asked how it was then ("Were you married when we met?"), the fact
  // true for that time answers, from history, beside what is true now.
  const pastWho = aboutSpeaker ? subject : others.length === 1 ? others[0] : null;
  if (!ownMask && !open.length && !unwitnessed && topicRecord && pastWho && PAST_ASKED.test(q)) {
    // knowledge-scoping: only what whoever is asked knows, then and now (told news is not everybody's).
    const past = await factsOf(campaignId, { history: true });
    // per-knower-replacement: what they ever knew, then and since; lifeHistory walks only as far as they know.
    const knownBy = (id) => { const f = past.find((x) => x.id === id); return !!f && (voices.length ? voices : [PC]).every((v) => knewOf(f, v, past)); };
    const h = await lifeHistory(campaignId, pastWho.npcId, (status || selfTopic).topic, { question: q, knownBy });
    if (h) kept = [{ key: h.key, text: `At the time: ${sentence(clean(h.then))} Now: ${sentence(clean(h.now))}` }];
  }
  let verdict = ownMask ? 'evade' : kept.length ? 'answer' : 'unknown';
  // self-knowledge-invention (Zach, 2026-12-20): a person asked about their own life
  // knows it. Nothing recorded: they decide it now, and it becomes fact (verdict
  // 'invent'; selfKnowledgeService.settleInvention). What may not be decided is turned
  // aside in their own words, never "That I do not know".
  let selfCase = null;
  let engineLine = null;
  let invention = null;
  let secretRead = null;
  if (aboutSpeaker && verdict === 'unknown' && !open.length) {
    if (pureSelf && selfTopic.topic === 'alive') { verdict = 'answer'; engineLine = `“I am alive,” ${subject.name} says.`; selfCase = 'engine'; }
    else if (pureSelf && selfTopic.topic === 'name') { verdict = 'answer'; engineLine = `“I am ${subject.name},” ${subject.name} says.`; selfCase = 'engine'; }
    else if (pureSelf && selfTopic.invent) {
      // A recorded agenda that touches this part of their life lets them lie about it.
      const mayLie = current.some((f) => f.kind === 'motivation' && f.subjectId === subject.npcId && f.text && selfTopic.record.test(f.text));
      const held = await masksFor(campaignId, [subject.npcId]);
      // life-fact-changes Part 2 (Zach, 2026-12-20): a secret-holder may invent about their
      // life. Read by meaning how near the question comes to each thing they keep: near
      // turns aside, tangential is answered plainly, unrelated is free. No read, or an
      // unsure one, turns aside: never invention on a guess.
      const read = held.length ? await secretBand(q, held.map((m) => ({ id: Number(m.id), topic: String(m.mask_topic) })), { band }) : null;
      if (read && read.band !== 'tangential' && read.band !== 'unrelated') {
        verdict = 'deflect';
        selfCase = read.band === 'near' ? 'secret-near' : 'secret-unread';
        secretRead = read.diagnostics;
      } else {
        verdict = 'invent';
        selfCase = 'invent';
        secretRead = read?.diagnostics ?? null;
        invention = { subject: { npcId: subject.npcId, name: subject.name }, topic: selfTopic.topic, label: selfTopic.label, record: selfTopic.record, says: selfTopic.says || null, mayLie,
          masks: held.map((m) => String(m.mask_topic)), maskIds: held.map((m) => Number(m.id)), band: read?.band ?? null };
      }
    } else { verdict = 'deflect'; selfCase = 'deflect'; }
  } else if (aboutSpeaker) selfCase = ownMask ? 'secret' : kept.some((f) => f.key.startsWith('claim:lie:')) ? 'lie' : kept.length ? 'record' : null;
  else if (selfTopic && others.length && voices.length && !others.some((p) => voices.includes(p.npcId))) selfCase = 'third-party';
  // ── Who speaks the answer ──
  // Somebody else's record on the very thing asked, which the one asked does not hold: what they could not know.
  const wordsOn = (text) => { const own = keyWords(cast.map((p) => p.name).join(' ')); return [...keyWords(text, own)].filter((w) => said.has(w)).length; };
  const aboutIds = [...others, ...(aboutSpeaker ? [subject] : [])].map((p) => p.npcId);
  const withheld = allFacts.filter((f) => f.on === 'person' && f.text && ['fact', 'secret'].includes(f.kind) && f.basis === 'fact' && f.supersededBy == null && aboutIds.includes(f.subjectId)
    && !(voices.length ? voices : [PC]).every((v) => knows(f, v, allFacts)));
  const unheld = Math.max(0, ...withheld.map((f) => wordsOn(f.text)));
  const beyond = unheld > Math.max(0, ...kept.map((f) => wordsOn(f.text)));
  // What came out, or is only claimed, is told in the engine's words.
  const told = kept.some((f) => f.key.startsWith('claim:') || allFacts.some((x) => x.kind === 'secret' && f.key === `fact:${x.id}`));
  const lock = lockOf({ q, verdict, status, thirdTopic, object, unwitnessed, beyond, aloud,
    masks: masks.length > 0 || allMasks.some((m) => others.some((p) => p.npcId === Number(m.npc_id)) && speaksOf(q, m.mask_topic)),
    dead: others.some((p) => ledger.filter((e) => ['person_died', 'person_returned'].includes(e.type) && Number(e.npc_id) === p.npcId).at(-1)?.type === 'person_died'),
    owed: owed.length > 0 || debts.length > 0,
    told });
  // Locked, and what is common knowledge does not speak to what was asked: that is no answer, so it is not recited.
  const onPoint = kept.some((f) => f.key.startsWith('fact:') && wordsOn(f.text) > 0);
  if (verdict === 'answer' && !engineLine && ((lock === 'could_not_know' && beyond) || (lock === 'secret' && !told && !onPoint))) { kept = []; verdict = 'unknown'; }
  const masked = ownMask ? cast.find((p) => p.npcId === Number(ownMask.npc_id))?.name || ownMask.name : null;
  let core;
  if (verdict === 'evade') core = plainReply({ names: masked, masks: [{ behavior: ownMask.mask_behavior }], speaking: true });
  else if (verdict === 'answer' && engineLine) core = engineLine;
  else if (verdict === 'deflect') core = deflection(subject.name);
  else if (verdict === 'invent') core = deflection(subject.name); // until the answer is checked
  else if (verdict === 'answer') {
    const text = kept.map((f) => f.text).join(' ');
    core = name ? `${name} answers: “${text.replace(/[“”]/g, '\'')}”` : text;
  } else if (open.length) core = name ? `“Which ${titled(open[0].token)} do you mean?” ${name} asks.` : `There is more than one ${titled(open[0].token)}.`;
  // character-voices: spoken aloud with nobody on record to answer, it is never "nothing you know".
  else core = !name && aloud ? rotate(UNHEARD, campaignId) : notKnown(name, campaignId); // knowledge-scoping: varied, never the same line twice running

  const terms = [...new Set([
    ...[...others, ...open.flatMap((a) => a.list)].flatMap((p) => [p.name, p.name.split(/\s+/)[0]]),
    ...(object ? object.group : []), ...masks.flatMap((m) => [...topicWords(m.mask_topic)]),
    ...(owed.length ? ['promise'] : []), ...(debts.length ? ['debt'] : []), ...(jobs.length ? ['job'] : []),
  ])];
  if (!lock) {
    const lines = open.length ? [] : kept.map((f) => f.plain || f.text);
    // What the record says by its silence is said outright: it is no gap to fill.
    if (selfTopic?.topic === 'name' && subject) lines.unshift(`Their name is ${subject.name}, and that is the name they give.`);
    if (met && !kept.length) lines.push(`${name || 'Whoever is asked'} and the player have not met before this place and time, as far as the record goes: they claim no earlier meeting.`);
    return {
      verdict, core, voiced: true, claimed, directive: voicedDirective({ who: name, unsure: !!scene.unsure, aloud, limits: !voices.length, keeps: allMasks.some((m) => voices.includes(Number(m.npc_id))), lines, open: open.map((a) => titled(a.token)) }),
      voice: { terms, affirms: verdict === 'answer', speakers: speakers.map((p) => p.name), others: [] },
      diagnostics: { protected: false, voiced: true, topics, verdict, factKeys: kept.map((f) => f.key), ...(selfCase ? { self: { case: selfCase, topic: selfTopic?.topic ?? null } } : {}), ...(meaning ? { meaning } : {}), ...(scene.unsure ? { unsure: true } : {}) },
    };
  }
  const show = name || 'the narrator';
  if (verdict === 'invent') {
    const first = subject.name.split(/\s+/)[0];
    const decide = `${subject.name} is asked about their own life (${invention.label}), and nothing is recorded about it yet. ${subject.name} knows the answer: decide it now, as the truth of who they are, fitting everything the record says of them (their work, their place, what they want)${invention.mayLie ? '; what they are after may lead them to answer falsely, and then mark it Lie=true' : ''}. ${invention.band === "tangential" ? " Something they keep to themselves lies near this part of their life: give the plainest, most ordinary answer, with no colour, story, loss or hardship in it, and nothing about anything they keep to themselves." : ""} Answer only what was asked, as one plain fact: no number, date, sum or length of time, no promise or debt, and nobody else from the record (a spouse or kin of their own gets a new name).`;
    const marker = `[SELF_ANSWER: Fact="<one plain sentence stating the answer itself as true of ${first}, not that they said it>" Says="<what ${first} says aloud, first person, at most two sentences, no double quotes>"${invention.mayLie ? ' Lie=false' : ''}]`;
    const directive = `[ENGINE, for this reply: ${decide} Write one or two short sentences of gesture only, with no spoken words, then on a line of its own: ${marker}. The engine checks it and speaks the line itself.]`;
    return {
      verdict, core, directive, claimed, self: invention, question: q, decide, marker,
      voice: { terms: [...new Set([subject.name, first, ...topicWords(invention.label)])], affirms: false, speakers: speakers.map((p) => p.name), others: cast.filter((p) => !voices.includes(p.npcId)).flatMap((p) => [p.name, p.name.split(/\s+/)[0]]).filter((n) => !TITLES.has(n.toLowerCase())) },
      diagnostics: { protected: true, topics, verdict, factKeys: [], lock, self: { case: 'invent', topic: invention.topic, mayLie: invention.mayLie, ...(secretRead ? { band: invention.band, secretRead } : {}) } },
    };
  }
  const directive = `[ENGINE, for this reply: the engine itself states the answer to what was asked, after your words. You (${show}) write only one or two short sentences of plain gesture, expression or the room around you: no spoken answer, no names, numbers, dates, materials, history or anything about what was asked.${verdict === 'evade' ? ' If the player is plainly working on them, also write [ROLL_REQUEST: Skill="Persuasion" DC=15 Looks="what is at stake"] (or Skill="Intimidation").' : ''}]`;

  return {
    verdict, core, directive, claimed,
    voice: { terms, affirms: verdict === 'answer', speakers: speakers.map((p) => p.name), others: cast.filter((p) => !voices.includes(p.npcId)).flatMap((p) => [p.name, p.name.split(/\s+/)[0]]).filter((n) => !TITLES.has(n.toLowerCase())) },
    diagnostics: { protected: true, lock, topics, verdict, factKeys: kept.map((f) => f.key), ...(selfCase ? { self: { case: selfCase, topic: selfTopic?.topic ?? null, ...(secretRead ? { secretRead } : {}) } } : {}), ...(meaning ? { meaning } : {}) },
  };
}

// ── A message that asks for more than one thing ────────────────────────────

const GUARDED_LOCKS = new Set(['secret', 'death', 'promise_or_debt']);
/** Asked of somebody in particular, by the telling of it ("ask the smith where ..."). */
const ASKED_OF = /\bask\b\s+(?!(?:him|her|them|what|where|who|why|when|whether|which|how|if|about|for)\b)/i;

/**
 * The engine's word on a whole message (gameplay-fixes, Zach 2026-12-26). Each question in
 * it is judged by `protectedTurn` as though it had been sent alone, so an act or another
 * request beside it is never answered "That I do not know". What the DM may tell goes to the
 * DM; what is locked never reaches it, and the engine states each of those answers after the
 * DM's words. A message with one request in it is judged exactly as before.
 *
 * Returns what `protectedTurn` returns, or for a message in parts { parts: true, open (the
 * words the DM is to tell, or null when every request is the engine's), locked, core,
 * directive, shut, claimed, voice, diagnostics }.
 */
export async function requestedTurn(campaignId, scene, action, opts = {}) {
  if (!campaignId || !scene?.here || scene.acting) return null;
  const { here } = scene;
  const around = [...(here.people || []), ...(here.company || [])];
  const cast = await castOf(campaignId, here.company);
  const speaking = cast.filter((p) => scene.voices.includes(p.npcId));
  const about = (text) => {
    const { people, ambiguous } = namedIn(unaddressed(text, speaking), cast);
    return people.length === 1 && !ambiguous.length ? people[0] : null;
  };
  const parts = requestsIn(action, around.flatMap((p) => [p.name, p.nickname]).filter(Boolean), about);
  if (parts.length < 2) return protectedTurn(campaignId, scene, action, opts);

  let still = scene.voices;
  let unsure = !!scene.unsure;
  const read = [];
  for (const [i, part] of parts.entries()) {
    const text = part.kind === 'ask' ? asAsked(part.text) : part.text;
    const direct = voicesIn(text, here, []);
    if (direct.length) { still = direct; unsure = false; }
    if (part.kind !== 'ask' || !isFactQuestion(`${text}${/[?]/.test(text) ? '' : '?'}`)) { read.push({ part, turn: null }); continue; }
    const prior = parts[i - 1];
    // "Go to the smithy and ask the smith": nobody can answer that until the player is there.
    if (!direct.length && prior?.kind === 'act' && goesElsewhere(prior.text) && ASKED_OF.test(text)) { read.push({ part, turn: null, later: true }); continue; }
    const voices = ASKS_THE_DM.test(text) ? [] : still;
    let turn = await protectedTurn(campaignId, { ...scene, voices, unsure: voices.length ? unsure : false }, /[?]/.test(text) ? text : `${text}?`, { ...opts, before: part.before });
    // What an act turns up is the act's to tell ("I open the chest. Is the ledger in it?").
    const finds = prior?.kind === 'act' && !/["“]|\byou(?:r|rs)?\b|\bI ask\b/i.test(text) && !ASKS_THE_DM.test(text);
    if (finds && turn?.diagnostics.lock === 'could_not_know') turn = null;
    read.push({ part, turn });
  }
  const locked = read.filter((r) => r.turn && !r.turn.voiced).map((r) => r.turn);
  const voiced = read.filter((r) => r.turn?.voiced).map((r) => r.turn);
  const later = read.filter((r) => r.later);
  const claimed = [...new Set([...locked, ...voiced].flatMap((t) => t.claimed || []))];
  const each = '[ENGINE, for this reply: the message holds more than one thing. Play every part of it, in the order given, and leave none out.]';
  const topics = [...new Set([...locked, ...voiced].flatMap((t) => t.diagnostics.topics))];

  if (!locked.length && !later.length) {
    if (!voiced.length) return null;
    return { ...voiced[0], claimed, directive: [each, ...new Set(voiced.map((t) => t.directive))].join('\n\n'), diagnostics: { ...voiced[0].diagnostics, topics, parts: read.map(kindOf) } };
  }

  const openRead = read.filter((r) => !r.later && !(r.turn && !r.turn.voiced));
  const open = openRead.length ? openRead.map((r) => r.part.text).join(' ') : null;
  // One "I do not know" from one person is enough, and it is said to be about the other question.
  const answered = locked.length > 1 || openRead.some((r) => r.part.kind === 'ask');
  const cores = [];
  const dunno = new Set();
  for (const t of locked) {
    if (t.verdict === 'unknown') {
      const who = t.voice.speakers.join(' and ');
      if (dunno.has(who)) continue;
      dunno.add(who);
      cores.push({ turn: t, lead: answered ? 'As for your other question: ' : '' });
    } else cores.push({ turn: t, lead: '' });
  }
  const invents = locked.filter((t) => t.verdict === 'invent');
  const speakers = [...new Set(locked.flatMap((t) => t.voice.speakers))];
  const own = new Set(speakers.flatMap((n) => [n, ...n.split(/\s+/)]).map((n) => n.toLowerCase()));
  const asks = invents.length ? ` ${invents.map((t) => t.decide).join(' ')} After everything else, ${invents.length > 1 ? 'on lines of their own and in this order' : 'on a line of its own'}, write ${invents.map((t) => t.marker).join(' and then ')}. The engine checks ${invents.length > 1 ? 'them' : 'it'} and speaks the words itself: nothing of that is in your telling.` : '';
  const directive = open === null
    ? `[ENGINE, for this reply: the player asked more than one thing, and the engine itself states each answer after your words. You write only one or two short sentences of plain gesture, expression or the room around you: no spoken answer, no names, numbers, dates, materials, history or anything about what was asked.${asks}]`
    : [
      openRead.length > 1 ? each : '',
      ...new Set(voiced.map((t) => t.directive)),
      locked.length ? `[ENGINE, for this reply: the player's words above are your part of the message. Play them as on any turn, and leave none out. They also asked ${speakers.join(' and ') || 'something'}${speakers.length ? ' something' : ''} else, and the engine itself states that answer after your words: do not mention it, do not guess what it was, and have nobody answer it.${asks}]` : '',
      later.length ? '[ENGINE, for this reply: the player is going there to ask somebody something. Bring them there if nothing stops it, let them see who is there, and end where they can ask it. Nobody answers it yet.]' : '',
    ].filter(Boolean).join('\n\n');
  // Words of a locked answer the DM's own part may not bring up, unless the player's open words do.
  const shut = open === null ? [] : [...new Set(locked.filter((t) => GUARDED_LOCKS.has(t.diagnostics.lock)).flatMap((t) => {
    const terms = t.voice.terms.filter((w) => !own.has(w.toLowerCase()));
    return terms.some((w) => has(open, w)) ? [] : terms;
  }))];
  return {
    parts: true, verdict: 'parts', open, locked, cores, core: coreOf(cores), directive, shut, claimed, voicedPart: voiced.length > 0,
    voice: {
      terms: [...new Set(locked.flatMap((t) => t.voice.terms))], affirms: locked.some((t) => t.voice.affirms), speakers,
      others: [...new Set(locked.flatMap((t) => t.voice.others))].filter((n) => !own.has(n.toLowerCase())),
    },
    diagnostics: { protected: true, verdict: 'parts', topics, factKeys: locked.flatMap((t) => t.diagnostics.factKeys), locks: locked.map((t) => t.diagnostics.lock), parts: read.map(kindOf), selves: locked.map((t) => t.diagnostics.self).filter(Boolean) },
  };
}

/** How one request of a message was settled, for the log: never its words. */
const kindOf = (r) => (r.later ? 'later' : r.turn ? (r.turn.voiced ? 'voiced' : r.turn.diagnostics.lock) : `open:${r.part.kind}`);

/** The engine's answers to a message in parts, in the order they were asked. */
const coreOf = (cores) => [...new Set(cores.map((c) => `${c.lead}${c.turn.core}`))].join('\n\n');

/**
 * Settle what somebody was asked about their own life, wherever it stood in the message.
 * `settle(fence, narrative)` is settleInvention for one question: each sees only its own
 * marker, in the order they were asked, and with too few or too many nobody's is taken.
 * Sets the core(s) in place and returns the outcomes.
 */
export async function settleInventions(fence, narrative, settle) {
  const turns = (fence.locked || [fence]).filter((t) => t.verdict === 'invent');
  const marks = String(narrative || '').match(/\[SELF_ANSWER(?:\s*:[^\]]*)?\]/gi) || [];
  const rest = String(narrative || '').replace(/\[SELF_ANSWER(?:\s*:[^\]]*)?\]\s*/gi, '').trim();
  const outcomes = [];
  for (const [i, turn] of turns.entries()) {
    const mine = turns.length === 1 ? narrative : `${rest}\n${marks.length === turns.length ? marks[i] : ''}`;
    try {
      const settled = await settle(turn, mine);
      turn.core = settled.core;
      turn.voice.affirms = settled.outcome !== 'deflected';
      outcomes.push({ outcome: settled.outcome, factId: settled.factId, reasons: settled.reasons, ...(settled.band ? { answerRead: settled.band } : {}) });
    } catch (err) {
      console.error('[self] invention failed; the person turns it aside:', err.message);
      turn.core = deflection(turn.self.subject.name);
      outcomes.push({ outcome: 'deflected', factId: null, reasons: ['check_failed'] });
    }
  }
  if (fence.parts) {
    fence.core = coreOf(fence.cores);
    fence.voice.affirms = fence.locked.some((t) => t.voice.affirms);
  }
  return outcomes;
}

/** What the DM is told on an ordinary question: what is on record of it, and how it is said. */
function voicedDirective({ who, unsure, aloud, limits, keeps, lines, open }) {
  const asked = who || (unsure ? 'whoever the player means (if that is not plain, somebody asks)' : 'whoever the player is speaking to');
  const told = aloud
    ? `the player asked ${who ? `${who} ` : ''}a question, and ${asked} answers it aloud, in character: as somebody of their trade and temper would put it across a counter or a table, not as a report.`
    : 'the player asks what their own character knows. Tell it as the narrator, in plain storytelling words, not as a list.';
  const record = open.length ? `More than one person on record answers to ${open.map((n) => `"${n}"`).join(', ')}: have them ask which is meant, and answer nothing of it yet.`
    : lines.length ? `What is on record of it, for you to put in their words and never to read out: ${lines.join(' ')}`
      : 'The record holds nothing on just this.';
  return `[ENGINE, on what was asked: ${told} ${record} ${limits ? `${ADD_NEVER_CHANGE} ` : ''}${keeps ? 'This question is an ordinary one and touches nothing they keep to themselves: they answer it easily and plainly, saying so where they do not know, with no dodge, shrug, glance, pause or change of subject at any word of it, and nothing else is brought up. ' : ''}Nobody speaks of a record, or of what is "not yet taken" or "on record". They answer what was asked, in a few sentences.]`;
}

/** A recorded fact as an answer. A fact recorded on asking already names its person; asked of them, they say it as they first did. */
function recordLine(f, ownMouth) {
  if (f.origin && ownMouth && f.provenance?.says) return sentence(clean(f.provenance.says));
  if (f.origin && has(f.text, String(f.subject).split(/\s+/)[0])) return sentence(clean(f.text));
  return `${clean(f.subject)}: ${sentence(clean(f.text))}`;
}

const titled = (word) => word[0].toUpperCase() + word.slice(1);

// ── A person's own feeling or plan (self-knowledge-invention, rule 3) ────────

/**
 * On an open turn: is the one person spoken to asked how they feel or what they mean
 * to do? Their answer is theirs, and authoritative (Zach, 2026-12-20). Returns null or
 * { subject, kind ('feeling'|'plan', or null when only a meaning read can tell),
 * topic, towardNames, question }. No model call: the read, when needed, comes after
 * the reply (selfKnowledgeService.settleSelfState), off the player's wait.
 */
export async function selfStateAsk(campaignId, scene, action) {
  if (!campaignId || !scene?.here || scene.voices?.length !== 1 || !ASKING.test(String(action || ''))) return null;
  const q = asked(action);
  const cast = await castOf(campaignId, scene.here.company);
  const subject = cast.find((p) => p.npcId === scene.voices[0]);
  if (!subject) return null;
  const { people, ambiguous } = namedIn(q, cast);
  if (ambiguous.length) return null;
  const line = marked(q, people);
  if (!/\byou(?:r|rs|rself)?\b/.test(line)) return null;
  const read = feelingRead(line);
  if (read && !read.who.every((w) => w === 'you')) return null;
  const toward = people.find((p) => p.npcId !== subject.npcId) || null;
  const towardPc = /\b(?:me|us|myself|i)\b/.test(line.replace(/^i (?:ask|say to|whisper to)\b/, ''));
  const topic = read?.kind === 'plan' ? 'plan' : towardPc ? 'feeling:pc' : toward ? `feeling:${toward.npcId}` : 'feeling';
  return { subject: { npcId: subject.npcId, name: subject.name }, kind: read?.kind || null, topic, towardNames: toward ? [toward.name, ...toward.name.split(/\s+/)] : [], question: q };
}

/** The line an open turn's prompt gets when a person is asked their own feeling or plan. */
export function selfStateDirective(ask) {
  const first = ask.subject.name.split(/\s+/)[0];
  return `[ENGINE, for this reply: if ${ask.subject.name}, answering, says how they feel or what they mean to do now, end the reply with [SELF_ANSWER: Fact="<one plain sentence: how ${first} feels, or what ${first} means to do, stated as true of ${first} (not that they said it); call the player 'the player'>"]. Leave it out if they do not say.]`;
}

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
