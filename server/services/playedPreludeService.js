/**
 * The Prelude (gameplay-systems-review GQ3, Zach 2026-12-26): a short stretch of the character's
 * life before the adventure, played. Somebody who mattered, something they left behind, why this
 * calling, why they set out. It ends where the adventure begins.
 *
 * Built from Session 0 and the creator's answers and from nothing else: the DM of the Prelude is
 * told nothing of the adventure, so it can hint at none of it. It happened before the campaign's
 * first day, so the world clock does not move. Dice are the player's own, rolled at the table.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { lookupItemByName } from '../data/merchantLootTables.js';
import { loggedChat } from './aiCallLogger.js';
import { getPcCheckModifier, resolveDice } from './rollRequestService.js';
import { chapterView } from './campaignChapterService.js';
import { plain, storyOf } from './heroStoryService.js';
import { commandsIn, fit } from './outOfStoryVoice.js';
import { characterOf, preludeOf, reckonStory, whoTheyAre } from './tableTalkService.js';

/** In the player's own turns. Defaults, awaiting Zach: begin to bring it home, and end. */
export const BRING_HOME = 6;
export const LAST_TURN = 12;

const rowOf = (r) => r && { ...r, messages: safeParse(r.messages_json, []), ask: safeParse(r.ask_json, null) };
const byId = async (id) => rowOf(await dbGet('SELECT * FROM played_preludes WHERE id = ?', [id]));
const turnsOf = (p) => p.messages.filter((m) => m.role === 'user' && m.shown !== false && !m.dice).length;

async function promptFor(p, character) {
  const story = await storyOf(character.id, p.campaign_id);
  const year = (await dbGet('SELECT year, region FROM campaigns WHERE id = ?', [p.campaign_id])) || {};
  const to = (await chapterView(p.campaign_id).catch(() => null))?.chapter?.here || character.current_location;
  const turns = turnsOf(p);
  const pace = turns >= LAST_TURN ? 'THIS IS THE LAST SCENE. Bring it to its close in this reply, with the character setting out, and write [PRELUDE_ENDS].'
    : turns >= BRING_HOME ? 'It is time to bring this home: let what is happening lead to why they set out. When they have set out, close, and write [PRELUDE_ENDS].'
      : 'There is time, but no more than this needs. A handful of scenes in all, each about one thing.';
  return `You are the Dungeon Master, playing out a short Prelude with your one player: a few scenes from their character's life before any adventure.

Write in the second person, present tense: what is there, who is there, what they say and want. Two or three short paragraphs, then stop and hand the moment to the player. Never speak, decide or feel for the player's character. The people in it are people: they have moods and errands of their own.

WHOSE LIFE IT IS. The player has told you what it was like. Play that, and keep to it: the vision is theirs, and you are here to bring it to life. Where something is not said, leave it open or let the player say it in play. Small ordinary detail is yours to give; a new parent, crime, bloodline, destiny or secret past is not.
${whoTheyAre(character)}
${story.length ? `What they told you before this:\n${story.map((r) => `- ${r.name ? `${r.name}: ` : ''}${r.words}`).join('\n')}` : 'They told you no more than that, so begin with something ordinary from it and follow their lead.'}
${year.year ? `The years before ${year.year} DR${year.region ? `, ${plain(year.region)}` : ''}. Nothing later is known.` : ''}

WHAT THE SCENES ARE FOR, worked in as they come and never as a list: time spent with the one who mattered most; what they taught or meant; some small thing of theirs that comes to the character (small, ordinary, worth little, with no magic in it); what was left unsaid or unsettled between them, or with somebody else; and what makes the character go. If the player would rather go another way, follow them.
${pace}
The last of it is the character setting out${to ? `, on the way that will bring them to ${plain(to)}` : ''}. Say nothing of what waits there: you do not know, and must not hint that anything does.

DICE. Most of this needs none. When something is truly in doubt and either way is interesting, stop before the outcome and write [ROLL: Kind="skill|ability|save" Name="Persuasion" DC=12]. The player rolls a real die and you are told how it came out. Do not mention a number. There is no fighting to the death here and nobody the player told you of dies unless the player said they do.
Outside those two commands, write no brackets and speak of no rules.`;
}

/** Kept with \`shown: false\`: for the DM, never on the player's page. */
const hidden = (content) => ({ role: 'user', content, shown: false });

async function turn(p, character) {
  const raw = await loggedChat(
    { call_purpose: 'prelude_scene', prompt_builder: 'playedPreludeService', character_id: character.id, campaign_id: p.campaign_id },
    await promptFor(p, character), p.messages.map((m) => ({ role: m.role, content: m.content })), 2, 'dm', 1500, false, { purpose: 'prelude_scene', effort: 'low' });
  const words = await fit(raw, { characterId: character.id, given: p.messages.map((m) => m.content).join('\n') });
  if (words.length < 20) throw new Error('LOCAL_MODEL_UNAVAILABLE: The Dungeon Master lost the thread for a moment.');
  const cmds = commandsIn(raw, ['ROLL', 'PRELUDE_ENDS']);
  const ends = cmds.some((c) => c.name === 'PRELUDE_ENDS') || turnsOf(p) > LAST_TURN;
  p.ask = null;
  const roll = !ends && cmds.find((c) => c.name === 'ROLL')?.fields;
  if (roll) {
    const kind = ['skill', 'ability', 'save'].includes(String(roll.kind || '').toLowerCase()) ? roll.kind.toLowerCase() : 'skill';
    const mod = await getPcCheckModifier(character.id, kind, roll.name);
    const dc = Number(roll.dc);
    if (mod && Number.isInteger(dc) && dc >= 5 && dc <= 30) p.ask = { kind, name: plain(roll.name), modifier: mod.modifier, dc };
  }
  p.messages.push({ role: 'assistant', content: words });
  await dbRun('UPDATE played_preludes SET messages_json = ?, ask_json = ? WHERE id = ?', [JSON.stringify(p.messages), p.ask ? JSON.stringify(p.ask) : null, p.id]);
  if (ends) await finish(p.id);
  return view(await byId(p.id));
}

export function view(p) {
  return p && {
    id: Number(p.id), state: p.state, messages: p.messages.filter((m) => m.shown !== false).map(({ role, content }) => ({ role, content })),
    ask: p.ask ? `Roll a d20 for ${p.ask.name}${p.ask.kind === 'save' ? ' (a saving throw)' : ''} and type the number on the die.` : null,
  };
}

const opening = new Map();
/** The character's Prelude, begun if it has not been. */
export async function openPrelude(characterId, campaignId) {
  if (opening.has(characterId)) return opening.get(characterId);
  const work = (async () => {
    await dbRun('INSERT OR IGNORE INTO played_preludes (character_id, campaign_id) VALUES (?, ?)', [characterId, campaignId]);
    const p = rowOf(await preludeOf(characterId, campaignId));
    if (p.messages.length || p.state !== 'playing') return view(p);
    p.messages = [hidden('Begin. Set the first scene of my character\'s life before the adventure, somewhere ordinary, with somebody in it.')];
    return turn(p, await characterOf(characterId));
  })();
  opening.set(characterId, work);
  try { return await work; } finally { opening.delete(characterId); }
}

/** What the player does, or the number on their die when one was asked for. */
export async function play(id, words) {
  const p = await byId(id);
  if (!p || p.state !== 'playing') return null;
  const character = await characterOf(p.character_id);
  const text = String(words).trim();
  if (p.ask) {
    const die = Number(text);
    if (!/^\d{1,2}$/.test(text) || die < 1 || die > 20) return { ...view(p), refused: 'Type the number that came up on the die, from 1 to 20.' };
    const r = resolveDice({ dice: [die], modifier: p.ask.modifier, dc: p.ask.dc });
    p.messages.push({ role: 'user', content: `I rolled ${die} for ${p.ask.name}.`, dice: true }, hidden(`[The ${p.ask.name} roll ${/success/.test(r.outcome) ? 'succeeds' : 'fails'}${/critical/.test(r.outcome) ? ', and completely' : ''}. Tell what comes of it, without numbers.]`));
  } else p.messages.push({ role: 'user', content: text });
  return turn(p, character);
}

export async function skip(id) {
  await dbRun("UPDATE played_preludes SET state = 'skipped', ask_json = NULL, ended_at = CURRENT_TIMESTAMP WHERE id = ? AND state = 'playing'", [id]);
  return view(await byId(id));
}

/** Over: what it settled goes on record, and the thing they were given goes in the pack. Once. */
export async function finish(id) {
  const r = await dbRun("UPDATE played_preludes SET state = 'done', ask_json = NULL, ended_at = CURRENT_TIMESTAMP WHERE id = ? AND state = 'playing'", [id]);
  if (!Number(r.changes)) return [];
  const p = await byId(id);
  const character = await characterOf(p.character_id);
  const shown = p.messages.filter((m) => m.shown !== false);
  if (!shown.some((m) => m.role === 'user')) return [];
  try {
    const kept = await reckonStory({ character, campaignId: p.campaign_id, source: 'prelude', said: shown.map((m) => m.content).join('\n'),
      transcript: shown.map((m) => `${m.role === 'user' ? 'PLAYER' : 'DUNGEON MASTER'}: ${m.content}`).join('\n\n') });
    const thing = kept.find((k) => k.kind === 'keepsake' && k.name);
    if (thing) await giveKeepsake(character.id, thing);
    return kept;
  } catch (e) {
    console.error('[prelude] what it settled was not written down:', e.message);
    return [];
  }
}

/** A plain thing worth remembering. Never a stand-in for real gear: something the book lists is marked as a keepsake. */
export async function giveKeepsake(characterId, { name, words }) {
  const pack = safeParse((await dbGet('SELECT inventory FROM characters WHERE id = ?', [characterId]))?.inventory, []) || [];
  const said = name.replace(/^(?:an?|the|his|her|their|my)\s+/i, '').slice(0, 60);
  const called = lookupItemByName(said) ? `${said} (keepsake)` : said;
  if (pack.some((i) => String(i?.name ?? i).toLowerCase() === called.toLowerCase())) return false;
  pack.push({ name: called[0].toUpperCase() + called.slice(1), quantity: 1, category: 'keepsake', description: words, source: 'From the days before the adventure' });
  await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify(pack), characterId]);
  return true;
}

export default { openPrelude, play, skip, finish, view };
