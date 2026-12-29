/**
 * How a secret comes out (docs/pm/campaign-secrets-knowledge, 2026-11-30). Always an
 * engine event, never because the model decided to tell:
 *
 *   told       the player presses somebody who knows, about the subject they avoid, after
 *              the party has turned that person's key (secretKeyService: trust, pressure or
 *              time), and the player's own roll beats them. Without the key no roll is called.
 *   confessed  the holder's stated condition is met (the job they gave is done) and
 *              the player is there
 *   evidence   the player finds it: a search of the place it is in, or the item
 *   deathbed   the holder dies with the player there, and theirs is that kind
 *
 * A reveal unlocks the payload for whoever is present, and for nobody else. A failed
 * press is an event too: they know the player is asking, and grow harder to move.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { NOTHING_THERE, resistance, speaksOf } from './campaignBuilder/masks.js';
import { recordEvent, recordSecretSurfaced } from './campaignLedgerService.js';
import { ASKS_THE_DM, PC, factsOf, learn, presence, spokenTo } from './campaignKnowledgeService.js';
import { revealedTexts, unlock } from './campaignPayloadService.js';
import { getClock } from './scheduleService.js';
import { getPendingRoll, requestPcRoll } from './rollRequestService.js';
import { costly } from './neededCheckService.js';
import { keyOf, noKey, turned } from './secretKeyService.js';
import { isReading, notePress } from './socialCheckService.js';

export const PRESS_SKILLS = ['Persuasion', 'Intimidation'];
/** What the DM may ask for while the player works on somebody: a lie told to get at it is a press too. */
const WORKS_ON = [...PRESS_SKILLS, 'Deception'];
const FINDING_SKILLS = ['Investigation', 'Perception'];
const MAX_TOPIC = 120;

const refuse = (reason) => ({ success: false, reason, lines: [`⚙ ${reason}`], facts: [] });
const won = (outcome) => ['success', 'critical_success'].includes(outcome?.outcome);
const campaignOf = async (characterId) => (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]))?.campaign_id ?? null;
const setFlag = (campaignId, flag) => dbRun('INSERT OR IGNORE INTO campaign_flags (campaign_id, flag) VALUES (?, ?)', [campaignId, flag]);
const hasFlag = async (campaignId, flag) => !!(await dbGet('SELECT 1 AS ok FROM campaign_flags WHERE campaign_id = ? AND flag = ?', [campaignId, flag]));

async function editCfg(sessionId, edit) {
  const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  edit(cfg);
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

const fighting = async (characterId) => !!(await dbGet(`SELECT 1 AS ok FROM combat_turn_state t JOIN dm_sessions s ON s.id = t.session_id
  WHERE s.character_id = ? AND s.status = 'active' LIMIT 1`, [characterId]));

/** Locked secrets of a campaign: everything but the payload. */
const lockedSecrets = (campaignId) => dbAll(
  `SELECT s.id, s.npc_id, s.chapter_id, s.tier, s.mask_topic, s.presses, s.evidence_json, s.backup_json, s.confess_json, s.deathbed, s.key_kind, s.key_need, n.name AS holder, COALESCE(n.lifecycle_status, 'alive') AS life
     FROM campaign_secrets s LEFT JOIN npcs n ON n.id = s.npc_id WHERE s.campaign_id = ? AND s.state = 'locked' ORDER BY s.id`, [campaignId]);

// ── The reveal ─────────────────────────────────────────────────────────────

/** Unlock a secret for whoever is present. Returns { factId, audience } once; null when it was not locked. */
export async function revealSecret(campaignId, secretId, how) {
  const here = await presence(campaignId);
  if (!here.chapter || !(await unlock(campaignId, secretId))) return null;
  await dbRun("UPDATE campaign_facts SET audience = 'flagged' WHERE campaign_id = ? AND secret_id = ? AND kind = 'secret'", [campaignId, secretId]);
  const fact = (await factsOf(campaignId)).find((f) => f.secretId === Number(secretId) && f.kind === 'secret');
  const audience = [PC, ...here.ids];
  await learn(campaignId, fact, audience, 'revealed', { chapter: here.chapter.number });
  await recordSecretSurfaced(campaignId, secretId, audience, how);
  await setFlag(campaignId, `reveal_news:${secretId}:${how}`);
  try {
    const s = await dbGet('SELECT s.tier, s.mask_topic, n.name AS holder FROM campaign_secrets s LEFT JOIN npcs n ON n.id = s.npc_id WHERE s.id = ?', [secretId]);
    const { logSecret } = await import('./experienceLogService.js');
    await logSecret({ characterId: here.chapter.character_id, id: secretId, about: s?.mask_topic, holder: s?.holder || fact.subject, tier: s?.tier, how });
  } catch (e) { console.error('[reveal] the discovery was not written in the session log:', e.message); }
  return { factId: fact.id, audience };
}

const SAY = {
  told: (who, text) => [`${who} gives way and tells you: ${text}`, `${who} has given way and tells the player this, now, in their own words`],
  confessed: (who, text) => [`${who} tells you something they have kept to themselves: ${text}`, `${who} has chosen to tell the player this, now, in their own words`],
  deathbed: (who, text) => [`With their last breath ${who} tells you: ${text}`, `${who} said this to those present as they died`],
  evidence: (who, text) => [`You find proof of something ${who} kept back: ${text}`, `the player has found proof of this, about ${who}`],
};

/** What has come out since it was last told: lines for the player, facts for the DM. Once. */
export async function takeRevealNews(campaignId) {
  const out = { lines: [], facts: [], factIds: [] };
  if (!campaignId) return out;
  const flags = await dbAll("SELECT flag FROM campaign_flags WHERE campaign_id = ? AND flag LIKE 'reveal_news:%'", [campaignId]);
  if (!flags.length) return out;
  const facts = await factsOf(campaignId);
  for (const { flag } of flags) {
    const [, id, how] = flag.split(':');
    const text = (await revealedTexts(campaignId, [Number(id)]))[Number(id)];
    const fact = facts.find((f) => f.secretId === Number(id) && f.kind === 'secret');
    await dbRun('DELETE FROM campaign_flags WHERE campaign_id = ? AND flag = ?', [campaignId, flag]);
    if (!text || !fact) continue;
    const [line, why] = SAY[how](fact.subject, text);
    out.lines.push(`⚙ ${line}`);
    out.facts.push(`[REVEAL — system fact: ${why}: "${text}" Only those present heard it. Play it; add nothing to it.]`);
    out.factIds.push(fact.id);
  }
  return out;
}

// ── Pressing somebody ──────────────────────────────────────────────────────

/** The locked secret this person knows on this subject, or null. */
async function secretOn(campaignId, npcId, words) {
  const facts = await factsOf(campaignId);
  return (await lockedSecrets(campaignId)).find((s) => speaksOf(words, s.mask_topic)
    && facts.some((f) => f.kind === 'secret' && f.secretId === Number(s.id) && f.knowers.has(Number(npcId)))) || null;
}

/** Pressed on this already today, and nothing done since. The same for somebody with nothing to tell. */
async function pressedToday(campaignId, characterId, npcId, topic) {
  const last = await dbGet("SELECT id, game_day, until_day, created_at, state FROM social_attempts WHERE campaign_id = ? AND character_id = ? AND npc_id = ? AND ask = ? AND band != 'success' ORDER BY id DESC LIMIT 1", [campaignId, characterId, npcId, `to talk about ${topic}`]);
  if (!last || last.state === 'taken') return false;
  const { day } = await getClock(campaignId);
  if (last.until_day !== null && day >= last.until_day) return false;
  return !(await dbGet('SELECT 1 AS ok FROM person_bonds WHERE campaign_id = ? AND npc_id = ? AND created_at > ?', [campaignId, npcId, last.created_at]));
}

/**
 * Nothing the player could roll would move them now (RQ6): the wrong key does not work at any
 * number. The same words whether or not there is anything behind it, and never which key.
 */
const notMoved = (name, topic) => ({
  success: false, shut: true, reason: `${name} is not to be drawn on that by asking.`, lines: [`⚙ ${name} is not to be drawn on that by asking.`],
  facts: [`[SYSTEM FACT: the player pressed ${name} about "${topic}". No roll is called, and none would do it: as things stand between them, ${name} has no cause to say a word about it to the player. They turn it aside in their own way, as their record has it. Do not say what would change that, and do not hint that there is something to change.]`],
});

async function askPress({ campaignId, sessionId, characterId, person, topic, skill, secret, dry = false }) {
  const answersTo = secret ? keyOf(secret) : noKey(person.npcId);
  const at = await turned({ campaignId, characterId, npcId: person.npcId, key: answersTo, skill });
  if (!at.open || await pressedToday(campaignId, characterId, person.npcId, topic)) return notMoved(person.name, topic);
  if (dry) return { open: true };
  const res = await requestPcRoll({ sessionId, characterId, kind: 'skill', name: skill, dc: Math.max(5, (secret ? resistance(secret.tier, secret.presses) : NOTHING_THERE) - at.off) });
  if (!res?.success) return refuse(res?.reason || 'that check could not be asked for');
  const key = `press-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  await editCfg(sessionId, (cfg) => {
    cfg.pendingRoll = { ...cfg.pendingRoll, effectKey: key };
    cfg.pendingPress = { key, campaignId: Number(campaignId), npcId: person.npcId, name: person.name, topic, skill, characterId: Number(characterId), sessionId: Number(sessionId), secretId: secret ? Number(secret.id) : null };
  });
  return { success: true, asked: skill, lines: [], facts: [`[SYSTEM FACT: the player is pressing ${person.name} about "${topic}". The engine is asking for their ${skill} check; ${person.name} says nothing of substance until it is in. Do not narrate its outcome.]`] };
}

/**
 * The player presses somebody about a subject (their own button). Whether anything is
 * behind it changes nothing they can see: the same question, the same roll to make.
 */
export async function beginPress(sessionId, characterId, { name, topic, skill }) {
  const words = String(topic || '').replace(/[<>[\]{}`"]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TOPIC);
  if (!PRESS_SKILLS.includes(skill)) return refuse('You can persuade or intimidate, nothing else.');
  if (!words) return refuse('Say what you press them about.');
  const campaignId = await campaignOf(characterId);
  const here = await presence(campaignId);
  const person = [...here.people, ...here.company].find((p) => p.name.toLowerCase() === String(name || '').trim().toLowerCase());
  if (!person) return refuse('They are not here.');
  if (await fighting(characterId)) return refuse('Not while a fight is running.');
  if (await getPendingRoll(sessionId)) return refuse('Settle the roll you have been asked for first.');
  return askPress({ campaignId, sessionId, characterId, person, topic: words, skill, secret: await secretOn(campaignId, person.npcId, words) });
}

/**
 * The DM asked for Persuasion or Intimidation while the player was speaking, in their
 * own words, of what this person avoids: that is a press, and the engine's number
 * replaces the DM's. Null when it is an ordinary check. `dry`: only say whether it is shut,
 * and ask for nothing.
 */
export async function pressFromCheck({ sessionId, characterId, skill, playerAction, target = null, dry = false }) {
  const named = WORKS_ON.find((s) => s.toLowerCase() === String(skill || '').trim().toLowerCase());
  if (!named || !playerAction) return null;
  const campaignId = await campaignOf(characterId);
  const here = await presence(campaignId);
  if (!here.chapter || await fighting(characterId)) return null;
  const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  const voices = cfg.sceneVoices && Number(cfg.sceneVoices.placeId) === here.placeId ? cfg.sceneVoices.npcIds : [];
  const around = [...here.people, ...here.company];
  const aimed = String(target || '').trim().toLowerCase();
  const person = (aimed && around.find((p) => p.name.toLowerCase() === aimed || p.name.split(/\s+/)[0].toLowerCase() === aimed))
    || (voices.length === 1 ? around.find((p) => p.npcId === voices[0]) : null);
  const secret = person ? await secretOn(campaignId, person.npcId, playerAction) : null;
  return secret ? askPress({ campaignId, sessionId, characterId, person, topic: secret.mask_topic.replace(/^\[template\]\s*/, ''), skill: named, secret, dry }) : null;
}

const PUTS_IT = /\?|\b(?:tell me|talk to me|speak to me|answer me|I (?:\w+ly )?(?:ask|press|beg|urge|coax|persuade|convince|plead))\b/i;
const THREATENS = /\b(?:or (?:else|I(?:['’]ll| will))|I(?:['’]ll| will) (?:tell|break|hurt|burn|see to it|make sure)|threaten|menac\w+|unless you)\b/i;

/**
 * The player asks somebody, in their own words, about what that person keeps back, and has given
 * them cause to speak of it: that is the press the button makes, and it gets its roll (live scene,
 * 2026-12-28: a turned key was still answered with the mask). Null while the key has not turned,
 * and then the mask is played as before.
 */
export async function ripePress({ sessionId, characterId, action }) {
  const said = String(action || '');
  if (!PUTS_IT.test(said) || ASKS_THE_DM.test(said) || isReading(said)) return null;
  const campaignId = await campaignOf(characterId);
  const here = await presence(campaignId);
  if (!here.chapter || await getPendingRoll(sessionId) || await fighting(characterId)) return null;
  const kept = (safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {}).sceneVoices;
  const { voices, unsure } = spokenTo(said, here, { last: kept && Number(kept.placeId) === here.placeId ? kept.npcIds : [] });
  if (unsure || voices.length !== 1) return null;
  const secret = await secretOn(campaignId, voices[0], said);
  if (!secret) return null;
  const topic = secret.mask_topic.replace(/^\[template\]\s*/, '');
  const skill = THREATENS.test(said) ? 'Intimidation' : 'Persuasion';
  if (!(await turned({ campaignId, characterId, npcId: voices[0], key: keyOf(secret), skill })).open || await pressedToday(campaignId, characterId, voices[0], topic)) return null;
  return { kind: 'press', name: [...here.people, ...here.company].find((p) => p.npcId === voices[0]).name, topic, skill };
}

async function settlePress(press, outcome) {
  const { campaignId, name, topic, secretId } = press;
  const noted = press.characterId ? await notePress({ campaignId, characterId: press.characterId, sessionId: press.sessionId, npcId: press.npcId, person: name, skill: press.skill, topic, outcome }) : { band: null };
  // A hair short (RQ9): not told, and not turned away either. They ask for one thing first.
  if (noted.band === 'near_miss') {
    return { kind: 'press', success: false, lines: [], factIds: [], facts: [`[SYSTEM FACT: the player pressed ${name} about "${topic}" and very nearly had them. They say nothing of it yet, and they do not shut the door: they ask one thing of the player first, out of who they are. Have them say what, and write [SOCIAL_TERMS: Person="${name}" Kind="counter_offer" Terms="one plain sentence"]. Tell nothing of what is kept back.]`] };
  }
  if (won(outcome)) {
    if (secretId && await revealSecret(campaignId, secretId, 'told')) return { kind: 'press', success: true, ...(await takeRevealNews(campaignId)) };
    return { kind: 'press', success: true, lines: [`⚙ ${name} has nothing to tell you about that.`], facts: [`[SYSTEM FACT: ${name} has nothing more to tell about "${topic}" and says so plainly. Invent nothing.]`], factIds: [] };
  }
  if (secretId) {
    const r = await dbRun("UPDATE campaign_secrets SET presses = presses + 1 WHERE id = ? AND state = 'locked'", [secretId]);
    if (Number(r.changes)) {
      const n = (await dbGet('SELECT presses FROM campaign_secrets WHERE id = ?', [secretId])).presses;
      const chapter = (await presence(campaignId)).chapter;
      await recordEvent(campaignId, 'secret_pressed', `secret:${secretId}:pressed:${n}`, { chapter: chapter?.number ?? null, knownTo: [PC, press.npcId], subjectKind: 'secret', subjectId: secretId, npcId: press.npcId, detail: { times: n } });
    }
  }
  return { kind: 'press', success: false, lines: [`⚙ ${name} will not be drawn on that.`], facts: [`[SYSTEM FACT: the player pressed ${name} about "${topic}" and got nothing. ${name} now knows the player is asking, and is the colder for it. Give no reason and invent none.]`], factIds: [] };
}

// ── Finding it ─────────────────────────────────────────────────────────────

/** Locked secrets with proof to be found where the party is: its trace, or the second one. */
async function evidenceHere(campaignId, placeId) {
  return (await lockedSecrets(campaignId)).flatMap((s) => [s.evidence_json, s.backup_json].map((e) => ({ ...s, evidence: safeParse(e, null) })))
    .filter((s) => s.evidence?.kind === 'place' && Number(s.evidence.place) === Number(placeId));
}

/** The player searches the place they are in (their own button), once a day for each place. */
export async function beginSearch(sessionId, characterId) {
  const campaignId = await campaignOf(characterId);
  const here = await presence(campaignId);
  if (!here.chapter || !here.placeId) return refuse('There is nowhere here to search.');
  if (await fighting(characterId)) return refuse('Not while a fight is running.');
  if (await getPendingRoll(sessionId)) return refuse('Settle the roll you have been asked for first.');
  const day = (await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [campaignId]))?.current_day ?? 0;
  const flag = `searched:${here.placeId}:${day}`;
  if (await hasFlag(campaignId, flag)) return refuse('You have searched this place today.');
  const [found] = await evidenceHere(campaignId, here.placeId);
  const res = await requestPcRoll({ sessionId, characterId, kind: 'skill', name: 'Investigation', dc: found?.evidence.dc ?? NOTHING_THERE });
  if (!res?.success) return refuse(res?.reason || 'that check could not be asked for');
  await setFlag(campaignId, flag);
  const key = `search-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  await editCfg(sessionId, (cfg) => {
    cfg.pendingRoll = { ...cfg.pendingRoll, effectKey: key };
    cfg.pendingPress = { key, campaignId: Number(campaignId), search: here.placeId };
  });
  return { success: true, asked: 'Investigation', lines: [], facts: ['[SYSTEM FACT: the player is searching this place. The engine is asking for their Investigation check; do not narrate its outcome.]'] };
}

/** A check that could turn something up has come in: whatever it is enough to find here is found. */
async function findWith(campaignId, total) {
  const here = await presence(campaignId);
  let any = false;
  for (const s of await evidenceHere(campaignId, here.placeId)) if (Number(total) >= Number(s.evidence.dc) && await revealSecret(campaignId, s.id, 'evidence')) any = true;
  return any;
}

/** Any Investigation or Perception check of the player's own, resolved out of a fight. */
export async function noteCheck(characterId, outcome) {
  // One the story waits on finds what it was set to find, at its cost.
  const total = costly(outcome) ? Number(outcome.dc) : won(outcome) ? Number(outcome.total) : NaN;
  if (!outcome || outcome.perceptionBank || !FINDING_SKILLS.includes(outcome.check) || !Number.isFinite(total)) return;
  const campaignId = await campaignOf(characterId);
  if (campaignId && !(await fighting(characterId))) await findWith(campaignId, total);
}

// ── From the route ─────────────────────────────────────────────────────────

/** The player's own buttons: { kind: 'press', name, topic, skill } or { kind: 'search' }. */
export async function handleSceneIntent(sessionId, characterId, intent) {
  if (intent?.kind === 'press') return beginPress(sessionId, characterId, intent);
  if (intent?.kind === 'search') return beginSearch(sessionId, characterId);
  return refuse('That is not something the engine can do.');
}

/** Settle the roll a press or a search asked for; null when the roll is neither. */
export async function settlePressRoll(sessionId, effectKey, outcome) {
  const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  const press = cfg.pendingPress;
  if (!press || press.key !== effectKey) return null;
  await editCfg(sessionId, (c) => { delete c.pendingPress; });
  if (!press.search) return settlePress(press, outcome);
  if (won(outcome) && await findWith(press.campaignId, outcome.total)) return { kind: 'search', success: true, ...(await takeRevealNews(press.campaignId)) };
  return { kind: 'search', success: won(outcome), lines: ['⚙ You find nothing that was meant to stay hidden.'], facts: ['[SYSTEM FACT: the search turned up nothing anybody had hidden. Invent no clue.]'], factIds: [] };
}

// ── What engine state brings out ───────────────────────────────────────────

/** Confessions due, items come by, and holders who have died. Safe at any time. */
export async function checkReveals(campaignId) {
  const secrets = await lockedSecrets(campaignId);
  if (!secrets.length) return;
  const here = await presence(campaignId);
  if (!here.chapter) return;
  let inventory = null;
  for (const s of secrets) {
    const npcId = Number(s.npc_id);
    if (s.npc_id !== null && s.life === 'deceased') {
      // Their death is looked at once: coming back to where they fell brings nothing out.
      if (await hasFlag(campaignId, `holder_died:${s.id}`)) continue;
      await setFlag(campaignId, `holder_died:${s.id}`);
      const row = await dbGet('SELECT place_id FROM chapter_people WHERE chapter_id = ? AND npc_id = ?', [here.chapter.id, npcId]);
      const beside = await dbGet("SELECT 1 AS ok FROM companions WHERE npc_id = ? AND recruited_by_character_id = ? AND status IN ('active', 'dead', 'deceased')", [npcId, here.chapter.character_id]);
      if (s.deathbed && (beside || (row && here.placeId !== null && Number(row.place_id) === here.placeId))) await revealSecret(campaignId, s.id, 'deathbed');
      continue;
    }
    const evidence = safeParse(s.evidence_json, null);
    if (evidence?.kind === 'item') {
      inventory ??= safeParse((await dbGet('SELECT inventory FROM characters WHERE id = ?', [here.chapter.character_id]))?.inventory, []);
      const want = String(evidence.item).toLowerCase();
      if (Array.isArray(inventory) && inventory.some((i) => String(i?.name ?? i).toLowerCase() === want && (i?.quantity ?? 1) > 0) && await revealSecret(campaignId, s.id, 'evidence')) continue;
    }
    const confess = safeParse(s.confess_json, null);
    if (confess?.kind === 'quest_resolved' && here.ids.includes(npcId)
      && (await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [confess.quest]))?.state === 'resolved') await revealSecret(campaignId, s.id, 'confessed');
  }
}
