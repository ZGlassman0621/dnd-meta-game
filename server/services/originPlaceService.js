/**
 * Where a character can be from, in the year of the campaign they are for
 * (creator-era-gating, Zach 2026-12-27). The places and their years are data:
 * client/src/data/realmsPlaces.js, which the creator reads too.
 * Who can have taught them follows the same year: realmsOrganizations.js.
 */
import { dbGet, dbRun } from '../database.js';
import { BREWERY } from '../data/campaignOutlines/brewery.js';
import { placeNotThere, placeOnceNamed, unheardOf } from '../../client/src/data/realmsPlaces.js';
import { nobodyTaught, organizationNotThere, themeThere, unheardOfGroup } from '../../client/src/data/realmsOrganizations.js';
import { picksRealmsPlace } from '../../client/src/data/originSettings.js';
import { getActiveCampaigns } from './campaignService.js';
import { isFinishedCharacter } from './creationLockService.js';
import { resolveTheme } from './themeService.js';

const REALMS = 'Forgotten Realms';

/**
 * The year a campaign is in now. A built campaign's own clock says; one not yet
 * built has its recorded year; with none recorded, the year a new campaign opens
 * in. Reads only: getClock would start a clock for a campaign that has none.
 */
export async function campaignYear(campaignId) {
  const c = campaignId == null ? null : await dbGet(
    'SELECT c.year, c.build_state, w.current_year FROM campaigns c LEFT JOIN world_clock w ON w.campaign_id = c.id WHERE c.id = ?', [campaignId]);
  if (c?.year == null) return BREWERY.year;
  return c.build_state === 'ready' ? (c.current_year ?? c.year) : c.year;
}

/** A theme's place choice for this origin: the kind of Realms place it is, or null. */
function realmsPlaceKind(theme, originSetting) {
  if (theme?.creation_choice_source !== 'origin_regions') return null;
  return picksRealmsPlace(String(originSetting || '').trim(), theme.creation_choice_place) ? theme.creation_choice_place : null;
}

/** What a finished character already has. It stays theirs, whatever the year. */
function heldPlaces(row, themeId, pathChoice) {
  if (!isFinishedCharacter(row)) return null;
  return {
    region: row.origin_setting === REALMS ? row.origin_region ?? null : null,
    homeCity: row.origin_setting === REALMS ? row.home_city ?? null : null,
    location: realmsPlaceKind(resolveTheme(themeId), row.origin_setting) ? pathChoice ?? null : null,
    theme: themeId ?? null,
  };
}

/**
 * What the creator needs to list homes: { year, held }. A character not saved
 * yet is for the campaign the first save would put them in (POST /api/character).
 */
export async function originPlacesFor({ characterId = null, userId = null } = {}) {
  const row = characterId == null ? null : await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!row) return { year: await campaignYear((await getActiveCampaigns(userId))[0]?.id), held: null };
  const organizations = isFinishedCharacter(row) ? row.organizations ?? null : null;
  const theme = await dbGet('SELECT theme_id, path_choice FROM character_themes WHERE character_id = ?', [row.id]);
  const held = heldPlaces(row, theme?.theme_id, theme?.path_choice);
  return { year: await campaignYear(row.campaign_id), held: held && { ...held, organizations } };
}

/**
 * The commit's check: errors for a home that names a listed place with no such
 * name in that year. Free text passes unless it names one.
 *   answer  { originSetting, originRegion, homeCity, theme, pathChoice }
 *   stored  { row, themeId, pathChoice } as it was before this commit
 */
export function originPlaceErrors(answer, year, stored = {}) {
  const held = heldPlaces(stored.row, stored.themeId, stored.pathChoice);
  const errors = [];
  const check = (field, text, kept) => {
    const unknown = text === kept ? '' : placeNotThere(text, year);
    if (unknown) errors.push(`${field}: ${unheardOf(unknown)}`);
  };
  if (String(answer.originSetting || '').trim() === REALMS) {
    check('originRegion', answer.originRegion, held?.region);
    check('homeCity', answer.homeCity, held?.homeCity);
  }
  if (realmsPlaceKind(answer.theme, answer.originSetting)) check('themePathChoice', answer.pathChoice, held?.location);
  return errors;
}

/** The errors for a theme taught by people who are not there yet in that year. `stored` as above. */
export function themeErrors(theme, year, stored = {}) {
  if (!theme || themeThere(theme, year) || heldPlaces(stored.row, stored.themeId)?.theme === theme.id) return [];
  return [`themeId: ${nobodyTaught(theme)}`];
}

/**
 * The errors for an Organizations answer that names one not there yet. Only the listed
 * names are judged; anything else the player writes is theirs, and nothing is cut.
 * `row` is the character as stored: what a finished one already has is never refused.
 */
export function organizationErrors(text, year, row = null) {
  const unknown = organizationNotThere(text, year, row && isFinishedCharacter(row) ? row.organizations : '');
  return unknown ? [`organizations: ${unheardOfGroup(unknown)}`] : [];
}

/** Write the lasting identity beside each stored name. Read from the rows, never from a request. */
export async function recordOriginPlaces(characterId) {
  const row = await dbGet('SELECT origin_setting, origin_region, home_city FROM characters WHERE id = ?', [characterId]);
  if (!row) return;
  const region = row.origin_setting === REALMS ? placeOnceNamed(row.origin_region, 'region') : null;
  const city = row.origin_setting === REALMS ? placeOnceNamed(row.home_city, 'city') : null;
  await dbRun('UPDATE characters SET origin_region_place_id = ?, home_city_place_id = ? WHERE id = ?', [region?.id ?? null, city?.id ?? null, characterId]);
  const theme = await dbGet('SELECT theme_id, path_choice FROM character_themes WHERE character_id = ?', [characterId]);
  if (!theme) return;
  const location = realmsPlaceKind(resolveTheme(theme.theme_id), row.origin_setting) ? placeOnceNamed(theme.path_choice, realmsPlaceKind(resolveTheme(theme.theme_id), row.origin_setting)) : null;
  await dbRun('UPDATE character_themes SET path_place_id = ? WHERE character_id = ?', [location?.id ?? null, characterId]);
}
