/**
 * What the engine does with the Arcana theme abilities (arcana-theme-abilities).
 * The words and the rules are server/data/arcanaThemeAbilities.js. Somebody holds an
 * ability when its unlock is on record for the theme they have now, the same record the
 * DM's prompt is written from.
 *
 * The free casts are read by magicFeatService.js, beside the feats' own.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { ARCANA_ABILITIES, ARCANA_ABILITY_RULES } from '../data/arcanaThemeAbilities.js';

const HELD = {
  player: `SELECT u.theme_id, u.tier FROM character_theme_unlocks u
           JOIN character_themes t ON t.character_id = u.character_id AND t.theme_id = u.theme_id
           WHERE u.character_id = ? ORDER BY u.tier`,
  companion: `SELECT u.theme_id, u.tier FROM companion_theme_unlocks u
           JOIN companion_themes t ON t.companion_id = u.companion_id AND t.theme_id = u.theme_id
           WHERE u.companion_id = ? ORDER BY u.tier`,
};

/** [{ themeId, tier, name, rule }] for the Arcana abilities they hold. */
export async function heldThemeAbilities(kind, id) {
  if (!id || !HELD[kind]) return [];
  const rows = await dbAll(HELD[kind], [id]);
  return rows.flatMap((r) => {
    const rule = ARCANA_ABILITY_RULES[`${r.theme_id}:${r.tier}`];
    const words = ARCANA_ABILITIES[r.theme_id]?.find((a) => a.tier === r.tier);
    return rule && words ? [{ themeId: r.theme_id, tier: r.tier, name: words.name, rule }] : [];
  });
}

/** The DM's extra lines under one unlocked ability: how to call on it, and what nothing runs. */
export function themeAbilityNotes(themeId, tier) {
  const rule = ARCANA_ABILITY_RULES[`${themeId}:${tier}`];
  if (!rule) return [];
  return [
    rule.dm ? `How: ${rule.dm}` : null,
    rule.gap ? `Not run by the system: ${rule.gap}. Never say the system has done it, and write no numbers for it.` : null,
  ].filter(Boolean);
}

/** { name, immune } when an ability turns this damage type aside, else null. Immunity wins. */
export async function themeDamageDefense(kind, id, damageType) {
  const type = String(damageType || '').trim().toLowerCase();
  if (!type) return null;
  const held = await heldThemeAbilities(kind, id);
  const immune = held.find((a) => a.rule.immune === type);
  if (immune) return { name: immune.name, immune: true };
  const resist = held.find((a) => a.rule.resist === type);
  return resist ? { name: resist.name, immune: false } : null;
}

async function levelOf(kind, id) {
  const row = kind === 'player'
    ? await dbGet('SELECT level FROM characters WHERE id = ?', [id])
    : await dbGet('SELECT companion_level AS level FROM companions WHERE id = ?', [id]);
  return Number(row?.level) || 1;
}

/** Bonded Handler: the Hit Points their familiar gains. */
export async function themeFamiliarHp(kind, id) {
  return (await heldThemeAbilities(kind, id)).some((a) => a.rule.familiarHp) ? levelOf(kind, id) : 0;
}

/** Spend a once-a-Long-Rest ability. False when it is already spent. A long rest clears class_resources_json.used. */
async function spendOnce(kind, id, key) {
  const { getClassResources } = await import('./classFeatureService.js');
  const got = await getClassResources(kind, id);
  if (!got || got.resources.used[key]) return false;
  got.resources.used[key] = 1;
  await dbRun(`UPDATE ${kind === 'companion' ? 'companions' : 'characters'} SET class_resources_json = ? WHERE id = ?`, [JSON.stringify(got.resources), id]);
  return true;
}

/** Warped Flesh: after damage that leaves them below half and standing. Returns the Temporary Hit Points given, or 0. */
export async function themeWarpedFlesh(kind, id, currentHp, maxHp) {
  try {
    if (!(currentHp > 0) || !(currentHp * 2 < maxHp)) return 0;
    if (!(await heldThemeAbilities(kind, id)).some((a) => a.rule.warpedFlesh)) return 0;
    if (!(await spendOnce(kind, id, 'mf_theme_warped_flesh'))) return 0;
    const level = await levelOf(kind, id);
    await (await import('./activeSpellService.js')).giveTemp({ kind, id }, level);
    return level;
  } catch (e) {
    console.error('[themeAbility] Warped Flesh failed:', e.message);
    return 0;
  }
}

/** The session they are playing in: the player's own, or their companion's. */
async function activeSession(kind, id) {
  const pc = kind === 'player' ? id : (await dbGet('SELECT recruited_by_character_id AS pc FROM companions WHERE id = ?', [id]))?.pc;
  return dbGet("SELECT id, session_config FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [pc]);
}
const saveCfg = (sessionId, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);

/**
 * The Show Must Go On: the drop to 0 becomes 1 (the caller writes the Hit Points).
 * In a fight they are Invisible until the end of their next turn; out of one there are
 * no turns, so no condition is put on them that nothing would ever lift.
 */
export async function tryShowMustGoOn(kind, id) {
  try {
    if (!(await heldThemeAbilities(kind, id)).some((a) => a.rule.showMustGoOn)) return false;
    if (!(await spendOnce(kind, id, 'mf_theme_show_must_go_on'))) return false;
  } catch (e) {
    console.error('[themeAbility] The Show Must Go On failed:', e.message);
    return false;
  }
  try {
    const session = await activeSession(kind, id);
    if (!session) return true;
    const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
    const { getTurnState } = await import('./combatTurnService.js');
    const seq = await getCurrentEncounterSeq(session.id);
    const turn = seq ? await getTurnState(session.id, seq) : null;
    if (!turn) return true;
    const { ledgerKeyForTarget } = await import('./turnLedgerService.js');
    const key = await ledgerKeyForTarget(kind, id);
    const { addCondition } = await import('./conditionService.js');
    const added = await addCondition(kind, id, 'invisible');
    if (!added?.success) return true;
    const cfg = safeParse(session.session_config, {}) || {};
    // Struck on their own turn, this turn's end is not yet "their next turn".
    cfg.themeVanish = [...(cfg.themeVanish || []), { kind, id, seq, key, skip: turn.currentTurn?.key === key }];
    await saveCfg(session.id, cfg);
  } catch (e) {
    console.error('[themeAbility] the vanishing failed:', e.message);
  }
  return true;
}

/** Lift the Invisibility of everybody `over` says is done. */
async function reappear(sessionId, over) {
  const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  if (!cfg.themeVanish?.length) return;
  const { removeCondition } = await import('./conditionService.js');
  const left = [];
  for (const v of cfg.themeVanish) {
    const verdict = over(v);
    if (verdict === true) await removeCondition(v.kind, v.id, 'invisible');
    else left.push(verdict || v);
  }
  // removeCondition may have written session state of its own: re-read before writing.
  const now = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  now.themeVanish = left;
  await saveCfg(sessionId, now);
}

/** Turn hook (combatTurnService.advanceTurn): `outgoing` is the turn that just ended. */
export const themeTurnTick = (sessionId, seq, outgoing) => reappear(sessionId, (v) => {
  if (v.seq !== seq) return true;
  if (outgoing?.key !== v.key) return null;
  return v.skip ? { ...v, skip: false } : true;
});

/** The fight is over, and so are its turns. */
export const themeAfterFight = (sessionId) => reappear(sessionId, () => true);

/**
 * Arcana abilities arrived after characters could already have these themes: give each
 * one the unlocks their level has passed. Runs with the seed; adds only what is missing.
 */
export async function backfillArcanaUnlocks(db) {
  const ids = Object.keys(ARCANA_ABILITIES);
  const marks = ids.map(() => '?').join(', ');
  let inserted = 0;
  for (const [who, level] of [['character', 'x.level'], ['companion', 'x.companion_level']]) {
    const res = await db.execute({
      sql: `INSERT OR IGNORE INTO ${who}_theme_unlocks (${who}_id, theme_id, tier, tier_ability_id, unlocked_at_level, narrative_delivery)
            SELECT t.${who}_id, t.theme_id, a.tier, a.id, ${level}, 'Granted when this past gained its abilities.'
            FROM ${who}_themes t
            JOIN ${who}s x ON x.id = t.${who}_id
            JOIN theme_abilities a ON a.theme_id = t.theme_id AND a.tier <= MAX(1, COALESCE(${level}, 1))
            WHERE t.theme_id IN (${marks})`,
      args: ids,
    });
    inserted += Number(res.rowsAffected) || 0;
  }
  return { inserted };
}
