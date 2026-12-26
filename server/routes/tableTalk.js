/**
 * Around the session: Session 0, the Prelude, the meeting before play, and the page after it
 * (gameplay-systems-review, 2026-12-26). Play itself is routes/dmSession.js.
 *
 *   GET  /api/table/:characterId              what comes next, and the talk or Prelude that is open
 *   POST /api/table/:characterId/open         open what is due (a session left hours ago is laid down first)
 *   POST /api/table/talk/:id/say | /close
 *   POST /api/table/prelude/:id/play | /skip
 *   GET  /api/table/session/:id/account
 *   POST /api/table/session/:id/time-away | /put-back | /journal
 */
import express from 'express';
import { dbGet, dbRun } from '../database.js';
import { handleServerError } from '../utils/errorHandler.js';
import { buildRefusal, campaignForCharacter, campaignRequiredBody } from '../utils/campaignGate.js';
import { closeTalk, longAway, nextStep, openTalk, openTalkOf, preludeOf, say, viewOf } from '../services/tableTalkService.js';
import { openPrelude, play, skip } from '../services/playedPreludeService.js';
import { afterSession, journal, putBack, timeAway } from '../services/afterSessionService.js';

const router = express.Router();
const WORDS_MAX = 8000;

const guard = (what, act) => async (req, res) => {
  try {
    const out = await act(req, res);
    if (!res.headersSent) res.json(out);
  } catch (error) {
    if (/^LOCAL_MODEL_/.test(error?.message || '')) {
      return res.status(503).json({ error: "Your Dungeon Master isn't ready", message: `${error.message.replace(/^LOCAL_MODEL_[A-Z]+: /, '')} Your words are kept. Try again in a moment.`, retryable: true });
    }
    handleServerError(res, error, what);
  }
};
const no = (res, status, error) => { res.status(status).json({ error }); };
/** One talk at a time: two sends at once would each answer a history without the other. */
const busy = new Set();
const alone = (key, act) => async (req, res) => {
  const k = `${key}:${req.params.id}`;
  if (busy.has(k)) return no(res, 409, 'Your Dungeon Master is still answering.');
  busy.add(k);
  try { return await act(req, res); } finally { busy.delete(k); }
};
const wordsIn = (req) => (typeof req.body?.words === 'string' && req.body.words.trim() ? req.body.words : null);

async function due(req, res) {
  const gate = await campaignForCharacter(req.params.characterId);
  if (!gate.found) { no(res, 404, 'Character not found'); return null; }
  if (gate.campaignId == null) { res.status(409).json(campaignRequiredBody(req.params.characterId)); return null; }
  const notBuilt = await buildRefusal(gate.campaignId, req.params.characterId);
  if (notBuilt) { res.status(409).json(notBuilt); return null; }
  return { characterId: Number(req.params.characterId), campaignId: gate.campaignId };
}
const inHand = (characterId) => dbGet("SELECT * FROM dm_sessions WHERE character_id = ? AND status IN ('active', 'paused') ORDER BY id DESC LIMIT 1", [characterId]);

// Specific paths first: ':characterId' would take them.
router.get('/session/:id/account', guard('read the session\'s account', async (req, res) => await afterSession(req.params.id) || no(res, 404, 'That session is not over.')));
router.post('/session/:id/time-away', guard('spend time away', async (req, res) => {
  const out = await timeAway(req.params.id, { days: Number(req.body?.days), doing: String(req.body?.doing || '').slice(0, 500) });
  return out.success ? out : no(res, 409, `${out.reason[0].toUpperCase()}${out.reason.slice(1)}.`);
}));
router.post('/session/:id/put-back', guard('put back a miscount', async (req, res) => {
  const out = await putBack(req.params.id);
  return out.success ? out : no(res, 409, `${out.reason[0].toUpperCase()}${out.reason.slice(1)}.`);
}));
router.post('/session/:id/journal', guard('keep the journal', async (req, res) => {
  const kept = await journal(req.params.id, req.body?.words);
  return kept ? { success: true, journal: { id: Number(kept.id), words: kept.words } } : no(res, 400, 'There is nothing to keep yet.');
}));

router.post('/talk/:id/say', guard('talk with the Dungeon Master', alone('talk', async (req, res) => {
  const words = wordsIn(req);
  if (!words) return no(res, 400, 'Say something first.');
  if (words.length > WORDS_MAX) return no(res, 400, 'That is a lot at once. Say it in two parts.');
  return await say(req.params.id, words) || no(res, 409, 'That talk is over.');
})));
router.post('/talk/:id/close', guard('close the talk', alone('talk', async (req, res) => {
  const talk = await closeTalk(req.params.id);
  if (!talk) return no(res, 404, 'There is no such talk.');
  return { success: true, kind: talk.kind, sessionId: talk.session_id ?? null, agreed: talk.agreed, next: await nextStep(talk.character_id, talk.campaign_id) };
})));

router.post('/prelude/:id/play', guard('play the Prelude', alone('prelude', async (req, res) => {
  const words = wordsIn(req);
  if (!words) return no(res, 400, 'Say what you do first.');
  if (words.length > WORDS_MAX) return no(res, 400, 'That is a lot at once. Say it in two parts.');
  return await play(req.params.id, words) || no(res, 409, 'The Prelude is over.');
})));
router.post('/prelude/:id/skip', guard('pass over the Prelude', alone('prelude', async (req, res) => await skip(req.params.id) || no(res, 404, 'There is no such Prelude.'))));

router.get('/:characterId', guard('see what comes next', async (req, res) => {
  const who = await due(req, res);
  if (!who) return undefined;
  const session = await inHand(who.characterId);
  const talk = await openTalkOf(who.characterId);
  const prelude = await preludeOf(who.characterId, who.campaignId);
  return {
    next: await nextStep(who.characterId, who.campaignId),
    session: session ? { id: Number(session.id), status: session.status, away: session.status === 'paused' || await longAway(session) } : null,
    talk: talk?.messages.length ? await viewOf(talk) : null,
    prelude: prelude ? { id: Number(prelude.id), state: prelude.state } : null,
  };
}));
router.post('/:characterId/open', guard('sit down with the Dungeon Master', async (req, res) => {
  const who = await due(req, res);
  if (!who) return undefined;
  const session = await inHand(who.characterId);
  if (session?.status === 'active') {
    if (!(await longAway(session))) return no(res, 409, 'You are in the middle of playing.');
    await dbRun("UPDATE dm_sessions SET status = 'paused' WHERE id = ? AND status = 'active'", [session.id]);
  }
  const next = await nextStep(who.characterId, who.campaignId);
  if (next === 'prelude') return { next, prelude: await openPrelude(who.characterId, who.campaignId) };
  return { next, talk: await openTalk(who.characterId, who.campaignId) };
}));

export default router;
