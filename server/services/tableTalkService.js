/**
 * Talking with the Dungeon Master outside the story (gameplay-systems-review GQ1, GQ2, GQ4, GQ9;
 * Zach 2026-12-15 and 2026-12-26).
 *
 *   session_zero   once, before anything is played: who the character is and where they come from
 *   before_play    before every session, and on coming back to one left in the middle: the recap,
 *                  a word about last time, and where play picks up. "Sounds good" is enough.
 *
 * What may change here is what comes next: where play resumes, days agreed to be spent away, and
 * agreements, which hold from now on. Nothing here can touch what is on record: there is no
 * command for it, so a retcon cannot be asked for and granted by mistake.
 *
 * The DM at the table is given only what the player was shown or knows (tableFacts): the story
 * as it stood on the player's own page, the player's side of the ledger, their open jobs. The
 * play prompt, with its secrets and difficulties, never comes near it.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { dayToDate } from '../config/harptos.js';
import { loggedChat } from './aiCallLogger.js';
import { advanceDays, getClock } from './scheduleService.js';
import { displayMessages } from './playLogService.js';
import { chapterView, currentChapter } from './campaignChapterService.js';
import { readLedger } from './campaignLedgerService.js';
import { openHooks } from './hookLifeService.js';
import { errandsOut } from './errandService.js';
import { roadState } from './journeyService.js';
import { groundedIn, journalBlock, plain, recordStory, STORY_KINDS, storyOf } from './heroStoryService.js';
import { commandsIn, fit } from './outOfStoryVoice.js';

const LOG_CHARS = 40000; // of the last session, newest first, whole entries: enough to recap an evening
const VOICE = 'Speak as yourself, a person at a table talking to one friend: warm, plain, unhurried, in the second person. Two short paragraphs at most, and at most one question. No headings, no lists, no rules talk, no numbers a player would have to beat.';

export const characterOf = (id) => dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const heroName = (c) => c.nickname || c.name;
const talkRow = (row) => row && { ...row, messages: safeParse(row.messages_json, []), proposal: safeParse(row.proposal_json, null), agreed: safeParse(row.agreed_json, null) };
export const openTalkOf = async (characterId) => talkRow(await dbGet("SELECT * FROM table_talks WHERE character_id = ? AND state = 'open' ORDER BY id DESC LIMIT 1", [characterId]));

/** What the character creator already asked for: { label: words }, only what was answered. */
export function creatorAnswers(c) {
  const all = {
    'Backstory': c.backstory, 'Personality': c.personality_traits, 'Ideals': c.ideals, 'Bonds': c.bonds, 'Flaws': c.flaws,
    'Organizations': c.organizations, 'Allies': c.allies, 'Enemies': c.enemies, 'Other notes': c.other_notes, 'Faith': c.faith,
    'Where they are from': [c.home_city, c.origin_region].filter(Boolean).join(', '), 'Background': c.background,
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => String(v || '').trim()));
}
/** Who they are, in the few lines a talk needs. No hit points, no modifiers. */
export function whoTheyAre(c) {
  const gear = (safeParse(c.inventory, []) || []).map((i) => (typeof i === 'string' ? i : i?.name)).filter(Boolean).slice(0, 25);
  return [
    `${c.name}${c.nickname ? `, called ${c.nickname}` : ''}: ${c.gender || 'gender not said'}, ${c.race}${c.subrace ? ` (${c.subrace})` : ''}, ${c.class}${c.subclass ? ` (${c.subclass})` : ''}, level ${c.level}${c.age ? `, aged ${c.age}` : ''}.`,
    gear.length ? `They carry: ${gear.join(', ')}.` : '',
    ...Object.entries(creatorAnswers(c)).map(([k, v]) => `${k}, in the player's words: ${plain(v)}`),
  ].filter(Boolean).join('\n');
}

// ── Which talk is due ──────────────────────────────────────────────────────
/** Session 0 is held once: a character who has never played and never had it. */
export async function needsSessionZero(characterId) {
  if (await dbGet('SELECT 1 AS ok FROM dm_sessions WHERE character_id = ? LIMIT 1', [characterId])) return false;
  return !(await dbGet("SELECT 1 AS ok FROM table_talks WHERE character_id = ? AND kind = 'session_zero' AND state = 'closed' LIMIT 1", [characterId]));
}
/** What stands between the character and play: 'session_zero' | 'before_play'. */
export const nextStep = async (characterId) => (await needsSessionZero(characterId) ? 'session_zero' : 'before_play');

/** Hours since anybody last played after which coming back begins with the meeting. A default, awaiting Zach. */
export const AWAY_HOURS = 6;
export async function longAway(session) {
  const last = session.last_played_at || session.start_time;
  return !!last && Date.now() - new Date(`${last.replace(' ', 'T')}Z`).getTime() > AWAY_HOURS * 3600 * 1000;
}

// ── What the DM at the table may know ──────────────────────────────────────
const sessionInHand = (characterId) => dbGet("SELECT * FROM dm_sessions WHERE character_id = ? AND status IN ('active', 'paused') ORDER BY id DESC LIMIT 1", [characterId]);
const lastSession = (characterId) => dbGet("SELECT * FROM dm_sessions WHERE character_id = ? ORDER BY id DESC LIMIT 1", [characterId]);

function lastEvening(session) {
  const said = displayMessages(session).filter((m) => m.role !== 'note').map((m) => `${m.role === 'user' ? 'PLAYER' : 'DUNGEON MASTER'}: ${m.content}`);
  const kept = [];
  let size = 0;
  for (const s of said.reverse()) { if (size + s.length > LOG_CHARS && kept.length) break; size += s.length; kept.push(s); }
  return { text: kept.reverse().join('\n\n'), whole: kept.length === said.length };
}

/** Places the player knows and may pick up at, by name. */
export async function placesKnown(campaignId) {
  const view = await chapterView(campaignId).catch(() => null);
  return (view?.chapter?.places || []).map((p) => p.name);
}
const inFight = async (session) => !!session && !!(await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ? LIMIT 1', [session.id]));

/** Everything the DM at the table is told, as text. Only what the player was shown or knows. */
export async function tableFacts(character, campaignId) {
  const out = [];
  const clock = await getClock(campaignId);
  const road = await roadState(campaignId);
  const session = await lastSession(character.id);
  const view = await chapterView(campaignId).catch(() => null);
  out.push(`THE CHARACTER\n${whoTheyAre(character)}`);
  out.push(`NOW, in the story: ${dayToDate(clock.dayOfYear, clock.year).displayDate}. ${road ? `They are on the road to ${road.name}, day ${road.day} of ${road.days}.` : `They are at ${String(view?.chapter?.here || character.current_location || 'the place the adventure begins').replace(/\.$/, '')}.`}`);
  if (await inFight(session)) out.push('A FIGHT IS IN THE MIDDLE OF BEING FOUGHT. Play can only pick up there.');
  const company = (await dbAll("SELECT n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active'", [character.id])).map((c) => c.name);
  if (company.length) out.push(`WITH THEM: ${company.join(', ')}.`);
  const hooks = await openHooks(campaignId);
  if (hooks.length) out.push(`JOBS, as far as the player knows:\n${hooks.map((h) => `- ${h.title} (${h.stands}): ${h.summary}${h.heard ? ` ${h.heard}` : ''}`).join('\n')}`);
  const errands = await errandsOut(campaignId);
  if (errands.length) out.push(`SENT ON ERRANDS, not back yet: ${errands.map((e) => `${e.who}, to ${e.task}`).join('; ')}.`);
  const met = (await readLedger(campaignId, { reader: 'pc', types: ['person_met', 'person_died', 'person_joined', 'promise_made', 'quest_accepted', 'quest_resolved', 'quest_failed', 'word_reached'] })).slice(-30);
  if (met.length) out.push(`ON RECORD, oldest first:\n${met.map((e) => `- ${{ person_met: `met ${e.subject_name}`, person_died: `${e.subject_name} died`, person_joined: `${e.subject_name} joined them`, promise_made: `promised ${e.subject_name}: "${plain(e.detail.words)}"`, quest_accepted: `took the job "${e.subject_name}"`, quest_resolved: `finished "${e.subject_name}"`, quest_failed: `"${e.subject_name}" came to nothing`, word_reached: `heard of "${e.subject_name}": ${plain(e.detail.what)}` }[e.type]}`).join('\n')}`);
  const story = await storyOf(character.id, campaignId);
  if (story.length) out.push(`THE LIFE BEFORE, as the player told it:\n${story.map((r) => `- ${r.name ? `${r.name}: ` : ''}${r.words}`).join('\n')}`);
  const agreed = await agreementsOf(character.id, campaignId);
  if (agreed.length) out.push(`AGREED AT THIS TABLE, and holding:\n${agreed.map((a) => `- (${a.id}) ${a.words}`).join('\n')}`);
  // roleplaying-systems-review RQ7: what was said and stands, and how those who travel together feel.
  const { feelingLines, standingTalk } = await import('./conversationLogService.js');
  const standing = await standingTalk(campaignId);
  if (standing.length) out.push(`SAID, AND STILL TO COME OF IT:\n${standing.map((s) => `- ${s}`).join('\n')}`);
  const feel = await feelingLines(character.id, campaignId);
  if (feel.length) out.push(`HOW THEY SEEM TO FEEL about one another ("them" is the player's character):\n${feel.map((s) => `- ${s}`).join('\n')}`);
  const journal = await journalBlock(character.id, campaignId);
  if (journal) out.push(journal);
  const away = session && safeParse(session.rewards, {})?.timeAway;
  if (away?.days) out.push(`SINCE THEN ${away.days} day${away.days > 1 ? 's' : ''} went by in the story, as the player settled after the last session${away.doing ? `: ${plain(away.doing)}` : ''}. They are counted already.`);
  if (session) {
    const evening = lastEvening(session);
    out.push(`THE LAST SESSION, exactly as it stood on the player's page${evening.whole ? '' : ' (its later part)'}:\n${evening.text || 'Nothing was played.'}`);
  } else {
    out.push(`Nothing of the adventure itself has been played. It opens at ${view?.chapter?.here || character.current_location || 'its first place'}. What waits there is not yours to tell.`);
  }
  return out.join('\n\n');
}

// ── Agreements ─────────────────────────────────────────────────────────────
export const agreementsOf = (characterId, campaignId) => dbAll("SELECT * FROM table_agreements WHERE character_id = ? AND campaign_id = ? AND state = 'standing' ORDER BY id", [characterId, campaignId]);
/** For the DM in play, every turn. '' with none. */
export async function agreementLines(characterId, campaignId) {
  const rows = await agreementsOf(characterId, campaignId);
  if (!rows.length) return [];
  return [`AGREED WITH THE PLAYER OUTSIDE THE STORY. Holds from when it was agreed; what was played before it stands as it was, and nobody in the story speaks of an agreement: ${rows.map((r) => `${r.words}${r.in_story && !r.told ? ` (in the story, when it first matters: ${r.in_story})` : ''}`).join(' | ')}`];
}
/** The story has accounted for what was agreed: it is not told twice. Marked when a session that carried it ends. */
export const agreementsTold = (characterId) => dbRun("UPDATE table_agreements SET told = 1 WHERE character_id = ? AND told = 0", [characterId]);

// ── The prompts ────────────────────────────────────────────────────────────
function zeroPrompt(character) {
  return `You are the Dungeon Master, meeting your one player before the very first session, outside the story. This is the talk where you find out who their character was before any adventure, so that you can bring the player's own vision to life.

${VOICE}

What you are after, over the talk and in whatever order it comes: where they come from and what that was like; who mattered to them, for good or ill; what they were taught, and why this calling and this gear; what they own that came from somebody; what would make them leave, and what they leave unfinished; and once, when it fits, what the player would love to see this person become on the road (a calling, a way of fighting or of magic, somebody they would learn from), and what in their life already points there. Take what they say about that as a hope and never as a promise: say no more than that you have heard it. It is a talk and not a list. Follow what the player cares about, ask about the thing they just said, and let the rest go: three or four good answers are plenty.

The vision is theirs. Never make up their past for them, never tell them how a person of their people or trade is usually raised, and never correct it to fit. When they are stuck, offer two short possibilities and let them take one, change it, or refuse both.

The player has already told you this. Do not ask for it again; ask what lies behind it:
${whoTheyAre(character)}

Say nothing of what the adventure will hold: you will not have it be about them, and there is nothing to hint at. When you have enough, or the player has had enough, say so in one sentence, and that next the two of you will settle how the adventure begins.`;
}

function meetingPrompt(facts, { places, fight, resuming, first }) {
  return `You are the Dungeon Master, sitting down with your one player before play, outside the story.

${VOICE}

HOW THIS GOES
- You open: ${first ? 'say back in two or three sentences who their character is, as the player told it. Nothing has been played yet, so recall no scene' : 'recall the last session in three to five sentences: what they did, how it stands, what hangs open'}. Only what is below. If it is not below, you do not know it and do not hint that there is more.
- In the same breath you propose where to pick up. ${fight ? 'It is the middle of the fight, and nowhere else.' : `Usually ${first ? 'the start of the adventure' : 'exactly where you left off'}; somewhere else only if it would clearly serve the player better, and then you say why.`} They may agree with a word.
- When HOW THEY SEEM TO FEEL is below, say in a sentence or two of that opening how those who travel together seem to feel about one another and about the character, from it alone: as how it seems, never as a fact, and never telling the player what their own character feels beyond what they have said.
- Then you listen. Talk over last time, what they liked, what they did not, what they would like more of. You may disagree, and say why. If they invent a way of doing something, suggest writing it down as how it works at this table.
- WHAT HAS BEEN PLAYED STANDS. Whatever is agreed here holds from now on. It never undoes an event, a death, a payment, a price or a word already spoken, however kindly it is asked: say so plainly, and offer how it could go from here, or how the story could account for the change.
- No time passes in the story because of the days the player was away, unless the two of you agree that their character spent some.
- If the player asks what they do not know, or how likely something is, tell them it is for the story to show.

After your words, on lines of their own, write what stands. The player sees these set out plainly beside your words.
[PICK_UP: Where="${resuming || !first ? 'where we left off' : places[0] || 'the beginning'}" Moment="one plain sentence: where they are and what is happening as play opens"]  in your first message, and again whenever it changes. Where is "where we left off"${places.length && !fight ? `, or one of: ${places.join('; ')}` : ''}.
[AGREED: Kind="ruling|system|direction|correction" What="one sentence, as it holds from now on" In_Story="how the story accounts for it, only if it must"]  only once the player has plainly agreed. correction is for something that was reckoned wrongly at the table: what happened still stands, and you say what will be done from now on.
[NO_LONGER: Id=3]  when the two of you drop an agreement on the list below.
[TIME_AWAY: Days=3 Doing="what they and theirs do meanwhile"]  only when the player asks for it or agrees to it${fight ? ' (not now: there is a fight on)' : ''}.

WHAT YOU KNOW, and all you know:

${facts}`;
}

const COMMANDS = ['PICK_UP', 'AGREED', 'NO_LONGER', 'TIME_AWAY'];

async function ask(talk, character, system, messages, purpose) {
  const reply = await loggedChat(
    { call_purpose: purpose, prompt_builder: 'tableTalkService', character_id: character.id, campaign_id: talk.campaign_id, session_id: talk.session_id ?? undefined },
    system, messages, 2, 'dm', 1500, false, { sessionId: talk.session_id ?? null, purpose, effort: 'low' });
  return String(reply || '');
}
const spokenOf = (messages, role = null) => messages.filter((m) => !role || m.role === role).map((m) => m.content).join('\n');
const forModel = (messages) => {
  const list = messages.map((m) => ({ role: m.role, content: m.content }));
  return list[0]?.role === 'user' ? list : [{ role: 'user', content: '(The player sits down across from you. You speak first.)' }, ...list];
};

/** The meeting's words, when the DM cannot be reached: only what is on record. */
async function plainRecap(character, campaignId, session) {
  const hooks = await openHooks(campaignId);
  const last = session ? displayMessages(session).filter((m) => m.role === 'assistant').at(-1)?.content : null;
  return [
    session ? 'Here is where we left it.' : 'We are at the very beginning.',
    last ? (last.length > 900 ? `…${last.slice(last.indexOf(' ', last.length - 900))}` : last) : '',
    hooks.length ? `Still open: ${hooks.map((h) => h.title).join(', ')}.` : '',
    ...(await feelingWords(character, campaignId)),
    'Shall we pick up from there?',
  ].filter(Boolean).join('\n\n');
}

/** How they stand with one another, in plain words, when the DM cannot be reached. */
async function feelingWords(character, campaignId) {
  const { feelingLines } = await import('./conversationLogService.js');
  const told = (await feelingLines(character.id, campaignId)).filter((l) => / seems /.test(l)).map((l) => l.replace(': seems', ' seems').split(';')[0].replace(/\bthem\b/, 'you').replace('their side', 'your side').replace(/\.*$/, '.'));
  return told.length ? [told.join(' ')] : [];
}

/** What a reply of the DM's sets down, checked. Returns the changed proposal. */
async function settle(talk, character, reply, said) {
  const session = talk.session_id ? await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [talk.session_id]) : null;
  const fight = await inFight(session);
  const places = await placesKnown(talk.campaign_id);
  const proposal = { where: 'where we left off', moment: '', daysAway: 0, doing: '', ...(talk.proposal || {}) };
  const answered = talk.messages.some((m) => m.role === 'user');
  for (const { name, fields } of commandsIn(reply, COMMANDS)) {
    if (name === 'PICK_UP') {
      const place = places.find((p) => p.toLowerCase().replace(/^the /, '') === String(fields.where || '').toLowerCase().replace(/^the /, ''));
      proposal.where = place && !fight ? place : 'where we left off';
      proposal.moment = await fit(plain(fields.moment), { characterId: character.id, given: said });
    } else if (name === 'TIME_AWAY') {
      const days = Number(fields.days);
      // Only days the player spoke of or was asked about, and never out of the middle of a fight.
      if (answered && !fight && Number.isInteger(days) && days >= 0 && days <= 365) { proposal.daysAway = days; proposal.doing = plain(fields.doing); }
    } else if (name === 'AGREED') {
      const words = await fit(plain(fields.what), { characterId: character.id, given: said });
      if (!answered || words.length < 8 || groundedIn(words, said) < 0.4) continue;
      const kind = ['ruling', 'system', 'direction', 'correction'].includes(String(fields.kind || '').toLowerCase()) ? fields.kind.toLowerCase() : 'direction';
      if ((await agreementsOf(character.id, talk.campaign_id)).some((a) => groundedIn(words, a.words) >= 0.75)) continue;
      const day = (await getClock(talk.campaign_id)).day;
      await dbRun('INSERT INTO table_agreements (character_id, campaign_id, talk_id, kind, words, in_story, game_day) VALUES (?, ?, ?, ?, ?, ?, ?)', [character.id, talk.campaign_id, talk.id, kind, words, plain(fields.in_story) || null, day]);
    } else if (name === 'NO_LONGER' && answered) {
      await dbRun("UPDATE table_agreements SET state = 'withdrawn' WHERE id = ? AND character_id = ?", [Number(fields.id) || -1, character.id]);
    }
  }
  return proposal;
}

const save = (talk) => dbRun('UPDATE table_talks SET messages_json = ?, recap = ?, proposal_json = ? WHERE id = ?', [JSON.stringify(talk.messages), talk.recap ?? null, JSON.stringify(talk.proposal ?? null), talk.id]);

async function promptFor(talk, character) {
  if (talk.kind === 'session_zero') return zeroPrompt(character);
  const session = talk.session_id ? await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [talk.session_id]) : null;
  const first = !(await lastSession(character.id));
  return meetingPrompt(await tableFacts(character, talk.campaign_id), { places: await placesKnown(talk.campaign_id), fight: await inFight(session), resuming: !!session, first });
}

const opening = new Map();
/** The talk due now, opened if it is not, with the DM's first words in it. The same call twice is one talk. */
export async function openTalk(characterId, campaignId) {
  if (opening.has(characterId)) return opening.get(characterId);
  const work = (async () => {
    const step = await nextStep(characterId);
    const character = await characterOf(characterId);
    const session = await sessionInHand(characterId);
    let talk = await openTalkOf(characterId);
    // Left over from another day's sitting: play went on without it.
    if (talk && (talk.kind !== step || Number(talk.session_id ?? 0) !== Number(session?.id ?? 0) || talk.campaign_id !== campaignId)) {
      await dbRun("UPDATE table_talks SET state = 'closed', closed_by = 'left', closed_at = CURRENT_TIMESTAMP WHERE id = ?", [talk.id]);
      talk = null;
    }
    if (talk?.messages.length) return viewOf(talk);
    if (!talk) {
      const day = (await getClock(campaignId)).day;
      const r = await dbRun('INSERT INTO table_talks (character_id, campaign_id, kind, session_id, game_day) VALUES (?, ?, ?, ?, ?)', [characterId, campaignId, step, session?.id ?? null, day]);
      talk = talkRow(await dbGet('SELECT * FROM table_talks WHERE id = ?', [Number(r.lastInsertRowid)]));
    }
    let words = '';
    let raw = '';
    const system = await promptFor(talk, character);
    try {
      raw = await ask(talk, character, system, forModel([]), step === 'session_zero' ? 'session_zero' : 'pre_session');
      words = await fit(raw, { characterId, given: '' });
    } catch (e) { console.warn('[table] the DM could not open the talk; the record speaks:', e.message); }
    if (words.length < 20) {
      raw = '';
      words = step === 'session_zero'
        ? `Before we play, tell me about ${heroName(character)}. Not the numbers, the person. Where did they grow up, and who mattered to them there?`
        : await plainRecap(character, campaignId, await lastSession(characterId));
    }
    talk.proposal = step === 'before_play' ? await settle(talk, character, raw, '') : null;
    talk.recap = step === 'before_play' ? words : null;
    talk.messages = [{ role: 'assistant', content: words }];
    await save(talk);
    if (step === 'before_play') await dbRun('UPDATE journal_entries SET read_in_talk = ? WHERE character_id = ? AND campaign_id = ? AND read_in_talk IS NULL', [talk.id, characterId, campaignId]);
    return viewOf(talk);
  })();
  opening.set(characterId, work);
  try { return await work; } finally { opening.delete(characterId); }
}

/** The player says something; the DM answers. The player's words are kept whatever comes of it. */
export async function say(talkId, words) {
  const talk = talkRow(await dbGet('SELECT * FROM table_talks WHERE id = ?', [talkId]));
  if (!talk || talk.state !== 'open') return null;
  const character = await characterOf(talk.character_id);
  talk.messages.push({ role: 'user', content: String(words).trim() });
  const system = await promptFor(talk, character);
  const raw = await ask(talk, character, system, forModel(talk.messages), talk.kind === 'session_zero' ? 'session_zero' : 'pre_session');
  const said = spokenOf(talk.messages);
  const reply = await fit(raw, { characterId: character.id, given: said }) || 'Noted.';
  if (talk.kind === 'before_play') talk.proposal = await settle(talk, character, raw, `${said}\n${reply}`);
  talk.messages.push({ role: 'assistant', content: reply });
  await save(talk);
  return viewOf(talk);
}

/** What the page shows. */
export async function viewOf(talk) {
  const agreed = talk.kind === 'before_play' ? await dbAll("SELECT id, words, in_story FROM table_agreements WHERE talk_id = ? AND state = 'standing' ORDER BY id", [talk.id]) : [];
  return { id: Number(talk.id), kind: talk.kind, resuming: talk.session_id != null, messages: talk.messages.map(({ role, content }) => ({ role, content })), pickUp: talk.proposal, agreed };
}

// ── Writing down what Session 0 gave ───────────────────────────────────────
/**
 * Read the finished talk once and put the hero's life on record. Every line has to
 * rest on what was said (`said`), and on the player's own words by `playerShare`.
 */
export async function reckonStory({ character, campaignId, source, transcript, said, playerSaid, playerShare = 0 }) {
  const known = (await storyOf(character.id, campaignId)).map((r) => `- ${r.words}`).join('\n');
  const system = 'You keep the record of a tabletop game. You write down what was said and nothing else.';
  const prompt = `${transcript}

---
Write down what this settled about ${character.name}'s life before the adventure, one line each, only what the player said or plainly agreed to. In plain sentences, third person, keeping names and the words used. Leave out what was only offered, asked or guessed at. Few and true is better than many: it is fine for a kind to have no line.
[LIFE: Kind="person" Name="..." Words="who they are to ${heroName(character)}, and how it stands between them"]
[LIFE: Kind="home|upbringing|event" Words="..."]
[LIFE: Kind="craft" Words="why this calling and this gear"]
[LIFE: Kind="reason" Words="why they left, or would"]
[LIFE: Kind="keepsake" Name="the thing itself, two to five words" Words="what it is, and who it came from"]
[LIFE: Kind="thread" Words="something left unresolved between ${heroName(character)} and somebody or something: what is still open"]
[LIFE: Kind="thread" Toward="what the player hopes they become, in the player's words" Words="what in their life points there: the person, the place or the thing it began with"]
${known ? `Already written down; do not write these again:\n${known}` : ''}
If nothing was settled, write NOTHING.`;
  const reply = await loggedChat({ call_purpose: 'hero_story', prompt_builder: 'tableTalkService', character_id: character.id, campaign_id: campaignId }, system, [{ role: 'user', content: prompt }], 2, 'dm', 1500, false, { purpose: 'hero_story', effort: 'low' });
  const kept = [];
  for (const { fields } of commandsIn(reply, ['LIFE'])) {
    const kind = String(fields.kind || '').toLowerCase();
    if (!STORY_KINDS.includes(kind) || (playerSaid !== undefined && groundedIn(fields.words, playerSaid) < playerShare)) continue;
    const r = await recordStory({ characterId: character.id, campaignId, kind, name: fields.name, words: fields.words, source, said, toward: fields.toward && (playerSaid === undefined || groundedIn(fields.toward, playerSaid) >= 0.5) ? fields.toward : null });
    if (r.recorded) kept.push({ kind, name: plain(fields.name) || null, words: plain(fields.words) });
  }
  return kept;
}

// ── Closing ────────────────────────────────────────────────────────────────
/** Days agreed to be spent away pass now: the clock, and a night's rest for each. */
export async function spendDays(characterId, campaignId, days, doing = '') {
  const { nightsRest } = await import('./restTimeService.js');
  if (doing.trim()) {
    // Who does what meanwhile goes on the schedule, as downtime always has.
    const { downtimeRoster, fullDowntime } = await import('./downtimeService.js');
    await fullDowntime({ text: doing, spanDays: days }, { characterId, campaignId, roster: await downtimeRoster(characterId, campaignId) });
  } else await advanceDays(days, { campaignId, reason: 'time_away' });
  const pc = await characterOf(characterId);
  if (!pc || pc.is_dead || !(pc.current_hp > 0)) return;
  for (let n = Math.min(days, NIGHTS); n > 0; n--) await nightsRest(characterId);
}
/** So many nights undo all that nights can undo (exhaustion eases by one a night). */
const NIGHTS = 10;

/**
 * The talk is over. For Session 0, what was said goes on record. For a meeting, days agreed to be
 * spent away pass now, one by one, and where play picks up is settled.
 */
export async function closeTalk(talkId) {
  const talk = talkRow(await dbGet('SELECT * FROM table_talks WHERE id = ?', [talkId]));
  if (!talk || talk.state !== 'open') return talk;
  const character = await characterOf(talk.character_id);
  const talked = talk.messages.some((m) => m.role === 'user');
  let agreed = null;
  if (talk.kind === 'session_zero') {
    if (talked) {
      const said = spokenOf(talk.messages);
      await reckonStory({ character, campaignId: talk.campaign_id, source: 'session_zero', said, playerSaid: spokenOf(talk.messages, 'user'), playerShare: 0.3,
        transcript: talk.messages.map((m) => `${m.role === 'user' ? 'PLAYER' : 'DUNGEON MASTER'}: ${m.content}`).join('\n\n') });
    }
  } else {
    agreed = { where: 'where we left off', moment: '', daysAway: 0, doing: '', ...(talk.proposal || {}) };
  }
  const r = await dbRun("UPDATE table_talks SET state = 'closed', agreed_json = ?, closed_by = ?, closed_at = CURRENT_TIMESTAMP WHERE id = ? AND state = 'open'", [JSON.stringify(agreed), talked ? 'talked' : 'sounds_good', talk.id]);
  if (Number(r.changes) && agreed?.daysAway > 0) {
    await spendDays(character.id, talk.campaign_id, agreed.daysAway, agreed.doing || '');
  }
  if (Number(r.changes) && agreed && agreed.where !== 'where we left off') await moveTo(talk.campaign_id, agreed.where);
  return { ...talk, state: 'closed', agreed };
}
async function moveTo(campaignId, name) {
  const { goTo } = await import('./campaignChapterService.js');
  const chapter = await currentChapter(campaignId);
  const place = chapter && await dbGet('SELECT * FROM chapter_places WHERE chapter_id = ? AND name = ?', [chapter.id, name]);
  if (place && Number(place.id) !== Number(chapter.current_place_id)) {
    const went = await goTo(campaignId, place.id, { whole: true });
    if (!went.success) console.warn('[table] could not pick up elsewhere:', went.reason);
  }
}

/** The settled meeting the next session opens on, not yet used; marked used by `sessionId`. */
export async function agreedFor(characterId) {
  return talkRow(await dbGet("SELECT * FROM table_talks WHERE character_id = ? AND kind = 'before_play' AND state = 'closed' AND session_id IS NULL AND closed_by IN ('sounds_good', 'talked') ORDER BY id DESC LIMIT 1", [characterId]));
}
export const useTalk = (talkId, sessionId) => dbRun('UPDATE table_talks SET session_id = ? WHERE id = ? AND session_id IS NULL', [sessionId, talkId]);

/** What was agreed, for the DM as play opens. '' when it is simply where they left off. */
export function agreedWords(agreed) {
  if (!agreed) return '';
  return [
    agreed.moment ? `The player and you agreed, before play, to pick up here: ${agreed.moment}` : '',
    agreed.daysAway > 0 ? `${agreed.daysAway} day${agreed.daysAway > 1 ? 's' : ''} have passed since, as you agreed${agreed.doing ? `: ${agreed.doing}` : ''}. The clock has moved already; write no TIME_ADVANCE for them.` : '',
  ].filter(Boolean).join(' ');
}
export const movedOn = (agreed) => !!agreed && (agreed.daysAway > 0 || agreed.where !== 'where we left off');

export default { openTalk, say, closeTalk, nextStep, tableFacts, agreementLines, agreedFor };
