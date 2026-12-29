/**
 * The people who travel with the hero, as the record has them (companions-systems-review, Zach 2026-12-28).
 * What every part of the company system reads the same way: who somebody is, how they stand with the hero,
 * what kind of person they are, and what the player has said. No party cap lives here or anywhere: as many
 * travel as will come.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { isPlayerRef } from '../utils/playerName.js';
import { getClock } from './scheduleService.js';
import { PC } from './campaignKnowledgeService.js';
import { words } from './factIntakeService.js';

/** In the company, wherever they are just now. */
export const TOGETHER = ['active', 'away', 'absent'];
export const clean = (s, n = 300) => String(s ?? '').replace(/[<>[\]{}`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
export const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] || 'nobody');
export const no = (type, reason) => ({ type, success: false, house: true, reason });

export const heroOf = (characterId) => dbGet('SELECT id, name, nickname, level, campaign_id, current_location, race, next_of_kin, is_dead FROM characters WHERE id = ?', [characterId]);
export const today = async (campaignId) => (campaignId ? (await getClock(campaignId)).day : null);

/** Everybody in the company, whatever their number, with the person they are. */
export const companyOf = (characterId, states = TOGETHER) => dbAll(`SELECT c.*, n.name, n.nickname, n.race, n.gender, n.age, n.occupation, n.personality_trait_1, n.personality_trait_2, n.mannerism, n.voice,
    n.motivation, n.fear, COALESCE(n.lifecycle_status, 'alive') AS life
  FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status IN (${states.map(() => '?').join(', ')}) ORDER BY c.id`, [characterId, ...states]);

const called = (p, said) => {
  const s = String(said || '').trim().toLowerCase();
  return !!s && [p.name, p.nickname, p.name?.split(/\s+/)[0]].filter(Boolean).some((n) => n.toLowerCase() === s);
};

/** Somebody a marker names: { who: 'pc' } , { who, npcId, name, companion? }, or null. The company first. */
export async function personNamed(characterId, said) {
  const hero = await heroOf(characterId);
  if (!hero || !clean(said)) return null;
  if (isPlayerRef(String(said).trim(), hero.name, hero.nickname)) return { who: PC, name: hero.name };
  const mate = (await companyOf(characterId)).find((c) => called(c, said));
  if (mate) return { who: String(mate.npc_id), npcId: Number(mate.npc_id), name: mate.name, companion: mate };
  const { aimedAt } = await import('./socialCheckService.js');
  const found = await aimedAt({ sessionId: null, characterId, target: said });
  return found?.npcId ? { who: String(found.npcId), npcId: Number(found.npcId), name: found.name } : null;
}

export async function nameOf(characterId, who) {
  if (who === PC) return (await heroOf(characterId))?.name || 'the player';
  return (await dbGet('SELECT name FROM npcs WHERE id = ?', [Number(who)]))?.name || 'somebody';
}

/** The player's own words lately: this message and the two before it. Never a die, never the engine's notes. */
export async function saidLately(sessionId, action = '') {
  const messages = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sessionId ?? -1]))?.messages, []) || [];
  return [...messages.filter((m) => m?.role === 'user' && !/^\[|^[\d\s,+]+$/.test(String(m.content || ''))).slice(-2).map((m) => m.content), action].join('\n');
}
/** How far the play has come, counted in messages. */
export const turnOf = async (sessionId) => Number((await dbGet("SELECT json_array_length(CASE WHEN json_valid(messages) THEN messages ELSE '[]' END) AS n FROM dm_sessions WHERE id = ?", [sessionId ?? -1]))?.n) || 0;

/** The share of one text's meaning words that are in another. */
export function overlapOf(a, b) {
  const x = words(a); const y = words(b);
  return x.size ? [...x].filter((w) => y.has(w)).length / x.size : 0;
}

/** How many meaning words two texts share, a person's own name apart. */
export function sharedWords(a, b, name = '') {
  const x = words(a); const y = words(b); const n = words(name);
  return [...x].filter((w) => y.has(w) && !n.has(w)).length;
}

// ── What kind of person ────────────────────────────────────────────────────
const KINDS = [
  ['blunt', /\b(?:blunt|frank|direct|outspoken|honest|gruff|brash|loud|plain[- ]?spoken|hot[- ]?headed|quick[- ]?tempered|sarcastic|bold|abrasive|opinionated|boisterous)\b/i],
  ['proud', /\b(?:proud|haughty|arrogant|noble|vain|dignified|stubborn|ambitious|aloof|disciplined|honou?rable)\b/i],
  ['frightened', /\b(?:nervous|anxious|timid|fearful|jumpy|cowardly|skittish|meek|worried|cautious|paranoid)\b/i],
  ['quiet', /\b(?:quiet|reserved|shy|taciturn|withdrawn|stoic|laconic|soft[- ]?spoken|silent|brooding|guarded|secretive|private|introverted|calm)\b/i],
];
/** How somebody lets it show that something is wrong: blunt, proud, frightened or quiet. Quiet when nothing says. Pure. */
export const kindOf = (n) => KINDS.find(([, re]) => re.test([n?.personality_trait_1, n?.personality_trait_2, n?.mannerism, n?.voice].filter(Boolean).join('; ')))?.[0] || 'quiet';

// ── How they stand ─────────────────────────────────────────────────────────
export async function regardOf(characterId, npcId) {
  const r = await dbGet('SELECT disposition, disposition_label, trust_level FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [characterId, npcId]);
  return { label: r?.disposition_label || 'neutral', score: Number(r?.disposition) || 0, trust: Number(r?.trust_level) || 0 };
}
/** On a turn that belongs to somebody (scene.voices), may this be on the page? Theirs, or told to them. With nobody speaking, everything. Pure. */
export const forVoices = (voices, whos) => !voices?.length || whos.some((w) => voices.some((v) => String(v) === String(w)));
export const WARM = ['friendly', 'allied', 'devoted'];
export const COLD = ['hostile', 'nemesis'];

/** Is somebody a child, by anything the record says of them? A person whose age is not on record is taken as they are described. */
export function isChild(n) {
  const age = String(n?.age ?? '');
  const years = Number(/\d+/.exec(age)?.[0]);
  if (Number.isFinite(years) && /\d/.test(age)) return years < 18;
  return /\b(?:child|infant|baby|toddler|teen\w*|adolescent|youth|boy|girl|kid|juvenile|minor)\b/i.test(`${age} ${n?.occupation || ''}`);
}

export const setCfg = (sessionId, path, value) => dbRun("UPDATE dm_sessions SET session_config = json_set(COALESCE(session_config, '{}'), ?, json(?)) WHERE id = ?", [path, JSON.stringify(value), sessionId]);
export const cfgOf = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId ?? -1]))?.session_config, {}) || {};
