/**
 * What no rule covers (Q23; combat-systems-review, 2026-12-23; Zach 2026-12-24).
 *
 * The brazier kicked into the oil, the chandelier's rope, the bookcase pushed
 * over. The DM says what shape it is, the engine asks for the rolls and does the
 * harm. What was ruled is kept for the world, so the same thing tried again, by
 * anybody, is judged the same way whatever is written the second time.
 *
 * Three shapes, after the 2024 Dungeon Master's Guide:
 *   check    a check to bring something off (easy 10, medium 15, hard 20)
 *   hazard   something tipped, dropped or splashed: those under it make a Dexterity save,
 *            DC 13, or 8 + proficiency + Strength or Dexterity when Ability= says whose
 *   strike   something swung or thrown at one creature: an ordinary attack with an
 *            improvised weapon (partyAttackService)
 * Harm is the Guide's improvised-damage table, by how big the thing is. Nobody types a number.
 *
 * A ruling that proves broken is changed between sessions, never during a fight
 * (RULING_ADJUST), and the change is said openly.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { registerHandler, dispatchParsedMarker } from './markerPipeline.js';
import { applyPartyDamageToEnemy, findActiveEnemy, getCurrentEncounterSeq } from './enemyCombatService.js';
import { requestPcRoll, rollForNpc } from './rollRequestService.js';
import { checkTurnIdentity, takeAction } from './turnLedgerService.js';
import { changeFacts, mindOf } from './combatFactsService.js';
import { abilityModifier, proficiencyBonusForLevel } from './combatStatsService.js';
import { nameList } from './tableVoice.js';
import { IMPROVISED_DAMAGE as TIERS } from './combatHouseRules.js';

const DCS = { easy: 10, medium: 15, hard: 20 };
export const FLAT_DC = 13;
const TYPES = ['fire', 'cold', 'acid', 'lightning', 'thunder', 'poison', 'bludgeoning', 'piercing', 'slashing'];
/** What an improvised blow may leave somebody with: nothing that takes a whole fight away. */
const CONDITIONS = ['prone', 'blinded', 'restrained', 'grappled', 'deafened', 'frightened'];
const SMALL = new Set('the a an and or to into onto at on in of off over with my his her their its it from down up under behind them him that this then so as by for out'.split(' '));
const SAME = { push: 'shove', knock: 'shove', topple: 'shove', tip: 'shove', shove: 'shove', heave: 'shove', cut: 'cut', slash: 'cut', sever: 'cut', chop: 'cut', kick: 'kick', boot: 'kick', throw: 'throw', toss: 'throw', hurl: 'throw', fling: 'throw' };

export function wordsOf(text) {
  return [...new Set(String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !SMALL.has(w)).map((w) => { const s = w.replace(/(?:ing|ed|es|s)$/, ''); return SAME[w] || SAME[s] || s; }))];
}
/** The same thing tried again? Most of the shorter telling's words, and at least two of them. */
export function sameSituation(a, b) {
  const [x, y] = [wordsOf(a), wordsOf(b)];
  const shared = x.filter((w) => y.includes(w)).length;
  return shared >= 2 && shared / Math.min(x.length, y.length) >= 0.6;
}

/** The rulings in force: a change made in this session waits for the next one. */
async function rulings(sessionId) {
  const rows = await dbAll('SELECT * FROM world_rulings ORDER BY id DESC LIMIT 200');
  const inForce = rows.filter((r) => !r.adjustment || Number(r.made_session_id) !== Number(sessionId));
  const replaced = new Set(inForce.map((r) => Number(r.supersedes_id)).filter(Boolean));
  return inForce.filter((r) => !replaced.has(Number(r.id)));
}
export async function precedentFor(sessionId, what) {
  return (await rulings(sessionId)).find((r) => sameSituation(r.situation, what)) || null;
}

const effectText = (e) => [e.shape === 'hazard' && 'a hazard with a Dexterity save', e.shape === 'strike' && 'an improvised weapon', e.damage && `${TIERS[e.severity] || ''} ${e.damage} damage`, e.condition, e.effect === 'distract' && 'a hungry beast leaves for it'].filter(Boolean).join(', ') || 'no harm of its own';
/** What was ruled before, for the DM on the player's turn. */
export async function rulingsLine(sessionId) {
  const rows = (await rulings(sessionId)).slice(0, 6);
  return rows.length ? `Ruled before, and it stands: ${rows.map((r) => `"${r.situation}": ${r.check_name}, ${r.difficulty}, ${effectText(safeParse(r.effect_json, {}))}${r.adjustment ? ` (changed: ${r.adjustment})` : ''}`).join('; ')}.` : null;
}

const pickOf = (list, v) => list.find((x) => x === String(v || '').trim().toLowerCase()) || null;
function readRuling(parsed) {
  const damage = pickOf(TYPES, parsed?.Damage);
  return {
    check: String(parsed?.Check || '').trim(),
    difficulty: Object.keys(DCS).find((d) => String(parsed?.Difficulty || '').toLowerCase().includes(d)) || 'medium',
    effect: {
      shape: pickOf(['check', 'hazard', 'strike'], parsed?.Shape) || 'check',
      ability: pickOf(['str', 'dex'], parsed?.Ability),
      damage, severity: damage ? pickOf(Object.keys(TIERS), parsed?.Severity) || 'minor' : null,
      condition: pickOf(CONDITIONS, parsed?.Condition), effect: /distract/i.test(parsed?.Effect || '') ? 'distract' : null,
    },
  };
}

async function keepRuling(sessionId, characterId, what, ruling, precedentId) {
  if (precedentId) return dbRun('UPDATE world_rulings SET times_used = times_used + 1 WHERE id = ?', [precedentId]);
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  return dbRun('INSERT INTO world_rulings (campaign_id, situation, check_name, difficulty, effect_json, made_session_id) VALUES (?, ?, ?, ?, ?, ?)',
    [pc?.campaign_id ?? null, what, ruling.check, ruling.difficulty, JSON.stringify(ruling.effect), sessionId]);
}

/** A hazard's save: the standard 13, or what the one who set it moving puts behind it. */
export async function hazardDc(actor, ability) {
  if (!ability) return FLAT_DC;
  const row = await dbGet(actor.kind === 'player'
    ? 'SELECT level, ability_scores AS scores FROM characters WHERE id = ?'
    : 'SELECT companion_level AS level, companion_ability_scores AS scores FROM companions WHERE id = ?', [actor.id]);
  return 8 + proficiencyBonusForLevel(row?.level || 1) + abilityModifier(safeParse(row?.scores, {})?.[ability] ?? 10);
}

/** Oil on somebody: the next fire that reaches them burns 5 hotter (enemyCombatService). */
const oil = (sessionId, seq, names) => (names.length
  ? changeFacts(sessionId, seq, (f) => { f.oiled = [...new Set([...(f.oiled || []), ...names.map((n) => n.toLowerCase())])]; })
  : null);

registerHandler('IMPROVISE', async (parsed, context) => {
  if (!context?.sessionId || !context.characterId) return null;
  const no = (reason) => ({ type: 'improvise', success: false, house: true, reason });
  const seq = await getCurrentEncounterSeq(context.sessionId);
  const running = seq && await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [context.sessionId, seq]);
  if (!running) return no('outside a fight an ordinary check settles it');
  const { resolveActionTarget } = await import('./combatMarkerService.js');
  const actor = await resolveActionTarget(context, seq, parsed?.Actor || 'Player');
  if (!actor || actor.kind === 'enemy') return no(`nobody in the party is called ${parsed?.Actor}`);
  const turn = await checkTurnIdentity(context.sessionId, seq, actor.key);
  if (!turn.allowed) return no(turn.reason);
  const what = String(parsed?.What || '').trim().slice(0, 160);
  const named = async (field) => {
    const names = String(parsed?.[field] || '').split(',').map((s) => s.trim()).filter(Boolean);
    for (const n of names) if (!await findActiveEnemy(context.sessionId, seq, n)) return { missing: n };
    return { names };
  };
  const targets = await named('Target');
  const oiled = await named('Oiled');
  if (targets.missing || oiled.missing) return no(`no active enemy named "${targets.missing || oiled.missing}"`);
  const before = await precedentFor(context.sessionId, what);
  const ruling = before ? { check: before.check_name, difficulty: before.difficulty, effect: safeParse(before.effect_json, {}) } : readRuling(parsed);
  const shape = ruling.effect.shape || 'check';
  if (shape === 'check' && !ruling.check) return no('IMPROVISE needs Check= unless it is a hazard or a strike');
  const plan = { kind: 'improvise', what, targets: targets.names, oiled: oiled.names, ruling, precedentId: before?.id ?? null, encounterSeq: seq, actor: { kind: actor.kind, id: actor.id, name: actor.name } };

  // A strike is an attack like any other: the d20 and the damage are the player's.
  if (shape === 'strike') {
    if (targets.names.length !== 1) return no('a strike is at one creature: Target="Name"');
    const sent = await dispatchParsedMarker('ATTACK', { Attacker: actor.kind === 'player' ? 'Player' : actor.name, Target: targets.names[0], Improvised: ruling.effect.severity || 'small', ImprovisedName: what, Type: ruling.effect.damage || 'bludgeoning' }, context);
    if (sent?.result?.success === false) return no(sent.result.reason);
    await keepRuling(context.sessionId, context.characterId, what, ruling, plan.precedentId);
    return { ...sent?.result, type: sent?.result?.type || 'party_attack' };
  }

  const free = await takeAction(context.sessionId, seq, actor.key, 'an improvised action', { dry: true });
  if (!free.allowed) return no(free.reason);

  // A hazard nobody has to strain at happens now.
  if (shape === 'hazard' && !ruling.check) {
    await takeAction(context.sessionId, seq, actor.key, 'an improvised action');
    const done = await settleImprovised(context.sessionId, context.characterId, plan, true);
    return { type: 'improvise', success: true, house: true, line: done.lines.join(' '), fact: done.fact, precedent: !!before };
  }

  const skill = /^(?:str|dex|con|int|wis|cha)/i.test(ruling.check) && !/ /.test(ruling.check) && !/^(?:insight|intimidation|investigation)$/i.test(ruling.check);
  const kind = skill ? 'check' : 'skill';
  const dc = DCS[ruling.difficulty];
  if (actor.kind === 'player') {
    const res = await requestPcRoll({ sessionId: context.sessionId, characterId: context.characterId, kind, name: ruling.check, dc });
    if (!res?.success) return no(res?.reason || `${ruling.check} is no check`);
    await takeAction(context.sessionId, seq, actor.key, 'an improvised action');
    const key = `intent-improvise-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [context.sessionId]);
    const cfg = safeParse(row?.session_config, {}) || {};
    cfg.pendingRoll = { ...cfg.pendingRoll, effectKey: key };
    cfg.pendingIntent = { ...plan, key, dc };
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), context.sessionId]);
    return { type: 'improvise', success: true, house: true, asked: ruling.check, precedent: !!before, fact: `the player tries to ${what}. The engine is asking for their ${ruling.check}; nothing has come of it yet${before ? '. It was ruled on before and is judged the same way' : ''}` };
  }
  await takeAction(context.sessionId, seq, actor.key, 'an improvised action');
  const r = await rollForNpc({ sessionId: context.sessionId, characterId: context.characterId, actorName: actor.name, kind, name: ruling.check, dc });
  const won = r?.outcome === 'success' || r?.outcome === 'critical_success';
  const done = await settleImprovised(context.sessionId, context.characterId, plan, won);
  return { type: 'improvise', success: true, house: true, line: done.lines.join(' '), fact: done.fact };
});

/** Any check is in: keep the ruling, and do what it said. The player rolls their own damage; `rolled` is that total, come back. */
export async function settleImprovised(sessionId, characterId, plan, won, rolled = null) {
  const { ruling, targets } = plan;
  if (rolled == null) await keepRuling(sessionId, characterId, plan.what, ruling, plan.precedentId);
  const you = plan.actor.kind === 'player';
  const who = you ? 'You' : plan.actor.name;
  if (!won) return { success: false, lines: [`${who} ${you ? 'try' : 'tries'} it, and it does not come off.`], fact: `${plan.actor.name} tried to ${plan.what} and FAILED: nothing it was meant to do happened` };
  const said = []; const facts = [];
  const e = ruling.effect;
  const hazard = e.shape === 'hazard';
  const oiled = plan.oiled || [];
  if (rolled == null) await oil(sessionId, plan.encounterSeq, oiled);
  if (oiled.length) facts.push(`${nameList(oiled)} ${oiled.length === 1 ? 'is' : 'are'} splashed with oil`);
  let amount = 0;
  if (e.damage && targets.length) {
    if (you && rolled == null) {
      const { postReactionDie } = await import('./playerReactionDiceService.js');
      await postReactionDie(sessionId, {
        kind: 'improvised', characterId, encounterSeq: plan.encounterSeq, label: plan.what, dice: TIERS[e.severity], plan,
        prompt: `🎲 Roll ${TIERS[e.severity]} for the damage to ${nameList(targets)} and send the total.`,
      });
      return { success: true, pending: true, lines: ['It comes off.'], fact: `${plan.actor.name} did ${plan.what}: it WORKED${facts.length ? `. ${facts.join('. ')}` : ''}. The player is rolling the damage to ${nameList(targets)}: say no number, and not yet what it does to them` };
    }
    const [n, d] = TIERS[e.severity].split('d').map(Number);
    amount = you ? rolled : roll(d, n, { reason: `improvised: ${plan.what}` }).total;
  }
  const dc = hazard ? await hazardDc(plan.actor, e.ability) : null;
  const { woundOf } = await import('./woundService.js');
  for (const name of targets) {
    const standing = await findActiveEnemy(sessionId, plan.encounterSeq, name);
    if (!standing) continue;
    if (hazard) {
      const { rollEnemySave } = await import('./enemySpellService.js');
      const save = await rollEnemySave(sessionId, plan.encounterSeq, standing, 'dex', dc, plan.what, { condition: e.condition });
      if (save.success) { said.push(`${name} gets clear.`); facts.push(`${name} got clear of it`); continue; }
    }
    let killed = false;
    if (amount) {
      const res = await applyPartyDamageToEnemy(sessionId, plan.encounterSeq, name, amount, characterId, { damageType: e.damage, magical: false, attacker: plan.actor });
      killed = !!res?.killed;
      const enemy = await dbGet('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND LOWER(name) = LOWER(?) ORDER BY id DESC LIMIT 1', [sessionId, plan.encounterSeq, name]);
      said.push(killed ? `${name} takes ${res.damageDealt} damage and falls dead.` : `${name} takes ${res?.damageDealt ?? amount} damage and looks ${woundOf(enemy)?.word || 'hurt'}.`);
      facts.push(`${name} took ${res?.damageDealt ?? amount} ${e.damage} damage and ${killed ? 'is DEAD' : `is ${woundOf(enemy)?.word || 'hurt'}`}`);
    }
    if (e.condition && !killed) {
      const c = await dispatchParsedMarker('CONDITION_ADD', { Target: name, Condition: e.condition }, { sessionId, characterId });
      if (c?.result && c.result.success !== false) { said.push(`${name} is ${e.condition}.`); facts.push(`${name} is ${e.condition}`); }
    }
    if (e.effect === 'distract' && !killed) {
      const enemy = await findActiveEnemy(sessionId, plan.encounterSeq, name);
      if (mindOf(enemy) === 'low') {
        const { setEnemyStatus } = await import('./combatResolutionService.js');
        await setEnemyStatus(sessionId, plan.encounterSeq, enemy.id, 'settled');
        said.push(`${name} goes for it and loses interest in you.`); facts.push(`${name} took the bait and is out of the fight`);
      }
    }
  }
  const did = hazard && !ruling.check ? 'do it' : 'pull it off';
  const opening = `${who} ${you ? did : did.replace(/^(\w+)/, (v) => (v === 'do' ? 'does' : 'pulls'))}.`;
  return { success: true, lines: [opening, ...said], fact: `${plan.actor.name} did ${plan.what}: it WORKED${facts.length ? `. ${facts.join('. ')}` : `. ${nameList(targets) || 'Nobody'} took no harm from it`}` };
}

registerHandler('RULING_ADJUST', async (parsed, context) => {
  if (!context?.sessionId) return null;
  const no = (reason) => ({ type: 'ruling_adjust', success: false, house: true, reason });
  const { runningFight } = await import('./defeatOutcomeService.js');
  if (await runningFight(context.sessionId)) return no('a ruling is never changed in the middle of a fight; raise it once the fight is over');
  const before = await precedentFor(context.sessionId, parsed?.What);
  if (!before) return no(`nothing like "${parsed?.What}" has been ruled on`);
  const why = String(parsed?.Why || '').trim().slice(0, 200);
  if (!why) return no('RULING_ADJUST needs Why=');
  const effect = safeParse(before.effect_json, {});
  const severity = pickOf(Object.keys(TIERS), parsed?.Severity);
  const difficulty = pickOf(Object.keys(DCS), parsed?.Difficulty);
  if (!severity && !difficulty) return no('say what changes: Severity= or Difficulty=');
  await dbRun('INSERT INTO world_rulings (campaign_id, situation, check_name, difficulty, effect_json, made_session_id, supersedes_id, adjustment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [before.campaign_id, before.situation, before.check_name, difficulty || before.difficulty, JSON.stringify({ ...effect, ...(severity ? { severity } : {}) }), context.sessionId, before.id, why]);
  const line = `From next session, the ruling on "${before.situation}" changes${severity ? `: ${TIERS[severity]} damage` : ''}${difficulty ? `: now ${difficulty}` : ''}. ${why}`;
  return { type: 'ruling_adjust', success: true, house: true, line, fact: line };
});

export default { precedentFor, rulingsLine, sameSituation, settleImprovised, hazardDc };
