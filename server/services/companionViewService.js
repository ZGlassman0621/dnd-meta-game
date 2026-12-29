/**
 * What the player may read of the people they travel with (companions-systems-review CQ7, Zach 2026-12-28).
 *
 * An allow-list, so that a column added later is kept from the page until somebody decides otherwise. What
 * somebody wants, fears, hides or has not told is not on it: `goal`, `ties` and `choices` carry only what the
 * player's character has learned in play, and the record says how.
 */
import { dbAll } from '../database.js';
import { goalsKnownToPlayer } from './companionGoalService.js';
import { tiesKnownToPlayer } from './tieService.js';
import { choicesTold, classLevelsOf } from './companionLevelService.js';

const SEEN = [
  'id', 'npc_id', 'recruited_by_character_id', 'status', 'recruited_at',
  'name', 'nickname', 'race', 'subrace', 'gender', 'age', 'occupation', 'avatar', 'height', 'build', 'hair_color', 'hair_style', 'eye_color', 'skin_tone', 'distinguishing_marks',
  'personality_trait_1', 'personality_trait_2', 'voice', 'mannerism', 'faith',
  'progression_type', 'companion_class', 'companion_subclass', 'companion_level', 'companion_class_levels', 'companion_experience', 'companion_max_hp', 'companion_current_hp',
  'companion_ability_scores', 'npc_ability_scores', 'skill_proficiencies', 'npc_skills', 'armor_class', 'cr', 'ac', 'hp', 'speed', 'active_conditions', 'death_save_successes', 'death_save_failures',
  'inventory', 'companion_inventory', 'equipment', 'gold_gp', 'gold_sp', 'gold_cp', 'companion_spell_slots_used', 'exhaustion_level', 'species_choices_json',
];
export const seenByPlayer = (row) => {
  const seen = Object.fromEntries(SEEN.filter((k) => k in row).map((k) => [k, row[k]]));
  // The way somebody has gone is seen in play before it is read on a page (level-up-systems-review LQ4).
  if (row.subclass_shown || !row.companion_subclass) return seen;
  if ('companion_subclass' in seen) seen.companion_subclass = null;
  if (seen.companion_class_levels) seen.companion_class_levels = JSON.stringify(classLevelsOf(row).map((c) => ({ ...c, subclass: null })));
  return seen;
};

const ROWS = `SELECT c.*, c.inventory AS companion_inventory, n.name, n.nickname, n.race, n.gender, n.age, n.occupation, n.cr, n.ac, n.hp, COALESCE(c.speed, n.speed) AS speed,
    n.ability_scores AS npc_ability_scores, n.skills AS npc_skills, n.avatar, n.personality_trait_1, n.personality_trait_2, n.voice, n.mannerism, n.height, n.build, n.hair_color, n.hair_style,
    n.eye_color, n.skin_tone, n.distinguishing_marks
  FROM companions c JOIN npcs n ON n.id = c.npc_id`;

/** Each of them as the player knows them. */
async function known(rows) {
  const out = [];
  const byHero = new Map();
  for (const r of rows) {
    const hero = Number(r.recruited_by_character_id);
    if (!byHero.has(hero)) byHero.set(hero, { goals: await goalsKnownToPlayer(hero), ties: await tiesKnownToPlayer(hero) });
    const { goals, ties } = byHero.get(hero);
    out.push({
      ...seenByPlayer(r),
      goal: goals.find((g) => g.npcId === Number(r.npc_id))?.goal ?? null,
      ties: ties.filter((t) => t.who.includes(String(r.npc_id))).map((t) => t.says),
      choices: (await choicesTold(hero, Number(r.id))).map(({ level, says, reason }) => ({ level, says, reason })),
    });
  }
  return out;
}
export const companyForPlayer = async (characterId) => known(await dbAll(`${ROWS} WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.recruited_at DESC, c.id DESC`, [characterId]));
export const companionForPlayer = async (companionId) => (await known(await dbAll(`${ROWS} WHERE c.id = ?`, [companionId])))[0] || null;

const moment = (t) => Date.parse(/[TZ]/.test(String(t || '')) ? t : `${t}Z`.replace(' ', 'T'));
/**
 * What one session did to the company, for the account after it: only what the player saw or was told. Why
 * somebody left is not on it (the record's reason may hold what the player never learned).
 */
export async function companyOfSession(session) {
  const hero = Number(session.character_id); const from = moment(session.start_time); const to = session.end_time ? moment(session.end_time) : Infinity;
  const during = (t) => moment(t) >= from && moment(t) <= to;
  const joined = await dbAll('SELECT c.id, c.npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.recruited_session_id = ? ORDER BY c.id', [hero, session.id]);
  const left = (await dbAll("SELECT n.name, c.dismissed_at FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'departed' ORDER BY c.id", [hero])).filter((r) => during(r.dismissed_at));
  const died = await dbAll('SELECT n.name, d.cause, d.place, d.body, d.returned FROM companion_deaths d JOIN npcs n ON n.id = d.npc_id WHERE d.character_id = ? AND d.session_id = ? ORDER BY d.id', [hero, session.id]);
  const goals = (await goalsKnownToPlayer(hero)).filter((g) => g.at && during(g.at));
  return {
    joined: joined.map((r) => ({ name: r.name })), left: left.map((r) => ({ name: r.name })),
    died: died.map((r) => ({ name: r.name, cause: r.cause, place: r.place, body: r.body, returned: !!r.returned })),
    grown: (await choicesTold(hero)).filter((c) => Number(c.sessionId) === Number(session.id)).map(({ name, level, says, reason }) => ({ name, level, says, reason })),
    learned: goals.map(({ name, goal, how }) => ({ name, goal, how })),
    ties: (await tiesKnownToPlayer(hero)).filter((t) => Number(t.sessionId) === Number(session.id)).map((t) => t.says),
  };
}
export default { companyForPlayer, companionForPlayer, companyOfSession, seenByPlayer };
