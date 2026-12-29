/**
 * What a level lets a hero choose, judged in one place (level-up-systems-review, 2026-12-29). The level-up
 * route, a choice left waiting, and retraining before a session all ask here. Reads; never writes.
 */
import { dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { getCantripsKnown, getClassFeatures, getSpellsKnown, getSpellsPrepared } from '../config/levelProgression.js';
import { checkCatalogFeatPick, getCatalogFeat } from '../data/featCatalog.js';
import { featPrerequisiteMet, getFeatEffect, listFightingStyleFeats } from '../data/featRegistry.js';
import { featPickContext } from './featEligibilityService.js';
import { initialFeatUses } from './featMechanicsService.js';
import { asksForPicks, checkFeatChoices, choiceContext, grantedCantrips } from './magicFeatService.js';
import { canLearnSpell, canonicalizeSpellName } from './spellSelectionService.js';

export const BETWEEN_SESSIONS = 'Levels and changes are made between sessions. Finish the one you are playing first.';
export const sessionInHand = (characterId) => dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status IN ('active', 'paused') LIMIT 1", [characterId]);

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const mod = (score) => Math.floor((Number(score) - 10) / 2);
const same = (a, b) => canonicalizeSpellName(String(a?.name ?? a ?? '')) === canonicalizeSpellName(String(b?.name ?? b ?? ''));

/**
 * The ability increase or the feat: one, never both (LQ5).
 * `level`: the character's level once it is made; Constitution counts for every one of them.
 * @returns {{ error: string } | { scores: object, hp: number, feats: object[]|null, cantrips: string[], feat: string|null }}
 */
export async function makeAbilityChoice({ character, classLevels, choice, level, acquiredAt = level }) {
  const before = safeParse(character.ability_scores, {}) || {};
  const scores = { ...before };
  const raised = (more) => ({ scores, hp: (mod(scores.con) - mod(before.con)) * level || 0, feats: null, cantrips: [], feat: null, ...more });
  const increases = choice?.increases && Object.keys(choice.increases).length ? choice.increases : null;
  if (increases && choice.feat) return { error: 'Choose the ability increase or the feat, not both.' };
  if (choice?.type === 'asi') {
    // HOMEBREW: no ability score maximum after creation (Zach, 2026-12-10). The 2024 book stops an increase at 20.
    const given = Object.entries(increases || {});
    if (given.some(([a, n]) => !ABILITIES.includes(a) || !Number.isInteger(n) || n < 0 || n > 2)) return { error: 'An ability goes up by 1 or 2.' };
    const total = given.reduce((n, [, v]) => n + v, 0);
    if (total > 2) return { error: 'ASI increases cannot exceed 2 total points' };
    if (total < 2) return { error: 'Two points go into your abilities: 2 in one, or 1 in each of two.' };
    for (const [a, n] of given) scores[a] = (Number(scores[a]) || 10) + n;
    return raised({});
  }
  if (choice?.type !== 'feat' || !choice.feat) return { error: 'Choose an ability increase or a feat.' };
  // Every level-up feat is judged against the 2024 prerequisites the catalog records; a feat that is
  // not in it has nothing to be judged by, so it is refused, whatever else knows its name.
  const registry = getFeatEffect(choice.featName || choice.feat) || getFeatEffect(choice.feat);
  const entry = getCatalogFeat(choice.feat) || getCatalogFeat(choice.featName);
  if (!entry || (registry && getCatalogFeat(registry.name)?.key !== entry.key)) return { error: `'${choice.featName || choice.feat}' is not a feat in the catalog` };
  // Training counts what this very level brings: classLevels is the list after it.
  const row = { ...character, class_levels: classLevels };
  const verdict = checkCatalogFeatPick(entry, { ...await featPickContext(row, { level, scores: before }), abilityChoice: choice.featAbilityChoice });
  if (verdict.error) return { error: verdict.error };
  let ability = verdict.abilityChoice;
  if (registry && registry.source === 'homebrew' && registry.rulesetId && registry.engine) {
    if (!featPrerequisiteMet(registry, before)) return { error: `${registry.name} requires ${registry.prerequisite?.text || 'a prerequisite you do not meet'}` };
    const want = registry.abilityIncrease?.ability || null;
    if (!want && ability) return { error: `${registry.name} grants no ability score increase` };
    if (want && ability && String(ability).toLowerCase() !== want) return { error: `${registry.name} increases ${want.toUpperCase()} only` };
    ability = want || ability;
  }
  let picks = null;
  if (asksForPicks(entry.key)) {
    const judged = checkFeatChoices(entry.key, choice.featChoices, await choiceContext(row));
    if (judged.errors.length) return { error: judged.errors.join('; ') };
    picks = judged.choices;
  }
  const uses = registry ? initialFeatUses(registry, level) : null;
  const feats = [...(safeParse(character.feats, []) || []), { key: entry.key, name: entry.name, abilityChoice: ability || null, choices: picks || choice.featChoices || null, acquiredAtLevel: acquiredAt, ...(uses ? { uses } : {}) }];
  // A half-feat's +1, as written, and no more. HOMEBREW: no maximum, as above.
  if (ability && scores[ability] !== undefined) scores[ability] = Number(scores[ability]) + 1;
  return raised({ feats, cantrips: grantedCantrips(entry.key, picks), feat: entry.name });
}

// ── Fighting Styles ────────────────────────────────────────────────────────
/** Does this class level bring the Fighting Style feature? By the class table itself. */
export const styleAt = (className, level) => level >= 1 && getClassFeatures(className, level).includes('Fighting Style');
const norm = (t) => String(t || '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
const holds = (feats, s) => feats.some((f) => [f?.key, f?.name, typeof f === 'string' ? f : null].some((n) => n && (norm(n) === norm(s.key) || norm(n) === norm(s.name))));
export const stylesFor = (feats = []) => listFightingStyleFeats().filter((s) => !holds(feats, s)).map((s) => ({ key: s.key, name: s.name, effect: s.effect }));
export function styleFeat(name, feats = []) {
  const s = listFightingStyleFeats().find((x) => norm(x.key) === norm(name) || norm(x.name) === norm(name));
  if (!s) return { error: `'${name}' is not a Fighting Style` };
  if (holds(feats, s)) return { error: `${s.name} is one they have already` };
  return { key: s.key, name: s.name, category: 'fighting_style' };
}

// ── Spells and cantrips ────────────────────────────────────────────────────
/** Is this a cantrip or spell the class learns at this level? A reason, or null. */
export function spellRefusal({ className, classLevel, subclass, name }) {
  const r = canLearnSpell({ classId: className, level: classLevel, spellName: name, subclass });
  if (!r.ok) return r.reason;
  return null;
}
/**
 * Classes whose spells change only when a level is gained (2024 PHB: Bard, Sorcerer, Warlock, Eldritch Knight,
 * Arcane Trickster). Their list is kept in prepared_spells, and it is what they have learned, not a day's choice.
 */
export const learnsByLevel = (className, subclass) => {
  const key = String(className || '').toLowerCase();
  return ['bard', 'sorcerer', 'warlock'].includes(key) || (key === 'fighter' && /^eldritch knight$/i.test(subclass || '')) || (key === 'rogue' && /^arcane trickster$/i.test(subclass || ''));
};
/** Whose list prepared_spells is, when it is a learned one: the first class, or another when the first prepares nothing. */
export function learnerOf(levels) {
  const [first] = levels || [];
  if (!first) return null;
  if (learnsByLevel(first.class, first.subclass)) return first;
  return getSpellsPrepared(first.class, Number(first.level), 0, first.subclass) == null ? levels.find((c) => learnsByLevel(c.class, c.subclass)) || null : null;
}
/** How many levelled spells this class has learned by a level, wherever they are kept. */
export const learnedBy = (className, level, subclass) => (level < 1 ? 0 : (learnsByLevel(className, subclass) ? getSpellsPrepared(className, level, 0, subclass) : getSpellsKnown(className, level, subclass)) ?? 0);

/** The learned spells one of which may be exchanged as this class gains a level. */
export function mayExchange(character, levels, entry) {
  const feats = JSON.stringify(safeParse(character.feats, []) || []).toLowerCase();
  const learned = learnerOf(levels) === entry ? character.prepared_spells : getSpellsKnown(entry.class, Number(entry.level), entry.subclass) == null ? null : character.known_spells;
  return (safeParse(learned, []) || []).map((s) => s?.name ?? s).filter((s) => !feats.includes(`"${String(s).toLowerCase()}"`));
}

/**
 * What a class level teaches: no more than it teaches, off the class's own list, and a swap lets go of
 * something they really have. The wizard's book has its own rules (spellbookService) and is not judged here.
 */
export function taughtAt({ character, className, classLevel, before, subclass, subclassBefore, newCantrips, newSpells, swapSpell, learner = false }) {
  const known = safeParse(character.known_spells, []) || []; const prepared = safeParse(character.prepared_spells, []) || [];
  const heldCantrips = safeParse(character.known_cantrips, []) || [];
  for (const [what, list] of [['newCantrips', newCantrips], ['newSpells', newSpells]]) if (list != null && !Array.isArray(list)) return { error: `${what}: must be a list of names` };
  const cantrips = newCantrips || [];
  const due = Math.max(0, getCantripsKnown(className, classLevel, subclass) - (before ? getCantripsKnown(className, before, subclassBefore) : 0));
  if (cantrips.length > due) return { error: `newCantrips: this level teaches ${due}, got ${cantrips.length}` };
  for (const [i, c] of cantrips.entries()) {
    if (heldCantrips.some((h) => same(h, c)) || cantrips.slice(0, i).some((h) => same(h, c))) return { error: `newCantrips: ${c} is known already` };
    const no = spellRefusal({ className, classLevel, subclass, name: c });
    if (no) return { error: `newCantrips: ${no}` };
  }
  if (swapSpell != null) {
    if (!swapSpell.old || !swapSpell.new) return { error: 'swapSpell: name the spell given up and the one taken' };
    if (![...known, ...prepared].some((h) => same(h, swapSpell.old))) return { error: `swapSpell: ${swapSpell.old} is not a spell they have` };
  }
  if (className === 'wizard') return {};
  if (swapSpell != null) {
    if ([...known, ...prepared].some((h) => same(h, swapSpell.new))) return { error: `swapSpell: ${swapSpell.new} is known already` };
    const no = spellRefusal({ className, classLevel, subclass, name: swapSpell.new });
    if (no) return { error: `swapSpell: ${no}` };
  }
  const added = (newSpells || []).filter((s) => !swapSpell || !same(s, swapSpell.new));
  const count = learnsByLevel(className, subclass) && !learner ? () => 0 : learnedBy;
  const spellsDue = Math.max(0, count(className, classLevel, subclass) - count(className, before, subclassBefore));
  if (added.length > spellsDue) return { error: `newSpells: this level teaches ${spellsDue}, got ${added.length}` };
  for (const s of added) {
    if ([...known, ...prepared].some((h) => same(h, s))) return { error: `newSpells: ${s} is known already` };
    const no = spellRefusal({ className, classLevel, subclass, name: s });
    if (no) return { error: `newSpells: ${no}` };
  }
  return {};
}
