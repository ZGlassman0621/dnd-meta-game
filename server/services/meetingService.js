/**
 * Who starts a fight, and how strangers take to the party (Q31, Q32, Q26;
 * combat-systems-review, 2026-12-23).
 *
 * Nobody rolls initiative until somebody commits to violence: the player says
 * so, the creature is the kind that lunges on sight, it heard the party fighting
 * close by (on record, `session_config.fightNoise`), or it was already the
 * party's enemy. For anybody else who could stop and talk the engine rolls 2d6,
 * and the DM plays them that way.
 *
 * Reinforcements must be in the world already, be called where the table can
 * hear it, and leave the player a turn to stop the call.
 */
import FEATURE_FLAGS from '../config/featureFlags.js';
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { attitudeFor } from './combatHouseRules.js';
import { changeFacts, mindOf, queueAnnouncement, readFacts } from './combatFactsService.js';
import { registerHandler } from './markerPipeline.js';
import { parseEnemyStats, getCurrentEncounterSeq } from './enemyCombatService.js';
import { lookupBestiaryFull, abilityMod } from './bestiaryLookupService.js';
import { absoluteHour, clockFor } from './healersKitService.js';
import { getTurnState } from './combatTurnService.js';
import { currentChapter, peopleInChapter, placeById } from './campaignChapterService.js';

const base = (n) => String(n || '').toLowerCase().replace(/\s+\d+$/, '').trim();
const single = (n) => base(n).replace(/^(?:the|a|an|some|two|three|four|five|six|several|\d+)\s+/, '').replace(/s$/, '');

// ---------------------------------------------------------------------------
// Violence: who has committed to it
// ---------------------------------------------------------------------------
const STRIKE = /\b(?:attack|strike|stab|slash|shoot|fire (?:at|on|my|an)|loose (?:an|my)|punch|kick|smite|charge|lunge|swing|tackle|ambush|cut (?:down|his|her|their|its)|slit|kill|hurl|throw (?:my|the|a) (?:dagger|axe|spear|javelin|handaxe|knife|dart)|cast (?:fire|magic missile|burning|chromatic|ray|scorching|eldritch|toll|guiding|sacred|thunder|shatter|sleep|hold|witch|chill|poison|acid|ice|inflict|hex)|roll(?:ing)? initiative|draw (?:first )?blood)\w*\b/i;
const NOT_STRIKE = /\b(?:don(?:'|’)?t|do not|won(?:'|’)?t|not going to|without|instead of|refuse to|rather than|avoid|before they|if they)\b[^.!?]{0,40}$/i;
/** Does the player start it? What they say aloud is only talk; a threat is not a blow. */
export function commitsViolence(action) {
  const text = String(action || '').replace(/"[^"]*"|“[^”]*”/g, ' ');
  const m = text.match(STRIKE);
  return !!m && !NOT_STRIKE.test(text.slice(0, m.index));
}

const LUNGES = /golem|animated|rabid|maddened|zombie|ooze|slime|jelly|pudding|gelatinous|ghoul|skeleton|shambl|stirge|swarm|rat\b|spider|wolf|boar|bear|centipede|beetle|crocodile|snake|carrion|shrieker|mimic/i;
/** Mindless or hungry: it comes on sight. With no stat block its name decides. */
export function lunges(name, block) {
  if (block) {
    if (/ooze|construct/i.test(block.type || '')) return true;
    return mindOf({ stats_json: block }) === 'low';
  }
  return LUNGES.test(String(name || ''));
}

/** The noise of a fight just over, for whoever is close enough to have heard it. Kept by finishFight. */
export async function noteFightNoise(sessionId, characterId) {
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  cfg.fightNoise = { hour: await hourNow(characterId), place: await placeNow(characterId) };
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}
const hourNow = async (characterId) => { try { return absoluteHour(await clockFor(characterId)); } catch { return null; } };
export async function placeNow(characterId) {
  const pc = await dbGet('SELECT campaign_id, current_location FROM characters WHERE id = ?', [characterId]);
  const place = await placeById((await currentChapter(pc?.campaign_id))?.current_place_id);
  return String(place?.name || pc?.current_location || '').toLowerCase() || null;
}
/** Heard it: the same place, inside the hour. */
export async function heardFight(sessionId, characterId) {
  const noise = (safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {}).fightNoise;
  return !!noise && noise.place === await placeNow(characterId) && noise.hour === await hourNow(characterId);
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-REACTION-ROLL (Q32): 2d6 for how they take to the party
// ---------------------------------------------------------------------------
// A roll stands until something changes how they feel (Zach 2026-12-24); time alone does not.
/** How long the reminder beside the player's words stays quiet after a roll, in hours. */
const QUIET_HOURS = 8;

const HOW = {
  hostile: 'HOSTILE: they want a fight or want the party gone, and may start one now',
  unsure: 'UNSURE: wary, weapons near, willing to talk and hear why they should not worry; they do not strike first',
  peaceful: 'NOT LOOKING FOR A FIGHT: they would rather talk, trade, pass by or be left alone; they do not strike first',
};

/** The roll on record for these people at this meeting, or null. */
// "Vosk" and "Captain Vosk", "bandit" and "bandit at the bridge": one meeting, whichever name it was rolled under.
const samePeople = (a, b) => a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
// Somebody on record by name is the same person wherever they are met; "bandits" are only the same
// bandits where they were met before.
async function isNamed(characterId, name) {
  return !!await dbGet(`SELECT 1 AS ok FROM npcs n WHERE (LOWER(n.name) = ? OR LOWER(n.name) LIKE ?)
      AND (EXISTS (SELECT 1 FROM npc_relationships r WHERE r.npc_id = n.id AND r.character_id = ?)
        OR EXISTS (SELECT 1 FROM chapter_people p JOIN characters c ON c.campaign_id = p.campaign_id WHERE p.npc_id = n.id AND c.id = ?))`,
  [name, `% ${name}`, characterId, characterId]);
}
export async function rollOnRecord(sessionId, characterId, who) {
  const want = single(who);
  const rows = await dbAll('SELECT * FROM reaction_rolls WHERE character_id = ? ORDER BY id DESC', [characterId]);
  const named = await isNamed(characterId, want);
  const here = await placeNow(characterId);
  return rows.find((r) => String(r.who).split('|').some((w) => samePeople(w, want)) && (named || r.place == null || r.place === here)) || null;
}

const keepFeeling = async (sessionId, characterId, who, dice, modifier, total, attitude, why) => {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  return dbRun('INSERT INTO reaction_rolls (character_id, campaign_id, session_id, who, dice_json, modifier, total, attitude, hour, place, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [characterId, pc?.campaign_id ?? null, sessionId, who, JSON.stringify(dice), modifier, total, attitude, await hourNow(characterId), await placeNow(characterId), why]);
};

/** Something changed how they feel: it takes the place of what was rolled. */
export async function recordAttitude(sessionId, characterId, who, attitude, why) {
  const names = [...new Set(String(who || '').split(/,| and /).map(single).filter(Boolean))];
  if (names.length) await keepFeeling(sessionId, characterId, names.join('|'), [], 0, 0, attitude, why);
  return names;
}

/** Roll once for this meeting; asked again it answers with the same roll. A good Charisma helps, a poor one does no harm. */
export async function rollReaction(sessionId, characterId, who) {
  const names = [...new Set(String(who || '').split(/,| and /).map(single).filter(Boolean))];
  if (!names.length) return null;
  for (const n of names) { const had = await rollOnRecord(sessionId, characterId, n); if (had) return { ...had, already: true }; }
  const pc = await dbGet('SELECT ability_scores FROM characters WHERE id = ?', [characterId]);
  const cha = Math.max(0, abilityMod(Number(safeParse(pc?.ability_scores, {})?.cha) || 10));
  const dice = roll(6, 2, { reason: `how ${names.join(', ')} take to the party` }).rolls;
  const total = dice[0] + dice[1] + cha;
  const attitude = attitudeFor(total);
  const r = await keepFeeling(sessionId, characterId, names.join('|'), dice, cha, total, attitude, null);
  return { id: Number(r.lastInsertRowid), who: names.join('|'), total, attitude };
}

/** What the DM is told. The dice and the number stay out of it. */
export const attitudeFact = (who, attitude) => `[SYSTEM FACT: the engine rolled how ${who} take to the party on meeting them. They are ${HOW[attitude]}. Play them so, as the people they are, with a reason already true for them. Never mention a roll.]`;

// Told of people who could turn on the party: what they are, or how they hold their weapons.
const ARMED = /\b(?:bandits?|brigands?|thugs?|robbers?|raiders?|smugglers?|mercenar(?:y|ies)|cutthroats?|cultists?|sellswords?|guards?|sentr(?:y|ies)|watchm[ae]n|adventurers?|outlaws?|highwaym[ae]n|poachers?|deserters?|toll|armed (?:m[ae]n|wom[ae]n|strangers?|figures?|riders?)|(?:hands?|palm|fingers) (?:near|on|to|resting on) (?:(?:his|her|their|the|a) )?(?:hilts?|sword|knife|blade|weapon|axe|crossbow)|(?:crossbow|greatsword|cudgel|spear|axe|bow) (?:rests?|lies?|leans?|across|in (?:his|her|their) (?:lap|hands?)))\b/i;

/**
 * Q32 must not hang on the DM remembering one rule among many: when the last
 * reply put such people before the party and nothing is rolled for them, one
 * line beside the player's words asks for it. The DM still judges whether this
 * is a meeting. Empty when a fight is running, one was just fought here, or the
 * dice have spoken for this meeting.
 */
export async function meetingDirective(sessionId, characterId, messages) {
  if (!FEATURE_FLAGS.HOMEBREW_REACTION_ROLL || !characterId) return '';
  const recent = [...(messages || [])].reverse().filter((m) => m.role === 'assistant').slice(0, 3).map((m) => String(m.content));
  const told = recent[0] || '';
  if (!ARMED.test(told.replace(/\[[^\]]*\]/g, ' '))) return '';
  const seq = await getCurrentEncounterSeq(sessionId);
  if (seq && (await getTurnState(sessionId, seq))?.turnOrder?.length) return '';
  if (recent.some((t) => /\[(?:COMBAT_|ENEMY_|ATTACK\b)/.test(t))) return '';
  const now = await hourNow(characterId);
  const rolls = await dbAll('SELECT hour FROM reaction_rolls WHERE session_id = ? AND character_id = ?', [sessionId, characterId]);
  if (rolls.some((r) => r.hour == null || now == null || now - r.hour < QUIET_HOURS)) return '';
  return '[SYSTEM: there are people here who could turn on the party, and the dice have not said how they take to it. If the party is face to face with them now, or comes to be in this reply, and they are strangers whose temper it does not know, tell it up to that moment, write [MEETING: Who="..."] as your LAST sentence and stop before they answer. If it is not such a meeting, pay this no heed. Never speak of this note.]';
}

registerHandler('MEETING', async (parsed, context) => {
  if (!FEATURE_FLAGS.HOMEBREW_REACTION_ROLL || !context?.characterId || !context.sessionId) return null;
  const who = String(parsed?.Who || '').trim();
  const r = await rollReaction(context.sessionId, context.characterId, who);
  if (!r) return { type: 'meeting', success: false, reason: 'MEETING needs Who=' };
  return { type: 'meeting', success: true, who, attitude: r.attitude, already: !!r.already, note: attitudeFact(who, r.attitude) };
});

const CHANGED = { hostile: 'HOSTILE to the party', unsure: 'UNSURE of the party: wary, and they do not strike first', peaceful: 'NOT LOOKING FOR A FIGHT with the party' };
registerHandler('ATTITUDE_CHANGE', async (parsed, context) => {
  if (!FEATURE_FLAGS.HOMEBREW_REACTION_ROLL || !context?.characterId || !context.sessionId) return null;
  const attitude = String(parsed?.Now || '').toLowerCase();
  const who = String(parsed?.Who || '').trim();
  const names = await recordAttitude(context.sessionId, context.characterId, who, attitude, String(parsed?.Why || '').toLowerCase());
  if (!names.length) return { type: 'attitude_change', success: false, reason: 'ATTITUDE_CHANGE needs Who=' };
  return { type: 'attitude_change', success: true, who, attitude, note: `[SYSTEM FACT: from here on ${who} are ${CHANGED[attitude]}, until something changes it again.]` };
});

/**
 * May this COMBAT_START go through? { ok, why } or { hold: true, who, attitude,
 * note }: they could have stopped and talked, and the dice say they do.
 */
export async function gateFightStart({ sessionId, characterId, enemies, action, violent = false, noRoll = null, defending = null, turned = false }) {
  if (!FEATURE_FLAGS.HOMEBREW_REACTION_ROLL) return { ok: true, why: 'off' };
  const seq = await getCurrentEncounterSeq(sessionId);
  if (seq && (await getTurnState(sessionId, seq))?.turnOrder?.length) return { ok: true, why: 'running' };
  const names = [...new Set(parseEnemyStats(String(enemies || '')).map((e) => base(e.name)))];
  if (violent || commitsViolence(action)) {
    await recordAttitude(sessionId, characterId, names.join(', '), 'hostile', 'attacked'); // attacked: that is how they feel now
    return { ok: true, why: 'player' };
  }
  // They act on what they are (Zach 2026-12-24). The engine reads cultists and mindless things
  // itself; the rest is the DM's NoRoll= (charmed, compelled, grudge, summoned, contract, rabid, attacked).
  if (turned) return { ok: true, why: 'turned' };
  if (noRoll) return { ok: true, why: `exempt: ${noRoll}` };
  if (names.some((n) => /cult/i.test(n))) return { ok: true, why: 'cultist' };
  const talkers = [];
  // An animal defending its young can still be warned off, so it is rolled for.
  for (const n of names) if (defending || !lunges(n, await lookupBestiaryFull(n).catch(() => null))) talkers.push(n);
  if (!names.length || talkers.length < names.length) return { ok: true, why: 'lunges' };
  if (await heardFight(sessionId, characterId)) return { ok: true, why: 'heard' };
  for (const n of talkers) {
    const foe = await dbGet("SELECT how_left FROM enemy_records WHERE character_id = ? AND state = 'alive' AND LOWER(name) = ? ORDER BY id DESC LIMIT 1", [characterId, n]);
    if (foe && ['fled', 'active'].includes(foe.how_left)) return { ok: true, why: 'enemies already' };
  }
  const r = await rollReaction(sessionId, characterId, talkers.join(', '));
  if (r.attitude === 'hostile') return { ok: true, why: 'hostile' };
  // Unsure people who have been talked with and still draw have had their reason by then.
  if (r.already && r.attitude === 'unsure' && Number(r.session_id) === Number(sessionId)) return { ok: true, why: 'unsure, and it went badly' };
  return { hold: true, who: talkers.join(' and '), attitude: r.attitude, note: attitudeFact(talkers.join(' and '), r.attitude) };
}

// ---------------------------------------------------------------------------
// Reinforcements (Q26)
// ---------------------------------------------------------------------------
/** Are these people somewhere in the world already: on a record, or told of before this fight? */
async function onRecord(sessionId, characterId, who) {
  const want = single(who).split(' ').pop();
  if (!want) return false;
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const like = `%${want}%`;
  if (await dbGet("SELECT 1 AS ok FROM enemy_records WHERE character_id = ? AND state = 'alive' AND LOWER(name) LIKE ?", [characterId, like])) return true;
  const chapter = await currentChapter(pc?.campaign_id);
  if (chapter && (await peopleInChapter(chapter.id)).some((p) => p.state === 'alive' && String(p.name).toLowerCase().includes(want))) return true;
  if (await dbGet("SELECT 1 AS ok FROM npc_relationships r JOIN npcs n ON n.id = r.npc_id WHERE r.character_id = ? AND COALESCE(n.lifecycle_status, 'alive') = 'alive' AND LOWER(n.name) LIKE ?", [characterId, like])) return true;
  const row = await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sessionId]);
  const told = (safeParse(row?.messages, []) || []).filter((m) => m.role === 'assistant').map((m) => String(m.content));
  // What was told before the fight began: the reply that opened it included.
  const opened = told.map((t) => /\[COMBAT_START\b/.test(t)).lastIndexOf(true);
  return told.slice(0, opened < 0 ? told.length : opened + 1).some((t) => t.replace(/\[[^\]]*\]/g, ' ').toLowerCase().includes(want));
}

registerHandler('ALARM_RAISED', async (parsed, context) => {
  if (!context?.sessionId) return null;
  const no = (reason) => ({ type: 'alarm', success: false, reason });
  const seq = await getCurrentEncounterSeq(context.sessionId);
  const state = seq ? await getTurnState(context.sessionId, seq) : null;
  if (!state) return no('no fight is running');
  const who = String(parsed?.Who || '').trim();
  const by = await dbGet("SELECT id, name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' AND LOWER(name) = ?", [context.sessionId, seq, String(parsed?.By || '').trim().toLowerCase()]);
  if (!by) return no('ALARM_RAISED needs By= somebody still in this fight');
  if (!who || !await onRecord(context.sessionId, context.characterId, who)) return no(`nobody called ${who || 'that'} has been told of here, so nobody is there to come`);
  await changeFacts(context.sessionId, seq, (f) => { f.called = { by: by.id, byName: by.name, who, round: state.round, warned: false }; });
  const say = `${by.name} is calling for ${who}. Somebody has to stop that call, or they will come.`;
  await queueAnnouncement(context.sessionId, seq, { key: 'alarm', say, fact: `${by.name} is calling for ${who}. They are not here yet, and stopping ${by.name} before the player's turn is over stops the call.`, need: ['call|shout|horn|bell|whistle|alarm|cry|yell'] });
  return { type: 'alarm', success: true, by: by.name, who };
});

/** The player's turn is over: they knew, and had their chance. If the caller is out of it, nobody comes. */
export async function settleAlarm(sessionId, seq) {
  const called = (await readFacts(sessionId, seq)).called;
  if (!called || called.warned) return null;
  const up = await dbGet("SELECT 1 AS ok FROM combat_enemies WHERE id = ? AND status = 'active'", [called.by]);
  await changeFacts(sessionId, seq, (f) => { if (up) f.called.warned = true; else delete f.called; });
  if (!up) await queueAnnouncement(sessionId, seq, { key: 'alarm_stopped', say: `The call for ${called.who} dies with ${called.byName}'s part in this fight. Nobody is coming.`, fact: `the call for ${called.who} was stopped; nobody comes`, need: ['nobody|no one|call|answer'] });
  return { stopped: !up, who: called.who };
}

/** May anybody join the running fight? Null when they may, else why not. */
export async function gateReinforcements(sessionId, seq) {
  const called = (await readFacts(sessionId, seq)).called;
  if (!called) return 'nobody was called where the player could see or hear it: ALARM_RAISED comes first, and the player gets a turn to stop it';
  if (!called.warned) return `the call for ${called.who} only just went out: the player has not had a turn to stop it`;
  return null;
}
export const alarmAnswered = (sessionId, seq) => changeFacts(sessionId, seq, (f) => { delete f.called; });

export default { commitsViolence, lunges, noteFightNoise, rollReaction, rollOnRecord, recordAttitude, gateFightStart, settleAlarm, gateReinforcements, alarmAnswered, attitudeFact };
