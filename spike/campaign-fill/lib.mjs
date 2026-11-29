/**
 * SPIKE (throwaway): campaign-fill measurement. Brief: docs/pm/campaign-fill-spike/BRIEF.md.
 * Nothing in the game imports this folder. It imports job 1's modules read-only
 * (server/services/campaignBuilder/) and talks to Ollama directly.
 * Delete the whole spike/ folder at any time.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

const { rollCampaignSkeleton, chapterOf } = await imp('server/services/campaignBuilder/skeleton.js');
const { validatePerson, validateQuest, validatePlace, validateChapter } = await imp('server/services/campaignBuilder/validators.js');
const { templateChapter } = await imp('server/services/campaignBuilder/templates.js');
const { MONSTERS, ALIGNMENTS, CHECK_NAMES, HOSTILE_ROLES } = await imp('server/services/campaignBuilder/catalogs.js');
const { extractLLMJson } = await imp('server/utils/llmJson.js');
export { chapterOf, validateChapter, templateChapter, HOSTILE_ROLES, MONSTERS, ALIGNMENTS, extractLLMJson };

// Runtime settings, fixed for every arm.
export const MODEL = 'gemma4:12b';
export const OLLAMA = process.env.OLLAMA_URL || 'http://localhost:11434';
export const NUM_CTX = 65536;   // the game's own default (localModels.DEFAULT_CONTEXT_WINDOW)
export const TEMPERATURE = 1;   // the model's own default, which the game's calls use today
export const NUM_PREDICT = { slot: 2000, chapter: 12000, plan: 16000 };
export const SEED_COUNT = 20;

// The hand-outlined fixture. Only what the brief states: level band 1-2, party
// of one, Glowkindle as patron, the cellar job as main quest, five areas as
// places. The one-shot's text is not in the repo, so area names are neutral
// labels and no creature, puzzle or room text is used. Year and region are
// placeholders.
export const OUTLINE = {
  chapters: {
    1: {
      counts: { places: 5 },
      quests: [{ kind: 'main' }],
      people: [{ role: 'patron', name: 'Glowkindle' }],
      places: [1, 2, 3, 4, 5].map((n) => ({ type: 'dungeon', name: `Brewery Cellar, Area ${n}` })),
    },
  },
};
export const PREMISE = 'Glowkindle owns a brewery and cannot use its cellar. The main quest is the cellar job: one hired adventurer goes down and deals with what is there. The five places are the five areas of the cellar.';
export function skeletonFor(s) {
  return rollCampaignSkeleton({ levelRange: { min: 1, max: 2 }, year: 777, region: 'Example Region', partySize: 1, seed: `brew-${s}`, outline: OUTLINE });
}
export const ctxFor = (skeleton) => ({ skeleton, chapter: 1 });

// ---- Schemas ----
const str = (extra = {}) => ({ type: 'string', minLength: 1, ...extra });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const arr = (items, minItems, maxItems) => ({ type: 'array', items, minItems, maxItems });

export function legal(chapter) {
  const cap = chapter.encounterBudget.perEncounterCapXp;
  return {
    people: chapter.people.map((p) => p.id),
    places: chapter.places.map((p) => p.id),
    knowers: [...chapter.people.map((p) => p.id), 'pc'],
    monsters: MONSTERS.filter((m) => m.xp <= cap).sort((a, b) => a.xp - b.xp || (a.key < b.key ? -1 : 1)),
    dcs: [5, 10, 15, 20, 25].filter((n) => n >= chapter.checkBand.min && n <= chapter.checkBand.max),
    // A fact may surface in any chapter from this one to the last.
    chapters: [chapter.number],
  };
}
const checkItem = (L) => obj({ purpose: str(), check: { type: 'string', enum: CHECK_NAMES }, dc: { type: 'integer', enum: L.dcs } });
const flag = (L) => obj({ id: { type: 'string', enum: L.knowers }, knows: { type: 'integer', enum: [0, 1] } });

export function personSchema(chapter, slot) {
  const L = legal(chapter);
  const p = { motivation: str() };
  if (slot.secretSlotId) p.secret = obj({ text: str(), knowledgeFlags: arr(flag(L), 1, L.knowers.length) });
  p.facts = arr(obj({ text: str(), knowledgeFlags: arr(flag(L), 1, L.knowers.length), earliestChapter: { type: 'integer', enum: L.chapters } }), 1, 3);
  p.alignment = { type: 'string', enum: ALIGNMENTS };
  p.placeId = { type: 'string', enum: L.places };
  if (HOSTILE_ROLES.includes(slot.role)) p.statBlock = { type: 'string', enum: L.monsters.map((m) => m.key) };
  return obj(p);
}
export function questSchema(chapter, slot) {
  const L = legal(chapter);
  const p = { beginning: str(), middle: str(), end: str(), title: str(), approaches: arr(obj({ description: str() }), 1, 3) };
  if (slot.refusable) p.refusalBranch = str();
  p.giverId = { type: 'string', enum: L.people };
  p.placeId = { type: 'string', enum: L.places };
  p.checks = arr(checkItem(L), 0, 3);
  return obj(p);
}
export function placeSchema(chapter) {
  const L = legal(chapter);
  return obj({
    description: str(),
    features: arr(str(), 1, 4),
    dangers: arr(obj({ monster: { type: 'string', enum: L.monsters.map((m) => m.key) }, count: { type: 'integer', minimum: 1 } }), 0, 3),
    checks: arr(checkItem(L), 0, 3),
  });
}
export const SCHEMA = { person: personSchema, quest: questSchema, place: placeSchema };
export const SLOTS = { person: 'people', quest: 'quests', place: 'places' };
export const VALIDATE = { person: validatePerson, quest: validateQuest, place: validatePlace };
export const TYPES = ['person', 'quest', 'place'];

export function chapterSchema(chapter) {
  const group = (type) => obj(Object.fromEntries(chapter[SLOTS[type]].map((slot) => [slot.id, SCHEMA[type](chapter, slot)])));
  return obj({ people: group('person'), quests: group('quest'), places: group('place') });
}

// ---- Code attaches what the skeleton already decided ----
export function attach(type, chapter, slot, out) {
  if (!out || typeof out !== 'object' || Array.isArray(out)) return out;
  const o = structuredClone(out);
  const common = { slotId: slot.id, year: chapter.year, region: chapter.region };
  if (type === 'person') {
    const secret = chapter.secrets.find((s) => s.id === slot.secretSlotId);
    if (secret && o.secret && typeof o.secret === 'object') Object.assign(o.secret, { secretSlotId: secret.id, earliestChapter: secret.earliestChapter });
    return { ...o, ...common, nameId: slot.nameId, role: slot.role, agendaTier: slot.agendaTier };
  }
  if (type === 'quest') {
    if (Array.isArray(o.approaches)) o.approaches = o.approaches.map((a, i) => (a && typeof a === 'object' ? { id: `${slot.id}-a${i + 1}`, ...a, status: 'open' } : a));
    return { ...o, ...common, reward: { tier: slot.lootTier }, levelBand: { min: chapter.levelBand.min, max: chapter.levelBand.max } };
  }
  return { ...o, ...common, nameId: slot.nameId, type: slot.type };
}

// ---- Prompts: arms B and C are given the same facts ----
const nameOf = (chapter, slot) => chapter.names.find((n) => n.id === slot.nameId).name;
export const SYSTEM = 'You fill in pieces of a Dungeons & Dragons campaign chapter. Code has already decided the structure; you write the prose and make the choices offered. Reply with JSON only. Write one to three plain sentences per text field. Call people and places by name in text, never by id.';

export function contextBlock(chapter) {
  const { xp, perEncounterCapXp: cap } = chapter.encounterBudget;
  const L = legal(chapter);
  const hostile = chapter.people.filter((p) => HOSTILE_ROLES.includes(p.role)).length;
  const sharers = chapter.places.length + hostile;
  const hides = { significant: ', hides a significant secret', minor: ', has a personal motive', surface: '' };
  return [
    `PREMISE: ${PREMISE}`,
    `Year ${chapter.year}. Region: ${chapter.region}. Levels ${chapter.levelBand.min}-${chapter.levelBand.max}, one player character (id "pc").`,
    `PEOPLE:\n${chapter.people.map((p) => `- ${p.id}: ${nameOf(chapter, p)}, ${p.role}${hides[p.agendaTier]}`).join('\n')}`,
    `PLACES:\n${chapter.places.map((p) => `- ${p.id}: ${nameOf(chapter, p)} (${p.type})`).join('\n')}`,
    `QUESTS:\n${chapter.quests.map((q) => `- ${q.id}: ${q.kind}, reward tier ${q.lootTier}, ${q.refusable ? 'may be refused' : 'cannot be refused'}`).join('\n')}`,
    `DANGER RULES: one danger entry (monster XP x count) may be at most ${cap} XP. All dangers in the chapter, plus the stat blocks of rivals and enemies, may total at most ${xp} XP. ${sharers} pieces share that, about ${Math.floor(xp / sharers)} XP each. Check difficulties: ${L.dcs.join(', ')}.`,
    'KNOWLEDGE FLAGS say who knows a thing: id plus knows (1 yes, 0 no). List each id at most once. The holder of a secret always knows it (1).',
    `MONSTERS (XP each): ${L.monsters.map((m) => `${m.key} ${m.xp}`).join(', ')}`,
  ].join('\n\n');
}

export function slotAsk(type, chapter, slot) {
  if (type === 'person') {
    const secret = chapter.secrets.find((s) => s.id === slot.secretSlotId);
    const secretAsk = secret ? `a ${secret.tier === 'significant' ? 'significant secret' : 'personal motive they keep to themselves (the secret)'} and who knows it; ` : '';
    return `Fill person ${slot.id}: ${nameOf(chapter, slot)}, ${slot.role}. Motivation; ${secretAsk}one to three facts others may learn and who knows each; alignment; where they are found${HOSTILE_ROLES.includes(slot.role) ? '; the stat block that fits them' : ''}.`;
  }
  if (type === 'quest') return `Fill ${slot.kind} quest ${slot.id}. ${slot.kind === 'main' ? 'This is the cellar job. ' : 'This is a side quest that fits the chapter. '}Beginning, middle and end; a title; one to three ways it can reach the player; ${slot.refusable ? 'what happens if the player refuses; ' : ''}who gives it; where it happens; and up to three ability checks.`;
  return `Fill place ${slot.id}: ${nameOf(chapter, slot)}, a ${slot.type}. Description; one to four features; zero to three dangers inside the danger rules; and up to three ability checks.`;
}
export const slotMessages = (type, chapter, slot) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: `${contextBlock(chapter)}\n\nTASK: ${slotAsk(type, chapter, slot)}` },
];
export const chapterMessages = (chapter) => [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: `${contextBlock(chapter)}\n\nTASK: Fill the whole chapter, every piece, as one object keyed by id.\n${TYPES.flatMap((t) => chapter[SLOTS[t]].map((s) => slotAsk(t, chapter, s))).join('\n')}` },
];

// ---- Arm A: the live prompt builders, lifted from source text at run time ----
// They are not exported, and generateCampaignPlan accepts no seed. The text of
// both functions is evaluated unchanged, so the prompt sent is the live prompt.
function planBuilders() {
  const src = fs.readFileSync(path.join(ROOT, 'server/services/campaignPlanService.js'), 'utf8');
  const cut = (name) => {
    const from = src.indexOf(`function ${name}(`);
    return src.slice(from, src.indexOf('`;\n}\n', from) + 5);
  };
  return new Function(`${cut('buildSystemPrompt')}\n${cut('buildPlanningPrompt')}\nreturn { buildSystemPrompt, buildPlanningPrompt };`)();
}
export function planMessages() {
  const { buildSystemPrompt, buildPlanningPrompt } = planBuilders();
  const campaign = { name: 'TEST_SPIKE Brewery Cellar', description: `${PREMISE} A solo campaign for levels 1-2.`, setting: 'Forgotten Realms', tone: 'heroic fantasy', starting_location: 'the brewery' };
  const character = { name: 'TEST_SPIKE Adventurer', race: 'Human', class: 'Fighter', background: 'Soldier', level: 1, backstory: '' };
  return [{ role: 'system', content: buildSystemPrompt() }, { role: 'user', content: buildPlanningPrompt(campaign, character, null, []) }];
}

// ---- The call ----
export async function ask({ messages, format, seed, numPredict, numCtx = NUM_CTX, temperature = TEMPERATURE, extra = {} }) {
  const body = {
    model: MODEL, messages, stream: true, think: false, keep_alive: '60m', ...extra,
    options: { num_ctx: numCtx, temperature, seed, num_predict: numPredict },
  };
  if (format) body.format = format;
  const t0 = Date.now();
  const res = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) return { error: `HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`, ms: Date.now() - t0, text: '' };
  let text = '';
  let final = null;
  let error = null;
  let buf = '';
  const dec = new TextDecoder();
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const o = JSON.parse(line);
      if (o.error) error = o.error;
      text += o.message?.content || '';
      if (o.done) final = o;
    }
  }
  return { text, error, ms: Date.now() - t0, promptTokens: final?.prompt_eval_count ?? null, cachedTokens: final?.prompt_eval_cached_count ?? null, outTokens: final?.eval_count ?? null, done: final?.done_reason ?? null, loadMs: final ? Math.round(final.load_duration / 1e6) : null };
}
export function parse(text) {
  try { return { ok: true, value: JSON.parse(text) }; } catch { return { ok: false, value: null }; }
}
export const appendJsonl = (file, row) => fs.appendFileSync(file, `${JSON.stringify(row)}\n`);
export const readJsonl = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
