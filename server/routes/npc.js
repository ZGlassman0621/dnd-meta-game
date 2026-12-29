import express from 'express';
import { dbAll, dbGet, dbRun } from '../database.js';
import { assignWorldId } from '../services/worldIdService.js';
import { handleServerError } from '../utils/errorHandler.js';

const router = express.Router();

// Get all NPCs
router.get('/', async (req, res) => {
  try {
    const npcs = await dbAll('SELECT * FROM npcs ORDER BY created_at DESC');
    res.json(npcs);
  } catch (error) {
    handleServerError(res, error, 'fetch NPCs');
  }
});

// Get a single NPC by ID
router.get('/:id', async (req, res) => {
  try {
    const npc = await dbGet('SELECT * FROM npcs WHERE id = ?', [req.params.id]);
    if (!npc) {
      return res.status(404).json({ error: 'NPC not found' });
    }
    res.json(npc);
  } catch (error) {
    handleServerError(res, error, 'fetch NPC');
  }
});

// Create a new NPC
router.post('/', async (req, res) => {
  try {
    const {
      name,
      nickname,
      race,
      gender,
      age,
      occupation,
      occupation_category,
      stat_block,
      cr,
      ac,
      hp,
      speed,
      ability_scores,
      skills,
      languages,
      height,
      build,
      hair_color,
      hair_style,
      eye_color,
      skin_tone,
      facial_features,
      distinguishing_marks,
      facial_hair,
      clothing_style,
      accessories,
      voice,
      personality_trait_1,
      personality_trait_2,
      mannerism,
      motivation,
      fear,
      secret,
      quirk,
      current_location,
      typical_locations,
      background_notes,
      relationship_to_party,
      campaign_availability,
      avatar
    } = req.body;

    if (!name || !race) {
      return res.status(400).json({ error: 'Name and race are required' });
    }

    const result = await dbRun(`
      INSERT INTO npcs (
        name, nickname, race, gender, age, occupation, occupation_category,
        stat_block, cr, ac, hp, speed, ability_scores, skills, languages,
        height, build, hair_color, hair_style, eye_color, skin_tone,
        facial_features, distinguishing_marks, facial_hair, clothing_style,
        accessories, voice, personality_trait_1, personality_trait_2,
        mannerism, motivation, fear, secret, quirk, current_location,
        typical_locations, background_notes, relationship_to_party, campaign_availability, avatar
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      name,
      nickname || null,
      race,
      gender || null,
      age || null,
      occupation || null,
      occupation_category || null,
      stat_block || 'commoner',
      cr || '0',
      ac || 10,
      hp || 4,
      speed || '30 ft.',
      typeof ability_scores === 'object' ? JSON.stringify(ability_scores) : ability_scores || '{"str":10,"dex":10,"con":10,"int":10,"wis":10,"cha":10}',
      typeof skills === 'object' ? JSON.stringify(skills) : skills || '[]',
      languages || 'Common',
      height || null,
      build || null,
      hair_color || null,
      hair_style || null,
      eye_color || null,
      skin_tone || null,
      Array.isArray(facial_features) ? JSON.stringify(facial_features) : facial_features || null,
      distinguishing_marks || null,
      facial_hair || null,
      clothing_style || null,
      accessories || null,
      voice || null,
      personality_trait_1 || null,
      personality_trait_2 || null,
      mannerism || null,
      motivation || null,
      fear || null,
      secret || null,
      quirk || null,
      current_location || null,
      typical_locations || null,
      background_notes || null,
      relationship_to_party || null,
      campaign_availability || 'available',
      avatar || null
    ]);

    // World ID (item 3, Tier 0): best-effort at creation — a counter
    // failure must never block creating an NPC; ensureWorldId at combat
    // load repairs any row this misses.
    try { await assignWorldId('npcs', result.lastInsertRowid); } catch (e) { console.error('[npc] world ID assignment failed:', e.message); }

    const newNpc = await dbGet('SELECT * FROM npcs WHERE id = ?', [result.lastInsertRowid]);

    // Voice palette (v1.0.33+): fire-and-forget generation for important NPCs
    // (companions, quest-givers, faction leaders). Minor NPCs generate
    // lazily after the 3-interaction threshold (see npcRelationshipService).
    try {
      const { generateVoicePaletteIfImportant } = await import('../services/npcVoiceService.js');
      generateVoicePaletteIfImportant(newNpc.id).catch(() => {});
    } catch (err) {
      // Silent-fail — palette generation is a polish feature, not blocking.
    }

    res.status(201).json(newNpc);
  } catch (error) {
    handleServerError(res, error, 'create NPC');
  }
});

// Update an NPC
router.put('/:id', async (req, res) => {
  try {
    const npc = await dbGet('SELECT * FROM npcs WHERE id = ?', [req.params.id]);
    if (!npc) {
      return res.status(404).json({ error: 'NPC not found' });
    }

    const {
      name,
      nickname,
      race,
      gender,
      age,
      occupation,
      occupation_category,
      stat_block,
      cr,
      ac,
      hp,
      speed,
      ability_scores,
      skills,
      languages,
      height,
      build,
      hair_color,
      hair_style,
      eye_color,
      skin_tone,
      facial_features,
      distinguishing_marks,
      facial_hair,
      clothing_style,
      accessories,
      voice,
      personality_trait_1,
      personality_trait_2,
      mannerism,
      motivation,
      fear,
      secret,
      quirk,
      current_location,
      typical_locations,
      background_notes,
      relationship_to_party,
      campaign_availability,
      avatar
    } = req.body;

    await dbRun(`
      UPDATE npcs SET
        name = ?, nickname = ?, race = ?, gender = ?, age = ?,
        occupation = ?, occupation_category = ?, stat_block = ?,
        cr = ?, ac = ?, hp = ?, speed = ?, ability_scores = ?,
        skills = ?, languages = ?, height = ?, build = ?,
        hair_color = ?, hair_style = ?, eye_color = ?, skin_tone = ?,
        facial_features = ?, distinguishing_marks = ?, facial_hair = ?,
        clothing_style = ?, accessories = ?, voice = ?,
        personality_trait_1 = ?, personality_trait_2 = ?, mannerism = ?,
        motivation = ?, fear = ?, secret = ?, quirk = ?,
        current_location = ?, typical_locations = ?, background_notes = ?,
        relationship_to_party = ?, campaign_availability = ?, avatar = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      name || npc.name,
      nickname !== undefined ? nickname : npc.nickname,
      race || npc.race,
      gender !== undefined ? gender : npc.gender,
      age !== undefined ? age : npc.age,
      occupation !== undefined ? occupation : npc.occupation,
      occupation_category !== undefined ? occupation_category : npc.occupation_category,
      stat_block || npc.stat_block,
      cr !== undefined ? cr : npc.cr,
      ac !== undefined ? ac : npc.ac,
      hp !== undefined ? hp : npc.hp,
      speed || npc.speed,
      ability_scores ? (typeof ability_scores === 'object' ? JSON.stringify(ability_scores) : ability_scores) : npc.ability_scores,
      skills ? (typeof skills === 'object' ? JSON.stringify(skills) : skills) : npc.skills,
      languages || npc.languages,
      height !== undefined ? height : npc.height,
      build !== undefined ? build : npc.build,
      hair_color !== undefined ? hair_color : npc.hair_color,
      hair_style !== undefined ? hair_style : npc.hair_style,
      eye_color !== undefined ? eye_color : npc.eye_color,
      skin_tone !== undefined ? skin_tone : npc.skin_tone,
      facial_features !== undefined ? (Array.isArray(facial_features) ? JSON.stringify(facial_features) : facial_features) : npc.facial_features,
      distinguishing_marks !== undefined ? distinguishing_marks : npc.distinguishing_marks,
      facial_hair !== undefined ? facial_hair : npc.facial_hair,
      clothing_style !== undefined ? clothing_style : npc.clothing_style,
      accessories !== undefined ? accessories : npc.accessories,
      voice !== undefined ? voice : npc.voice,
      personality_trait_1 !== undefined ? personality_trait_1 : npc.personality_trait_1,
      personality_trait_2 !== undefined ? personality_trait_2 : npc.personality_trait_2,
      mannerism !== undefined ? mannerism : npc.mannerism,
      motivation !== undefined ? motivation : npc.motivation,
      fear !== undefined ? fear : npc.fear,
      secret !== undefined ? secret : npc.secret,
      quirk !== undefined ? quirk : npc.quirk,
      current_location !== undefined ? current_location : npc.current_location,
      typical_locations !== undefined ? typical_locations : npc.typical_locations,
      background_notes !== undefined ? background_notes : npc.background_notes,
      relationship_to_party !== undefined ? relationship_to_party : npc.relationship_to_party,
      campaign_availability !== undefined ? campaign_availability : npc.campaign_availability,
      avatar !== undefined ? avatar : npc.avatar,
      req.params.id
    ]);

    const updatedNpc = await dbGet('SELECT * FROM npcs WHERE id = ?', [req.params.id]);
    res.json(updatedNpc);
  } catch (error) {
    handleServerError(res, error, 'update NPC');
  }
});

// Delete an NPC
router.delete('/:id', async (req, res) => {
  try {
    const npc = await dbGet('SELECT * FROM npcs WHERE id = ?', [req.params.id]);
    if (!npc) {
      return res.status(404).json({ error: 'NPC not found' });
    }

    await dbRun('DELETE FROM npcs WHERE id = ?', [req.params.id]);
    res.json({ message: 'NPC deleted successfully' });
  } catch (error) {
    handleServerError(res, error, 'delete NPC');
  }
});

// Get NPCs available for campaigns (not marked as 'hidden'): what a stranger could see, never what they want or hide
router.get('/available/campaign', async (req, res) => {
  try {
    const npcs = await dbAll(`
      SELECT id, name, nickname, race, gender, occupation, current_location, relationship_to_party, campaign_availability, avatar FROM npcs
      WHERE campaign_availability != 'hidden'
      ORDER BY name ASC
    `);
    res.json(npcs);
  } catch (error) {
    handleServerError(res, error, 'fetch available NPCs');
  }
});

// Search NPCs by name or occupation
router.get('/search/:query', async (req, res) => {
  try {
    const query = `%${req.params.query}%`;
    const npcs = await dbAll(`
      SELECT * FROM npcs
      WHERE name LIKE ? OR nickname LIKE ? OR occupation LIKE ? OR current_location LIKE ?
      ORDER BY name ASC
    `, [query, query, query, query]);
    res.json(npcs);
  } catch (error) {
    handleServerError(res, error, 'search NPCs');
  }
});

export default router;
