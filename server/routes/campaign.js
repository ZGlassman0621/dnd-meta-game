import express from 'express';
import * as campaignService from '../services/campaignService.js';
import * as campaignPlanService from '../services/campaignPlanService.js';
import { validateImportPayload, importCampaign, normalizePlan } from '../services/campaignImportService.js';
import { handleServerError } from '../utils/errorHandler.js';
import { buildCampaign, BuildError } from '../services/campaignBuildService.js';
import { acceptQuest, advanceChapter, chapterView, declineQuest, goTo } from '../services/campaignChapterService.js';
import { answerPromise } from '../services/campaignLedgerService.js';
import { CAMPAIGN_OUTLINES } from '../data/campaignOutlines/brewery.js';
import { VISION_CHOICE } from '../data/campaignOutlines/vision.js';
import multer from 'multer';
import { IngestError } from '../services/adventureExtractService.js';
import { MAX_PDF_BYTES, deleteLibraryOutline, documentText, ingestDocument, listLibrary } from '../services/adventureLibraryService.js';

const router = express.Router();

// GET /api/campaign - Get all campaigns
router.get('/', async (req, res) => {
  try {
    const campaigns = await campaignService.getAllCampaigns(req.user?.id);
    res.json(campaigns);
  } catch (error) {
    handleServerError(res, error, 'fetch campaigns');
  }
});

// GET /api/campaign/active - Get active campaigns only
router.get('/active', async (req, res) => {
  try {
    const campaigns = await campaignService.getActiveCampaigns(req.user?.id);
    res.json(campaigns);
  } catch (error) {
    handleServerError(res, error, 'fetch active campaigns');
  }
});

// GET /api/campaign/outlines - What a new campaign can be built from: the built-in
// adventure, the library, and the player's own words
router.get('/outlines', async (req, res) => {
  try {
    const plain = ({ key, title, description }) => ({ key, title, description });
    res.json([...Object.values(CAMPAIGN_OUTLINES).map(plain), ...await listLibrary(), plain(VISION_CHOICE)]);
  } catch (error) {
    handleServerError(res, error, 'list adventures');
  }
});

// ── The adventure library ──────────────────────────────────────────────────
const documentUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PDF_BYTES, files: 1 } }).single('document');

// GET /api/campaign/library - Adventures read from documents
router.get('/library', async (req, res) => {
  try {
    res.json(await listLibrary());
  } catch (error) {
    handleServerError(res, error, 'list the adventure library');
  }
});

// POST /api/campaign/library - Read a document (PDF or text) into the library, whole or not at all
router.post('/library', (req, res) => {
  documentUpload(req, res, async (uploadError) => {
    if (uploadError) return res.status(400).json({ error: uploadError.code === 'LIMIT_FILE_SIZE' ? 'That file is too big to read.' : uploadError.message, code: 'document_upload' });
    try {
      const { text, name, level_min: min, level_max: max } = req.body || {};
      if (!req.file && !(typeof text === 'string' && text.trim())) return res.status(400).json({ error: 'Choose a document, or paste its text.', code: 'document_missing' });
      const blank = (v) => v === undefined || v === null || v === '';
      const levels = blank(min) && blank(max) ? null : { min: Number(blank(min) ? max : min), max: Number(blank(max) ? min : max) };
      if (levels && !(Number.isInteger(levels.min) && Number.isInteger(levels.max) && levels.min >= 1 && levels.max <= 20 && levels.min <= levels.max)) {
        return res.status(400).json({ error: 'Levels must be whole numbers from 1 to 20, lowest first.', code: 'levels_invalid' });
      }
      const body = req.file ? await documentText({ buffer: req.file.buffer, filename: req.file.originalname }) : text;
      const entry = await ingestDocument({ text: body, source: name || req.file?.originalname || 'Pasted text', levels });
      res.status(201).json({ success: true, adventure: entry });
    } catch (error) {
      if (error instanceof IngestError) return res.status(422).json({ error: error.message, code: error.code, failures: error.failures.map(({ code, path }) => ({ code, path })) });
      if (/^LOCAL_MODEL_/.test(error.message)) return res.status(503).json({ error: error.message.replace(/^LOCAL_MODEL_\w+: /, ''), code: error.message.split(':')[0] });
      handleServerError(res, error, 'read the adventure');
    }
  });
});

// DELETE /api/campaign/library/:outlineId - Campaigns already built from it are not touched
router.delete('/library/:outlineId', async (req, res) => {
  try {
    if (!(await deleteLibraryOutline(Number(req.params.outlineId)))) return res.status(404).json({ error: 'No such adventure in the library' });
    res.json({ success: true });
  } catch (error) {
    handleServerError(res, error, 'delete the adventure');
  }
});

// POST /api/campaign/:id/build - Build a campaign's chapters as rows (all or none)
router.post('/:id/build', async (req, res) => {
  try {
    const { character_id, outline, year, region } = req.body;
    if (!character_id) return res.status(400).json({ error: 'character_id is required' });
    if (year !== undefined && year !== null && !Number.isInteger(year)) return res.status(400).json({ error: 'year must be a whole number' });
    const campaign = await buildCampaign({ campaignId: Number(req.params.id), characterId: character_id, outlineKey: outline, year: year ?? null, region: region || null });
    res.status(201).json({ success: true, campaign });
  } catch (error) {
    if (error instanceof BuildError) return res.status(422).json({ error: error.message, code: error.code });
    if (/^LOCAL_MODEL_/.test(error.message)) return res.status(503).json({ error: error.message.replace(/^LOCAL_MODEL_\w+: /, ''), code: error.message.split(':')[0] });
    handleServerError(res, error, 'build campaign');
  }
});

// GET /api/campaign/:id/chapter - The chapter in play, as the player may see it
router.get('/:id/chapter', async (req, res) => {
  try {
    const view = await chapterView(req.params.id);
    if (!view) return res.status(404).json({ error: 'Campaign not found' });
    res.json(view);
  } catch (error) {
    handleServerError(res, error, 'fetch chapter');
  }
});

/** The player's explicit choices: each answers with the engine's result and the new view. */
const choice = (what, act) => async (req, res) => {
  try {
    const result = await act(req);
    if (!result.success) return res.status(/^LOCAL_MODEL_/.test(result.code || '') ? 503 : 409).json({ error: result.reason, code: result.code, view: await chapterView(req.params.id) });
    res.json({ ...result, view: await chapterView(req.params.id) });
  } catch (error) {
    handleServerError(res, error, what);
  }
};
router.post('/:id/quest/:questId/accept', choice('accept quest', (req) => acceptQuest(req.params.id, req.params.questId)));
router.post('/:id/quest/:questId/decline', choice('decline quest', (req) => declineQuest(req.params.id, req.params.questId)));
router.post('/:id/chapter/go/:placeId', choice('go to a place', (req) => goTo(req.params.id, req.params.placeId)));
router.post('/:id/chapter/advance', choice('advance chapter', (req) => advanceChapter(req.params.id)));

// The DM thinks the player promised something: only the player can say so.
router.post('/:id/promise/:promiseId/:answer(yes|no)', choice('answer a promise', (req) => answerPromise(req.params.id, req.params.promiseId, req.params.answer === 'yes')));

// GET /api/campaign/:id - Get a specific campaign (owner-scoped)
router.get('/:id', async (req, res) => {
  try {
    const campaign = await campaignService.getCampaignById(req.params.id, req.user?.id);
    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    res.json(campaign);
  } catch (error) {
    handleServerError(res, error, 'fetch campaign');
  }
});

// GET /api/campaign/:id/stats - Get campaign statistics
router.get('/:id/stats', async (req, res) => {
  try {
    const stats = await campaignService.getCampaignStats(req.params.id);
    res.json(stats);
  } catch (error) {
    handleServerError(res, error, 'fetch campaign stats');
  }
});

// GET /api/campaign/:id/characters - Get all characters in a campaign
router.get('/:id/characters', async (req, res) => {
  try {
    const characters = await campaignService.getCampaignCharacters(req.params.id);
    res.json(characters);
  } catch (error) {
    handleServerError(res, error, 'fetch campaign characters');
  }
});

// POST /api/campaign - Create a new campaign
router.post('/', async (req, res) => {
  try {
    const { name, description, setting, tone, starting_location, time_ratio } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Campaign name is required' });
    }

    const campaign = await campaignService.createCampaign({
      name,
      description,
      setting,
      tone,
      starting_location,
      time_ratio,
      user_id: req.user?.id
    });

    res.status(201).json(campaign);
  } catch (error) {
    handleServerError(res, error, 'create campaign');
  }
});

// POST /api/campaign/import - Import a complete campaign from JSON
router.post('/import', async (req, res) => {
  try {
    // Normalize plan field names before validation (maps alternatives like main_story → main_quest)
    if (req.body.campaign_plan) {
      req.body.campaign_plan = normalizePlan(req.body.campaign_plan);
    }
    const validation = validateImportPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Invalid import payload',
        details: validation.errors
      });
    }

    const result = await importCampaign(req.body, req.user?.id);
    const campaign = await campaignService.getCampaignById(result.campaignId);

    res.status(201).json({
      success: true,
      campaign,
      characterId: result.characterId,
      sessionsCreated: result.sessionsCreated,
      companionsCreated: result.companionsCreated,
      questsCreated: result.questsCreated || 0
    });
  } catch (error) {
    handleServerError(res, error, 'import campaign');
  }
});

// PUT /api/campaign/:id - Update a campaign
router.put('/:id', async (req, res) => {
  try {
    const campaign = await campaignService.updateCampaign(req.params.id, req.body);
    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    res.json(campaign);
  } catch (error) {
    handleServerError(res, error, 'update campaign');
  }
});

// POST /api/campaign/:id/archive - Archive a campaign
router.post('/:id/archive', async (req, res) => {
  try {
    const campaign = await campaignService.archiveCampaign(req.params.id);
    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    res.json(campaign);
  } catch (error) {
    handleServerError(res, error, 'archive campaign');
  }
});

// POST /api/campaign/:id/assign-character - Assign a character to this campaign
router.post('/:id/assign-character', async (req, res) => {
  try {
    const { character_id } = req.body;

    if (!character_id) {
      return res.status(400).json({ error: 'character_id is required' });
    }

    const character = await campaignService.assignCharacterToCampaign(character_id, req.params.id);
    if (!character) {
      return res.status(404).json({ error: 'Character not found' });
    }

    res.json(character);
  } catch (error) {
    handleServerError(res, error, 'assign character to campaign');
  }
});

// DELETE /api/campaign/:id - Delete a campaign (hard delete)
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await campaignService.deleteCampaign(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    res.json({ success: true });
  } catch (error) {
    handleServerError(res, error, 'delete campaign');
  }
});

// ============================================================
// CAMPAIGN PLAN ENDPOINTS
// ============================================================

// GET /api/campaign/:id/plan - Get the campaign plan
router.get('/:id/plan', async (req, res) => {
  try {
    const plan = await campaignPlanService.getCampaignPlan(req.params.id);
    res.json(plan);
  } catch (error) {
    handleServerError(res, error, 'fetch campaign plan');
  }
});

// POST /api/campaign/:id/plan/generate - Generate a new campaign plan with the model
router.post('/:id/plan/generate', async (req, res) => {
  try {
    const { character_id } = req.body;

    if (!character_id) {
      return res.status(400).json({ error: 'character_id is required' });
    }

    const plan = await campaignPlanService.generateCampaignPlan(req.params.id, character_id);
    res.json(plan);
  } catch (error) {
    handleServerError(res, error, 'generate campaign plan');
  }
});

// GET /api/campaign/:id/plan/summary - Get plan summary for DM session context
router.get('/:id/plan/summary', async (req, res) => {
  try {
    const summary = await campaignPlanService.getPlanSummaryForSession(req.params.id);
    res.json(summary);
  } catch (error) {
    handleServerError(res, error, 'fetch plan summary');
  }
});

// GET /api/campaign/:id/act - Current act pointer + resolved act (Phase 4)
router.get('/:id/act', async (req, res) => {
  try {
    const act = await campaignPlanService.getCampaignAct(req.params.id);
    if (!act) return res.status(404).json({ error: 'Campaign not found' });
    res.json(act);
  } catch (error) {
    handleServerError(res, error, 'fetch campaign act');
  }
});

// POST /api/campaign/:id/act/advance - Move the main arc forward one act.
// Explicit rather than automatic: see advanceCampaignAct's note on why no
// mechanical trigger drives this.
router.post('/:id/act/advance', async (req, res) => {
  try {
    const result = await campaignPlanService.advanceCampaignAct(req.params.id);
    res.json(result);
  } catch (error) {
    handleServerError(res, error, 'advance campaign act');
  }
});

// PUT /api/campaign/:id/act - Set the act pointer directly (0-based, clamped)
router.put('/:id/act', async (req, res) => {
  try {
    const { index } = req.body;
    if (!Number.isInteger(index) || index < 0) {
      return res.status(400).json({ error: 'index must be a non-negative integer' });
    }
    const result = await campaignPlanService.setCampaignAct(req.params.id, index);
    res.json(result);
  } catch (error) {
    handleServerError(res, error, 'set campaign act');
  }
});

// PUT /api/campaign/:id/plan/:section - Update a section of the campaign plan
router.put('/:id/plan/:section', async (req, res) => {
  try {
    const plan = await campaignPlanService.updatePlanSection(
      req.params.id,
      req.params.section,
      req.body
    );
    res.json(plan);
  } catch (error) {
    handleServerError(res, error, 'update plan section');
  }
});

// POST /api/campaign/:id/plan/world-event - Add a world event
router.post('/:id/plan/world-event', async (req, res) => {
  try {
    const plan = await campaignPlanService.addWorldEvent(req.params.id, req.body);
    res.json(plan);
  } catch (error) {
    handleServerError(res, error, 'add world event');
  }
});

// POST /api/campaign/:id/plan/npc - Add an NPC to the plan
router.post('/:id/plan/npc', async (req, res) => {
  try {
    const plan = await campaignPlanService.addNPC(req.params.id, req.body);
    res.json(plan);
  } catch (error) {
    handleServerError(res, error, 'add NPC');
  }
});

export default router;
