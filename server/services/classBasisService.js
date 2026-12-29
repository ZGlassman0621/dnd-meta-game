/**
 * What in somebody's story makes a new class theirs (level-up-systems-review LQ3, Zach 2026-12-29).
 *
 * The ability half of the rule is config/multiclassRules.js. This is the other half: a teacher, practice, or
 * something they lived through. It is small and it is not a toll: one true thing on record is enough, and the
 * player says it in their own words. Where there is nothing yet the class waits, and the DM is told to let a
 * chance come up in play. Nobody is told "never".
 *
 *   asked for   POST /api/character/:id/class-basis, from the level-up page, between sessions
 *   judged      somebody in the company already has the class (a teacher); or the DM reads the record once.
 *               What the DM says rests on the record or it does not count
 *   in play     [CLASS_BASIS: Class= Kind= What=], only for a class somebody is waiting for
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { registerHandler } from './markerPipeline.js';
import { groundedIn, plain, storyOf } from './heroStoryService.js';
import { commandsIn } from './outOfStoryVoice.js';
import { stripMarkers } from './markerStrip.js';
import { loggedChat } from './aiCallLogger.js';
import { classKey } from '../config/multiclassRules.js';
import { clean, companyOf, personNamed, saidLately } from './companyRecordService.js';

export const KINDS = ['teacher', 'practice', 'lived'];
export const prettyClass = (name) => classKey(name).split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const RECORD_CHARS = 60000;

export const basisOf = (characterId, className, npcId = null) => dbGet(
  "SELECT * FROM class_basis WHERE character_id = ? AND COALESCE(npc_id, 0) = ? AND class_name = ? ORDER BY CASE state WHEN 'taken' THEN 0 WHEN 'ready' THEN 1 ELSE 2 END, id DESC LIMIT 1",
  [characterId, Number(npcId) || 0, classKey(className)]);
const ready = (row) => !!row && row.state !== 'waiting';

/** Put on record, or bring a waiting one to the point: { id, state }. */
export async function writeBasis({ characterId, npcId = null, className, state, kind = null, words = null, opening = null, sessionId = null }) {
  const had = await basisOf(characterId, className, npcId);
  if (had) {
    await dbRun(`UPDATE class_basis SET state = ?, kind = COALESCE(?, kind), words = COALESCE(?, words), opening = COALESCE(?, opening), session_id = COALESCE(?, session_id),
      settled_at = CASE WHEN ? = 'waiting' THEN settled_at ELSE CURRENT_TIMESTAMP END WHERE id = ?`, [state, kind, words, opening, sessionId, state, had.id]);
    return { id: Number(had.id), state };
  }
  const r = await dbRun('INSERT INTO class_basis (character_id, npc_id, class_name, kind, words, opening, state, session_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [characterId, npcId, classKey(className), kind, words, opening, state, sessionId]);
  return { id: Number(r.lastInsertRowid), state };
}

/** Somebody who travels with them and has the class already. `but`: not themselves. */
export async function teacherFor(characterId, className, but = null) {
  const key = classKey(className);
  return (await companyOf(characterId, ['active'])).find((c) => Number(c.npc_id) !== Number(but) && classKey(c.companion_class) === key) || null;
}

/** Everything a basis may rest on: only what the player told or was shown. */
async function recordFor(character) {
  const { creatorAnswers, tableFacts } = await import('./tableTalkService.js');
  const out = [Object.entries(creatorAnswers(character)).map(([k, v]) => `${k}: ${plain(v)}`).join('\n')];
  if (character.campaign_id) out.push(await tableFacts(character, character.campaign_id).catch(() => (storyOf(character.id, character.campaign_id).then((rows) => rows.map((r) => r.words).join('\n')))));
  const told = await dbAll("SELECT summary FROM dm_sessions WHERE character_id = ? AND summary IS NOT NULL ORDER BY id DESC LIMIT 12", [character.id]);
  out.push(...told.map((s) => s.summary));
  return out.filter(Boolean).join('\n\n').slice(0, RECORD_CHARS);
}

async function judge(character, className, words, record) {
  const system = 'You are the Dungeon Master of a tabletop game with one player, looking over the record between sessions. You are generous and you never invent.';
  const prompt = `THE RECORD
${record}

---
${character.name}, a ${character.class}, wants to take up a second calling: ${prettyClass(className)}. The player says why: "${plain(words)}"

Is there one thing IN THE RECORD that makes it theirs: somebody who taught or could have taught them, something they have been practicing, or something they lived through? One small true thing is plenty. What the player says now counts only where the record bears it out. Do not ask for more, and do not set a task.

Answer with one line and nothing else.
[BASIS: Holds="yes" Kind="teacher|practice|lived" Because="one plain sentence, third person, using the record's own names and words"]
[BASIS: Holds="no" Opening="one plain sentence: a person, a place or a moment that could naturally give ${character.name} the start of it in play, a scene and not a quest"]`;
  const reply = await loggedChat({ call_purpose: 'class_basis', prompt_builder: 'classBasisService', character_id: character.id, campaign_id: character.campaign_id }, system, [{ role: 'user', content: prompt }], 2, 'dm', 600, false, { purpose: 'class_basis', effort: 'low' });
  return commandsIn(reply, ['BASIS'])[0]?.fields || null;
}

/**
 * May this class be taken, as far as the story goes?
 * @returns {{ holds: boolean, kind?: string, words?: string, says: string }}
 */
export async function askBasis({ characterId, className, words }) {
  const character = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  const said = plain(words).slice(0, 600);
  const cls = prettyClass(className);
  const yes = async (kind, text) => {
    await writeBasis({ characterId, className, state: 'ready', kind, words: text });
    return { holds: true, kind, words: text, says: `${character.name} can begin as a ${cls}: ${text}` };
  };
  const had = await basisOf(characterId, className);
  if (ready(had)) return { holds: true, kind: had.kind, words: had.words, says: `${character.name} can begin as a ${cls}: ${had.words}` };
  if (said.length < 8) return { holds: false, says: 'Say in a sentence what in their story leads there.' };
  // Nothing has been played yet: the life before is the player's own to tell.
  if (!(await dbGet('SELECT 1 AS ok FROM dm_sessions WHERE character_id = ? LIMIT 1', [characterId]))) return yes('lived', said);
  const teacher = await teacherFor(characterId, className);
  if (teacher) return yes('teacher', `${teacher.name}, who travels with them, has been teaching them. ${said}`);
  const record = await recordFor(character);
  let verdict = null;
  try { verdict = await judge(character, className, said, record); } catch (e) { console.warn('[class-basis] the DM could not be asked; the record speaks:', e.message); }
  if (/^y/i.test(verdict?.holds || '')) {
    const because = plain(verdict.because);
    if (because.length >= 8 && groundedIn(because, `${record}\n${said}`) >= 0.5 && groundedIn(because, record) >= 0.3) return yes(KINDS.includes(verdict.kind) ? verdict.kind : 'lived', because);
  } else if (!verdict && groundedIn(said, record) >= 0.6) return yes('lived', said);
  const opening = plain(verdict?.opening) || `somebody who knows the ways of a ${cls}, met by chance, with a little time for ${character.name}`;
  await writeBasis({ characterId, className, state: 'waiting', words: said, opening });
  return { holds: false, waits: true, says: `Nothing in ${character.name}'s story has led there yet, so it waits. A chance will come up as you play: take it, and the way is open at the next level.` };
}

/** Taken on this level: kept as the reason, for good. */
export const basisTaken = (characterId, className, npcId = null) => dbRun("UPDATE class_basis SET state = 'taken', settled_at = CURRENT_TIMESTAMP WHERE character_id = ? AND COALESCE(npc_id, 0) = ? AND class_name = ? AND state = 'ready'", [characterId, Number(npcId) || 0, classKey(className)]);

// ── In play ────────────────────────────────────────────────────────────────
const waiting = (characterId) => dbAll("SELECT b.*, n.name AS who FROM class_basis b LEFT JOIN npcs n ON n.id = b.npc_id WHERE b.character_id = ? AND b.state = 'waiting' ORDER BY b.id", [characterId]);

/** For the DM, every turn while something waits. */
export async function basisLines(characterId) {
  return (await waiting(characterId)).map((b) => `${b.who || 'The player'} would like to take up the ways of a ${prettyClass(b.class_name)}, and nothing in the story has led there yet${b.words ? ` (${b.who ? 'why' : 'the player says'}: "${b.words}")` : ''}. Let one chance come up where it fits: ${b.opening} It is a scene, not a quest: no price, no test, no roll. Nobody speaks of classes or levels. Once they have really been shown it, tried it or lived it on the page, write [CLASS_BASIS: ${b.who ? `Who="${b.who}" ` : ''}Class="${prettyClass(b.class_name)}" Kind="teacher|practice|lived" What="one sentence: what happened"].`);
}

registerHandler('CLASS_BASIS', async (parsed, context) => {
  const type = 'class_basis';
  const refuse = (reason) => ({ type, success: false, house: true, reason });
  if (!context?.characterId) return null;
  const person = parsed.Who ? await personNamed(context.characterId, parsed.Who) : null;
  if (parsed.Who && !person) return refuse(`nobody here is called ${clean(parsed.Who, 60)}`);
  const npcId = person?.companion ? person.npcId : null;
  const row = (await waiting(context.characterId)).find((b) => b.class_name === classKey(parsed.Class) && Number(b.npc_id || 0) === Number(npcId || 0));
  if (!row) return refuse(`nobody is waiting for the ways of a ${clean(parsed.Class, 40)}`);
  const what = clean(parsed.What, 300);
  const played = `${stripMarkers(context.narrative || '')}\n${await saidLately(context.sessionId, context.playerAction || '')}`;
  if (what.length < 8 || groundedIn(what, played) < 0.5) return refuse('What= has to be something that happened on the page');
  await writeBasis({ characterId: context.characterId, npcId, className: row.class_name, state: 'ready', kind: parsed.Kind, words: what, sessionId: context.sessionId });
  return { type, success: true, house: true, className: prettyClass(row.class_name), kind: parsed.Kind };
});

export default { askBasis, basisOf, basisLines, basisTaken, writeBasis, teacherFor };
