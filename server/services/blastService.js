/**
 * Area spells and friends in the way (Q15; combat-systems-review, 2026-12-23).
 *
 * Before the player's slot is spent they hear who the blast would catch and who
 * could be hit without catching a friend. Going ahead is theirs to choose, and
 * then the friend is really in it: a save, and the harm or the condition. A
 * companion is told the same before choosing a spell on their own turn.
 *
 * There is no map. A friend is caught when they stand toe to toe with somebody
 * the spell is aimed at; anybody further off can be missed (Q13: generous
 * measurements), and a caster never lays a blast on their own feet.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { combatants } from './combatFactsService.js';
import { readZones, geometricDistance } from './movementService.js';
import { currentItemCast } from './itemCastContext.js';
import { lookupSpell, spellSaveAbility, spellEffectSpec } from '../data/spellCatalog.js';

const AREA = /(\d+)-foot(?:-(?:radius|wide|long|tall))*[ -](?:radius|cone|cube|sphere|square|cylinder|line|emanation|ring|circle|ball)|(\d+)-foot-radius|(\d+) feet (?:wide|across|long)|(?:creatures?|and each creature) within \d+ feet of (?:it|a point|the target|them|where)|the target and each creature within|each creature within \d+ feet\b/i;
// Who is hit is the caster's pick. "A point you choose" is not: that is where it lands (scene 4 live, Fireball).
const PICKS = /creatures? of your choice|creatures? (?:that )?you (?:choose|select|designate)|you choose (?:which|any|up to)/i;
// Read against the whole catalogue (2026-12-24): the text has a size in it, but it is one creature's burden, a gift, or spares friends.
const NOT_BLASTS = new Set(["lightning lure", "phantasmal force", "investiture of flame", "investiture of ice", "investiture of wind", "investiture of stone", "dragon's breath",
  "draconic transformation", "spirit guardians", "yolande's regal presence", "consumptive field", "wrath of nature", "cacophonic shield", "vortex dart", "slow", "bane",
  // arcana-spells-feats: the caster picks who, or it spares the caster's own side.
  "grave ground", "illusory dragon", "distorted distance", "wail of the banshee", "lightning ring", "spirit lantern", "waves of exhaustion", "transfix"]);
// And these fall on everybody there, though the text says it another way.
const BLASTS = new Set(["confusion", "faerie fire", "gust of wind", "doomtide", "freedom of the waves", "wall of ice", "wall of thorns", "melf's minute meteors", "reverse gravity"]);
const TOUCHING = 5;
const names = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** Does this spell fall on an area, on friend and foe alike, and do harm there? */
export function isBlast(spell) {
  const info = lookupSpell(spell);
  if (!info || !spellSaveAbility(spell)) return false;
  const key = String(spell).trim().toLowerCase();
  if (BLASTS.has(key)) return true;
  if (NOT_BLASTS.has(key)) return false;
  const text = `${info.range || ''} ${info.description || ''}`;
  if (!AREA.test(text) || PICKS.test(info.description || '')) return false;
  return !!info.appliesCondition || spellEffectSpec(spell, { includeConditional: true })?.kind === 'damage' || /\bfall(?:s|ing)? (?:prone|unconscious)|restrained|blinded|incapacitated/i.test(info.description || '');
}

/** { friends: [{kind,id,name,key,by}], clean: [names], foes: [names] } for a spell aimed at `targets`. */
export async function whoIsCaught(sessionId, encounterSeq, casterKey, targets) {
  const all = await combatants(sessionId, encounterSeq);
  const zones = await readZones(sessionId, encounterSeq);
  const up = all.filter((c) => c.key !== casterKey && !['dead', 'fled', 'captured', 'surrendered', 'settled'].includes(c.state));
  const wanted = new Set((targets || []).map((t) => String(t).trim().toLowerCase()));
  const foes = up.filter((c) => c.type === 'enemy' && wanted.has(c.name.toLowerCase()));
  const near = (a, b) => (geometricDistance(zones, a.key, b.key).feet ?? Infinity) <= TOUCHING;
  const friends = up.filter((c) => c.type !== 'enemy')
    .map((c) => ({ kind: c.type === 'player' ? 'player' : c.type, id: c.id, name: c.name, key: c.key, by: foes.filter((e) => near(c, e)).map((e) => e.name), named: wanted.has(c.name.toLowerCase()) }))
    .filter((c) => (c.by.length || c.named) && ['player', 'companion'].includes(c.kind));
  const dirty = new Set(friends.flatMap((c) => c.by));
  return { friends, foes: foes.map((e) => e.name), clean: foes.map((e) => e.name).filter((n) => !dirty.has(n)) };
}

const readCfg = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
const writeCfg = (sessionId, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);

/** The warning, once, before the player's cast: a refusal that spends nothing, or null to go ahead. */
export async function warnFirst(sessionId, encounterSeq, casterKey, spell, targets) {
  if (!sessionId || !encounterSeq || !isBlast(spell)) return null;
  const caught = await whoIsCaught(sessionId, encounterSeq, casterKey, targets);
  const cfg = await readCfg(sessionId);
  const key = `${encounterSeq}:${String(spell).toLowerCase()}`;
  const told = cfg.blastWarned;
  if (!caught.friends.length) return null;
  const who = caught.friends.map((c) => c.name);
  // They heard it, answered, and it still catches nobody they were not told of.
  if (told?.key === key && told.answered && who.every((n) => told.friends.includes(n))) {
    delete cfg.blastWarned;
    await writeCfg(sessionId, cfg);
    return null;
  }
  const item = currentItemCast()?.item || null;
  cfg.blastWarned = { key, spell, ...(item ? { item } : {}), friends: who, foes: caught.foes, clean: caught.clean, answered: false };
  await writeCfg(sessionId, cfg);
  const shift = caught.clean.length
    ? `Shifted, it takes only ${names(caught.clean)} and leaves ${names(who)} clear.`
    : `There is no laying it that spares ${names(who)} while ${who.length === 1 ? 'they stand' : 'they stand'} that close.`;
  return { type: 'spell_cast', spell, slotConsumed: false, success: false, blastWarning: true, caught: who, clean: caught.clean,
    reason: `${spell} laid there would catch ${names([...caught.foes, ...who])}. ${shift} Do you cast it anyway, shift it, or do something else` };
}

/** What the player says next is their answer: the DM is told what each answer means. Null when nothing was asked. */
export async function hearAnswer(sessionId) {
  const cfg = await readCfg(sessionId);
  const w = cfg.blastWarned;
  if (!w) return null;
  if (w.answered) { delete cfg.blastWarned; await writeCfg(sessionId, cfg); return null; }
  cfg.blastWarned = { ...w, answered: true };
  await writeCfg(sessionId, cfg);
  const write = (l) => (w.item ? `[GEAR: Do="power" Item="${w.item}" Use="${w.spell}" Targets="${l.join(', ')}"]` : `[SPELL_CAST: Spell="${w.spell}" Targets="${l.join(', ')}"]`);
  return `[SYSTEM FACT: the player was just warned that ${w.spell} would catch ${names(w.friends)}, and nothing has been spent. This is their answer. If they go ahead, write ${write(w.foes)}; the engine rolls for ${names(w.friends)} too.${w.clean.length ? ` If they shift it, write it with Targets="${w.clean.join(', ')}".` : ''} If they do something else, no spell is cast.]`;
}

/** After a cast that went ahead: friends in the area save and suffer with the rest. Returns one line each. */
export async function catchFriends({ sessionId, encounterSeq, characterId, casterKind, casterKey, casterName, casterRow, spell, level, targets }) {
  if (!sessionId || !encounterSeq || !isBlast(spell)) return [];
  const { friends } = await whoIsCaught(sessionId, encounterSeq, casterKey, targets);
  if (!friends.length) return [];
  const ess = await import('./enemySpellService.js');
  const prof = ess.partySpellProfile(casterKind, casterRow);
  const ability = spellSaveAbility(spell);
  const info = lookupSpell(spell);
  if (!prof?.saveDc || !ability) return [];
  const spec = spellEffectSpec(spell, { slotLevel: level, casterLevel: Number(casterRow.level || casterRow.companion_level) || 1 });
  const harm = spec?.kind === 'damage' && spec.sides ? spec : null;
  const caster = { kind: casterKind, key: casterKey, name: casterName };
  const FULL = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
  const said = [];
  const { bandSpares } = await import('./arcanaItemService.js');
  for (const f of friends) {
    // Boon Companions' Bands: the other wearer's save succeeds, and half is nothing.
    if (await bandSpares(characterId, { kind: casterKind, id: casterRow.id }, f)) { said.push(`The bands flare: ${f.kind === 'player' ? 'you are' : `${f.name} is`} in it too, and unharmed.`); continue; }
    const target = { kind: f.kind, id: f.id, name: f.name, key: f.key };
    if (f.kind === 'player') {
      // The player rolls their own save, like against any other spell.
      await ess.postPendingSave(sessionId, characterId, FULL[ability], prof.saveDc, 'pendingEnemySpellEffect', {
        spell, encounterSeq, target, caster, spec: harm ? `${harm.count}d${harm.sides}` : null, damageType: harm?.damageType || null, damageOnSave: harm?.damageOnSave || null });
      said.push('You are caught in it too.');
      continue;
    }
    const save = await ess.rollCompanionSave(sessionId, characterId, f.name, ability, prof.saveDc, spell);
    if (harm && casterKind === 'player') {
      const cfg = await readCfg(sessionId);
      if (cfg.pendingSpellEffect?.spell === spell) {
        cfg.pendingSpellEffect.targets.push({ kind: 'companion', id: f.id, name: f.name, saveSuccess: save.success, saveDie: save.takenDie });
        await writeCfg(sessionId, cfg);
      }
    } else if (harm) {
      const { evadedDamage } = await import('./activeSpellService.js');
      const total = ess.rollSpecString(`${harm.count}d${harm.sides}`);
      await ess.damageToCompanion(sessionId, encounterSeq, f.id, await evadedDamage(f, ability, harm.damageOnSave, total, save, sessionId), { type: harm.damageType, attacker: caster, spell });
    }
    if (!save.success && info.appliesCondition && !/^sleep$/i.test(spell)) {
      await ess.applySpellCondition(sessionId, encounterSeq, target, spell, caster, { condition: info.appliesCondition, saveAbility: ability, saveDc: prof.saveDc });
    }
    said.push(save.success ? `${f.name} is caught in it too, and gets out of the worst of it.` : `${f.name} is caught in it too.`);
  }
  return said;
}

/** For a companion about to choose: who a spell laid on whom would catch. '' when nobody is in the way. */
export async function blastFact(sessionId, encounterSeq, casterKey) {
  const all = await combatants(sessionId, encounterSeq);
  const foes = all.filter((c) => c.type === 'enemy' && c.state === 'up').map((c) => c.name);
  const { friends, clean } = await whoIsCaught(sessionId, encounterSeq, casterKey, foes);
  if (!friends.length) return '';
  return `An area spell laid on ${friends.map((f) => `${names(f.by)} would also catch ${f.name}`).join('; on ')}.${clean.length ? ` ${names(clean)} can be hit without catching a friend.` : ''} The choice is the caster's, knowing that.`;
}

export default { isBlast, whoIsCaught, warnFirst, hearAnswer, catchFriends, blastFact };
