/**
 * What it takes to add a class (level-up-systems-review LQ3; Zach, 2026-12-29, who took back the
 * November 8 removal). The 2024 book's rule: a score of 13 in what the table below asks of the new class
 * AND of every class already held. The in-fiction half of the rule is classBasisService.js.
 *
 * Each entry is a list of groups; one ability of every group has to reach 13.
 * Pure: no database.
 */
export const PREREQUISITE_SCORE = 13;

export const MULTICLASS_PREREQUISITES = Object.freeze({
  // The 2024 Player's Handbook, each class's Primary Ability.
  barbarian: [['str']], bard: [['cha']], cleric: [['wis']], druid: [['wis']],
  fighter: [['str', 'dex']], monk: [['dex'], ['wis']], paladin: [['str'], ['cha']], ranger: [['dex'], ['wis']],
  rogue: [['dex']], sorcerer: [['cha']], warlock: [['cha']], wizard: [['int']],
  // Eberron: Forge of the Artificer (2024 rules).
  artificer: [['int']],
  // The class's own book, as recorded when the table was removed.
  blackguard: [['str'], ['cha']],
  // Third-party classes with no multiclass line in our records: Zach's table, ruled 2026-12-29. These are
  // not always the primaryAbility in classes.json, which still drives the creator. Blood Hunter is
  // Intelligence only because the Wisdom variant is not built (server/data/subclasses/blood_hunter.js).
  blood_hunter: [['str', 'dex'], ['int']], duelist: [['dex']], pugilist: [['str']],
  scholar: [['int']], spellshot: [['dex'], ['int']], warden: [['str'], ['wis', 'con']],
  warlord: [['str', 'dex'], ['int', 'cha']], magus: [['str', 'dex'], ['int']],
});

export const ABILITY_NAMES = Object.freeze({ str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' });
export const classKey = (name) => String(name || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const pretty = (key) => classKey(key).split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const long = { str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' };
const scoreOf = (scores, a) => Number(scores?.[a] ?? scores?.[long[a]]) || 0;

/** "Strength or Dexterity 13", "Dexterity 13 and Wisdom 13". */
export const prerequisiteWords = (className) => (MULTICLASS_PREREQUISITES[classKey(className)] || [])
  .map((any) => `${any.map((a) => ABILITY_NAMES[a]).join(' or ')} ${PREREQUISITE_SCORE}`).join(' and ');

/**
 * Every class whose requirement these scores do not reach: the new one and each one held.
 * @returns {{ class: string, needs: string, isNew: boolean }[]} empty when they may.
 */
export function prerequisiteGaps({ scores, held = [], newClass }) {
  const asked = [{ class: newClass, isNew: true }, ...held.map((c) => ({ class: c?.class ?? c, isNew: false }))];
  return asked.filter(({ class: c }) => {
    const groups = MULTICLASS_PREREQUISITES[classKey(c)];
    return !groups || !groups.every((any) => any.some((a) => scoreOf(scores, a) >= PREREQUISITE_SCORE));
  }).map(({ class: c, isNew }) => ({ class: pretty(c), needs: prerequisiteWords(c), isNew }));
}

/** Why not, said to a player: what the calling asks for, before the number. '' when they may. */
export function gapWords(gaps, name = 'Your character') {
  if (!gaps.length) return '';
  const fresh = gaps.find((g) => g.isNew);
  const old = gaps.filter((g) => !g.isNew);
  return [
    fresh ? `${name} does not have the makings of a ${fresh.class} yet: it asks for ${fresh.needs}.` : '',
    old.length ? `Before taking up anything new, ${name} would need more of a grip on what they already are: ${old.map((g) => `${g.class} asks for ${g.needs}`).join('; ')}.` : '',
  ].filter(Boolean).join(' ');
}
