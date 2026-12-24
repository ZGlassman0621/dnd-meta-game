/**
 * Summoned spirits, familiars, pets and hordes (Q41, combat-systems-review, Zach
 * 2026-12-23). Four rows of one table, never one initiative rule for all:
 *
 *   summoned  2024 summon spells     its summoner's count, straight after them; obeys a
 *                                    spoken order for no action; with none it Dodges
 *   familiar  Find Familiar          its own initiative; never attacks
 *   pet       Beast Master, Steel    acts in its owner's turn; its attack costs the
 *             Defender               owner's bonus action
 *   horde     2014 Conjure Animals,  one roll for the group
 *             Animate Dead
 *
 * Summon Beast, Fey and Undead arrive with the cast itself. The rest come by [SUMMON].
 * The numbers are the 2024 spirit blocks and the bestiary's; what neither holds is refused.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { createFriendlyActor, createPrimalCompanion, createSteelDefender, bestiaryNumbers, listActiveFriendlyActors, dismissFriendlyActor } from './entityService.js';
import { joinAlliesToFight, PET_KINDS } from './allyCombatService.js';
import { spellProfileFor } from './combatStatsService.js';
import { pbForLevel } from './conditionService.js';

const no = (reason) => ({ type: 'summon', success: false, house: true, reason });
const mod = (s) => Math.floor(((Number(s) || 10) - 10) / 2);
/** "1d8+2+3" → "1d8+5": the roller takes one flat number. */
const flat = (dice) => { const [d, ...n] = String(dice || '').replace(/\s/g, '').split('+'); const t = n.reduce((a, b) => a + (Number(b) || 0), 0); return d ? `${d}${t ? `+${t}` : ''}` : null; };

// 2024 PHB spirit blocks. L is the slot's level.
const SPIRITS = {
  'summon beast': { base: 2, name: 'Bestial Spirit', type: 'Beast', dex: 0, forms: {
    air: (L) => ({ ac: 11 + L, hp: 20 + 5 * (L - 2), dice: `1d8+${4 + L}`, fly: true }),
    land: (L) => ({ ac: 11 + L, hp: 30 + 5 * (L - 2), dice: `1d8+${4 + L}` }),
    water: (L) => ({ ac: 11 + L, hp: 30 + 5 * (L - 2), dice: `1d8+${4 + L}` }) }, usual: 'land' },
  'summon fey': { base: 3, name: 'Fey Spirit', type: 'Fey', dex: 3, forms: {
    fuming: (L) => ({ ac: 12 + L, hp: 30 + 10 * (L - 3), dice: `2d6+${3 + L}` }),
    mirthful: (L) => ({ ac: 12 + L, hp: 30 + 10 * (L - 3), dice: `2d6+${3 + L}` }),
    tricksy: (L) => ({ ac: 12 + L, hp: 30 + 10 * (L - 3), dice: `2d6+${3 + L}` }) }, usual: 'mirthful' },
  'summon undead': { base: 3, name: 'Undead Spirit', type: 'Undead', dex: 3, forms: {
    ghostly: (L) => ({ ac: 11 + L, hp: 30 + 10 * (L - 3), dice: `1d8+${3 + L}`, fly: true }),
    putrid: (L) => ({ ac: 11 + L, hp: 30 + 10 * (L - 3), dice: `1d6+${3 + L}` }),
    skeletal: (L) => ({ ac: 11 + L, hp: 20 + 10 * (L - 3), dice: `2d4+${3 + L}`, ranged: true }) }, usual: 'putrid' },
};
export const isSpiritSpell = (spell) => !!SPIRITS[String(spell || '').trim().toLowerCase()];

async function ownerOf(context, name) {
  const { isPlayerRef } = await import('../utils/playerName.js');
  const pc = await dbGet('SELECT * FROM characters WHERE id = ?', [context.characterId]);
  if (!name || isPlayerRef(String(name), pc?.name) || isPlayerRef(String(name), pc?.nickname)) return { kind: 'player', id: pc.id, name: pc.name, className: pc.class, subclass: pc.subclass, level: pc.level, abilities: safeParse(pc.ability_scores, {}) || {}, spells: `${pc.known_spells || ''} ${pc.prepared_spells || ''}` };
  const c = await dbGet("SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?)", [context.characterId, String(name).trim()]);
  return c ? { kind: 'companion', id: c.id, name: c.name, className: c.companion_class, subclass: c.companion_subclass, level: c.companion_level, abilities: safeParse(c.companion_ability_scores, {}) || {}, spells: `${c.companion_spells_known || ''} ${c.companion_cantrips || ''}` } : null;
}

async function seqOf(context) {
  const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
  return (await getCurrentEncounterSeq(context.sessionId)) || 1;
}
const spellAttack = (o) => spellProfileFor({ ability_scores: o.abilities, level: o.level }, o.className, o.subclass)?.attackBonus ?? null;

async function arrive(context, seq, allies, fact) {
  const { joined } = await joinAlliesToFight(context.sessionId, seq, allies);
  const who = allies.map((a) => a.name).join(', ');
  return { type: 'summon', success: true, house: true, allies: allies.map((a) => ({ id: a.id, name: a.name, kind: a.kind })), joined: joined.length, line: `${who} ${allies.length === 1 ? 'is' : 'are'} here.`, fact: `${who}: ${fact}` };
}

/** Summon Beast, Fey or Undead was just cast. `choice` names the form. */
export async function summonSpirit(context, { spell, caster, level, choice }) {
  const spec = SPIRITS[String(spell || '').trim().toLowerCase()];
  const owner = spec ? await ownerOf(context, caster) : null;
  if (!owner) return null;
  const L = Math.max(spec.base, Number(level) || 0);
  const form = Object.keys(spec.forms).find((f) => String(choice || '').toLowerCase().includes(f)) || spec.usual;
  const n = spec.forms[form](L);
  const attackBonus = spellAttack(owner);
  if (attackBonus == null) return no(`${owner.name} has no spell attack`);
  const seq = await seqOf(context);
  const made = await createFriendlyActor(context.sessionId, seq, {
    kind: 'summoned', name: spec.name, ownerKind: owner.kind, ownerId: owner.id, ownerName: owner.name,
    maxHp: n.hp, ac: n.ac, attackBonus, damageDice: n.dice, dexMod: spec.dex, statsJson: { type: spec.type, form },
    flags: { spell: String(spell), concentration: true, attacks: Math.max(1, Math.floor(L / 2)), ranged: !!n.ranged, fly: !!n.fly }, expiresKind: 'hour', expiresValue: 1,
  });
  if (!made.success) return no(made.reason);
  return arrive(context, seq, [made.ally], `acts right after ${owner.name}, obeys ${owner.name}'s spoken orders for no action, and with none given Dodges and keeps out of danger. It lasts as long as ${owner.name} concentrates.`);
}

registerHandler('SUMMON', async (parsed, context) => {
  if (!context?.sessionId || !context?.characterId) return null;
  const owner = await ownerOf(context, parsed?.Summoner);
  if (!owner) return no(`nobody in the party is called ${parsed?.Summoner}`);
  const kind = { summon: 'spirit', summoned: 'spirit', spirit: 'spirit', familiar: 'familiar', pet: 'pet', companion: 'pet', horde: 'horde' }[String(parsed?.Kind || '').trim().toLowerCase()];
  if (!kind) return no('Kind= is familiar, pet or horde');
  if (kind === 'spirit') return no('the Summon spells bring their spirit with the cast itself: write SPELL_CAST');
  const seq = await seqOf(context);
  const here = (await listActiveFriendlyActors(context.sessionId)).filter((a) => a.ownerKind === owner.kind && Number(a.ownerId) === Number(owner.id));

  if (kind === 'pet') {
    const wis = mod(owner.abilities.wis); const int = mod(owner.abilities.int);
    const attack = spellAttack(owner);
    const made = /beast master/i.test(owner.subclass || '') ? await createPrimalCompanion(context.sessionId, seq, owner, { statblock: (String(parsed.Creature).match(/land|sea|sky/i) || ['land'])[0], rangerLevel: owner.level, wisMod: wis, pb: pbForLevel(owner.level) })
      : /battle smith/i.test(owner.subclass || '') ? await createSteelDefender(context.sessionId, seq, owner, { artificerLevel: owner.level, intMod: int, spellAttackBonus: attack })
        : null;
    if (!made) return no(`${owner.name} has no such companion: that is a Beast Master's or a Battle Smith's`);
    if (!made.success) return no(made.reason);
    await dbRun('UPDATE combat_allies SET damage_dice = ?, attack_bonus = ?, name = ? WHERE id = ?', [flat(made.ally.damageDice), attack ?? made.ally.attackBonus, parsed?.Name || made.ally.name, made.ally.id]);
    made.ally.name = parsed?.Name || made.ally.name;
    return arrive(context, seq, [made.ally], `acts during ${owner.name}'s turn; ordering it to attack costs ${owner.name}'s bonus action, otherwise it Dodges.`);
  }

  const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
  const entry = await lookupBestiaryFull(parsed.Creature);
  const n = bestiaryNumbers(entry);
  if (!n) return no(`there is no creature on record called ${parsed.Creature}`);
  const base = { ownerKind: owner.kind, ownerId: owner.id, ownerName: owner.name, maxHp: n.hp, ac: n.ac, dexMod: n.dexMod, statsJson: n.statsJson };
  if (kind === 'familiar') {
    if (!/find familiar/i.test(owner.spells)) return no(`${owner.name} does not know Find Familiar`);
    if (here.some((a) => a.kind === 'familiar')) return no(`${owner.name} already has a familiar`);
    const made = await createFriendlyActor(context.sessionId, seq, { ...base, kind: 'familiar', name: parsed?.Name || entry.name, attackBonus: 0, damageDice: null, expiresKind: 'never' });
    return made.success ? arrive(context, seq, [made.ally], 'a familiar. It rolls its own initiative and acts on its own turn; it cannot attack, but may Help, scout, distract or carry.') : no(made.reason);
  }
  const spell = ['Conjure Animals', 'Animate Dead'].find((s) => new RegExp(s, 'i').test(owner.spells));
  if (!spell) return no(`${owner.name} knows no spell that raises a group`);
  const want = Math.max(1, Math.min(8, Number(parsed?.Count) || 1));
  const made = [];
  for (let i = 1; i <= want; i++) {
    const r = await createFriendlyActor(context.sessionId, seq, { ...base, kind: 'horde', name: want === 1 ? entry.name : `${entry.name} ${i} (${owner.name}'s)`, attackBonus: n.attackBonus, damageDice: n.damageDice, flags: { spell, concentration: spell === 'Conjure Animals' }, expiresKind: 'hour', expiresValue: 1 });
    if (r.success) made.push(r.ally);
  }
  return made.length ? arrive(context, seq, made, `one initiative for the whole group; each still acts for itself. They obey ${owner.name}.`) : no('they could not be brought here');
});

/** The caster's concentration is gone: whatever hung on it goes too. */
export async function endWithConcentration(ownerKind, ownerId) {
  const rows = await dbGet("SELECT GROUP_CONCAT(id) AS ids FROM combat_allies WHERE owner_kind = ? AND owner_id = ? AND status = 'active' AND flags_json LIKE '%\"concentration\":true%'", [ownerKind, ownerId]);
  for (const id of String(rows?.ids || '').split(',').filter(Boolean)) await dismissFriendlyActor(Number(id), 'concentration ended');
}

/** Why this friend may not attack now, or null. A pet spends its owner's bonus action here. */
export async function attackGate(sessionId, seq, ally) {
  if (ally.kind === 'familiar') return 'a familiar cannot attack';
  if (!PET_KINDS.has(ally.kind)) return null;
  const { checkTurnIdentity, checkBonus, spendBonus, ledgerKeyForTarget } = await import('./turnLedgerService.js');
  const key = await ledgerKeyForTarget(ally.ownerKind, ally.ownerId);
  const turn = await checkTurnIdentity(sessionId, seq, key);
  if (!turn.allowed) return `${ally.name} acts only during ${ally.ownerName}'s turn`;
  const b = await checkBonus(sessionId, seq, key);
  if (!b.allowed) return b.reason;
  await spendBonus(sessionId, seq, key, `ordering ${ally.name} to attack`);
  return null;
}

/** What the DM is told on this friend's own turn. */
export function turnNote(entry) {
  if (entry.kind === 'summoned') return ` ${entry.name} obeys ${entry.owner}: if ${entry.owner} called out an order, it does that, with up to ${entry.attacks || 1} attack${entry.attacks > 1 ? 's' : ''}; with no order it Dodges ([DODGE: Target="${entry.name}"] is not needed) and keeps out of danger.`;
  if (entry.kind === 'familiar') return ` ${entry.name} is a familiar: it NEVER attacks. It may help, scout, distract, fetch or hide.`;
  if (entry.kind === 'horde') return ` ${entry.name} obeys ${entry.owner}.`;
  return '';
}

export default { isSpiritSpell, summonSpirit, endWithConcentration, attackGate, turnNote };
