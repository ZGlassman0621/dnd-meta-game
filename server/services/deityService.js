/**
 * The character's god, for the DM prompt (deity-registry-wiring).
 *
 * The text lives in client/src/data/deities.json, transcribed from Faiths &
 * Avatars (1996) and Faiths of the Forgotten Realms (Pyromaniac Press, the
 * 5e-era book). A god with no registry text adds nothing to the prompt.
 *
 * Where the two books disagree, the campaign year picks the version.
 * Piety is not touched here.
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEITIES = JSON.parse(readFileSync(join(__dirname, '../../client/src/data/deities.json'), 'utf-8'));

const BOOK_1996 = 'faiths_and_avatars';
const BOOK_5E = 'faiths_of_the_forgotten_realms';

// The Time of Troubles: the deaths the 1996 book records happened from here.
const TROUBLES = 1358;
// First year read as the 5e-era book's time. Neither book gives the year.
export const FIVE_E_ERA_FROM = 1485;
// The Dead Three ascend (Zach, 2026-12-07). Before this they are mortals.
const DEAD_THREE_ASCEND = -357;
const DEAD_THREE = new Set(['bane', 'bhaal', 'myrkul']);
// Amaunator is alive before this year. DERIVED, not a canon-stated date: he
// lost most of his followers when Netheril fell and, about a thousand years
// later, lacked the power to keep his divine realm (Zach, 2026-12-09). It is
// the first year read as dead; no death year is ever told to the player or DM.
// He is reborn as Lathander in 1385; that stays with the existing eras below.
export const AMAUNATOR_FADES = 661;

const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s_]+/g, ' ').trim();

const BY_NAME = new Map();
for (const [key, entry] of Object.entries(DEITIES)) {
  BY_NAME.set(fold(key), key);
  BY_NAME.set(fold(entry.name), key);
}
BY_NAME.set('corellon larethian', 'corellon');

/** The registry god a faith names, or null. */
export function findRegistryDeity(faith) {
  const key = faith ? BY_NAME.get(fold(faith)) : null;
  const entry = key ? DEITIES[key] : null;
  if (!entry || !(entry.dogma || entry.supplement)) return null;
  return { key, ...entry };
}

/**
 * Which telling of a disputed god fits the year:
 *   'mortal' — not a god yet
 *   'alive'  — before the death the 1996 book records
 *   'dead'   — the 1996 book's version, also the default when neither fits
 *   'active' — the 5e-era book's version
 */
export function godEra(key, year) {
  const known = Number.isInteger(year);
  if (known && DEAD_THREE.has(key) && year < DEAD_THREE_ASCEND) return 'mortal';
  if (known && year >= FIVE_E_ERA_FROM) return 'active';
  // Every other disputed god dies at the Time of Troubles; Amaunator fades
  // about a thousand years after Netheril fell (see AMAUNATOR_FADES).
  if (known && year < (key === 'amaunator' ? AMAUNATOR_FADES : TROUBLES)) return 'alive';
  return 'dead';
}

/** The prompt lines under a "Faith:" line. Book text, sent whole. */
export function deityPromptLines(faith, year = null, indent = '  ') {
  const god = findRegistryDeity(faith);
  if (!god) return [];

  const disputed = god.bookDisagreement?.topic === 'status' ? god.bookDisagreement : null;
  const era = disputed ? godEra(god.key, year) : null;
  if (era === 'mortal') {
    return [`${indent}In ${year} DR ${god.name} is still a mortal, not a god: there is no church, doctrine or holy day of ${god.name} yet. Jergal still holds death.`];
  }

  let status = null;
  if (era === 'dead') status = disputed[BOOK_1996].note;
  else if (era === 'active') status = disputed[BOOK_5E].note;
  else if (era === 'alive') status = `${god.name} is alive and answers the faithful.`;
  else if (god.status && !(Number.isInteger(year) && year < TROUBLES)) status = god.status;

  // A disputed god takes holy days and temples from one book only. The others
  // take both; Gond's 5e-era holy days are left out (Zach settled the date).
  const use1996 = era !== 'active';
  const use5e = disputed ? era === 'active' : true;
  const skip5eDays = god.bookDisagreement?.settled === BOOK_1996;

  const rows = [
    ['Status', status],
    ['Symbol', god.symbol],
    ["Avatar's weapon", god.favoredWeapon], // the first job's text: the avatar's own weapon, not a favored weapon
    [`Favored weapon, ${god.depth?.favoredWeapon?.source}`, god.depth?.favoredWeapon?.weapon],
    ['Followers are called', god.depth?.followerName],
    ['Dogma', god.dogma],
    ['Holy days', use1996 ? god.holyDays : null],
    ['Holy days (later book)', use5e && !skip5eDays ? god.supplement?.holyDays : null],
    ['Major centers of worship', use1996 ? god.centersOfWorship : null],
    ['Temples and shrines (later book)', use5e ? god.supplement?.temples : null]
  ].filter(([, text]) => text);
  if (rows.length === 0) return [];

  const dated = Number.isInteger(year)
    ? ` The campaign year is ${year} DR: anything here that happens later has not happened yet.`
    : '';
  return [
    `${indent}What the faith of ${god.name} holds (from the books; use it, do not invent another).${dated}`,
    ...rows.map(([label, text]) => `${indent}${label}: ${text}`),
    ...deeperLoreLines(god, year, indent),
    ...churchLines(god, year, indent)
  ];
}

/**
 * The deeper lore (deity-depth part 1): identity, relationships and how the
 * faith lives. It is Faiths & Avatars, a book written for the years after the
 * Time of Troubles, so it is framed as source-era reference and the campaign
 * date and play win over it. Absent fields are left out, never filled.
 */
function deeperLoreLines(god, year, indent) {
  const d = god.depth;
  if (!d?.provenance?.lore) return [];
  const paras = (v) => (Array.isArray(v) ? v.join(' ') : v);
  const rows = [
    ['Pronounced', d.pronunciation],
    ['Titles', d.titles],
    ['Also known as', d.aliases],
    ['Home domain', d.domainName],
    ['Answers to', d.superior],
    ['Allies', d.allies],
    ['Foes', d.foes],
    ["Worshippers' alignment", d.worshippersAlignment],
    ['Character and story', paras(d.description)],
    ['Day to day', paras(d.dayToDay)],
    ['Affiliated orders', d.orders],
    ['Priestly vestments', d.vestments],
    ['Adventuring garb', d.adventuringGarb]
  ].filter(([, text]) => text);
  if (rows.length === 0) return [];
  const { book, pages } = d.provenance.lore;
  const known = Number.isInteger(year);
  const when = known ? `${year} DR` : 'the campaign date';
  const head = known ? `The campaign date (${year} DR)` : 'The campaign date';
  return [
    `${indent}Deeper lore on ${god.name}: SOURCE-ERA REFERENCE from ${book}, ${pages}. That book describes the Realms in the years after the Time of Troubles (1358-1369 DR). It is background, not current fact. ${head} and what has been established in play come first: a "now dead" remark, an alliance, a feud, a church, an order, a leader or an event below is true only if ${when} and play agree, and anything that happens after ${when} has not happened yet. Use it to make the faith feel specific; do not state it as fact where it conflicts.`,
    ...rows.map(([label, text]) => `${indent}${label}: ${text}`)
  ];
}

/**
 * Church, manifestations, specialist priests and named spells (deity-depth
 * part 2). Same source-era rule as the deeper lore: Faiths & Avatars describes
 * the years after the Time of Troubles, so the campaign date and play win.
 * Second-edition mechanics in the text (damage, saves, compulsions, healing,
 * turn undead, proficiencies, spheres) are reference only: nothing here is an
 * engine rule, and the prompt says so. Absent fields are left out, never
 * filled. Specialty-priest mechanics and avatar statistics (`avatarSource`)
 * stay in the data and are NOT sent.
 */
function churchLines(god, year, indent) {
  const d = god.depth;
  if (!d) return [];
  const paras = (v) => (Array.isArray(v) ? v.join(' ') : v);
  const known = Number.isInteger(year);
  const when = known ? `${year} DR` : 'the campaign date';
  const head = known ? `The campaign date (${year} DR)` : 'The campaign date';
  const cite = (field) => {
    const pv = d.provenance?.[field];
    return pv ? `${pv.book}, ${pv.pages}` : 'Faiths & Avatars (TSR, 1996)';
  };
  const out = [];

  if (d.manifestations) {
    out.push(
      `${indent}How ${god.name} shows favor or displeasure: SIGNS AND OMENS, source-era reference from ${cite('manifestations')}. Use these as imagery for a sign, an omen or a felt presence, and for what the god's attention means to the faithful. The book also states game effects for some of them (damage, saving throws, compulsions, healing, penalties, powers); those are NOT rules in this game. Narrate the sign and its meaning only: never apply, roll for or enforce such an effect, and never change HP, conditions or abilities because of it. ${head} and play come first; a creature, a being or an event named here appears only if ${when} and play allow it.`,
      `${indent}Manifestations and signs: ${paras(d.manifestations)}`
    );
  }

  if (d.church) {
    out.push(
      `${indent}Church of ${god.name}: SOURCE-ERA REFERENCE from ${cite('church')}, written for the years after the Time of Troubles (1358-1369 DR). It is background, not current fact. ${head} and what has been established in play come first: who holds power, which church or order exists, who leads it, whether it still stands and whether ${god.name} is alive are true only if ${when} and play agree, and anything that happens after ${when} has not happened yet. Rules-style wording in it (turn undead, alignments, proficiencies, spheres) is second-edition book wording, not rules here. Use the structure and ranks to make a temple feel specific; do not state it as fact where it conflicts.`,
      `${indent}Church structure: ${d.church}`
    );
  }

  const sp = d.specialtyPriests;
  if (sp?.name) {
    out.push(`${indent}Specialist priests: the books call ${god.name}'s specialist priests "${sp.name}" (a second-edition term). It names who they are in the story only: there is no such character option here, and they have no powers beyond what play has established.`);
  }

  const names = d.spells?.names;
  if (names?.length) {
    out.push(`${indent}Spells the books name as belonging especially to this faith (names only: they are not implemented, so give none of them a level or an effect and do not grant them to anyone): ${names.join(', ')}.`);
  }
  return out;
}

// "1271 DR", "1350-1370 DR", "-360 DR" → the first year named.
function parseYear(value) {
  if (Number.isInteger(value)) return value;
  const match = String(value ?? '').replace(/−/g, '-').match(/-?\d+/);
  return match ? Number(match[0]) : null;
}

/**
 * The year a session is dated: the built campaign's clock, else the chosen
 * era, else the imported plan's year, else the character's own year when it
 * is not the 1492 default, else the world clock.
 */
export function sessionYear({ rowBuilt = false, clockYear = null, eraYears = null, planYear = null, characterYear = null } = {}) {
  if (rowBuilt) return parseYear(clockYear);
  return parseYear(eraYears)
    ?? parseYear(planYear)
    ?? (characterYear && characterYear !== 1492 ? parseYear(characterYear) : null)
    ?? parseYear(clockYear);
}
