/**
 * The life before the adventure (gameplay-systems-review GQ2, Zach 2026-12-26).
 *
 * Every player has an idea of what their character's life was like. The creator asks for part
 * of it (backstory, ideals, bonds, flaws, allies, enemies); Session 0 draws out the rest. What
 * comes of it is kept here, once, and the DM reads it in play.
 *
 * It roots the character and shapes how people meet them. It is never the main adventure's
 * guide: what was left unresolved is a personal hook ('thread'), seeded here and let into play
 * one at a time, from the second session on, for the player to take up or let lie.
 *
 * The journal is the player's own words about their character. Kept exactly as written; read by
 * the DM as how the character sees things, never as what is so.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { registerHandler } from './markerPipeline.js';

export const STORY_KINDS = ['person', 'home', 'upbringing', 'craft', 'reason', 'keepsake', 'event', 'thread'];
const KIND_WORDS = { person: 'Somebody who mattered', home: 'Home', upbringing: 'Growing up', craft: 'Why this calling, and this gear', reason: 'Why they left', keepsake: 'What they carry from it', event: 'It happened', thread: 'Left unresolved' };
/** One line of plain words: nothing that reads as a marker or a fence. Never shortened. */
export const plain = (text) => String(text ?? '').replace(/[<>[\]{}`]/g, '').replace(/---+|===+/g, '-').replace(/\s+/g, ' ').trim();

export async function storyOf(characterId, campaignId) {
  return dbAll('SELECT * FROM hero_story WHERE character_id = ? AND campaign_id = ? ORDER BY id', [characterId, campaignId]);
}

const STOP = new Set('a an and are as at be been but by came come did do for from gone had has have he her hers him his i in into is it its just left like made me my never no not of off old on once one or our out over own said she so some still than that the their them then there they this to too up us used very was way we well went were what when where which who why will with would you your'.split(' '));
export const keyWords = (text) => [...new Set(String(text || '').toLowerCase().replace(/['’]s\b/g, '').split(/[^\p{L}\d]+/u).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(?:ing|ed|es|s)$/, '') : w)))];
/** The share of a line's telling words that were really said in `said`. */
export function groundedIn(line, said) {
  const want = keyWords(line);
  if (!want.length) return 0;
  const have = new Set(keyWords(said));
  return want.filter((w) => have.has(w)).length / want.length;
}

/**
 * Put one thing of the hero's life on record. Refused when it was not said: nothing here is
 * the engine's or the DM's invention. `said` is everything it may rest on.
 */
export async function recordStory({ characterId, campaignId, kind, name = null, words, source, said, share = 0.5, toward = null }) {
  const text = plain(words);
  if (!STORY_KINDS.includes(kind) || text.length < 8) return { recorded: false, reason: 'nothing to write down' };
  if (said !== undefined && groundedIn(text, said) < share) return { recorded: false, reason: 'it was not said' };
  // The same thing in other words is not written twice.
  for (const row of (await storyOf(characterId, campaignId)).filter((r) => r.kind === kind)) {
    if (groundedIn(text, row.words) >= 0.75 || (groundedIn(row.words, text) >= 0.9 && text.length <= row.words.length)) return { recorded: false, reason: 'it is written down already' };
  }
  const r = await dbRun('INSERT OR IGNORE INTO hero_story (character_id, campaign_id, kind, name, words, source, state, toward) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [characterId, campaignId, kind, plain(name) || null, text, source, kind === 'thread' ? 'seeded' : 'told', kind === 'thread' ? plain(toward).slice(0, 120) || null : null]);
  return { recorded: Number(r.changes) > 0, id: Number(r.lastInsertRowid) };
}

const line = (r) => `- ${KIND_WORDS[r.kind]}${r.name ? ` (${r.name})` : ''}: ${r.words}`;
export const STORY_OPEN = '=== THE LIFE BEFORE (the player\'s own vision, on record) ===';

/**
 * The hero's life for the DM's prompt, written when a session opens. Unresolved threads are
 * not in it, except those the player has already been offered or has taken up.
 */
export async function storyBlock(characterId, campaignId) {
  const rows = (await storyOf(characterId, campaignId)).filter((r) => r.kind !== 'thread' || ['surfaced', 'taken_up'].includes(r.state));
  const calling = await callingLines(characterId);
  if (!rows.length && !calling.length) return '';
  return [STORY_OPEN,
    'Who they were before this began, as the player told it. It is so. It colors how people take them and what stirs them; it is never what the adventure is about, and the adventure is not bent toward it. Nobody knows any of it who was not there or was not told.',
    ...rows.map(line), ...calling,
    '=== END THE LIFE BEFORE ==='].join('\n');
}

/** What made them what they are, and who they were to the hero before them (level-up-systems-review LQ3, LQ4, LQ6). */
async function callingLines(characterId) {
  const c = await dbGet('SELECT h.name, h.subclass_origin_explanation, h.heir_connection, d.name AS before FROM characters h LEFT JOIN characters d ON d.id = h.heir_of WHERE h.id = ?', [characterId]);
  const taken = await dbAll("SELECT class_name, words FROM class_basis WHERE character_id = ? AND npc_id IS NULL AND state = 'taken' AND words IS NOT NULL ORDER BY id", [characterId]);
  return [
    ...String(c?.subclass_origin_explanation || '').split('\n').map(plain).filter(Boolean).map((w) => `- What made them this: ${w}`),
    ...taken.map((b) => `- How they came to the ways of a ${b.class_name.replace(/_/g, ' ')}: ${b.words}`),
    ...(c?.heir_connection ? [`- They come after ${c.before || 'the hero before them'}: ${plain(c.heir_connection)}. The player plays them now, and nobody else does.`] : []),
  ];
}

/**
 * The one personal hook this session may let in, or null: none in the first session, and one
 * a session after that (a default, awaiting Zach). Chosen oldest first; the choice is kept.
 */
export async function hookForSession(characterId, campaignId) {
  const played = Number((await dbGet("SELECT COUNT(*) AS n FROM dm_sessions WHERE character_id = ? AND status = 'completed'", [characterId]))?.n) || 0;
  if (!played) return null;
  return dbGet("SELECT * FROM hero_story WHERE character_id = ? AND campaign_id = ? AND kind = 'thread' AND state = 'seeded' ORDER BY id LIMIT 1", [characterId, campaignId]);
}
export async function hookLine(characterId, campaignId) {
  const t = await hookForSession(characterId, campaignId);
  if (!t) return '';
  return `A PERSONAL THREAD, left over from the life before (thread ${t.id}): ${t.words}${t.toward ? ` The player hopes it leads toward ${t.toward}: a sign of it can be a person who knows those ways, or a place where they are practiced. Never say so.` : ''} If a natural moment comes this session, one small sign of it may cross their path: a name heard, a face, a letter. Once, lightly, and then the choice is the player's; the adventure goes on either way. When it has shown, write on its own line [PERSONAL_HOOK: Thread=${t.id} Do="shown"]. If no moment comes, leave it for another day.`;
}

registerHandler('PERSONAL_HOOK', async (parsed, context) => {
  const row = await dbGet('SELECT * FROM hero_story WHERE id = ? AND character_id = ? AND kind = ?', [parsed.Thread, context?.characterId ?? -1, 'thread']);
  const refuse = (reason) => ({ type: 'personal_hook', success: false, reason });
  if (!row) return refuse('there is no such thread');
  const to = { shown: 'surfaced', 'taken up': 'taken_up', 'let lie': 'let_lie', settled: 'settled' }[parsed.Do];
  const from = { surfaced: ['seeded'], taken_up: ['surfaced', 'let_lie'], let_lie: ['surfaced', 'taken_up'], settled: ['surfaced', 'taken_up', 'let_lie'] }[to];
  if (!from.includes(row.state)) return refuse(`that thread is already ${row.state.replace('_', ' ')}`);
  await dbRun('UPDATE hero_story SET state = ?, surfaced_session = COALESCE(surfaced_session, ?) WHERE id = ?', [to, context.sessionId ?? null, row.id]);
  return { type: 'personal_hook', success: true, thread: Number(row.id), state: to };
});

// ── The journal ────────────────────────────────────────────────────────────
/** Kept as written, every character of it. Empty is not an entry. */
export async function writeJournal({ characterId, campaignId, sessionId = null, words }) {
  if (typeof words !== 'string' || !words.trim()) return null;
  const r = await dbRun('INSERT INTO journal_entries (character_id, campaign_id, session_id, words) VALUES (?, ?, ?, ?)', [characterId, campaignId, sessionId, words]);
  return dbGet('SELECT * FROM journal_entries WHERE id = ?', [Number(r.lastInsertRowid)]);
}
export const journalOf = (characterId, campaignId) => dbAll('SELECT * FROM journal_entries WHERE character_id = ? AND campaign_id = ? ORDER BY id', [characterId, campaignId]);

/** The newest entries, whole, for the DM: the character's view and nothing more. '' with none. */
export async function journalBlock(characterId, campaignId, { last = 3 } = {}) {
  const rows = (await journalOf(characterId, campaignId)).slice(-last);
  if (!rows.length) return '';
  return ['=== THE PLAYER\'S JOURNAL (their words, for their character) ===',
    'How the character sees things: what weighs on them, whom they trust, what they hope for. Let it guide which moments you give room to. It is a view and not a fact: where it says something of the world, the record decides what is so, and it changes nothing. No one in the story has read it, so nobody quotes it or knows it.',
    ...rows.map((r) => `--- an entry ---\n${r.words.replace(/\[/g, '(').replace(/\]/g, ')').replace(/===+/g, '-')}`),
    '=== END JOURNAL ==='].join('\n');
}

export default { recordStory, storyOf, storyBlock, hookForSession, hookLine, writeJournal, journalOf, journalBlock };
