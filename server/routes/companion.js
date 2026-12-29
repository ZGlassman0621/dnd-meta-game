import express from 'express';
import { companionSlotMax } from '../services/spellSlotService.js';
import { dbAll, dbGet, dbRun } from '../database.js';
import { getMulticlassSpellSlots } from '../config/levelProgression.js';
import { safeParse } from '../utils/safeParse.js';
import { handleServerError } from '../utils/errorHandler.js';
import { sendOnActivity, getAwayCompanions, getActivityById, recallCompanion } from '../services/companionActivityService.js';
// Phase 0 (clock unification): activity start/resolution days come from the
// unified world_clock (absolute scale — the one entity_schedule lives on),
// never from characters.game_day (day-of-year scale). That mismatch WAS the
// companion-activity clock split.
import { getCurrentDay } from '../services/scheduleService.js';
import { ensureCompanionProgressionInitialized } from '../services/progressionCompanionService.js';
import { companionForPlayer, companyForPlayer } from '../services/companionViewService.js';
import { CONDITION_NAMES } from '../data/conditions.js';

// Phase 10: parse `companion_class_levels` (multiclass breakdown) with a
// fallback to the legacy single-class columns. Returns an array of
// `{ class, level, subclass }`.
function parseCompanionClassLevels(companion) {
  if (companion.companion_class_levels) {
    const parsed = safeParse(companion.companion_class_levels, null);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  }
  // Legacy single-class fallback
  if (companion.companion_class) {
    return [{
      class: companion.companion_class,
      level: companion.companion_level || 1,
      subclass: companion.companion_subclass || null
    }];
  }
  return [];
}

// Phase 7: normalized set of condition keys we'll accept. Same casing the
// detectConditionChanges pipeline uses (lowercase_underscore).
const VALID_CONDITION_KEYS = new Set(
  CONDITION_NAMES.map(n => n.toLowerCase().replace(/\s+/g, '_'))
);
const EXHAUSTION_KEYS = new Set(
  ['exhaustion_1', 'exhaustion_2', 'exhaustion_3', 'exhaustion_4', 'exhaustion_5', 'exhaustion_6']
);
const router = express.Router();

// Everybody who travels with a character, as the player knows them (companionViewService).
router.get('/character/:characterId', async (req, res) => {
  try {
    res.json(await companyForPlayer(req.params.characterId));
  } catch (error) {
    handleServerError(res, error, 'fetch companions');
  }
});

router.get('/:id', async (req, res) => {
  try {
    const companion = await companionForPlayer(req.params.id);
    if (!companion) return res.status(404).json({ error: 'Companion not found' });
    res.json(companion);
  } catch (error) {
    handleServerError(res, error, 'fetch companion');
  }
});

// Nobody is recruited, made, redesigned, levelled or sent away from a page (companions-systems-review,
// 2026-12-28): people are asked in play (recruitmentService), leave in play (companionStayService) and grow
// by their own choice (companionLevelService). Death saves are the engine's (companionDeathService).

// Get full progression snapshot for a companion (theme + unlocks + ancestry feats)
router.get('/:id/progression', async (req, res) => {
  try {
    await ensureCompanionProgressionInitialized(req.params.id);

    const companion = await dbGet(
      `SELECT c.id, c.companion_class, c.companion_level, n.name, n.race
       FROM companions c JOIN npcs n ON c.npc_id = n.id
       WHERE c.id = ?`,
      [req.params.id]
    );
    if (!companion) {
      return res.status(404).json({ error: 'Companion not found' });
    }

    const themeRow = await dbGet(
      `SELECT ct.theme_id, ct.path_choice, t.name as theme_name,
              t.identity, t.signature_skill_1, t.signature_skill_2, t.tags
       FROM companion_themes ct JOIN themes t ON ct.theme_id = t.id
       WHERE ct.companion_id = ?`,
      [req.params.id]
    );

    const unlocks = await dbAll(
      `SELECT ctu.tier, ctu.unlocked_at_level, ctu.narrative_delivery,
              ta.ability_name, ta.ability_description, ta.mechanics, ta.flavor_text
       FROM companion_theme_unlocks ctu
       LEFT JOIN theme_abilities ta ON ctu.tier_ability_id = ta.id
       WHERE ctu.companion_id = ?
       ORDER BY ctu.tier`,
      [req.params.id]
    );

    let themeAllTiers = [];
    if (themeRow) {
      themeAllTiers = await dbAll(
        `SELECT tier, ability_name, ability_description, mechanics, flavor_text, path_variant
         FROM theme_abilities WHERE theme_id = ?
         ORDER BY tier, path_variant`,
        [themeRow.theme_id]
      );
    }

    const ancestryFeats = await dbAll(
      `SELECT caf.tier, caf.selected_at_level, caf.narrative_delivery, af.list_id,
              af.feat_name, af.description, af.mechanics, af.flavor_text
       FROM companion_ancestry_feats caf
       JOIN ancestry_feats af ON caf.feat_id = af.id
       WHERE caf.companion_id = ?
       ORDER BY caf.tier`,
      [req.params.id]
    );

    res.json({
      companion: {
        id: companion.id,
        name: companion.name,
        race: companion.race,
        class: companion.companion_class,
        level: companion.companion_level
      },
      theme: themeRow
        ? { ...themeRow, tags: themeRow.tags ? JSON.parse(themeRow.tags) : [] }
        : null,
      theme_all_tiers: themeAllTiers,
      theme_unlocks: unlocks,
      ancestry_feats: ancestryFeats
    });
  } catch (error) {
    handleServerError(res, error, 'fetch companion progression');
  }
});

// ============================================================================
// Phase 6: Rest + Spell Slots
//
// Mirrors the character-side endpoints (/rest/:id, /spell-slots/:id,
// /spell-slots/:id/use, /spell-slots/:id/restore) but reads/writes the
// companion columns. Max spell slots are computed on demand from
// companion_class + companion_level via getSpellSlots(); only the
// `companion_spell_slots_used` map is persisted.
//
// Non-spellcasting companions (fighter, barbarian, etc.) get an empty
// `{}` max from getSpellSlots(), so /use returns 400 for them.
//
// Warlocks reset pact slots on short rest (pact magic recharges quickly);
// all other casters recover slots on long rest.
// ============================================================================

// Get companion's spell slots (max + used)
// Phase 10: use multiclass math when class_levels has more than one class;
// otherwise fall back to single-class getSpellSlots() for back-compat.
router.get('/:id/spell-slots', async (req, res) => {
  try {
    const companion = await dbGet('SELECT * FROM companions WHERE id = ?', [req.params.id]);
    if (!companion) return res.status(404).json({ error: 'Companion not found' });

    if (!companion.companion_class || companion.progression_type !== 'class_based') {
      return res.json({
        max: {},
        used: {},
        class: companion.companion_class,
        level: companion.companion_level,
        progression_type: companion.progression_type
      });
    }

    const classLevels = parseCompanionClassLevels(companion);
    let max = {};
    let pactMagic = null;

    if (classLevels.length > 1) {
      const mc = getMulticlassSpellSlots(classLevels);
      max = companionSlotMax(companion);
      pactMagic = mc.pactMagic || null;
    } else {
      max = companionSlotMax(companion);
    }

    const used = safeParse(companion.companion_spell_slots_used, {});

    res.json({
      max,
      used,
      class: companion.companion_class,
      level: companion.companion_level,
      class_levels: classLevels,
      pact_magic: pactMagic
    });
  } catch (error) {
    handleServerError(res, error, 'fetch companion spell slots');
  }
});

// Use a companion spell slot
router.post('/:id/spell-slots/use', async (req, res) => {
  try {
    const { level } = req.body;
    if (!level || level < 1 || level > 9) {
      return res.status(400).json({ error: 'Invalid spell level (1-9)' });
    }

    const companion = await dbGet('SELECT * FROM companions WHERE id = ?', [req.params.id]);
    if (!companion) return res.status(404).json({ error: 'Companion not found' });

    if (!companion.companion_class || companion.progression_type !== 'class_based') {
      return res.status(400).json({ error: 'Only class-based companions have spell slots' });
    }

    const max = companionSlotMax(companion);
    const used = safeParse(companion.companion_spell_slots_used, {});

    const maxForLevel = max[level] || 0;
    const usedForLevel = used[level] || 0;

    if (maxForLevel === 0) {
      return res.status(400).json({ error: `This companion has no level ${level} spell slots` });
    }
    if (usedForLevel >= maxForLevel) {
      return res.status(400).json({ error: `No level ${level} spell slots remaining` });
    }

    used[level] = usedForLevel + 1;
    await dbRun(
      'UPDATE companions SET companion_spell_slots_used = ? WHERE id = ?',
      [JSON.stringify(used), req.params.id]
    );

    res.json({ success: true, level, remaining: maxForLevel - used[level], max: maxForLevel });
  } catch (error) {
    handleServerError(res, error, 'use companion spell slot');
  }
});

// Restore a companion spell slot (e.g., Arcane Recovery narrative)
router.post('/:id/spell-slots/restore', async (req, res) => {
  try {
    const { level } = req.body;
    if (!level || level < 1 || level > 9) {
      return res.status(400).json({ error: 'Invalid spell level (1-9)' });
    }

    const companion = await dbGet('SELECT * FROM companions WHERE id = ?', [req.params.id]);
    if (!companion) return res.status(404).json({ error: 'Companion not found' });

    const max = companionSlotMax(companion);
    const used = safeParse(companion.companion_spell_slots_used, {});

    const maxForLevel = max[level] || 0;
    const usedForLevel = used[level] || 0;

    if (usedForLevel <= 0) {
      return res.status(400).json({ error: `No used level ${level} slots to restore` });
    }

    used[level] = usedForLevel - 1;
    await dbRun(
      'UPDATE companions SET companion_spell_slots_used = ? WHERE id = ?',
      [JSON.stringify(used), req.params.id]
    );

    res.json({ success: true, level, remaining: maxForLevel - used[level], max: maxForLevel });
  } catch (error) {
    handleServerError(res, error, 'restore companion spell slot');
  }
});

// ============================================================================
// Phase 7: Combat Safety — Conditions + Death Saves
//
// Persistent condition tracking (previously session-only client state) and
// full death save tracking (previously nonexistent). Conditions use the same
// lowercase_underscore keys as the session ConditionPanel, stored as a JSON
// array on `companions.active_conditions`. Exhaustion is mutually exclusive
// (at most one `exhaustion_N` key at a time) — adding exhaustion_N strips
// other exhaustion levels automatically.
//
// Death saves: classic 5e rules. Three successes → stabilized. Three failures
// → dead. A d20 roll of 20 revives the companion at 1 HP. A roll of 1 counts
// as two failures. Any positive HP change resets the save tallies.
// ============================================================================

// Get the companion's active conditions
router.get('/:id/conditions', async (req, res) => {
  try {
    const companion = await dbGet('SELECT active_conditions FROM companions WHERE id = ?', [req.params.id]);
    if (!companion) return res.status(404).json({ error: 'Companion not found' });
    const conditions = safeParse(companion.active_conditions, []);
    res.json({ conditions });
  } catch (error) {
    handleServerError(res, error, 'fetch companion conditions');
  }
});

// Add a condition
router.post('/:id/conditions/add', async (req, res) => {
  try {
    const { condition } = req.body || {};
    if (!condition || typeof condition !== 'string') {
      return res.status(400).json({ error: 'condition is required' });
    }
    const key = condition.toLowerCase().replace(/\s+/g, '_');
    if (!VALID_CONDITION_KEYS.has(key)) {
      return res.status(400).json({ error: `Unknown condition: ${condition}` });
    }

    const companion = await dbGet('SELECT active_conditions FROM companions WHERE id = ?', [req.params.id]);
    if (!companion) return res.status(404).json({ error: 'Companion not found' });

    let conditions = safeParse(companion.active_conditions, []);
    if (EXHAUSTION_KEYS.has(key)) {
      // Exhaustion is mutually exclusive — strip other exhaustion levels
      conditions = conditions.filter(c => !EXHAUSTION_KEYS.has(c));
    }
    if (!conditions.includes(key)) conditions.push(key);

    await dbRun(
      'UPDATE companions SET active_conditions = ? WHERE id = ?',
      [JSON.stringify(conditions), req.params.id]
    );
    res.json({ conditions });
  } catch (error) {
    handleServerError(res, error, 'add companion condition');
  }
});

// Remove a condition
router.post('/:id/conditions/remove', async (req, res) => {
  try {
    const { condition } = req.body || {};
    if (!condition || typeof condition !== 'string') {
      return res.status(400).json({ error: 'condition is required' });
    }
    const key = condition.toLowerCase().replace(/\s+/g, '_');
    if (/^ordeal_/.test(key)) return res.status(400).json({ error: 'Only long rests ease what is left of having been dead.' });

    const companion = await dbGet('SELECT active_conditions FROM companions WHERE id = ?', [req.params.id]);
    if (!companion) return res.status(404).json({ error: 'Companion not found' });

    const conditions = safeParse(companion.active_conditions, []).filter(c => c !== key);
    await dbRun(
      'UPDATE companions SET active_conditions = ? WHERE id = ?',
      [JSON.stringify(conditions), req.params.id]
    );
    res.json({ conditions });
  } catch (error) {
    handleServerError(res, error, 'remove companion condition');
  }
});

// Death saves as they stand. The engine rolls them.
router.get('/:id/death-saves', async (req, res) => {
  try {
    const companion = await dbGet(
      'SELECT death_save_successes, death_save_failures, companion_current_hp FROM companions WHERE id = ?',
      [req.params.id]
    );
    if (!companion) return res.status(404).json({ error: 'Companion not found' });
    res.json({
      successes: companion.death_save_successes || 0,
      failures: companion.death_save_failures || 0,
      at_zero_hp: (companion.companion_current_hp || 0) <= 0
    });
  } catch (error) {
    handleServerError(res, error, 'fetch companion death saves');
  }
});

// ============================================================================
// Phase 8: Item Transfer (Character ↔ Companion)
//
// Characters and companions both store their `inventory` as a JSON array of
// `{ name, quantity }` objects (matching the merchant-transaction pattern in
// dmSession.js). These endpoints move items between the two without opening
// the full CompanionEditor.
//
// `quantity` is optional on transfer — defaults to all available. Partial
// quantities are supported: give/take N of the M total, split stacks.
// ============================================================================

// Shared helper — add an item (name + quantity) to an inventory array,
// merging with an existing stack if present.
function inventoryAddItem(inventory, item, quantity) {
  // A thing with marks of its own (notches, a loot record) is not one of a stack.
  const own = (i) => !!(i.notches || i.loot_id || i.owner);
  const existing = inventory.find(i => (i.name || '').toLowerCase() === item.name.toLowerCase() && !own(i) && !own(item));
  if (existing) {
    existing.quantity = (existing.quantity || 1) + quantity;
  } else {
    inventory.push({ ...item, quantity });
  }
  return inventory;
}

// Shared helper — remove `quantity` of itemName from an inventory array.
// Returns { ok, removed, remainingStack } or { ok:false, error }.
function inventoryRemoveItem(inventory, itemName, quantity) {
  const idx = inventory.findIndex(i => (i.name || '').toLowerCase() === itemName.toLowerCase());
  if (idx === -1) return { ok: false, error: `Item '${itemName}' not found in source inventory` };

  const item = inventory[idx];
  const have = item.quantity || 1;
  if (quantity > have) return { ok: false, error: `Only ${have} of '${itemName}' available (asked for ${quantity})` };

  if (quantity === have) {
    inventory.splice(idx, 1);
    return { ok: true, removed: { ...item }, remainingStack: null };
  } else {
    item.quantity = have - quantity;
    return { ok: true, removed: { ...item, quantity }, remainingStack: item };
  }
}

const VALID_EQUIP_SLOTS = new Set(['mainHand', 'offHand', 'armor']);

// Equip an item from the party pool onto this companion
router.post('/:id/equip', async (req, res) => {
  try {
    const { slot, itemName } = req.body || {};
    if (!slot || !VALID_EQUIP_SLOTS.has(slot)) {
      return res.status(400).json({ error: `slot must be one of: ${[...VALID_EQUIP_SLOTS].join(', ')}` });
    }
    if (!itemName) return res.status(400).json({ error: 'itemName is required' });

    const companion = await dbGet(
      'SELECT id, recruited_by_character_id, equipment FROM companions WHERE id = ?',
      [req.params.id]
    );
    if (!companion) return res.status(404).json({ error: 'Companion not found' });

    const character = await dbGet(
      'SELECT id, inventory FROM characters WHERE id = ?',
      [companion.recruited_by_character_id]
    );
    if (!character) return res.status(404).json({ error: 'Recruiting character not found' });

    const partyInv = safeParse(character.inventory, []);
    const equipment = safeParse(companion.equipment, {});

    const remove = inventoryRemoveItem(partyInv, itemName, 1);
    if (!remove.ok) return res.status(400).json({ error: remove.error });

    // If something was already in that slot, return it to the party pool
    const previous = equipment[slot];
    if (previous && previous.name) {
      inventoryAddItem(partyInv, previous, 1);
    }

    // Equipment shape stays minimal (just { name }). Callers that need
    // mechanical detail (damage, AC bonus) update via PUT /companion/:id.
    // Its marks go with it: notches, and what is known of it.
    const { quantity: _one, ...worn } = remove.removed;
    equipment[slot] = worn;

    await dbRun(
      'UPDATE characters SET inventory = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [JSON.stringify(partyInv), character.id]
    );
    await dbRun(
      'UPDATE companions SET equipment = ? WHERE id = ?',
      [JSON.stringify(equipment), req.params.id]
    );

    res.json({
      success: true,
      slot,
      equipped: equipment[slot],
      returned_to_pool: previous || null,
      party_inventory: partyInv
    });
  } catch (error) {
    handleServerError(res, error, 'equip companion item');
  }
});

// Unequip an item from this companion back to the party pool
router.post('/:id/unequip', async (req, res) => {
  try {
    const { slot } = req.body || {};
    if (!slot || !VALID_EQUIP_SLOTS.has(slot)) {
      return res.status(400).json({ error: `slot must be one of: ${[...VALID_EQUIP_SLOTS].join(', ')}` });
    }

    const companion = await dbGet(
      'SELECT id, recruited_by_character_id, equipment FROM companions WHERE id = ?',
      [req.params.id]
    );
    if (!companion) return res.status(404).json({ error: 'Companion not found' });

    const equipment = safeParse(companion.equipment, {});
    const current = equipment[slot];
    if (!current || !current.name) {
      return res.status(400).json({ error: `No item equipped in ${slot}` });
    }

    const character = await dbGet(
      'SELECT id, inventory FROM characters WHERE id = ?',
      [companion.recruited_by_character_id]
    );
    if (!character) return res.status(404).json({ error: 'Recruiting character not found' });

    const partyInv = safeParse(character.inventory, []);
    inventoryAddItem(partyInv, current, 1);
    equipment[slot] = null;

    await dbRun(
      'UPDATE characters SET inventory = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [JSON.stringify(partyInv), character.id]
    );
    await dbRun(
      'UPDATE companions SET equipment = ? WHERE id = ?',
      [JSON.stringify(equipment), req.params.id]
    );

    res.json({
      success: true,
      slot,
      returned_to_pool: current,
      party_inventory: partyInv
    });
  } catch (error) {
    handleServerError(res, error, 'unequip companion item');
  }
});

// ---- Retired Phase 8/9 endpoints (410 Gone) ----
// give-item / take-item / merchant-transaction were retired in the M1
// inventory unification: companion inventory now flows through the equip /
// unequip routes and the party inventory system. These stubs exist so old
// clients get an explicit "gone, update your client" instead of a bare 404.
for (const retiredPath of ['give-item', 'take-item', 'merchant-transaction']) {
  router.post(`/:id/${retiredPath}`, (req, res) => {
    res.status(410).json({
      error: `POST /api/companion/:id/${retiredPath} was retired; use the equip/unequip and party inventory endpoints instead`,
      code: 'ENDPOINT_RETIRED'
    });
  });
}

// ============================================================
// COMPANION ACTIVITY ROUTES
// ============================================================

// Send companion on independent activity
router.post('/:id/send-activity', async (req, res) => {
  try {
    const companion = await dbGet(`
      SELECT c.*, n.name FROM companions c
      JOIN npcs n ON c.npc_id = n.id
      WHERE c.id = ? AND c.status = 'active'
    `, [req.params.id]);

    if (!companion) {
      return res.status(404).json({ error: 'Companion not found or not active' });
    }

    const character = await dbGet('SELECT campaign_id, game_day FROM characters WHERE id = ?', [companion.recruited_by_character_id]);

    const activity = await sendOnActivity(companion.id, {
      activity_type: req.body.activity_type,
      description: req.body.description,
      location: req.body.location,
      objectives: req.body.objectives || [],
      duration_days: req.body.duration_days || 3,
      campaign_id: character?.campaign_id,
      current_game_day: await getCurrentDay(character?.campaign_id ?? null)
    });

    res.json({
      message: `${companion.name} has been sent on a ${req.body.activity_type} activity.`,
      activity
    });
  } catch (error) {
    handleServerError(res, error, 'send companion on activity');
  }
});

// Get away companions for a character
router.get('/character/:characterId/away', async (req, res) => {
  try {
    const companions = await getAwayCompanions(parseInt(req.params.characterId));
    res.json(companions);
  } catch (error) {
    handleServerError(res, error, 'fetch away companions');
  }
});

// Recall companion from activity early
router.post('/activity/:activityId/recall', async (req, res) => {
  try {
    const activity = await getActivityById(parseInt(req.params.activityId));
    if (!activity) {
      return res.status(404).json({ error: 'Activity not found' });
    }

    const character = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [activity.character_id]);
    const result = await recallCompanion(parseInt(req.params.activityId), await getCurrentDay(character?.campaign_id ?? null));

    res.json(result);
  } catch (error) {
    handleServerError(res, error, 'recall companion');
  }
});

// Get activity status
router.get('/activity/:activityId', async (req, res) => {
  try {
    const activity = await getActivityById(parseInt(req.params.activityId));
    if (!activity) {
      return res.status(404).json({ error: 'Activity not found' });
    }
    res.json(activity);
  } catch (error) {
    handleServerError(res, error, 'fetch activity status');
  }
});

export default router;
