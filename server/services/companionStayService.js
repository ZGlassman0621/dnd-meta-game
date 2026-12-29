/**
 * Staying and leaving (companions-systems-review CQ3, CQ4; Zach 2026-12-28).
 *
 * Nobody walks out of nowhere. What is wrong between somebody and the hero is written down with its cause
 * (a strain). It shows, in play, as the person they are: a blunt one says it, a quiet one goes distant (a
 * sign). Only when there is cause enough, and it has been seen often enough, can they go. Talking the cause
 * through takes it away again. The engine holds the count; the DM plays the person.
 *
 *   cause enough   the weight of what is open reaches LEAVE_AT, and more for somebody who is close
 *   seen enough    at least two signs, on different occasions, and more for somebody who is close
 *   never          while a fight is on. Breaking and running from a fight is morale (moraleService): it is
 *                  kept with the fight, it is no departure, and whoever ran is of the company still.
 *
 * The one exception (Zach, 2026-12-28): what somebody wants for themselves can call them away. No grievance
 * is needed and nothing said turns it. It is still shown first, it still never happens in a fight, and they can
 * come back once it is seen to.
 *
 * Betrayal needs less warning and never none: the agenda has to be on record, and something of it to have
 * been seen. Somebody who has gone is a person still, with their gear, their level and their feelings, and
 * can be asked again (recruitmentService).
 *
 * HOMEBREW (Zach's rulings). The numbers are DEFAULTS AWAITING ZACH.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { restsOn } from './socialCheckService.js';
import { runningFight } from './companionDeathService.js';
import { goalOf, knownBy } from './companionGoalService.js';
import { stripMarkers } from './markerStrip.js';
import { COLD, cfgOf, clean, companyOf, forVoices, heroOf, kindOf, no, overlapOf, personNamed, regardOf, saidLately, setCfg, sharedWords, today, turnOf } from './companyRecordService.js';

export const LEAVE_AT = 4;
export const SIGNS = 2;
/** Messages between one sign and the next that counts: two exchanges. */
export const SIGN_GAP = 4;
export const WEIGHTS = { light: 1, serious: 2, grave: 3 };
export const STRAIN_KINDS = ['promise', 'values', 'treatment', 'danger', 'goal', 'love', 'duty', 'share', 'terms'];

const campaignOf = async (characterId) => (await heroOf(characterId))?.campaign_id ?? null;

/** Write down a cause. The same cause is written once. Returns the row's id, or null. */
export async function addStrain({ characterId, npcId, kind, cause, weight = 1, sessionId = null }) {
  const text = clean(cause, 240);
  if (text.length < 6) return null;
  const open = await dbAll("SELECT id, cause FROM companion_strains WHERE character_id = ? AND npc_id = ? AND state = 'open'", [characterId, npcId]);
  if (open.some((s) => s.cause.toLowerCase() === text.toLowerCase() || (overlapOf(s.cause, text) >= 0.6 && overlapOf(text, s.cause) >= 0.6))) return null;
  const campaignId = await campaignOf(characterId);
  return Number((await dbRun('INSERT INTO companion_strains (campaign_id, character_id, npc_id, kind, cause, weight, session_id, game_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [campaignId, characterId, npcId, kind, text, Math.max(1, Math.min(3, weight)), sessionId, await today(campaignId)])).lastInsertRowid);
}

const PROMISE_WEIGHT = { trivial: 1, moderate: 2, major: 3, critical: 3 };
/** A promise of the player's, broken, is a cause when it was made to one of the company. */
export async function strainFromPromise(characterId, npcId, promise, weight = 'moderate') {
  if (!(await companyOf(characterId)).some((c) => Number(c.npc_id) === Number(npcId))) return null;
  return addStrain({ characterId, npcId, kind: 'promise', weight: PROMISE_WEIGHT[weight] || 2, cause: `the player promised them something and did not do it: ${promise || 'their word'}` });
}

const FAMILIAR = { friendly: 1, allied: 1, devoted: 2 };
/** How things stand with one of the company: what is open, how much it weighs, what has been shown, what it would take. */
export async function standingOf(characterId, npcId) {
  const strains = await dbAll("SELECT * FROM companion_strains WHERE character_id = ? AND npc_id = ? AND state = 'open' ORDER BY weight DESC, id", [characterId, npcId]);
  const shown = await dbAll("SELECT * FROM companion_signs WHERE character_id = ? AND npc_id = ? AND state = 'shown' ORDER BY id", [characterId, npcId]);
  const signs = shown.filter((s) => s.about === 'strain');
  const regard = await regardOf(characterId, npcId);
  const bound = await dbGet("SELECT 1 AS ok FROM relationship_ties WHERE character_id = ? AND state = 'open' AND kind IN ('partners', 'betrothed', 'married') AND ((a_who = 'pc' AND b_who = ?) OR (b_who = 'pc' AND a_who = ?))", [characterId, String(npcId), String(npcId)]);
  const close = Math.max(FAMILIAR[regard.label] || 0, bound ? 2 : 0);
  const weight = strains.reduce((n, s) => n + Number(s.weight), 0) + (strains.length && COLD.includes(regard.label) ? 1 : 0);
  const needWeight = LEAVE_AT + close; const needSigns = SIGNS + close;
  return { strains, signs, hinted: shown.length, last: shown.at(-1) || null, regard, weight, needWeight, needSigns, near: weight >= needWeight - 1, ready: strains.length > 0 && weight >= needWeight && signs.length >= needSigns };
}

/** Why somebody who went after their own quest is down as gone. It says nothing of what for. */
export const QUEST_REASON = 'left to see to something of their own';
/** What is calling one of them away: the goal, with what the player has been shown of it. Null when nothing is. */
export async function callOf(characterId, npcId) {
  const goal = await goalOf(characterId, npcId);
  return goal?.call_why ? { goal, why: goal.call_why, signs: goal.callSigns, ready: goal.callSigns.length >= SIGNS } : null;
}
const PULLED = ['has their mind somewhere down the road: checks their gear, asks how far a place is, goes quiet in the middle of something', 'says aloud that they are going to have to leave to see to something of their own, and that no argument will change it'];
const sameMoment = (last, sessionId, day, turn) => !!last && Number(last.session_id) === Number(sessionId) && last.game_day === day && turn - Number(last.turn_index) < SIGN_GAP;

// ── What shows ─────────────────────────────────────────────────────────────
const HOW = {
  blunt: ['says straight out, in a sentence, what is bothering them', 'has it out with the player: what was done, and what it is to them', 'says in so many words that they will not go on like this'],
  proud: ['goes stiff and formal, and answers a shade too politely', 'says coldly that they expected better, and of what', 'tells the player, with their head up, that they are thinking of going their own way'],
  frightened: ['is jumpy and keeps close to the way out, and does not hide it well', 'asks the player, low, whether it has to be like this', 'says shakily that they do not know how much longer they can do this'],
  quiet: ['answers in a word or two, and sits apart', 'starts to say something and lets it drop, and the player can see there is something', 'asks to speak to the player alone, and says at last that they may not stay'],
};
/** What anybody could see of it, whoever has the word. */
const APART = 'short with the player where they are easy with the others, a little farther off than they need to be, not quite meeting their eye';
/** What this sign should be: plainer each time, and the last ones said aloud. Pure. */
export const signFor = (kind, shown, needed) => HOW[kind][shown >= needed - 1 ? 2 : shown > 0 ? 1 : 0];

/**
 * Whose trouble shows this turn: one of them at most, the heaviest first, never twice within a few
 * exchanges. '' when nobody's does. A cause the player has not learned is the DM's alone.
 */
export async function signDirective(characterId, sessionId, voices = null) {
  if (!sessionId || await runningFight(sessionId)) return '';
  const turn = await turnOf(sessionId); const day = await today(await campaignOf(characterId));
  const due = [];
  for (const c of await companyOf(characterId, ['active'])) {
    const call = await callOf(characterId, c.npc_id);
    if (call && !call.ready) {
      // The last of it is said aloud, and waits for a turn of their own.
      if (!sameMoment(call.signs.at(-1), sessionId, day, turn) && (forVoices(voices, [c.npc_id]) || !call.signs.length)) due.push({ c, call, s: { weight: LEAVE_AT, signs: call.signs } });
      continue;
    }
    const s = await standingOf(characterId, c.npc_id);
    // Somebody else's turn: it can be seen on them. The last sign is said aloud, and waits for a turn of their own.
    if (!forVoices(voices, [c.npc_id]) && s.signs.length >= s.needSigns - 1) continue;
    if (!s.strains.length || (s.ready && s.signs.length > s.needSigns)) continue;
    const last = s.signs.at(-1);
    if (last && Number(last.session_id) === Number(sessionId) && last.game_day === day && turn - Number(last.turn_index) < SIGN_GAP) continue;
    due.push({ c, s });
  }
  const one = due.sort((a, b) => b.s.weight - a.s.weight || a.s.signs.length - b.s.signs.length || a.c.id - b.c.id)[0];
  if (!one) return '';
  await setCfg(sessionId, '$.signDue', { npcId: Number(one.c.npc_id), turn, about: one.call ? 'quest' : 'strain' });
  const { c, s, call } = one;
  const mark = `In the same reply write [COMPANION_SIGN: Who="${c.name}" What="your own sentence that shows it, copied"].`;
  if (call) {
    if (!forVoices(voices, [c.npc_id])) return `[ENGINE, yours only: this turn it can be seen, once and in passing, that ${c.name}'s mind is elsewhere: looking off down the road, going through their kit. Nobody says why, and nobody remarks on it. ${mark}]`;
    return `[ENGINE, yours only: something of ${c.name}'s own is calling them away (${call.why}). It is no quarrel with the player, and nothing anybody says will turn it. It shows this turn, once: ${c.name} ${PULLED[Math.min(call.signs.length, 1)]}. The player has to be able to notice it, and nobody leaves over it now.${knownBy(call.goal) ? '' : ' What it is for is theirs to tell: it is not named here.'} ${mark}]`;
  }
  // Whoever speaks this turn has not been told why, so the why is not on the page.
  if (!forVoices(voices, [c.npc_id])) return `[ENGINE, yours only: this turn it can be seen, once and in passing, that ${c.name} is not at ease with the player's character: ${APART}. Nobody says why, and nobody remarks on it. ${mark}]`;
  const secret = s.strains.some((x) => x.kind === 'goal');
  return `[ENGINE, yours only: something is wrong between ${c.name} and the player's character: ${s.strains.map((x) => x.cause).join('; ')}. It shows this turn, once, where it fits what is going on. As the person they are, ${c.name} ${signFor(kindOf(c), s.signs.length, s.needSigns)}. The player has to be able to notice it. Nobody explains it for them, and nobody leaves over it now.${secret ? ` What ${c.name} wants for themselves is theirs to tell: it is not named here.` : ''} ${mark}]`;
}

/** [COMPANION_SIGN: Who= What=]: it counts only when it is in the words the player reads. */
registerHandler('COMPANION_SIGN', async (parsed, context) => {
  if (!context?.characterId || !context.sessionId) return null;
  const p = await personNamed(context.characterId, parsed.Who);
  if (!p?.companion) return no('companion_sign', `nobody in the company is called ${clean(parsed.Who, 60)}`);
  const s = await standingOf(context.characterId, p.npcId);
  const call = await callOf(context.characterId, p.npcId);
  const due = (await cfgOf(context.sessionId)).signDue;
  // Asked for as one thing or the other, it is that. Out of the blue, a quarrel on record comes first.
  const quest = !!call && ((Number(due?.npcId) === Number(p.npcId) && due.about === 'quest') || !s.strains.length);
  const about = quest ? 'quest' : s.strains.length ? 'strain' : 'agenda';
  if (about === 'agenda' && !(await agendaOf(p.npcId))) return no('companion_sign', `nothing on record is wrong between ${p.name} and the player`);
  const told = stripMarkers(context.narrative || '');
  const what = clean(parsed.What, 200);
  const turn = await turnOf(context.sessionId);
  // Asked for this turn by the engine, it only has to be about the same thing. Out of the blue, it has to be there in so many words.
  const asked = Number(due?.npcId) === Number(p.npcId) && turn - Number(due.turn) < SIGN_GAP;
  const there = asked ? sharedWords(what, told, p.name) >= 1 : overlapOf(what, told) >= 0.4;
  if (!told.toLowerCase().includes(p.name.split(/\s+/)[0].toLowerCase()) || !there) return no('companion_sign', 'the player was not shown it');
  const campaignId = await campaignOf(context.characterId); const day = await today(campaignId);
  if (sameMoment(quest ? call.signs.at(-1) : s.last, context.sessionId, day, turn)) return no('companion_sign', 'it is the same moment still');
  if (quest) {
    const signs = [...call.signs, { what, session_id: context.sessionId, turn_index: turn, game_day: day }];
    await dbRun('UPDATE companion_goals SET call_signs = ? WHERE id = ?', [JSON.stringify(signs), call.goal.id]);
    return { type: 'companion_sign', success: true, house: true, person: p.name, shown: signs.length, about };
  }
  await dbRun('INSERT INTO companion_signs (campaign_id, character_id, npc_id, what, about, plain, session_id, turn_index, game_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [campaignId, context.characterId, p.npcId, what, about, s.signs.length > 0 ? 1 : 0, context.sessionId, turn, day]);
  return { type: 'companion_sign', success: true, house: true, person: p.name, shown: s.signs.length + (about === 'strain' ? 1 : 0), about };
});

/** [COMPANION_STRAIN: Who= Cause= Kind= Weight="light|serious|grave"], and Do="eased" Id= How= when it has been put right. */
registerHandler('COMPANION_STRAIN', async (parsed, context) => {
  if (!context?.characterId) return null;
  const p = await personNamed(context.characterId, parsed.Who);
  if (!p?.companion) return no('companion_strain', `nobody in the company is called ${clean(parsed.Who, 60)}`);
  if (String(parsed.Do || '').toLowerCase() === 'eased') {
    const row = await dbGet("SELECT * FROM companion_strains WHERE id = ? AND character_id = ? AND npc_id = ? AND state = 'open'", [Number(parsed.Id) || -1, context.characterId, p.npcId])
      || (parsed.Id ? null : await dbGet("SELECT * FROM companion_strains WHERE character_id = ? AND npc_id = ? AND state = 'open' ORDER BY id DESC LIMIT 1", [context.characterId, p.npcId]));
    if (!row) return no('companion_strain', `nothing open between ${p.name} and the player has that number`);
    const how = clean(parsed.How || parsed.Cause, 200);
    if (how.length < 8) return no('companion_strain', 'say in How= what put it right');
    // It is put right by what the player did or said, never by the DM's good will.
    const said = await saidLately(context.sessionId, context.playerAction || '');
    if (!restsOn(how, said) && !(sharedWords(how, said, p.name) >= 2 && sharedWords(row.cause, said, p.name) >= 1)) return no('companion_strain', 'How= has to be something the player just did or said');
    await easeStrain(row.id, how);
    // One talk can put more than one thing right.
    for (const s of (await standingOf(context.characterId, p.npcId)).strains) if (overlapOf(s.cause, how) >= 0.4 && sharedWords(s.cause, said, p.name) >= 1) await easeStrain(s.id, how);
    return { type: 'companion_strain', success: true, house: true, eased: true, person: p.name, cause: row.cause };
  }
  const id = await addStrain({ characterId: context.characterId, npcId: p.npcId, kind: STRAIN_KINDS.includes(parsed.Kind) ? parsed.Kind : 'treatment', cause: parsed.Cause, weight: WEIGHTS[parsed.Weight] || 1, sessionId: context.sessionId ?? null });
  return id ? { type: 'companion_strain', success: true, house: true, id, person: p.name } : no('companion_strain', 'that is written down already, or says nothing');
});

export async function easeStrain(id, how) {
  const row = await dbGet('SELECT * FROM companion_strains WHERE id = ?', [id]);
  if (!row || row.state !== 'open') return false;
  await dbRun("UPDATE companion_strains SET state = 'eased', eased_day = ?, eased_how = ? WHERE id = ?", [await today(row.campaign_id), clean(how, 200), id]);
  // All of it put right: what was shown of it is behind them, and the count begins again.
  if (!(await dbGet("SELECT 1 AS ok FROM companion_strains WHERE character_id = ? AND npc_id = ? AND state = 'open'", [row.character_id, row.npc_id]))) {
    await dbRun("UPDATE companion_signs SET state = 'past' WHERE character_id = ? AND npc_id = ? AND state = 'shown'", [row.character_id, row.npc_id]);
  }
  return true;
}

// ── Terms ──────────────────────────────────────────────────────────────────
export async function addTerm({ characterId, npcId, askId = null, side, text, days = null }) {
  const campaignId = await campaignOf(characterId); const day = await today(campaignId);
  const words2 = clean(text, 240);
  if (words2.length < 4) return null;
  return Number((await dbRun('INSERT INTO companion_terms (campaign_id, character_id, npc_id, ask_id, side, text, due_day, game_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [campaignId, characterId, npcId, askId, side, words2, day != null && Number(days) > 0 ? day + Math.min(365, Math.trunc(Number(days))) : null, day])).lastInsertRowid);
}

/** Kept, broken or run out. On a yes, a condition broken is a cause, and one kept is worth something. */
export async function settleTerm(term, state, how = null, sessionId = null) {
  const did = await dbRun("UPDATE companion_terms SET state = ?, settled_day = ?, how = ? WHERE id = ? AND state = 'open'", [state, await today(term.campaign_id), how, term.id]);
  if (!Number(did.changes)) return false;
  const { adjustDisposition, adjustTrust } = await import('./npcRelationshipService.js');
  if (state === 'kept') await adjustTrust(term.character_id, term.npc_id, 5);
  else if (term.side === 'after') {
    await addStrain({ characterId: term.character_id, npcId: term.npc_id, kind: 'terms', weight: 2, sessionId, cause: `they came on a condition, and it was ${state === 'broken' ? 'broken' : 'not met in time'}: ${term.text}` });
    await adjustDisposition(term.character_id, term.npc_id, -5, `a condition not kept: ${term.text}`.slice(0, 160));
  }
  return true;
}

/** Conditions whose day has passed. */
export async function lapseTerms(characterId, sessionId = null) {
  const day = await today(await campaignOf(characterId));
  if (day == null) return 0;
  let n = 0;
  for (const t of await dbAll("SELECT * FROM companion_terms WHERE character_id = ? AND state = 'open' AND due_day IS NOT NULL AND due_day < ?", [characterId, day])) if (await settleTerm(t, 'expired', 'the day passed', sessionId)) n++;
  return n;
}

registerHandler('COMPANION_TERMS', async (parsed, context) => {
  if (!context?.characterId) return null;
  const p = await personNamed(context.characterId, parsed.Who);
  if (!p?.npcId) return no('companion_terms', `nobody called ${clean(parsed.Who, 60)} is on record`);
  const how = String(parsed.How || '').toLowerCase();
  if (parsed.Id == null) {
    if (!p.companion) return no('companion_terms', 'only somebody in the company sets new terms this way');
    const id = await addTerm({ characterId: context.characterId, npcId: p.npcId, side: 'after', text: parsed.Terms, days: parsed.Days });
    return id ? { type: 'companion_terms', success: true, house: true, id, person: p.name } : no('companion_terms', 'say what the condition is in Terms=');
  }
  const row = await dbGet("SELECT * FROM companion_terms WHERE id = ? AND character_id = ? AND npc_id = ? AND state = 'open'", [Number(parsed.Id), context.characterId, p.npcId]);
  if (!row) return no('companion_terms', `no open condition of ${p.name}'s has that number`);
  await settleTerm(row, how === 'broken' ? 'broken' : 'kept', clean(parsed.Why, 200) || null, context.sessionId ?? null);
  return { type: 'companion_terms', success: true, house: true, person: p.name, how: how === 'broken' ? 'broken' : 'kept', terms: row.text };
});

// ── Going ──────────────────────────────────────────────────────────────────
/** Has somebody a purpose of their own on record? What it is stays here: it is never put in a prompt. */
const agendaOf = async (npcId) => {
  const n = await dbGet('SELECT complexity_tier, hidden_agenda FROM npcs WHERE id = ?', [npcId]);
  const said = safeParse(n?.hidden_agenda, null)?.description;
  return !!(n?.complexity_tier && n.complexity_tier !== 'surface' && said && said !== 'none');
};

/** Why somebody cannot leave now, or null when they can. how: leaves | quest | betrays | sent. Reads only. */
export async function leavingRefused({ characterId, sessionId, npcId, name, how, said = '', because = '' }) {
  if (sessionId && await runningFight(sessionId)) return `a fight is on, and ${name} does not leave the company in the middle of it. Somebody whose nerve goes may run from the fight; that is not leaving, and the engine says when it happens`;
  if (how === 'sent') return restsOn(because, said) ? null : `the player has not told ${name} to go`;
  const call = how === 'betrays' ? null : await callOf(characterId, npcId);
  if (call?.ready) return null;
  if (how === 'quest') return call ? `the player has not been shown enough of it yet (${call.signs.length} of ${SIGNS}): ${name} stays for now, and it shows` : `nothing on record is calling ${name} away`;
  const s = await standingOf(characterId, npcId);
  if (how === 'betrays') {
    if (!(await agendaOf(npcId))) return `${name} has no such purpose on record, and nobody turns traitor out of nowhere`;
    return s.hinted ? null : `nothing of what ${name} is really about has been there for the player to see yet`;
  }
  if (!s.strains.length) return `${name} has no cause on record to leave`;
  if (s.weight < s.needWeight) return `what is wrong is not yet enough to make ${name} leave: they are unhappy, and they stay`;
  if (s.signs.length < s.needSigns) return `the player has not been shown enough of it yet (${s.signs.length} of ${s.needSigns}): ${name} stays for now, and it shows`;
  return null;
}

/** They are gone from the company, and are a person in the world still. */
export async function partWays({ characterId, companion, why, where = null }) {
  const npcId = Number(companion.npc_id);
  const hero = await heroOf(characterId);
  const at = clean(where, 120) || hero.current_location || null;
  await dbRun("UPDATE companions SET status = 'departed', dismissed_at = CURRENT_TIMESTAMP, dismissed_reason = ?, whereabouts = ?, absent_why = NULL WHERE id = ?", [clean(why, 240), at, companion.id]);
  await dbRun("UPDATE npcs SET campaign_availability = 'companion', current_location = COALESCE(?, current_location) WHERE id = ?", [at, npcId]);
  // In a chapter they are one of its people again, where they were left or went.
  const chapter = hero.campaign_id ? await dbGet("SELECT id, current_place_id FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [hero.campaign_id]) : null;
  if (chapter) {
    const place = where ? await dbGet('SELECT id FROM chapter_places WHERE chapter_id = ? AND LOWER(name) = LOWER(?)', [chapter.id, clean(where, 120)]) : null;
    const row = await dbGet('SELECT id FROM chapter_people WHERE chapter_id = ? AND npc_id = ?', [chapter.id, npcId]);
    // Said where they went: there, or nowhere of the chapter. Not said: they are where the party left them.
    const placeId = place?.id ?? (where ? null : chapter.current_place_id ?? null);
    if (row) await dbRun('UPDATE chapter_people SET place_id = ? WHERE id = ?', [placeId, row.id]);
    else await dbRun("INSERT INTO chapter_people (campaign_id, chapter_id, npc_id, slot_id, name, role, place_id) VALUES (?, ?, ?, ?, ?, 'companion_candidate', ?)", [hero.campaign_id, chapter.id, npcId, `left${companion.id}`, companion.name, placeId]);
  }
  await dbRun("UPDATE companion_terms SET state = 'past' WHERE character_id = ? AND npc_id = ? AND state = 'open'", [characterId, npcId]);
  const { onCompanionDismissed } = await import('./narrativeIntegration.js');
  await onCompanionDismissed({ ...companion, dismissed_reason: why }, hero).catch((e) => console.error('[company] the parting was not passed on (non-fatal):', e.message));
  return { at };
}

/** [COMPANION_LEAVES: Who= How="leaves|quest|betrays|sent" Why= Where= Because="the player's words, when they were sent"]. */
registerHandler('COMPANION_LEAVES', async (parsed, context) => {
  if (!context?.characterId) return null;
  const p = await personNamed(context.characterId, parsed.Who);
  if (!p?.companion) return no('companion_leaves', `nobody in the company is called ${clean(parsed.Who, 60)}`);
  let how = ['quest', 'betrays', 'sent'].includes(parsed.How) ? parsed.How : 'leaves';
  const reason = await leavingRefused({ characterId: context.characterId, sessionId: context.sessionId, npcId: p.npcId, name: p.name, how, said: await saidLately(context.sessionId, context.playerAction || ''), because: parsed.Because || parsed.Why });
  if (reason) return { type: 'companion_leaves', success: false, house: true, person: p.name, reason, why: `${p.name} has not left the company: ${reason}` };
  const standing = await standingOf(context.characterId, p.npcId);
  if (how === 'leaves' && !standing.ready && (await callOf(context.characterId, p.npcId))?.ready) how = 'quest';
  // What calls them is not for the record the player's side reads: the DM's words for it are not kept.
  const why = how === 'quest' ? QUEST_REASON : clean(parsed.Why, 240) || standing.strains.map((s) => s.cause).join('; ');
  await partWays({ characterId: context.characterId, companion: p.companion, why, where: parsed.Where });
  return { type: 'companion_leaves', success: true, house: true, person: p.name, how, fact: `${p.name} has left the company${how === 'sent' ? ', because the player asked them to' : how === 'betrays' ? ', and has turned on it' : ''}. They took what is theirs. They are a person in the world still, and could be met again.` };
});

/** The sentences that send somebody off for good, taken out: in a fight nobody leaves, and there is no writing a turn again. */
export function withoutDepartures(reply, company) {
  let out = String(reply || '');
  for (const s of out.match(/[^.!?\n]+[.!?]+["”]?/g) || []) if (toldAsGone(s, company).length) out = out.replace(s, '');
  return out.replace(/ {2,}/g, ' ').trim();
}
const GONE = 'leaves? (?:the )?(?:party|company|group|you) for good|leaves? the (?:party|company) (?:behind|and)|quits? the (?:party|company)|parts? ways with (?:you|the party)|walks? (?:out|away) (?:on you|for good|and does not (?:come|look) back)|will not be (?:coming|travell?ing) (?:with you )?any (?:further|longer)|deserts? (?:you|the party)|is gone for good|abandons? (?:you|the party)';
/** For the DM: what is open between them and the hero, the conditions they came on, what they hide, and who has gone. */
export async function standingLines(characterId, { voices = null } = {}) {
  const out = []; const hero = await heroOf(characterId); const day = await today(hero?.campaign_id);
  for (const c of await companyOf(characterId)) {
    const s = await standingOf(characterId, c.npc_id);
    const call = forVoices(voices, [c.npc_id]) && await callOf(characterId, c.npc_id);
    if (call) out.push(`${c.name} is being called away by something of their own (${call.why}). Nothing the player says turns it, and you do not let talk turn it. ${call.ready ? `It has been there to see: when a quiet moment comes, they go: [COMPANION_LEAVES: Who="${c.name}" How="quest" Where="..."].` : 'They stay until the player has seen it coming.'}`);
    if (s.strains.length && forVoices(voices, [c.npc_id])) {
      out.push(`Between ${c.name} and the player (yours only): ${s.strains.map((x) => `(${x.id}) ${x.cause}`).join('; ')}. ${s.ready
        ? `${c.name} has had enough, and it has been there to see: when a quiet moment comes and nothing the player says turns it, they may go: [COMPANION_LEAVES: Who="${c.name}" How="leaves" Why="..." Where="..."].` : `${c.name} is unhappy and stays.`} Put right by what the player does or says: [COMPANION_STRAIN: Who="${c.name}" Do="eased" Id=${s.strains[0].id} How="what the player did"].`);
    }
    const hides = forVoices(voices, [c.npc_id]) && await agendaOf(c.npc_id);
    if (hides) out.push(`${c.name} has a purpose of their own that they keep from the player. The engine has it on record and you have not been told what it is: never say, guess or make up what. It shows only as a thing a watchful player could notice and not explain: a question turned aside, a place avoided, an hour nobody can account for. ${s.hinted ? `Should it come to their turning on the party: [COMPANION_LEAVES: Who="${c.name}" How="betrays" Why="..."].` : `Before anything could ever come of it the player has to have had something to notice: [COMPANION_SIGN: Who="${c.name}" What="what the player saw, from your own telling"].`}`);
    for (const t of await dbAll("SELECT * FROM companion_terms WHERE character_id = ? AND npc_id = ? AND side = 'after' AND state = 'open'", [characterId, c.npc_id])) {
      out.push(`${c.name} came on a condition: ${t.text}${t.due_day != null && day != null ? ` (${t.due_day - day} days left)` : ''}. When it is kept or broken: [COMPANION_TERMS: Who="${c.name}" Id=${t.id} How="kept"].`);
    }
  }
  // Gone on their own quest, and not to be had back until it is seen to.
  for (const g of await dbAll(`SELECT n.name, c.npc_id, c.whereabouts, c.dismissed_reason FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'departed'
      AND COALESCE(n.lifecycle_status, 'alive') = 'alive' ORDER BY c.dismissed_at DESC`, [characterId])) {
    const call = g.dismissed_reason === QUEST_REASON && await callOf(characterId, g.npc_id);
    if (call) out.push(`${g.name} left the company to see to something of their own (${call.why})${g.whereabouts ? `, last known at ${g.whereabouts}` : ''}. They can come back once it is done or has come to nothing, and not before: [COMPANION_GOAL: Who="${g.name}" Do="achieved" Why="what came of it"].`);
  }
  for (const g of await dbAll(`SELECT n.name, c.npc_id, c.dismissed_reason, c.whereabouts FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'departed'
      AND COALESCE(n.lifecycle_status, 'alive') = 'alive' ORDER BY c.dismissed_at DESC LIMIT 3`, [characterId])) {
    if (g.dismissed_reason === QUEST_REASON && await callOf(characterId, g.npc_id)) continue;
    out.push(`${g.name} travelled with the player and has left (${g.dismissed_reason || 'they parted'})${g.whereabouts ? `, last known at ${g.whereabouts}` : ''}. They are not in the company. Met again, they remember all of it.`);
  }
  return out;
}

/** Somebody of the company told as gone for good, with nothing written of it. Their names. Pure. */
export function toldAsGone(reply, company) {
  const text = stripMarkers(String(reply || ''));
  if (/\[COMPANION_LEAVES\b/i.test(String(reply || ''))) return [];
  return company.filter((c) => new RegExp(`(?<![\\w])${c.name.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^.!?"“”]{0,60}\\b(?:${GONE})`, 'i').test(text)).map((c) => c.name);
}

/**
 * Before a reply is read: does it send somebody away the engine would not let go? The words to
 * write it again by, or null.
 */
export async function departureRefused({ characterId, sessionId, reply, action }) {
  const company = await companyOf(characterId);
  if (!company.length) return null;
  const { validateDmMarkers } = await import('./markerSchemas.js');
  const got = [validateDmMarkers(reply).validByKey?.COMPANION_LEAVES || []].flat();
  const said = await saidLately(sessionId, action);
  for (const m of got) {
    const p = await personNamed(characterId, m.Who);
    if (!p?.companion) continue;
    const reason = await leavingRefused({ characterId, sessionId, npcId: p.npcId, name: p.name, how: m.How || 'leaves', said, because: m.Because || m.Why });
    if (reason) return `[SYSTEM FACT: ${p.name} does not leave the company now: ${reason}.]`;
  }
  const gone = toldAsGone(reply, company);
  if (!gone.length) return null;
  const c = company.find((x) => x.name === gone[0]);
  const reason = await leavingRefused({ characterId, sessionId, npcId: c.npc_id, name: c.name, how: 'leaves', said });
  return reason ? `[SYSTEM FACT: ${c.name} does not leave the company now: ${reason}.]` : `[SYSTEM FACT: ${c.name} may go. If they do, the reply that tells it carries [COMPANION_LEAVES: Who="${c.name}" How="leaves" Why="..."].]`;
}

export default { addStrain, callOf, standingOf, standingLines, signDirective, lapseTerms, partWays, departureRefused, toldAsGone, withoutDepartures };
