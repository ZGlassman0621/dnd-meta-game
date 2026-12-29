/**
 * Live state: the facts that change while a session is played, read from their
 * records at every call (prompt-cleanup, 2026-12-22).
 *
 * The system prompt is written once, when the session opens. Hit points, spell slots,
 * the weather and the shelter over the party's heads used to be written into it there
 * and then corrected further down, so the DM held two answers and a note about which to
 * believe. They are now said once, here:
 *
 *   • CURRENT VITALS — hit points, death saves, captivity, purse, lasting costs, and each
 *     companion's hit points and slots. Appended to the prompt of every call.
 *   • WEATHER AND SURVIVAL — a block of the prompt, replaced in place every turn, the
 *     way the chapter block is. Shelter is hasShelter's answer: what cold and rest use.
 */
import { companionSlotMax } from './spellSlotService.js';
import { dbAll, dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { getTimeOfDay } from '../config/harptos.js';
import { getHpState } from './characterHpService.js';
import { hasHeroicInspiration } from './rollRequestService.js';
import { captivity } from './defeatOutcomeService.js';
import { captiveLine } from './captureService.js';
import { lastingCostLines } from './lastChanceService.js';
import { purseLines } from './paidServiceService.js';
import { speciesStatusLines } from './speciesTraitService.js';
import { getWeather, getEffectiveTemperature, calculateGearWarmth, hasShelter, formatWeatherForPrompt } from './weatherService.js';
import { formatSurvivalForPrompt } from './survivalService.js';
import { formatCompanionActiveConditionsLine, formatCompanionDeathSavesLine, formatCompanionSpellSlotsLine } from './dmPromptBuilder.js';

const RULE = '══════════════════════════════════════════════════════════════';

/** The blocks appended to the prompt afresh every call: cut from the first of them to the end. */
export const TURN_SUFFIX_RE =
  /\n*══════════════════════════════════════════════════════════════\n(?:RECENTLY USED IMAGERY|CURRENT VITALS|PERCEPTION PRE-ROLL|LIGHT HERE)[\s\S]*/;

// Ends at the next block: whose turn it is and how the fight stands come after the vitals
// on an NPC's turn, and a refresh that ran to the end of the prompt deleted both.
const VITALS_RE =
  /\n*══════════════════════════════════════════════════════════════\nCURRENT VITALS[^\n]*\n══════════════════════════════════════════════════════════════\n[\s\S]*?(?=\n\n(?:══|\[(?:COMBAT TURN STATE|THE FIGHT NOW))|$)/;

/** Each companion's hit points, death saves and slots. Conditions are the condition note's, except where none is sent. */
async function companionLines(characterId, { conditions = false } = {}) {
  const rows = await dbAll(
    `SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
     WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.id`, [characterId]);
  return (await Promise.all(rows.map(async (c) => {
    const slots = c.progression_type === 'class_based'
      ? formatCompanionSpellSlotsLine(companionSlotMax(c), safeParse(c.companion_spell_slots_used, {})) : '';
    const inspired = (await hasHeroicInspiration('companion', c.id)).held ? 'holds Heroic Inspiration' : '';
    const hp = c.companion_current_hp == null ? '' : `hit points ${c.companion_current_hp}/${c.companion_max_hp}`;
    const parts = [hp, formatCompanionDeathSavesLine(c), slots, conditions ? formatCompanionActiveConditionsLine(c.active_conditions) : '', inspired]
      .map((p) => p.trim()).filter(Boolean);
    return parts.length ? `${c.name}: ${parts.join('; ')}` : '';
  }))).filter(Boolean);
}

/** The CURRENT VITALS block, or '' when there is no such character. */
export async function vitalsBlock(characterId, { sessionId = null, conditions = false, voices = null } = {}) {
  const hp = await getHpState(characterId);
  if (!hp) return '';
  const lines = [`Hit points: ${hp.current_hp}/${hp.max_hp}`];
  if ((await hasHeroicInspiration('player', characterId)).held) lines.push('The player holds Heroic Inspiration.');
  const lent = (await import('./classFeatureService.js').then((m) => m.getClassResources('player', characterId)).catch(() => null))?.resources?.bardicHeld;
  if (lent) lines.push(`The player holds a Bardic Inspiration die (${lent.die}, from ${lent.from}). When they use it on a roll, write [INSPIRATION: Target="Player" Spend="true"]: the engine asks them for the die and adds it.`);
  if (hp.is_dead) lines.push('THE PLAYER CHARACTER IS DEAD.');
  else if (hp.current_hp === 0 && (hp.death_save_successes || 0) >= 3) lines.push('THE PLAYER IS AT 0 HP, STABLE: unconscious, no more death saves.');
  else if (hp.current_hp === 0) {
    lines.push(`THE PLAYER IS AT 0 HP AND DYING. Death saves: ${hp.death_save_successes || 0} success(es), ${hp.death_save_failures || 0} failure(s). The player rolls each one when the engine asks — narrate, then stop.`);
  }
  const held = await captivity(characterId);
  if (held) lines.push(`${await captiveLine(characterId, held)} They cannot simply leave: the engine rolls an escape or takes a ransom when the player asks for one. Play on inside the captivity.`);
  lines.push(...await purseLines(characterId).catch((e) => { console.error('[live-state] purse failed (non-fatal):', e.message); return []; }));
  // loot-systems-review: what is here to look into, unknown, damaged, agreed, on order.
  lines.push(...await import('./lootFactsService.js').then((m) => m.lootLines(characterId, { sessionId })).catch((e) => { console.error('[live-state] loot failed (non-fatal):', e.message); return []; }));
  // experience-systems-review: who is not here, and what is written down already.
  lines.push(...await import('./experienceLogService.js').then((m) => m.experienceLines(characterId, sessionId)).catch((e) => { console.error('[live-state] the session log failed (non-fatal):', e.message); return []; }));
  // gameplay-systems-review: what was agreed before play, who is out on an errand, a thread of their own past.
  lines.push(...await import('./playLoopService.js').then((m) => m.loopLines(characterId, { sessionId })).catch((e) => { console.error('[live-state] the loop lines failed (non-fatal):', e.message); return []; }));
  // companions-systems-review: what they want, who is bound to whom, what is wrong, who was asked, who died.
  lines.push(...await import('./companyLinesService.js').then((m) => m.companyLines(characterId, { sessionId, voices })).catch((e) => { console.error('[live-state] the company failed (non-fatal):', e.message); return []; }));
  // arcana-subclasses: the vestige at a warlock's side.
  const vestige = await import('./vestigeService.js').then((m) => m.vestigeLine(characterId)).catch((e) => { console.error('[live-state] the vestige failed (non-fatal):', e.message); return null; });
  if (vestige) lines.push(vestige);
  const costs = await lastingCostLines(characterId);
  if (costs.length) lines.push(`LASTING COSTS the player character carries: ${costs.join(' ')}`);
  if (sessionId) lines.push(...await speciesStatusLines(sessionId, characterId).catch(() => []));
  lines.push(...await companionLines(characterId, { conditions }).catch((e) => { console.error('[live-state] companions failed (non-fatal):', e.message); return []; }));
  return `\n\n${RULE}\nCURRENT VITALS (live, from the engine's record)\n${RULE}\n${lines.join('\n')}\n`;
}

/** The prompt with its vitals block, if any, replaced by the one true now. Other blocks stay. */
export async function refreshVitals(prompt, characterId, opts = {}) {
  const block = await vitalsBlock(characterId, opts).catch((e) => { console.error('[live-state] vitals failed (non-fatal):', e.message); return null; });
  if (block === null) return prompt;
  const text = String(prompt || '');
  return VITALS_RE.test(text) ? text.replace(VITALS_RE, () => block.trimEnd()) : text + block;
}

const WEATHER_OPEN = '=== WEATHER AND SURVIVAL (live, from the engine\'s record) ===';
const WEATHER_CLOSE = '=== END WEATHER AND SURVIVAL ===';

/** Weather, exposure, shelter, food and water as they stand, or '' where the campaign keeps no weather. */
export async function weatherBlock(character, weather) {
  if (!character || !weather) return '';
  const parts = [];
  try {
    const time = getTimeOfDay(character.game_hour || 8);
    const temp = getEffectiveTemperature(weather.temperature_f, weather.weather_type, time);
    const place = character.current_location || '';
    parts.push(formatWeatherForPrompt(weather, temp, time, calculateGearWarmth(character.inventory, character.equipment), hasShelter(place, character.inventory), place));
  } catch (e) { console.error('Error formatting weather context:', e); }
  try {
    const { calendarLine } = await import('./weatherService.js');
    const { getClock } = await import('./scheduleService.js');
    const past = weather.campaign_id ? await calendarLine(weather.campaign_id, (await getClock(weather.campaign_id)).day) : '';
    if (past) parts.push(past);
  } catch (e) { console.error('Error reading the weather of past days:', e.message); }
  try { parts.push(formatSurvivalForPrompt(character, weather, null)); }
  catch (e) { console.error('Error formatting survival context:', e); }
  return parts.length ? [WEATHER_OPEN, ...parts, WEATHER_CLOSE].join('\n') : '';
}

/** The prompt with its weather block replaced by the one true now. A prompt without one is left alone. */
export async function refreshWeather(prompt, characterId) {
  const text = String(prompt || '');
  const from = text.indexOf(WEATHER_OPEN);
  const to = text.indexOf(WEATHER_CLOSE);
  if (from < 0 || to < from) return text;
  const character = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  const block = character?.campaign_id ? await weatherBlock(character, await getWeather(character.campaign_id)) : '';
  return block ? text.slice(0, from) + block + text.slice(to + WEATHER_CLOSE.length) : text;
}
