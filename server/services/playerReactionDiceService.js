/**
 * The player's reaction dice (reaction-player-dice, 2026-12-02; standing
 * ruling Zach 2026-11-23: the engine NEVER rolls for the player).
 *
 * Dice a player character owes after a reaction (Hellish Rebuke, Backlash,
 * Bend Luck, the Absorb Elements rider) or a display splash wait in a queue
 * on session_config.pendingReactionDice. One is asked at a time, oldest
 * first; the player sends the dice total and the engine does the rest (the
 * target's save, flat parts, resistances). Nothing is ever rolled in their
 * place. Companion and enemy dice stay engine-rolled and never come here.
 *
 * Ask kinds:
 *   retaliation — Hellish Rebuke / Backlash damage
 *   rider       — Absorb Elements' extra damage on the next melee hit
 *   splash      — a mishandled display's spell damage
 *   bend_luck   — Bend Luck's 1d4
 *   martial     — HOMEBREW weapon feats: The Thunder, Mountain's Ward, a
 *                 softened fall (martialFeatService.applyMartialDie). The ask
 *                 carries its own prompt.
 *   with_roll   — a die that changes a d20 of the player's own: Bane's 1d4, a
 *                 Bardic Inspiration die, Supernatural Defense's 1d6. It is
 *                 asked before the d20 it belongs to and joins that total.
 *   spell_followup — a running spell's later dice (activeSpellService)
 *   feat_die    — a feat's dice: Hit Point Dice, temporary hit points (magicFeatService)
 *   subclass_die — an Arcana Unleashed subclass's dice (arcanaSubclassService); `first` puts
 *                 one that changes a waiting roll ahead of it
 *   item_die    — a magic item's dice: dawn, the last charge, a dream (arcanaItemService)
 *   improvised  — the damage of an improvised action that came off
 *   display     — what goes wrong (or gloriously right) with a display
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';

const KEY = 'pendingReactionDice';

async function readCfg(sessionId) {
  const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return safeParse(s?.session_config, {}) || {};
}

async function writeQueue(sessionId, queue) {
  const cfg = await readCfg(sessionId);
  if (queue.length) cfg[KEY] = queue;
  else delete cfg[KEY];
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

async function readQueue(sessionId) {
  const q = (await readCfg(sessionId))[KEY];
  return Array.isArray(q) ? q : [];
}

/** Which waiting d20 this is, so a die asked for one roll never lands on the next. */
const stampOf = (p) => (p ? String(p.requestedAt ?? `concentration:${p.settled || 0}`) : null);

/**
 * Ask for a die that belongs to a d20 the player is about to roll. `slot` is the
 * waiting roll it changes (pendingRoll, pendingAttack, pendingConcentration), or
 * 'last' for the roll they have just made.
 */
export async function postDieWithRoll(sessionId, { characterId, slot, label, dice, sign = 1, rollName }) {
  const what = rollName || 'roll';
  await postReactionDie(sessionId, {
    kind: 'with_roll', characterId, slot, label, dice, sign, rollName: what,
    stamp: slot === 'last' ? null : stampOf((await readCfg(sessionId))[slot]),
    prompt: `🎲 Roll ${dice} for ${label} and send it: it ${sign > 0 ? 'is added to' : 'comes off'} your ${what}.`,
  });
}

/** Queue one ask. `dice` is plain notation ("2d10"). */
export async function postReactionDie(sessionId, ask) {
  const queue = await readQueue(sessionId);
  queue[ask.first ? 'unshift' : 'push']({ ...ask, postedAt: Date.now() });
  await writeQueue(sessionId, queue);
}

/** Drop every waiting ask (the fight it belongs to is over). */
export async function clearReactionDice(sessionId, encounterSeq = null) {
  const queue = await readQueue(sessionId);
  if (!queue.length) return;
  await writeQueue(sessionId, encounterSeq == null ? [] : queue.filter((a) => a.encounterSeq !== encounterSeq));
}

/** Is the creature this ask would damage still in the fight? */
async function stillWanted(sessionId, ask) {
  if (['bend_luck', 'feat_die', 'subclass_die', 'item_die'].includes(ask.kind)) return true;
  if (ask.kind === 'with_roll') return ask.slot === 'last' || stampOf((await readCfg(sessionId))[ask.slot]) === ask.stamp;
  const { getCurrentEncounterSeq, findActiveEnemy } = await import('./enemyCombatService.js');
  if (ask.encounterSeq && (await getCurrentEncounterSeq(sessionId)) !== ask.encounterSeq) return false;
  if (!ask.enemyName) return true;
  return !!(await findActiveEnemy(sessionId, ask.encounterSeq, ask.enemyName));
}

/** The ask the player is on, or null. Asks whose target is gone are dropped. */
export async function currentReactionDie(sessionId) {
  const queue = await readQueue(sessionId);
  let i = 0;
  while (i < queue.length && !(await stillWanted(sessionId, queue[i]))) i++;
  if (i) await writeQueue(sessionId, queue.slice(i));
  return queue[i] || null;
}

function bounds(dice) {
  const terms = String(dice || '').split('+').map((t) => /^(\d+)d(\d+)$/.exec(t.trim()));
  if (terms.some((m) => !m)) return { min: 0, max: 999 };
  return terms.reduce((b, m) => ({ min: b.min + Number(m[1]), max: b.max + Number(m[1]) * Number(m[2]) }), { min: 0, max: 0 });
}

const signed = (n) => `${n >= 0 ? '+' : '−'} ${Math.abs(n)}`;

export function reactionDiePrompt(a) {
  if (a.prompt) return a.prompt;
  if (a.kind === 'retaliation') {
    return `🎲 Roll ${a.dice} for your ${a.label} against ${a.targetName} and send the total — ${a.targetName} saves, and takes half on a success.`;
  }
  if (a.kind === 'rider') {
    return `🎲 Roll ${a.dice} for ${a.label} (extra ${a.damageType} damage on ${a.targetName}) and send the total.`;
  }
  if (a.kind === 'splash') {
    const flat = a.flat ? ` — I add ${signed(a.flat)} after` : '';
    return `🎲 Roll ${a.dice} for your ${a.label} splashing ${a.targetName} and send the total${flat}.`;
  }
  return `🎲 Roll ${a.dice} for Bend Luck and send it — ${a.direction === 'bonus' ? 'it is added to' : 'it is taken from'} the ${a.rollLabel} roll.`;
}

/** What the DM is told while an ask waits unanswered. */
export function reactionDieFact(a) {
  return `[REACTION DICE PENDING — system fact: the player has not yet rolled ${a.dice} for ${a.label}. Do not state a number, a save or an outcome for it; the engine asks again.]`;
}

async function applyAsk(sessionId, a, total) {
  if (a.kind === 'martial') {
    const { applyMartialDie } = await import('./martialFeatService.js');
    return applyMartialDie(sessionId, a, total);
  }
  // arcana-spells-feats: the dice of a running spell, and of a feat.
  if (a.kind === 'spell_followup') {
    const { settleSpellDice } = await import('./activeSpellService.js');
    const r = await settleSpellDice(sessionId, a.data, total);
    return { ...r, fact: `[SYSTEM FACT, binding: ${r.line.replace(/^⚙ /, '')}]`, result: r };
  }
  if (a.kind === 'feat_die') {
    const { settleFeatDie } = await import('./magicFeatService.js');
    const r = await settleFeatDie(sessionId, a, total);
    return { ...r, fact: r.fact || `[SYSTEM FACT, binding: ${r.line.replace(/^⚙ /, '')}]`, result: r };
  }
  if (a.kind === 'item_die') {
    const { settleItemDie } = await import('./arcanaItemService.js');
    const r = await settleItemDie(sessionId, a, total);
    return { ...r, fact: r.fact || `[SYSTEM FACT, binding: ${r.line.replace(/^⚙ /, '')}]`, result: r };
  }
  if (a.kind === 'subclass_die') {
    const { settleSubclassDie } = await import('./arcanaSubclassService.js');
    const r = await settleSubclassDie(sessionId, a, total);
    return { ...r, fact: r.fact || `[SYSTEM FACT, binding: ${r.line.replace(/^⚙ /, '')}]`, result: r };
  }
  if (a.kind === 'with_roll') {
    const text = `${a.label}: ${a.sign > 0 ? '+' : '−'}${total} ${a.slot === 'last' ? 'on' : 'to'} your ${a.rollName}`;
    if (a.slot === 'last') {
      const { applyBendLuck } = await import('./rollRequestService.js');
      const r = await applyBendLuck(sessionId, a.sign * total, null, { own: true });
      return { line: `⚙ ${text}.`, math: text, result: r, fact: `[${a.label.toUpperCase()}: system fact: the player rolled ${total}. Their ${a.rollName} total is now ${r.total}${r.outcome ? `, a ${r.outcome}` : ''}. Narrate that result.]` };
    }
    const cfg = await readCfg(sessionId);
    const field = { pendingRoll: 'bendLuck', pendingAttack: 'attackBonus', pendingConcentration: 'extra' }[a.slot];
    cfg[a.slot][field] = (Number(cfg[a.slot][field]) || 0) + a.sign * total;
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
    // Nothing has happened in the story yet: the d20 comes next, and the DM is not asked.
    return { line: `${text}.`, math: text, awaitsRoll: true };
  }
  if (a.kind === 'improvised') {
    const { settleImprovised } = await import('./improvisationService.js');
    const r = await settleImprovised(sessionId, a.characterId, a.plan, true, total);
    return { line: r.lines.join(' '), math: `${a.label}: rolled ${total}`, fact: `[SYSTEM FACT: ${r.fact}.]`, result: r };
  }
  if (a.kind === 'display') {
    const { resolvePlacement, displaySaid } = await import('./displayService.js');
    const { effect, takenDie, outcome, picks } = a.data;
    const r = await resolvePlacement(sessionId, effect, takenDie, outcome, [...picks, total]);
    return { line: r.pending ? '' : `⚙ ${displaySaid(effect, r)}`, math: `${a.label}: rolled ${total}`, result: r };
  }
  if (a.kind === 'retaliation') {
    const { resolveRetaliation } = await import('./enemySpellService.js');
    const r = await resolveRetaliation(sessionId, a.data, total);
    if (r.pending) {
      return { line: `⚙ ${a.label}: you rolled ${total}. The saving throw comes first.`, math: null, result: r };
    }
    if (!r.save) return { line: `⚙ ${a.label}: ${r.reason || 'nothing left to damage'}.`, math: null, result: r };
    const saved = !!r.save.success;
    const die = r.save.takenDie != null ? `d20 ${r.save.takenDie}${r.save.modifier != null ? ` ${signed(Number(r.save.modifier))}` : ''}` : 'auto-fail';
    return {
      line: `⚙ ${a.label}: you rolled ${total}. ${a.targetName} ${saved ? 'makes' : 'fails'} the save and takes ${r.applied} ${a.data.damageType} damage${r.killed ? ' — dead' : ''}.`,
      math: `${a.label} → ${a.targetName}: save ${die} — ${saved ? 'made (half)' : 'failed'}; damage: rolled ${total} = ${r.applied} ${a.data.damageType}`,
      result: r,
    };
  }
  if (a.kind === 'rider' || a.kind === 'splash') {
    const amount = total + (Number(a.flat) || 0);
    const { resolvePlayerSpellDamage } = await import('./enemySpellService.js');
    const r = await resolvePlayerSpellDamage(sessionId, a, amount);
    const added = a.flat ? ` ${signed(a.flat)}` : '';
    return {
      line: `⚙ ${a.label}: ${a.targetName} takes ${r.applied}${a.damageType ? ` ${a.damageType}` : ''} damage${r.killed ? ' — dead' : ''}.`,
      math: `${a.label} → ${a.targetName}: rolled ${total}${added} = ${r.applied}${a.damageType ? ` ${a.damageType}` : ''}`,
      result: r,
    };
  }
  // Bend Luck
  const sign = a.direction === 'bonus' ? 1 : -1;
  const { applyBendLuck } = await import('./rollRequestService.js');
  const applied = await applyBendLuck(sessionId, sign * total, a.target);
  const where = applied.appliedTo === 'pending' ? `your waiting ${applied.check} roll`
    : applied.appliedTo ? `${applied.actor === 'Player' ? 'your' : `${applied.actor}'s`} ${applied.check || a.rollLabel} roll` : null;
  const text = `Bend Luck: ${sign > 0 ? '+' : '−'}${total}${where ? ` on ${where}` : ' — there was no recent d20 roll left to change'}`;
  return {
    line: `⚙ ${text}.`,
    math: `Bend Luck: 1d4 ${total} → ${sign > 0 ? '+' : '−'}${total}`,
    fact: `[BEND LUCK — system fact: the player rolled ${total}. ${text}${applied.outcome ? ` (now a ${applied.outcome})` : ''}. Narrate it.]`,
    result: applied,
  };
}

/**
 * Settle the waiting ask with the player's dice total. Returns null when
 * nothing waits; { settled: false, line } for a number the dice cannot show
 * (the ask stays); else { settled: true, line, math, fact?, endsTurn }.
 */
export async function settleReactionDie(sessionId, total) {
  const ask = await currentReactionDie(sessionId);
  if (!ask || !Number.isInteger(total)) return null;
  const { min, max } = bounds(ask.dice);
  if (total < min || total > max) {
    return { settled: false, line: `⚙ Not settled: send the total of your ${ask.dice} for ${ask.label} (${min} to ${max}).` };
  }
  const queue = await readQueue(sessionId);
  await writeQueue(sessionId, queue.slice(1));
  const out = await applyAsk(sessionId, ask, total);
  // A rider or a splash belongs to the player's action, which is then done;
  // a reaction leaves their turn as it was.
  return { settled: true, endsTurn: ask.kind === 'rider' || ask.kind === 'splash', kind: ask.kind, ...out };
}
