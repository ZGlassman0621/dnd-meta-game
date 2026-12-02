/**
 * spellOut — display-time abbreviation expander (creator-polish item 2).
 *
 * Trait, feat and ability text in the data files is shorthand ("Heal
 * Prof. Bonus number d4s once per long rest", "1/SR temp HP (CON+prof)").
 * The mixed-ancestry tables are transcribed exactly from their source
 * and are never edited, so the creator spells the words out where it
 * SHOWS them. Pure function; text with no abbreviation comes back
 * unchanged. AC and DC are left alone: they are the game's own words
 * for Armor Class and save difficulty and read as such at the table.
 */
const ABILITY = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution',
  int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
}
const abilityName = (k) => ABILITY[String(k).toLowerCase()]

export function spellOut(text) {
  if (typeof text !== 'string' || !text) return text
  let s = text
  // Proficiency bonus phrasings first (they contain "Prof" in context).
  s = s.replace(/\bHeal Prof\.? Bonus number d(\d+)s\b/g, 'Heal a number of d$1s equal to your proficiency bonus,')
  s = s.replace(/,?\s*\bProf (?:times )?per long rest\b/g, ', a number of times equal to your proficiency bonus per long rest')
  s = s.replace(/\bProf\.? Bonus\b/gi, 'proficiency bonus')
  // Rest shorthand.
  s = s.replace(/\b1\/SR\b/g, 'once per short rest').replace(/\b1\/LR\b/g, 'once per long rest')
  s = s.replace(/\/SR\b/g, ' per short rest').replace(/\/LR\b/g, ' per long rest')
  // Hit points.
  s = s.replace(/\btemp(?:orary)? (?:hp|HP)\b/g, 'temporary hit points').replace(/\b1 (?:hp|HP)\b/g, '1 hit point').replace(/\b(?:hp|HP)\b/g, 'hit points')
  // Levels, area, advantage, versus.
  s = s.replace(/\blvl\b/gi, 'level').replace(/\bAOE\b/gi, 'area of effect')
  s = s.replace(/\bAdv\b/g, 'Advantage').replace(/\badv\b/g, 'advantage')
  s = s.replace(/\bvs\.?(?= )/g, 'against')
  // Proficiency.
  s = s.replace(/\bprof\b(?!\w)/gi, 'proficiency')
  // Ability names: "Dex. save", "Con. save", "DEX skill", "Int, Wis, and Cha".
  s = s.replace(/\b(Str|Dex|Con|Int|Wis|Cha)\.(?=\s|\)|,|$)/g, (_, k) => abilityName(k))
  s = s.replace(/\b(STR|DEX|CON|INT|WIS|CHA)\b/g, (_, k) => abilityName(k))
  s = s.replace(/\b(Int|Wis|Cha)\b(?=(?:,| and| or)\s)/g, (_, k) => abilityName(k))
  s = s.replace(/(?<=(?:Intelligence|Wisdom|Charisma|Strength|Dexterity|Constitution)(?:,| and| or) (?:and |or )?)(Int|Wis|Cha|Str|Dex|Con)\b/g, (_, k) => abilityName(k))
  // Distances and times.
  s = s.replace(/(\d+)\s?ft\.? (line|cone|cube|sphere|radius|emanation)\b/g, '$1-foot $2')
  s = s.replace(/(\d+)-ft\.?\b/g, '$1-foot').replace(/(\d+)\s?ft\b\.?/g, '$1 feet')
  s = s.replace(/\b1 min\b(?!ute)/g, '1 minute').replace(/\b(\d+) min\b(?!ute)/g, '$1 minutes')
  return /^[A-Z]/.test(text) && /^[a-z]/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s
}
