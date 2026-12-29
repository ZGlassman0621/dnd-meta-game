/**
 * Summoned spirits, familiars, pets and hordes (Q41, combat-systems-review, Zach
 * 2026-12-23). Four rows of one table, never one initiative rule for all:
 *
 *   summoned  2024 summon spells     its summoner's count, straight after them; obeys a
 *                                    spoken order for no action; with none it Dodges
 *   familiar  Find Familiar          its own initiative; never attacks, but for a
 *                                    Necromancer's, in place of one blow of theirs
 *   pet       Beast Master, Steel    acts in its owner's turn; its attack costs the
 *             Defender, a vestige    owner's bonus action
 *   horde     2014 Conjure Animals,  one roll for the group
 *             Animate Dead
 *
 * Summon Beast, Fey, Undead, Plant and Dinosaur, and Battle Familiar, arrive with the cast
 * itself. The rest come by [SUMMON]. A Battle Familiar empowers a familiar already here: it
 * keeps its own hit points and fights with the block behind temporary ones until they are gone.
 * The numbers are the 2024 spirit blocks and the bestiary's; what neither holds is refused.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { getFriendlyActor, createFriendlyActor, createPrimalCompanion, createDrakeCompanion, createSteelDefender, DRAKE_ESSENCES, bestiaryNumbers, listActiveFriendlyActors, dismissFriendlyActor } from './entityService.js';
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
  // Arcana Unleashed (2026).
  'summon plant': { base: 5, name: 'Plant Spirit', type: 'Plant', size: 'Large', dex: 1, abilities: { str: 17, dex: 13, con: 14, int: 10, wis: 13, cha: 10 }, forms: {
    fungus: (L) => ({ ac: 11 + L, hp: 50 + 10 * (L - 5), dice: `1d4+${L}`, hits: 'poison', weak: ['slashing'], onHit: { condition: 'poisoned', again: '3d4' }, note: 'Spore Spray reaches 5 feet or flies 30' }),
    tree: (L) => ({ ac: 13 + L, hp: 50 + 10 * (L - 5), dice: `1d10+${3 + L}`, hits: 'bludgeoning', weak: ['fire'], note: 'Slam reaches 5 feet and does double damage to objects and structures' }),
    vine: (L) => ({ ac: 11 + L, hp: 50 + 10 * (L - 5), dice: `1d10+${3 + L}`, hits: 'bludgeoning', weak: ['slashing'], note: 'it climbs as fast as it walks, and may Dash or Disengage as a Bonus Action' }) }, usual: 'tree' },
  'summon dinosaur': { base: 6, name: 'Dinosaur Spirit', type: 'Beast (Dinosaur)', size: 'Huge', dex: 0, abilities: { str: 21, dex: 11, con: 15, int: 4, wis: 12, cha: 9 }, tough: ['str', 'con'], forms: {
    ankylosaurus: (L) => ({ ac: 13 + L, hp: 60 + 10 * (L - 6), dice: `1d10+${5 + L}`, hits: 'bludgeoning', note: 'Slam reaches 10 feet and does double damage to objects and structures' }),
    triceratops: (L) => ({ ac: 11 + L, hp: 60 + 10 * (L - 6), dice: `1d10+${5 + L}`, hits: 'piercing', onHit: { charge: '1d10', condition: 'prone', most: 'huge' }, note: 'after moving 20 feet or more straight at its target, add Use="charge" to the ATTACK' }),
    tyrannosaurus: (L) => ({ ac: 11 + L, hp: 60 + 10 * (L - 6), dice: `2d10+${5 + L}`, hits: 'piercing', onHit: { condition: 'grappled', restrains: true, most: 'large' }, note: 'Bite reaches 10 feet' }) }, usual: 'triceratops' },
};
export const isSpiritSpell = (spell) => !!SPIRITS[String(spell || '').trim().toLowerCase()];

/** Battle Familiar, by the slot's level and its form. */
const BATTLE = {
  brute: (L) => ({ ac: 13 + L, hp: 30 + 5 * (L - 2) }),
  flyer: (L) => ({ ac: 11 + L, hp: 20 + 5 * (L - 2), fly: true, note: 'it flies 30 feet, hovering, and draws no opportunity attack by flying out of reach' }),
  stalker: (L) => ({ ac: 11 + L, hp: 20 + 5 * (L - 2), note: 'Prowl, in place of one attack: it moves up to half its Speed drawing no opportunity attack and may Hide' }),
};
const BATTLE_ABILITIES = { str: 16, dex: 16, con: 12, int: 8, wis: 13, cha: 10 };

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
/** The caster's numbers for one spell: a feat that gave it may have named the ability. */
async function numbersFor(o, spell) {
  const { featSpellProfile } = await import('./magicFeatService.js');
  return featSpellProfile(o.kind, o.id, spell, spellProfileFor({ ability_scores: o.abilities, level: o.level }, o.className, o.subclass));
}

/**
 * What the caster's subclass gives what a spell brought (arcanaSubclassService.summonGifts), once it is here.
 * `slot`: a spell slot paid. A creature that came by [SUMMON] is paid for by the cast just before it.
 */
async function gifted(context, owner, spell, actor, { slot = null } = {}) {
  const S = await import('./arcanaSubclassService.js');
  if (slot === null) { const c = (await S.readCfg(context.sessionId)).lastSubCast; slot = owner.kind === 'player' && !!c?.slot && String(c.spell).toLowerCase() === String(spell).toLowerCase(); }
  const g = await S.summonGifts(owner.kind, owner.id, spell, { slot, undead: /undead/i.test(String(safeParse(actor.statsJson, null)?.type?.type || safeParse(actor.statsJson, null)?.type || '')) });
  if (!g.extraHp && !g.tempHp) return actor;
  await dbRun('UPDATE combat_allies SET max_hp = max_hp + ?, current_hp = current_hp + ?, temp_hp = MAX(COALESCE(temp_hp, 0), ?), flags_json = ? WHERE id = ?', [g.extraHp, g.extraHp, g.tempHp, JSON.stringify({ ...actor.flags, ...g.flags }), actor.id]);
  return getFriendlyActor(actor.id);
}

async function arrive(context, seq, allies, fact) {
  const { joined } = await joinAlliesToFight(context.sessionId, seq, allies);
  const who = allies.map((a) => a.name).join(', ');
  return { type: 'summon', success: true, house: true, allies: allies.map((a) => ({ id: a.id, name: a.name, kind: a.kind })), joined: joined.length, line: `${who} ${allies.length === 1 ? 'is' : 'are'} here.`, fact: `${who}: ${fact}` };
}

/** A Summon spell was just cast. `choice` names the form. */
/** One spirit's block at a slot level: Semblance of Life wears it (vestigeService). null when the engine has none. */
export function spiritBlock(spell, level) {
  const spec = SPIRITS[String(spell || '').trim().toLowerCase()];
  return spec ? { ...spec.forms[spec.usual](Math.max(spec.base, level)), name: spec.name } : null;
}

/** `two`: Splintered Summons, a pair at half the hit points. */
export async function summonSpirit(context, { spell, caster, level, choice, slot = false, two = false }) {
  const spec = SPIRITS[String(spell || '').trim().toLowerCase()];
  const owner = spec ? await ownerOf(context, caster) : null;
  if (!owner) return null;
  const L = Math.max(spec.base, Number(level) || 0);
  const form = Object.keys(spec.forms).find((f) => String(choice || '').toLowerCase().includes(f)) || spec.usual;
  const n = spec.forms[form](L);
  const own = await numbersFor(owner, spell);
  const attackBonus = own?.attackBonus ?? null;
  if (attackBonus == null) return no(`${owner.name} has no spell attack`);
  const seq = await seqOf(context);
  const half = Math.floor(L / 2);
  const hp = two ? Math.max(1, Math.floor(n.hp / 2)) : n.hp;
  const brought = [];
  for (const name of two ? [`${spec.name} 1`, `${spec.name} 2`] : [spec.name]) {
    const made = await createFriendlyActor(context.sessionId, seq, {
    kind: 'summoned', name, ownerKind: owner.kind, ownerId: owner.id, ownerName: owner.name,
    maxHp: hp, ac: n.ac, attackBonus, damageDice: n.dice, dexMod: spec.dex, statsJson: { type: spec.type, form, ...(spec.size ? { size: spec.size, abilities: spec.abilities } : {}) },
    flags: { spell: String(spell), concentration: true, attacks: Math.max(1, half), ranged: !!n.ranged, fly: !!n.fly, ...(n.hits ? { damageType: n.hits } : {}), ...(n.weak ? { vulnerable: n.weak } : {}),
      ...(n.onHit ? { onHit: { ...n.onHit, dc: own.saveDc } } : {}), ...(spec.tough ? { saveBonus: Object.fromEntries(spec.tough.map((a) => [a, half])) } : {}), ...(n.note ? { note: n.note } : {}) }, expiresKind: 'hour', expiresValue: 1,
  });
    if (!made.success) return no(made.reason);
    brought.push(await gifted(context, owner, spell, made.ally, { slot }));
  }
  return arrive(context, seq, brought, `${two ? 'two of the same kind, each at half the hit points; both go when the concentration does. ' : ''}${n.note ? `${n.note}. It ` : ''}acts right after ${owner.name}, obeys ${owner.name}'s spoken orders for no action, and with none given Dodges and keeps out of danger. It lasts as long as ${owner.name} concentrates.`);
}

/** Battle Familiar was just cast: a new one, or the familiar already here made fit for war. */
export async function callBattleFamiliar(context, { caster, level, choice, slot = false }) {
  const owner = await ownerOf(context, caster);
  if (!owner) return null;
  const L = Math.max(2, Number(level) || 0);
  const words = String(choice || '').toLowerCase();
  const form = Object.keys(BATTLE).find((f) => words.includes(f)) || 'brute';
  const nature = ['celestial', 'fey', 'fiend'].find((t) => words.includes(t)) || 'fey';
  const animal = words.replace(new RegExp(`\\b(?:${[...Object.keys(BATTLE), 'celestial', 'fey', 'fiend', 'form', 'an?', 'the', 'as', 'like'].join('|')})\\b`, 'g'), ' ').replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').trim();
  const own = await numbersFor(owner, 'Battle Familiar');
  if (own?.attackBonus == null) return no(`${owner.name} has no spell attack`);
  const n = BATTLE[form](L);
  const half = Math.floor(L / 2);
  const seq = await seqOf(context);
  const block = { spell: 'Battle Familiar', attacks: Math.max(1, half), fly: !!n.fly, damageType: 'force', saveBonus: { all: half }, note: n.note || null };
  const fights = { attackBonus: own.attackBonus, damageDice: `1d8+${3 + L}`, dexMod: 3 };
  const mine = (await listActiveFriendlyActors(context.sessionId)).filter((a) => a.kind === 'familiar' && a.ownerKind === owner.kind && Number(a.ownerId) === Number(owner.id));
  for (const a of mine.filter((x) => x.flags?.battle?.own)) await dismissFriendlyActor(a.id, 'cast again');
  const old = mine.find((a) => !a.flags?.battle?.own);
  const order = `It rolls its own initiative, acts on its own turn and makes ${block.attacks} attack${block.attacks === 1 ? '' : 's'} a turn${n.note ? `; ${n.note}` : ''}. It adds ${half} to every ability check and save, and is never Charmed or Frightened`;
  if (old) {
    const was = old.flags?.battle?.was || { ac: old.armorClass, attackBonus: old.attackBonus, damageDice: old.damageDice, dexMod: old.dexMod, statsJson: safeParse(old.statsJson, null), flags: old.flags };
    const stats = { ...(was.statsJson || {}), size: 'Medium', abilities: BATTLE_ABILITIES };
    await dbRun('UPDATE combat_allies SET armor_class = ?, attack_bonus = ?, damage_dice = ?, dex_mod = ?, temp_hp = MAX(COALESCE(temp_hp, 0), ?), stats_json = ?, flags_json = ? WHERE id = ?',
      [n.ac, fights.attackBonus, fights.damageDice, fights.dexMod, n.hp, JSON.stringify(stats), JSON.stringify({ ...was.flags, ...block, battle: { form, level: L, minutes: 60, was } }), old.id]);
    const now = await getFriendlyActor(old.id);
    return arrive(context, seq, [now], `already ${owner.name}'s familiar, now empowered as a ${form}: its own hit points stand behind ${n.hp} temporary ones, and when those are gone, or after an hour, it is itself again. ${order}`);
  }
  const made = await createFriendlyActor(context.sessionId, seq, { ...fights, kind: 'familiar', name: 'Battle Familiar', ownerKind: owner.kind, ownerId: owner.id, ownerName: owner.name, maxHp: n.hp, ac: n.ac,
    statsJson: { type: nature[0].toUpperCase() + nature.slice(1), size: 'Medium', form, ...(animal ? { looks: animal } : {}), abilities: BATTLE_ABILITIES }, flags: { ...block, battle: { own: true, form, level: L } }, expiresKind: 'hour', expiresValue: 1 });
  return made.success ? arrive(context, seq, [await gifted(context, owner, 'Battle Familiar', made.ally, { slot })], `a ${form}${animal ? ` in the shape of ${animal}` : ''}, here for an hour. ${order}`) : no(made.reason);
}

/** The empowering is over: the familiar as it was, with the hit points it has. */
export async function endBattleForm(ally) {
  const was = ally?.flags?.battle?.was;
  if (!was) return false;
  await dbRun('UPDATE combat_allies SET armor_class = ?, attack_bonus = ?, damage_dice = ?, dex_mod = ?, temp_hp = 0, stats_json = ?, flags_json = ? WHERE id = ?',
    [was.ac, was.attackBonus, was.damageDice, was.dexMod, was.statsJson ? JSON.stringify(was.statsJson) : null, JSON.stringify({ ...was.flags, ...(ally.flags.bonds ? { bonds: ally.flags.bonds } : {}) }), ally.id]);
  return true;
}

/** Minutes pass: what was called for an hour goes when the hour is up. */
export async function passSummonTime(sessionId, minutes) {
  for (const a of await listActiveFriendlyActors(sessionId)) {
    if (a.kind === 'vestige') { await (await import('./vestigeService.js')).semblancePasses(a, minutes); continue; }
    const lasts = a.flags?.battle?.was ? a.flags.battle.minutes : a.expiresKind === 'hour' ? a.flags?.minutesLeft ?? (Number(a.expiresValue) || 1) * 60 : null;
    if (lasts == null) continue;
    const left = lasts - minutes;
    if (left <= 0) { if (!(await endBattleForm(a))) await dismissFriendlyActor(a.id, 'its hour is up'); continue; }
    const flags = a.flags?.battle?.was ? { ...a.flags, battle: { ...a.flags.battle, minutes: left } } : { ...a.flags, minutesLeft: left };
    await dbRun('UPDATE combat_allies SET flags_json = ? WHERE id = ?', [JSON.stringify(flags), a.id]);
  }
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
    // Somebody seeded into the world has an animal that is somebody (seededPeopleService.petOf).
    const bound = owner.kind === 'companion' ? await (await import('./seededPeopleService.js')).petOf(owner.id) : null;
    if (bound?.kind === 'drake') {
      const essence = DRAKE_ESSENCES.find((e) => String(parsed.Creature).toLowerCase().includes(e)) || bound.essence;
      const drake = await createDrakeCompanion(context.sessionId, seq, owner, { essence, rangerLevel: owner.level, pb: pbForLevel(owner.level), name: bound.name });
      if (!drake.success) return no(drake.reason);
      return arrive(context, seq, [drake.ally], `acts during ${owner.name}'s turn; ordering it to attack costs ${owner.name}'s bonus action, otherwise it Dodges. It is immune to ${essence}. When somebody else hits an enemy with a weapon within 30 feet of it, it may lend its essence as its reaction: [ATTACK: Attacker="${bound.name}" Target="<that enemy>" Use="infuse"], and the engine rolls it.`);
    }
    const made = /beast master/i.test(owner.subclass || '') ? await createPrimalCompanion(context.sessionId, seq, owner, { statblock: (String(parsed.Creature).match(/land|sea|sky/i) || ['land'])[0], rangerLevel: owner.level, wisMod: wis, pb: pbForLevel(owner.level) })
      : /battle smith/i.test(owner.subclass || '') ? await createSteelDefender(context.sessionId, seq, owner, { artificerLevel: owner.level, intMod: int, spellAttackBonus: attack })
        : null;
    if (!made) return no(`${owner.name} has no such companion: that is a Beast Master's or a Battle Smith's`);
    if (!made.success) return no(made.reason);
    await dbRun('UPDATE combat_allies SET damage_dice = ?, attack_bonus = ?, name = ? WHERE id = ?', [flat(made.ally.damageDice), attack ?? made.ally.attackBonus, bound?.name || parsed?.Name || made.ally.name, made.ally.id]);
    made.ally.name = bound?.name || parsed?.Name || made.ally.name;
    return arrive(context, seq, [made.ally], `acts during ${owner.name}'s turn; ordering it to attack costs ${owner.name}'s bonus action, otherwise it Dodges.${made.ally.flags?.onHit?.charge ? ' After moving 20 feet or more straight at its target, add Use="charge" to the ATTACK.' : ''}`);
  }

  const { lookupBestiaryFull } = await import('./bestiaryLookupService.js');
  // A Necromancer's familiar may be a Skeleton, a Zombie, or an animal that is Undead ("undead owl").
  const { holds } = await import('./arcanaSubclassService.js');
  const necromancer = kind === 'familiar' && await holds(owner.kind, owner.id, 'necromancy_spellbook');
  const undeadBeast = kind === 'familiar' && /^undead\s+/i.test(String(parsed.Creature));
  if (undeadBeast && !necromancer) return no('only a Necromancer\'s familiar can be Undead');
  const entry = await lookupBestiaryFull(undeadBeast ? String(parsed.Creature).replace(/^undead\s+/i, '') : parsed.Creature);
  const n = bestiaryNumbers(entry);
  if (!n) return no(`there is no creature on record called ${parsed.Creature}`);
  if (undeadBeast) n.statsJson = { ...(typeof n.statsJson === 'string' ? safeParse(n.statsJson, {}) : n.statsJson || {}), type: 'Undead' };
  const base = { ownerKind: owner.kind, ownerId: owner.id, ownerName: owner.name, maxHp: n.hp, ac: n.ac, dexMod: n.dexMod, statsJson: n.statsJson };
  if (kind === 'familiar') {
    const { featKnowsSpell, familiarGifts } = await import('./magicFeatService.js');
    if (/^(skeleton|zombie)$/i.test(entry.name) && !necromancer) return no('a Skeleton or a Zombie answers only a Necromancer as a familiar');
    if (!necromancer && !/find familiar/i.test(owner.spells) && !(await featKnowsSpell(owner.kind, owner.id, 'Find Familiar')) && !(await (await import('./arcanaItemService.js')).familiarGiven(owner.kind, owner.id))) return no(`${owner.name} does not know Find Familiar`);
    if (here.some((a) => a.kind === 'familiar')) return no(`${owner.name} already has a familiar`);
    const gifts = await familiarGifts(owner.kind, owner.id);
    // A Familiar Trainer's familiar has had its name since they were young.
    const known = owner.kind === 'player' ? await familiarNameOf(owner.id) : null;
    const made = await createFriendlyActor(context.sessionId, seq, { ...base, maxHp: base.maxHp + gifts.extraHp, kind: 'familiar', name: known || parsed?.Name || (undeadBeast ? `Undead ${entry.name}` : entry.name), attackBonus: necromancer ? n.attackBonus : 0, damageDice: necromancer ? n.damageDice : null,
      flags: { ...(Object.keys(gifts.bonds).length ? { bonds: gifts.bonds } : {}), ...(necromancer ? { strikesFor: true } : {}) }, expiresKind: 'never' });
    if (made.success) made.ally = await gifted(context, owner, 'Find Familiar', made.ally);
    return made.success ? arrive(context, seq, [made.ally], `a familiar. It rolls its own initiative and acts on its own turn; ${necromancer ? `it attacks only when ${owner.name} gives up one attack of their own for it: [ATTACK: Attacker="${made.ally.name}" Target="…"]` : 'it cannot attack'}, but may Help, scout, distract or carry.`) : no(made.reason);
  }
  const spell = ['Conjure Animals', 'Animate Dead'].find((s) => new RegExp(s, 'i').test(owner.spells));
  if (!spell) return no(`${owner.name} knows no spell that raises a group`);
  const want = Math.max(1, Math.min(8, Number(parsed?.Count) || 1));
  const made = [];
  for (let i = 1; i <= want; i++) {
    const r = await createFriendlyActor(context.sessionId, seq, { ...base, kind: 'horde', name: want === 1 ? entry.name : `${entry.name} ${i} (${owner.name}'s)`, attackBonus: n.attackBonus, damageDice: n.damageDice, flags: { spell, concentration: spell === 'Conjure Animals' }, expiresKind: 'hour', expiresValue: 1 });
    if (r.success) made.push(await gifted(context, owner, spell, r.ally));
  }
  return made.length ? arrive(context, seq, made, `one initiative for the whole group; each still acts for itself. They obey ${owner.name}.`) : no('they could not be brought here');
});

/** The name a character's theme gave their familiar (themePicks.js), or null. */
async function familiarNameOf(characterId) {
  const row = await dbGet('SELECT theme_id, path_data FROM character_themes WHERE character_id = ?', [characterId]);
  const { parsePicks, resolveTheme } = await import('./themeService.js');
  const asks = resolveTheme(row?.theme_id)?.creation_picks || [];
  return asks.some((a) => a.key === 'familiar_name') ? parsePicks(row.path_data).familiar_name || null : null;
}

/** The caster's concentration is gone: whatever hung on it goes too. */
export async function endWithConcentration(ownerKind, ownerId) {
  const rows = await dbGet("SELECT GROUP_CONCAT(id) AS ids FROM combat_allies WHERE owner_kind = ? AND owner_id = ? AND status = 'active' AND flags_json LIKE '%\"concentration\":true%'", [ownerKind, ownerId]);
  for (const id of String(rows?.ids || '').split(',').filter(Boolean)) await dismissFriendlyActor(Number(id), 'concentration ended');
}

/** Why this friend may not attack now, or null. A pet spends its owner's bonus action here. */
export async function attackGate(sessionId, seq, ally, { use = null } = {}) {
  if (ally.kind === 'familiar' && !ally.flags?.battle) return (await import('./arcanaSubclassService.js')).orderFamiliar(sessionId, seq, ally);
  if (ally.kind === 'familiar') return null;
  if (ally.kind === 'vestige') return (await import('./vestigeService.js')).orderVestige(sessionId, seq, ally, { use });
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
export function turnNote(entry, ally = null) {
  const note = ally?.flags?.note ? ` ${entry.name}: ${ally.flags.note}.` : '';
  if (entry.kind === 'familiar' && ally?.flags?.battle) return ` ${entry.name} is ${entry.owner}'s familiar made for war: up to ${ally.flags.attacks || 1} attack${ally.flags.attacks > 1 ? 's' : ''} this turn.${note}`;
  if (entry.kind === 'summoned') return ` ${entry.name} obeys ${entry.owner}: if ${entry.owner} called out an order, it does that, with up to ${entry.attacks || 1} attack${entry.attacks > 1 ? 's' : ''}; with no order it Dodges ([DODGE: Target="${entry.name}"] is not needed) and keeps out of danger.${note}`;
  if (entry.kind === 'familiar') return ` ${entry.name} is a familiar: it ${ally?.flags?.strikesFor ? 'never attacks on its own turn, only in place of one of its master\'s attacks' : 'NEVER attacks'}. It may help, scout, distract, fetch or hide.`;
  if (entry.kind === 'horde') return ` ${entry.name} obeys ${entry.owner}.`;
  return '';
}

export default { isSpiritSpell, summonSpirit, callBattleFamiliar, endBattleForm, passSummonTime, endWithConcentration, attackGate, turnNote };
