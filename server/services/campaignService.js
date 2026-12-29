import db, { dbAll, dbGet, dbRun } from '../database.js';
import { withLiveBuildState } from './buildsInProgress.js';

/**
 * Campaign Service - CRUD operations for campaigns
 */

/**
 * Create a new campaign
 */
export async function createCampaign(data) {
  const {
    name,
    description = null,
    setting = 'Forgotten Realms',
    tone = 'heroic fantasy',
    starting_location = null,
    time_ratio = 'normal',
    user_id = null
  } = data;

  const result = await dbRun(`
    INSERT INTO campaigns (name, description, setting, tone, starting_location, time_ratio, user_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [name, description, setting, tone, starting_location, time_ratio, user_id]);

  return getCampaignById(result.lastInsertRowid);
}

/**
 * Get a campaign by ID. Optionally scope to a user — the route layer
 * should ALWAYS pass userId for any endpoint reachable by a logged-in
 * user. Omitting userId returns the campaign regardless of owner, which
 * is only safe for internal service calls that have already verified
 * ownership some other way.
 */
export async function getCampaignById(id, userId = null) {
  if (userId) {
    return withLiveBuildState(await dbGet('SELECT * FROM campaigns WHERE id = ? AND user_id = ?', [id, userId]));
  }
  return withLiveBuildState(await dbGet('SELECT * FROM campaigns WHERE id = ?', [id]));
}

/**
 * Get all campaigns. Requires a userId to return results; callers without
 * a user context get an empty list rather than leaking every user's data.
 */
export async function getAllCampaigns(userId = null) {
  if (!userId) return [];
  return (await dbAll('SELECT * FROM campaigns WHERE user_id = ? ORDER BY updated_at DESC', [userId])).map(withLiveBuildState);
}

/**
 * Get active campaigns. Same user-required contract as getAllCampaigns.
 */
export async function getActiveCampaigns(userId = null) {
  if (!userId) return [];
  return (await dbAll("SELECT * FROM campaigns WHERE user_id = ? AND status = 'active' ORDER BY updated_at DESC", [userId])).map(withLiveBuildState);
}

/**
 * Update a campaign
 */
export async function updateCampaign(id, data) {
  const campaign = await getCampaignById(id);
  if (!campaign) return null;

  const {
    name = campaign.name,
    description = campaign.description,
    setting = campaign.setting,
    tone = campaign.tone,
    starting_location = campaign.starting_location,
    status = campaign.status,
    time_ratio = campaign.time_ratio
  } = data;

  await dbRun(`
    UPDATE campaigns
    SET name = ?, description = ?, setting = ?, tone = ?,
        starting_location = ?, status = ?, time_ratio = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [name, description, setting, tone, starting_location, status, time_ratio, id]);

  return getCampaignById(id);
}

/**
 * Delete a campaign (soft delete by setting status to 'archived')
 */
export async function archiveCampaign(id) {
  await dbRun(`
    UPDATE campaigns SET status = 'archived', updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `, [id]);
  return getCampaignById(id);
}

/**
 * Tables whose rows are the campaign's own and go with it, children before
 * parents. tests/audit-fixes-server.test.js reads the schema and fails when a
 * new table refers to campaigns and is not handled here.
 *
 * Kept on purpose: what belongs to the character (crafting, legendary items,
 * trials, lasting costs, downtime, threads) and the logs (rolls, fights, model
 * calls). They hold no link that stops the delete, and campaign ids are never
 * used twice.
 */
export const CAMPAIGN_OWNED = [
  'story_chronicles', 'campaign_chronicle_rollups', 'canon_facts', 'long_term_projects', 'character_notoriety',
  'recruitment_asks', 'companion_terms', 'companion_strains', 'companion_signs', 'relationship_ties', 'children', 'companion_goals', 'companion_advice', 'companion_level_choices', 'companion_deaths',
  'campaign_weather', 'weather_days', 'world_clock', 'consequence_log', 'social_attempts', 'person_bonds', 'conversation_log', 'heard_intake', 'heard_facts', 'room_lights', 'lair_durability',
  'merchant_inventories', 'narrative_queue', 'journeys', 'base_threats', 'party_bases',
  'fact_knowers', 'campaign_facts', 'chapter_threads', 'open_threads', 'campaign_events', 'campaign_skeletons',
  'chapter_builds', 'spoken_promises', 'campaign_fill_log', 'campaign_secrets', 'campaign_flags',
  'loot_hooks', 'loot_items', 'loot_sources', 'loot_orders', 'magic_dealers', 'estate_assets',
  'service_records', 'place_roads', 'world_additions', 'chapter_quests', 'chapter_people', 'chapter_places', 'campaign_chapters',
  'world_events', 'factions', 'quests', 'locations',
];

const SCENE_PARTS = ['scene_connections', 'scene_rooms'];

/**
 * Delete a campaign and everything that is its own; its characters stay, without
 * a campaign. One transaction: all of it goes, or a failure leaves the campaign
 * exactly as it was (audit B4).
 */
export async function deleteCampaign(id) {
  const tx = await db.transaction('write');
  const run = (sql) => tx.execute({ sql, args: [id] });
  try {
    // captive_json names one of this campaign's places, so it goes before the link does.
    await run('UPDATE characters SET captive_json = NULL, campaign_id = NULL, current_location_id = NULL WHERE campaign_id = ?');

    // Links into this campaign's places, events and factions from rows that stay,
    // and from its own rows to each other.
    const places = '(SELECT id FROM locations WHERE campaign_id = ?)';
    await run(`UPDATE characters SET current_location_id = NULL WHERE current_location_id IN ${places}`);
    await run(`UPDATE adventures SET location_id = NULL WHERE location_id IN ${places}`);
    await run(`UPDATE npc_relationships SET first_met_location_id = NULL WHERE first_met_location_id IN ${places}`);
    await run(`UPDATE factions SET headquarters_location_id = NULL WHERE headquarters_location_id IN ${places}`);
    await run(`UPDATE faction_goals SET target_location_id = NULL WHERE target_location_id IN ${places}`);
    await run(`UPDATE locations SET parent_location_id = NULL WHERE parent_location_id IN ${places}`);
    await run('UPDATE faction_goals SET target_faction_id = NULL WHERE target_faction_id IN (SELECT id FROM factions WHERE campaign_id = ?)');
    await run('UPDATE world_events SET triggered_by_event_id = NULL WHERE triggered_by_event_id IN (SELECT id FROM world_events WHERE campaign_id = ?)');
    await run('UPDATE world_events SET triggered_by_faction_id = NULL WHERE triggered_by_faction_id IN (SELECT id FROM factions WHERE campaign_id = ?)');

    // Children that carry no campaign_id of their own.
    await run('DELETE FROM quest_approaches WHERE chapter_quest_id IN (SELECT id FROM chapter_quests WHERE campaign_id = ?)');
    await run('DELETE FROM fled_enemies WHERE chapter_id IN (SELECT id FROM campaign_chapters WHERE campaign_id = ?)');
    for (const t of SCENE_PARTS) await run(`DELETE FROM ${t} WHERE scene_id IN (SELECT id FROM scenes WHERE campaign_id = ?)`);
    await run('DELETE FROM scenes WHERE campaign_id = ?');

    for (const t of CAMPAIGN_OWNED) await run(`DELETE FROM ${t} WHERE campaign_id = ?`);
    const result = await run('DELETE FROM campaigns WHERE id = ?');
    await tx.commit();
    return Number(result.rowsAffected) > 0;
  } catch (e) {
    await tx.rollback().catch(() => {});
    throw e;
  }
}

/**
 * Get all characters in a campaign
 */
export async function getCampaignCharacters(campaignId) {
  return dbAll('SELECT * FROM characters WHERE campaign_id = ?', [campaignId]);
}

/**
 * Assign a character to a campaign
 */
export async function assignCharacterToCampaign(characterId, campaignId) {
  // Clear campaign_config when switching campaigns so stale settings don't persist
  await dbRun(`
    UPDATE characters SET campaign_id = ?, campaign_config = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `, [campaignId, characterId]);
  return dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
}

/**
 * Get campaign statistics
 */
export async function getCampaignStats(campaignId) {
  const [characters, locations, quests, companions] = await Promise.all([
    dbAll('SELECT COUNT(*) as count FROM characters WHERE campaign_id = ?', [campaignId]),
    dbAll('SELECT COUNT(*) as count FROM locations WHERE campaign_id = ?', [campaignId]),
    dbAll('SELECT COUNT(*) as count FROM quests WHERE campaign_id = ?', [campaignId]),
    dbAll(`
      SELECT COUNT(*) as count FROM companions c
      JOIN characters ch ON c.recruited_by_character_id = ch.id
      WHERE ch.campaign_id = ?
    `, [campaignId])
  ]);

  return {
    characters: characters[0]?.count || 0,
    locations: locations[0]?.count || 0,
    quests: quests[0]?.count || 0,
    companions: companions[0]?.count || 0
  };
}
