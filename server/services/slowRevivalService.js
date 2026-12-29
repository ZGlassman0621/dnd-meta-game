/**
 * When Revivify's minute is gone (Zach, 2026-12-21; docs/pm/slower-revival):
 * the player character's companions decide, as themselves, whether to carry the
 * body to somebody who can still call them back. The player watches it on the
 * Continue the death already gave them: nothing asks them, and nothing says it
 * may work. Continue is there whenever a companion is left standing, help or no
 * help, so it promises nothing.
 *
 * Three moments, one Continue each, kept in session_config.death.slow:
 *   choice   each companion chooses: carry, refuse, or leave (the DM plays them)
 *   road     the body travels: time, weather, danger
 *   rite     whoever can cast it is asked, and it is cast, or it is not
 * It ends in life, or in session_config.death.over: the reason, told once in the
 * story, and then the ending every death has. There is no second attempt.
 *
 * Who decides what. The DM decides what people do: each companion's choice, and
 * whether a priest casts and for what. The ENGINE decides what the world is: where
 * help is (places on record, those the DM adds in play included: worldAdditionService), how long the road takes, whether it goes wrong,
 * what the book's spells can still reach, and what is paid. It works each of those
 * out before the DM tells of it, and writes it down, so a lost reply or a second
 * Continue never rolls twice.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll, rollD20 } from '../utils/rng.js';
import { WEATHER_TYPES } from '../config/weather.js';
import { spellMaterial } from '../data/spellCatalog.js';
import { deadCharacter } from './characterDeathService.js';
import { momentNow, runningFight } from './companionDeathService.js';
import { pbForLevel } from './conditionService.js';
import { applyCompanionDamage } from './characterHpService.js';
import { addLastingCost } from './lastChanceService.js';
import { recordEvent } from './campaignLedgerService.js';
import { processResponseMarkers } from './markerPipeline.js';
import { parseAllMarkers } from './markerSchemas.js';
import { stripMarkers } from './markerStrip.js';
import { advanceClockForSession, applyRest } from './restTimeService.js';
import { REVIVALS, castersOf, possibleRevivers, readCfg, returnToLife, returnedAs, spentText, standingCompanions, writeCfg } from './revivalService.js';
import { checkSpellMaterial, spendSpellMaterial } from './spellMaterialService.js';
import { recordCanonFact } from './storyChronicleService.js';
import { checkForEncounter } from './travelService.js';

const SLOW = REVIVALS.filter((r) => r.hours > 0);
/**
 * What a town or city priest asks for casting a spell of this level (2024 free
 * rules, "Spellcasting Services"), components not included. The most the engine
 * lets one take; the DM may have them ask less, or for something other than gold.
 */
const BOOK_FEE = { 5: 2000, 7: 20000, 9: 100000 };
/** Where the engine rolled that help is paid in favors, the most gold a priest there asks, as a share of the book's price. Proposal (dm-worldbuilding), for play to tune. */
const FAVOR_SHARE = 0.1;
/** The most somebody there asks for casting it. */
export const feeFor = (spell, favor) => Math.round(BOOK_FEE[spell.level] * (favor ? FAVOR_SHARE : 1));
/** How often a reply that never said what was chosen is asked for again. */
const ASKS = 2;

const days = (hours) => (hours < 24 ? `${Math.max(1, Math.round(hours))} hour${Math.round(hours) > 1 ? 's' : ''}` : `${Math.round(hours / 24)} day${Math.round(hours / 24) === 1 ? '' : 's'}`);
const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] || 'nobody');
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/** A reason in the DM's words, fit to stand in a line of ours. */
const reasonText = (text) => String(text || '').replace(/[[\]{}<>\n]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '').slice(0, 160);

// ── Where help is ──────────────────────────────────────────────────────────

/** The highest spell level somebody at this place could cast for them; 0 for none. */
export function helpAt(place) {
  // A place added in play or only mentioned offers what the engine rolled for it, whatever it is called.
  if (place.origin) return place.inside ? 0 : place.offers?.raises || 0;
  const services = String(place.services || '');
  const people = String(place.population_size || '').toLowerCase();
  if (place.type === 'city' || (place.type === 'settlement' && people === 'huge')) return 9;
  if (['temple', 'town'].includes(place.type) || (place.type === 'settlement' && people === 'large')) return 5;
  return /temple|shrine|priest|cleric|church/i.test(services) ? 5 : 0;
}

/** Every place on record that still stands and is safe to walk into, and where the party is now. */
export async function recordedPlaces(characterId) {
  const pc = await dbGet('SELECT campaign_id, current_location FROM characters WHERE id = ?', [characterId]);
  if (!pc?.campaign_id) return { here: null, places: [] };
  const chapter = await dbGet("SELECT id, current_place_id FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [pc.campaign_id]);
  const rows = await dbAll(`SELECT l.*, p.id AS place_row, p.chapter_id, p.type AS place_type, p.dangers_json, p.cleared, p.destroyed, p.origin, p.inside, p.near_place_id, p.offers_json, c.status AS chapter_status
      FROM locations l LEFT JOIN chapter_places p ON p.location_id = l.id AND p.campaign_id = l.campaign_id
      LEFT JOIN campaign_chapters c ON c.id = p.chapter_id
     WHERE l.campaign_id = ? ORDER BY l.id, (p.chapter_id = ?) DESC, p.id DESC`, [pc.campaign_id, chapter?.id ?? -1]);
  const all = new Map();
  for (const r of rows) {
    if (all.has(Number(r.id))) continue;
    all.set(Number(r.id), {
      ...r, id: Number(r.id), type: String(r.place_type || r.location_type || '').toLowerCase(),
      // A built place that came along from an earlier chapter ('returned' with nothing rolled) is judged as it was then.
      origin: r.offers_json ? r.origin : null, offers: safeParse(r.offers_json, null),
      roads: safeParse(r.connected_locations, []), inChapter: !!chapter && Number(r.chapter_id) === Number(chapter.id),
      // A place of a chapter that has not begun is not in the story yet.
      open: r.chapter_status !== 'upcoming' && !r.destroyed && (r.cleared || !safeParse(r.dangers_json, []).length)
        && !/abandon|destroy|ruin|raze|overrun|dangerous/i.test(String(r.current_state || '')),
    });
  }
  const places = [...all.values()];
  const here = places.find((p) => chapter?.current_place_id != null && Number(p.place_row) === Number(chapter.current_place_id))
    || places.find((p) => same(p.name, pc.current_location)) || null;
  return { here, places };
}

/** Hours by the recorded roads between two places, or null when no recorded road joins them. */
function hoursByRoad(places, from, to) {
  const best = new Map([[from.id, 0]]);
  const links = (id) => places.flatMap((p) => (Array.isArray(p.roads) ? p.roads : [])
    .filter((r) => Number(r?.travel_time_hours) > 0 && (p.id === id || Number(r.location_id) === id))
    .map((r) => [p.id === id ? Number(r.location_id) : p.id, Number(r.travel_time_hours)]));
  const queue = [from.id];
  while (queue.length) {
    const id = queue.sort((a, b) => best.get(a) - best.get(b)).shift();
    for (const [next, hours] of links(id)) {
      const total = best.get(id) + hours;
      if (total < (best.get(next) ?? Infinity)) { best.set(next, total); queue.push(next); }
    }
  }
  return best.get(to.id) ?? null;
}

/** How long the road is. Recorded roads say; otherwise the engine rolls it, once, by how far apart the record puts them. */
function roadHours({ here, places }, to) {
  if (here && here.id === to.id) return 0;
  const byRoad = here ? hoursByRoad(places, here, to) : null;
  if (byRoad !== null) return byRoad;
  const reason = `road to ${to.name}`;
  // Carried on from an earlier chapter, with no road from here on record, it is not next door.
  const cameAlong = (p) => p.origin && p.near_place_id == null;
  const near = here && ((here.inChapter && to.inChapter && !cameAlong(here) && !cameAlong(to)) || Number(here.parent_location_id) === to.id || Number(to.parent_location_id) === here.id);
  if (near) return roll(8, 1, { reason }).total;
  if (here?.region && same(here.region, to.region)) return roll(6, 1, { reason }).total * 24;
  return roll(6, 3, { reason }).total * 24;
}

/** Bad weather on record slows the first day of the road; what comes after it nobody knows. */
async function weathered(campaignId, hours) {
  const row = await dbGet('SELECT weather_type FROM campaign_weather WHERE campaign_id = ?', [campaignId ?? -1]).catch(() => null);
  const sky = WEATHER_TYPES[row?.weather_type];
  if (!sky || sky.travel_mod >= 1 || hours === 0) return { hours, sky: null };
  const slowed = hours / sky.travel_mod <= 24 ? hours / sky.travel_mod : 24 + hours - 24 * sky.travel_mod;
  return { hours: Math.round(slowed), sky: sky.label.toLowerCase() };
}

export const inReach = (sinceDeath, highest) => SLOW.find((s) => s.level <= highest && sinceDeath <= s.hours) || null;

/**
 * The best help there is, worked out once: { place, hours, sky, trouble, caster }.
 * Null when nobody within reach could cast anything that still works.
 */
async function findHelp(characterId, standing, sinceDeath, { only = null } = {}) {
  // Somebody at the body's side who has the spell and its diamond needs no road.
  for (const spell of only ? [] : SLOW) {
    if (sinceDeath + 9 > spell.hours || !(await checkSpellMaterial(characterId, spell.name)).ok) continue;
    const [caster] = [...await castersOf(spell, standing, characterId), ...await castersOf(spell, standing, characterId, { rested: true })];
    if (caster) return { place: null, hours: 0, sky: null, trouble: false, caster: caster.name };
  }
  const known = await recordedPlaces(characterId);
  const { campaign_id: campaignId } = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const options = [];
  for (const place of known.places.filter((p) => p.open && helpAt(p) && (!only || only.includes(Number(p.place_row))))) {
    const road = await weathered(campaignId, roadHours(known, place));
    const spell = inReach(sinceDeath + road.hours + 1, helpAt(place));
    if (spell) options.push({ place, ...road, spell });
  }
  const best = options.sort((a, b) => a.spell.level - b.spell.level || a.hours - b.hours)[0];
  if (!best) return null;
  const danger = Math.max(Number(known.here?.danger_level) || 1, Number(best.place.danger_level) || 1);
  return {
    place: { id: best.place.id, name: best.place.name, type: best.place.type, highest: helpAt(best.place), chapterPlace: best.place.inChapter, favor: !!(best.place.origin && best.place.offers?.favor) },
    hours: best.hours, sky: best.sky, danger, trouble: best.hours > 0 && checkForEncounter(danger, best.hours).occurs, caster: null,
  };
}

// ── What is paid ───────────────────────────────────────────────────────────

const COPPER = 'COALESCE(gold_gp, 0) * 100 + COALESCE(gold_sp, 0) * 10 + COALESCE(gold_cp, 0)';
/** The purses that may pay, the hero's first and then each carrier's: [{ table, id, name, cp }]. */
export async function purses(characterId, carriers) {
  const out = [];
  for (const [table, id, name] of [['characters', characterId, null], ...carriers.map((c) => ['companions', c.id, c.name])]) {
    out.push({ table, id, name, cp: Number((await dbGet(`SELECT ${COPPER} AS cp FROM ${table} WHERE id = ?`, [id]))?.cp) || 0 });
  }
  return out;
}
export const goldIn = (list) => Math.floor(list.reduce((n, p) => n + p.cp, 0) / 100);

/** Take this much gold from the purses in order. The caller has checked it is there. */
async function pay(list, gold) {
  let owed = Math.round(gold * 100);
  for (const p of list) {
    const take = Math.min(owed, p.cp);
    if (!take) continue;
    p.cp -= take;
    owed -= take;
    await dbRun(`UPDATE ${p.table} SET gold_gp = ?, gold_sp = ?, gold_cp = ? WHERE id = ?`, [Math.floor(p.cp / 100), Math.floor((p.cp % 100) / 10), p.cp % 10, p.id]);
  }
}

/** A diamond bought for the rite goes into the pack, and the rite takes it out again like any other. */
export async function buyDiamond(characterId, list, cost, { lent = false } = {}) {
  if (!lent) await pay(list, cost);
  const inventory = safeParse((await dbGet('SELECT inventory FROM characters WHERE id = ?', [characterId]))?.inventory, []);
  await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify([...(Array.isArray(inventory) ? inventory : []), { name: 'Diamond', quantity: 1, value_gp: cost }]), characterId]);
}

// ── Whether the story goes on ──────────────────────────────────────────────

/** The companions this moment turns on: whoever is standing, and once chosen, whoever took up the body. */
async function company(characterId, slow) {
  const standing = await standingCompanions(characterId);
  return slow?.carriers ? standing.filter((c) => slow.carriers.includes(c.name)) : standing;
}

/** The moment now open after the death: 'choice', 'road' or 'rite', or null. */
export async function slowStage(sessionId, characterId) {
  if (!(await deadCharacter(characterId)) || await runningFight(sessionId)) return null;
  const { death } = await readCfg(sessionId);
  if (!death || death.over || (await possibleRevivers(sessionId, characterId)).length) return null;
  return (await company(characterId, death.slow)).length ? death.slow?.stage || 'choice' : null;
}

/** Does play go on without the dead character: a fight, a companion's Revivify, or what comes after it? */
export async function storyGoesOn(sessionId, characterId) {
  if (!(await deadCharacter(characterId))) return false;
  const { death } = await readCfg(sessionId);
  if (!death || death.over) return false;
  if (await runningFight(sessionId)) return (await standingCompanions(characterId)).length > 0;
  return (await possibleRevivers(sessionId, characterId)).length > 0 || !!(await slowStage(sessionId, characterId));
}

const sinceDeathNow = async (sessionId, characterId, death) => (await momentNow(sessionId, characterId)).hour - death.hour;

async function save(sessionId, change) {
  const cfg = await readCfg(sessionId);
  if (!cfg.death) return;
  change(cfg.death);
  await writeCfg(sessionId, cfg);
}

// ── What the DM is told ────────────────────────────────────────────────────

/** Is there a chapter record the DM may add to? */
const chapterRecord = async (characterId) => !!(await dbGet("SELECT 1 AS ok FROM campaigns g JOIN characters h ON h.campaign_id = g.id WHERE h.id = ? AND g.build_kind = 'rows'", [characterId]));

const RULES = (hero) => `${hero} is DEAD: they do nothing, say nothing and are not addressed as if they hear. Write no markers.`;

/**
 * The scene that opens this moment, for the DM's own reply. Works out and keeps
 * what the engine decides, so asking twice gives the same scene.
 */
export async function openStage(sessionId, characterId, stage, hero) {
  const { death } = await readCfg(sessionId);
  const people = await company(characterId, death.slow);
  const names = listed(people.map((c) => c.name));
  if (stage === 'choice') {
    let slow = death.slow;
    if (!slow) {
      slow = { stage: 'choice', help: await findHelp(characterId, people, await sinceDeathNow(sessionId, characterId, death)), choices: {}, asks: {} };
      await save(sessionId, (d) => { d.slow = slow; });
    }
    if (!slow.help) {
      return `[SYSTEM FACT: The minute in which Revivify could have worked is gone. ${names} ${people.length > 1 ? 'are' : 'is'} with the body, and there is no help: none of them can raise the dead, and nobody on record whom they could reach in time can either. ` +
        `In two to five sentences play ${names} with the body: what each does, as themselves. ${await chapterRecord(characterId) ? RULES(hero).replace('Write no markers.', 'What the chapter record says of adding to the world holds here as anywhere, and the engine alone decides what a place can do for them: promise nothing. Write no other markers.') : `They know of nobody to take ${hero} to. ${RULES(hero)}`}]`;
    }
    return `[SYSTEM FACT: The minute in which Revivify could have worked is gone. ${names} ${people.length > 1 ? 'are' : 'is'} with the body. In one or two sentences describe the scene around it, then stop: what any companion decides is played next, one at a time. Decide nothing for them. ${RULES(hero)}]`;
  }
  const { help, road } = death.slow;
  if (stage === 'road') {
    return `[SYSTEM FACT: ${names} carried ${hero}'s body toward ${help.place.name} (${help.place.type}), ${days(road.hours)} in all.${help.sky ? ` The weather was ${help.sky}, and slowed them.` : ''} ` +
      `${{ none: 'Nothing stopped them.', past: 'Danger met them on the way, and they came through it unhurt.', hurt: `Danger met them on the way. They came through it hurt, and it cost them ${days(road.delay)}.`, lost: 'Danger met them on the way, and THE BODY WAS LOST: it is gone beyond getting back, and the road ends there.' }[road.outcome]} ` +
      `Tell the journey in three to six sentences, as ${names} lived it: what it was like to carry them, what they said or did not say.${road.outcome === 'lost' ? ' Tell how the body was lost.' : ` End within sight of ${help.place.name}: nobody there has been spoken to yet.`} Do not say whether it will work. ${RULES(hero)}]`;
  }
  return help.caster
    ? `[SYSTEM FACT: ${help.caster} has the power to call ${hero} back, and has chosen to try. In two or three sentences ${names} make ready around the body: an hour's rite is about to begin. Do not say how it ends. ${RULES(hero)}]`
    : `[SYSTEM FACT: ${names} ${people.length > 1 ? 'have' : 'has'} brought ${hero}'s body to ${help.place.name} (${help.place.type}). In two or three sentences show them finding whoever there could call back the dead, and asking. Stop before the answer. ${RULES(hero)}]`;
}

/** What one companion is told when the choice is theirs. True facts, no order, and no promise. */
async function choiceDirective(c, hero, { help, choices }, characterId, others) {
  const loyalty = (await dbGet('SELECT loyalty FROM companion_backstories WHERE companion_id = ?', [c.id]))?.loyalty;
  const list = await purses(characterId, [c]);
  const said = Object.entries(choices).map(([name, x]) => `${name} ${{ carry: 'will carry the body', refuse: 'will not carry the body', leave: 'is leaving' }[x.choice]}${x.reason ? ` (${x.reason})` : ''}`).join('; ');
  const diamond = (await checkSpellMaterial(characterId, SLOW[0].name)).ok;
  const way = help.caster
    ? `${help.caster === c.name ? `${c.name} could` : `${help.caster} could`} cast a spell over the body that may call ${hero} back; it takes an hour, and uses up the party's diamond. "carry" means standing by that.`
    : `The nearest help on record is at ${help.place.name} (${help.place.type})${help.hours ? `, about ${days(help.hours)} away with a body to carry` : ', where they are now'}${help.sky ? `, in ${help.sky}` : ''}. Whether anybody there will do it is not known. ` +
      `It takes a diamond worth ${spellMaterial(SLOW[0].name).costGp} GP (${diamond ? 'the party has one' : 'the party has none, and would have to buy it'}), and a priest may ask gold, a debt or a service besides${help.place.favor ? '; thereabouts such help is more often paid in debts and favors than in gold, the diamond included' : ''}. The dead hero's purse and ${c.name}'s hold ${goldIn(list)} GP between them.`;
  return `[SYSTEM — AFTER THE DEATH: You control ${c.name}, and nobody else. ${hero} is dead and past the reach of Revivify. The dead can still be called back within ten days, and by rarer magic after that. ${way} ` +
    `What ${c.name} does is ${c.name}'s own choice: decide it from who they are, how they stand with ${hero}${loyalty == null ? '' : ` (loyalty ${loyalty} of 100)`}, what they believe about death and the gods, what they fear, what it would cost them and how far it is. Not doing it is as good an answer as doing it, if it is theirs.${said ? ` Already chosen: ${said}.` : ''}${others ? '' : ` ${c.name} is alone with the body.`} ` +
    `Write one to four sentences for ${c.name} that show the choice and why, then the marker [BODY_CARRY: Companion="${c.name}" Choice="carry" Reason="why, in a few words"], where Choice is carry (they take the body to help), refuse (they will not, but stay with the others) or leave (they go their own way, for good). Nothing is chosen without the marker. Do not say how it ends, and do not act or speak for ${hero}.]`;
}

function priestDirective(names, hero, { place, fee, ask, priest, gold, lent }) {
  return `[SYSTEM — AT ${place.name.toUpperCase()}: You control ${priest ? `${priest.name}` : `whoever at ${place.name} can raise the dead`}, and nobody else. ${names} ${names.includes(' and ') ? 'have' : 'has'} laid ${hero}'s body before them and asked. The spell is ${ask.name}: within its time, an hour's rite, and the diamond for it is at hand${lent ? ', their own, and would be owed for' : ''}. If they cast it, it works. ` +
    `Whether they do, and for what, is their own choice: decide it from who they are, their god, the place, and what they know of ${hero} and of those asking. They may ask gold (${place.favor ? `here a favor or a debt is the custom, and gold no more than ${fee} GP` : `the usual price is ${fee} GP, and no more than that`}; those asking have ${gold} GP left once the diamond is paid for), or take a debt, or a service to be done later; less than the usual price is as fair as the whole of it. They may also refuse. ` +
    `Write two to five sentences: their answer, and if they cast, the rite and ${hero}'s first breath (no word or act of ${hero}'s beyond that). Then the marker [REVIVAL_RITE: Choice="cast" Payment="gold" Gold=200 Reason="why, in a few words"], where Choice is cast or refuse, and Payment is gold, debt or service. Nothing is cast without the marker.]`;
}

// ── Playing a moment ───────────────────────────────────────────────────────

const read = (reply, key) => parseAllMarkers(String(reply || ''), key).find((m) => m.ok)?.data || null;

/**
 * Play the moment that was open when this turn began, after the DM's scene for
 * it. `ask(directive, speaker)` is one DM reply for one person; `added` are the chapter
 * places that scene put on record. Returns the
 * blocks to add to the story: [{ raw, lines, notes }], lines without their ⚙.
 */
export async function playStage({ sessionId, characterId, stage, hero, ask, added = [] }) {
  const blocks = [];
  const say = (raw, lines = [], notes = []) => blocks.push({ raw, shown: stripMarkers(raw || '').trim(), lines, notes });
  /** The end: why, once, in the story. */
  const end = async (reason) => {
    await save(sessionId, (d) => { d.over = reason; delete d.slow; });
    say('', [`${reason}.`], [`${hero} STAYS DEAD: ${reason}. This is final; there is no other attempt.`]);
    return blocks;
  };
  const { death } = await readCfg(sessionId);
  const slow = death.slow;
  const people = await company(characterId, slow);

  if (stage === 'choice') {
    // The scene may have told of a place nobody had spoken of. Only that one is looked at: the rest were worked out already.
    if (!slow.help && added.length) {
      slow.help = await findHelp(characterId, people, await sinceDeathNow(sessionId, characterId, death), { only: added.map(Number) });
      if (slow.help) await save(sessionId, (d) => { d.slow.help = slow.help; });
    }
    if (!slow.help) return end(`Nobody within reach could call ${hero} back`);
    for (const c of people.filter((x) => !slow.choices[x.name])) {
      const raw = await ask(await choiceDirective(c, hero, slow, characterId, people.length > 1), { name: c.name, type: 'companion' });
      if (!String(raw || '').trim()) return blocks; // no answer is not a choice: they are asked again
      let chosen = read(raw, 'BODY_CARRY');
      slow.asks[c.name] = (slow.asks[c.name] || 0) + 1;
      if (!chosen && slow.asks[c.name] >= ASKS) chosen = { Choice: 'refuse', Reason: '' };
      if (chosen) {
        slow.choices[c.name] = { choice: chosen.Choice, reason: reasonText(chosen.Reason) };
        if (chosen.Choice === 'leave') {
          await dbRun("UPDATE companions SET status = 'departed', dismissed_at = CURRENT_TIMESTAMP, dismissed_reason = ? WHERE id = ?", [`Left after ${hero}'s death${chosen.Reason ? `: ${reasonText(chosen.Reason)}` : ''}`, c.id]);
        }
      }
      await save(sessionId, (d) => { Object.assign(d.slow, { choices: slow.choices, asks: slow.asks }); });
      say(raw, chosen?.Choice === 'leave' ? [`${c.name} leaves the company.`] : []);
    }
    if (people.some((c) => !slow.choices[c.name])) return blocks; // somebody has not said: asked once more on the next Continue
    const carriers = people.filter((c) => slow.choices[c.name].choice === 'carry');
    if (!carriers.length) {
      return end(`${listed(people.map((c) => { const { choice, reason } = slow.choices[c.name]; return `${c.name} ${choice === 'leave' ? 'left' : 'would not carry the body'}${reason ? ` (${reason})` : ''}`; }))}`);
    }
    // The spell's caster has to be one of those who stayed.
    if (slow.help.caster && !carriers.some((c) => c.name === slow.help.caster)) return end(`${slow.help.caster}, who could have called ${hero} back, would not`);
    const road = travel(slow.help, carriers);
    await save(sessionId, (d) => { Object.assign(d.slow, { carriers: carriers.map((c) => c.name), road, stage: road.hours ? 'road' : 'rite' }); });
    return blocks;
  }

  if (stage === 'road') {
    const { help, road } = slow;
    await save(sessionId, (d) => { d.slow.stage = 'rite'; });
    await advanceClockForSession({ sessionId, characterId, hours: road.hours, reason: 'time_advance' });
    if (road.outcome === 'lost') return end(`${hero}'s body was lost on the road to ${help.place.name}`);
    const lines = [`${listed(slow.carriers)} carried ${hero}'s body to ${help.place.name}: ${days(road.hours)}.`];
    if (road.outcome === 'hurt') {
      const hurt = [];
      for (const c of people) {
        const wound = Math.min(Math.ceil(c.companion_max_hp / 4), c.companion_current_hp - 1);
        if (wound > 0) hurt.push(`${c.name} ${(await applyCompanionDamage(c.id, wound + (c.companion_temp_hp || 0))).currentHp} HP`);
      }
      if (hurt.length) lines.push(`The road hurt them: ${hurt.join(', ')}.`);
    }
    say('', lines);
    return blocks;
  }

  return rite({ sessionId, characterId, hero, ask, slow, death, people, say, end, blocks });
}

/** The road, decided before it is told: how long, and what danger did. The best of the carriers rolls for them all. */
function travel(help, carriers) {
  if (!help.trouble) return { hours: help.hours, outcome: 'none' };
  const scores = (c) => Object.values(safeParse(c.companion_ability_scores, {}) || {}).map(Number).filter(Number.isFinite);
  const best = Math.max(...carriers.map((c) => pbForLevel(c.companion_level) + Math.floor((Math.max(10, ...scores(c)) - 10) / 2)));
  const dice = [rollD20('carrying the body past danger'), ...(carriers.length > 1 ? [rollD20('carrying the body past danger')] : [])];
  const die = Math.max(...dice);
  const short = 10 + help.danger - (die + best);
  if (short <= 0) return { hours: help.hours, outcome: 'past' };
  if (die === 1 || short >= 10) return { hours: help.hours, outcome: 'lost' };
  const delay = roll(6, 2, { reason: 'delayed on the road' }).total;
  return { hours: help.hours + delay, delay, outcome: 'hurt' };
}

/** The last moment: somebody casts it, or does not. */
async function rite({ sessionId, characterId, hero, ask, slow, death, people, say, end, blocks }) {
  const { help } = slow;
  const names = listed(people.map((c) => c.name));
  const since = await sinceDeathNow(sessionId, characterId, death);
  // One of their own casts it if they can, here or where a diamond can be had; else whoever serves there.
  let own = null;
  for (const spell of SLOW.filter((s) => since + 1 <= s.hours)) {
    const have = (await checkSpellMaterial(characterId, spell.name)).ok;
    if (!have && !help.place) continue;
    const [ready] = await castersOf(spell, people, characterId);
    const [rested] = ready ? [] : since + 9 <= spell.hours ? await castersOf(spell, people, characterId, { rested: true }) : [];
    if (ready || rested) { own = { spell, name: (ready || rested).name, rest: !ready }; break; }
  }
  const spell = own?.spell || (help.place ? inReach(since + 1, help.place.highest) : null);
  if (!spell) return end(help.place ? `Too long had passed: nobody at ${help.place.name} could still call ${hero} back` : `${help.caster} could no longer cast it`);

  const list = await purses(characterId, people);
  const cost = spellMaterial(spell.name).costGp;
  const have = (await checkSpellMaterial(characterId, spell.name)).ok;
  // Where help is paid in favors, those who serve there put up the stone themselves, and it is owed for.
  const lent = !have && !own && goldIn(list) < cost && !!help.place?.favor;
  if (!have && !lent && goldIn(list) < cost) return end(`The rite takes a diamond worth ${cost.toLocaleString('en-US')} GP, and nobody had one or the gold for it`);
  const place = help.place;
  const fee = feeFor(spell, place?.favor);
  const priest = place && !own ? await priestAt(characterId, place) : null;
  let answer = null;
  let raw = '';
  if (!own) {
    raw = await ask(priestDirective(names, hero, { place, fee, ask: spell, priest, gold: goldIn(list) - (have || lent ? 0 : cost), lent }), { name: priest?.name || `The priests of ${place.name}`, type: 'npc' });
    if (!String(raw || '').trim()) return blocks;
    answer = read(raw, 'REVIVAL_RITE');
    if (!answer) {
      const asks = (slow.riteAsks || 0) + 1;
      await save(sessionId, (d) => { d.slow.riteAsks = asks; });
      say(raw);
      return asks < ASKS ? blocks : end(`Nobody at ${place.name} would do it`);
    }
    if (answer.Choice === 'refuse') {
      say(raw);
      return end(`Nobody at ${place.name} would do it${answer.Reason ? `: ${reasonText(answer.Reason)}` : ''}`);
    }
  }

  if (!have) await buyDiamond(characterId, list, cost, { lent });
  const paid = [lent ? `a debt of ${cost.toLocaleString('en-US')} GP for the diamond` : `${have ? '' : `${cost.toLocaleString('en-US')} GP for `}the diamond`];
  let result = null;
  if (own) {
    if (own.rest) await applyRest({ sessionId, characterId, type: 'long', actor: own.name });
    const [caster] = await castersOf(spell, await company(characterId, slow), characterId);
    const cast = caster && await processResponseMarkers(`[SPELL_CAST: Spell="${spell.name}" Level=${caster.level} Caster="${own.name}" Target="Player"]`, { sessionId, characterId, narrative: '' });
    result = cast?.handlerResults?.find((h) => h.schemaKey === 'SPELL_CAST')?.result;
    if (!result?.revived) return end(`${own.name} could not cast ${spell.name}${result?.reason ? `: ${result.reason}` : ''}`);
  } else {
    await spendSpellMaterial(characterId, await checkSpellMaterial(characterId, spell.name));
    paid.push(...await settle({ characterId, hero, answer, list, fee, place, priest, lent: lent ? cost : 0 }));
    await returnToLife(sessionId, characterId, spell, { kind: 'player', id: characterId });
  }
  await advanceClockForSession({ sessionId, characterId, hours: 1, reason: 'time_advance' });
  if (place) await arrive(characterId, place);

  const by = own ? `${own.name}'s ${spell.name}` : `${priest?.name || `the priests of ${place.name}`} with ${spell.name}`;
  await remember({ sessionId, characterId, hero, people, by, place, paid });
  if (own) {
    raw = await ask(`[SYSTEM FACT: ${own.name} has cast ${spell.name} over an hour's rite, and it WORKED: ${hero} is alive ${returnedAs(spell)}. The diamond is dust. You control ${own.name}, and nobody else. In two to five sentences play the end of the rite and ${hero}'s first breath (no word or act of ${hero}'s beyond that). Write no markers.]`, { name: own.name, type: 'companion' });
  }
  const used = result ? spentText(result.materialSpent) : '';
  say(raw, [
    `${by[0].toUpperCase()}${by.slice(1)} returns ${hero} to life ${returnedAs(spell)}.`,
    own && have ? `Used up: ${used || 'the diamond'}.` : `The price: ${listed(paid)}.`,
  ], [`${hero} IS ALIVE AGAIN ${returnedAs(spell)}, conscious${place ? `, at ${place.name}` : ''}. ${names} ${place ? 'carried the body there' : 'stayed with the body'} and know what they did. Play on from here.`]);
  return blocks;
}

/** Somebody on record at the place who could be the one asked, or null. */
export async function priestAt(characterId, place) {
  const rows = await dbAll(`SELECT n.id, n.name, n.occupation, p.role, p.origin, p.public_facts_json FROM chapter_people p JOIN npcs n ON n.id = p.npc_id
      JOIN chapter_places cp ON cp.id = p.place_id JOIN characters c ON c.campaign_id = p.campaign_id
     WHERE c.id = ? AND (cp.location_id = ? OR (cp.inside = 1 AND cp.near_place_id IN (SELECT id FROM chapter_places WHERE location_id = ?))) AND p.fled = 0 AND COALESCE(n.lifecycle_status, 'alive') = 'alive'
       AND n.id NOT IN (SELECT npc_id FROM companions WHERE recruited_by_character_id = c.id) ORDER BY p.id`, [characterId, place.id, place.id]);
  return rows.find((r) => /\b(priest(ess)?|cleric|abbot|abbess|bishop|high ?priest(ess)?|temple)\b/i.test(`${r.occupation || ''} ${r.origin ? '' : r.public_facts_json || ''}`)
    || (r.origin && /\bshrine\b/i.test(r.occupation || ''))) || null;
}

/** What the priest is given. Gold beyond what they have becomes a debt; nothing is ever asked twice. */
export async function settle({ characterId, hero, answer, list, fee, place, priest, lent = 0 }) {
  const whom = priest?.name || `the priests of ${place.name}`;
  const owe = (kind, reason) => addLastingCost(characterId, { kind, owedTo: whom, npcId: priest?.id ?? null, reason });
  const why = `they called ${hero} back from the dead`;
  if (lent) await owe('debt', `the ${lent.toLocaleString('en-US')} GP diamond that called ${hero} back was theirs`);
  if (answer.Payment === 'service') { await owe('obligation', why); return [`a service owed to ${whom}`]; }
  if (answer.Payment === 'debt') { await owe('debt', why); return [`a debt owed to ${whom}`]; }
  const asked = Math.min(fee, Math.max(0, answer.Gold ?? fee));
  const gold = Math.min(asked, goldIn(list));
  await pay(list, gold);
  const out = gold ? [`${gold.toLocaleString('en-US')} GP`] : [];
  if (asked > gold) {
    await owe('debt', `${why}, and ${asked - gold} GP of the price is unpaid`);
    out.push(`a debt of ${(asked - gold).toLocaleString('en-US')} GP to ${whom}`);
  }
  return out;
}

/** The party is where the body was carried. A place outside the chapter in play has no row in it, so the chapter's own place is left empty. */
async function arrive(characterId, place) {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  if (place.chapterPlace) {
    const { enterPlace } = await import('./campaignChapterService.js');
    await enterPlace(pc.campaign_id, place.name);
    return;
  }
  await dbRun('UPDATE characters SET current_location = ? WHERE id = ?', [place.name, characterId]);
  await dbRun("UPDATE locations SET discovery_status = 'visited', times_visited = COALESCE(times_visited, 0) + 1 WHERE id = ?", [place.id]);
  await dbRun("UPDATE campaign_chapters SET current_place_id = NULL WHERE campaign_id = ? AND status IN ('current', 'advance_available')", [pc.campaign_id]);
}

/** On record like anything else that happened, and known to those who carried them. */
async function remember({ sessionId, characterId, hero, people, by, place, paid }) {
  const pc = await dbGet('SELECT campaign_id, game_day FROM characters WHERE id = ?', [characterId]);
  if (!pc?.campaign_id) return;
  const names = people.map((c) => c.name);
  await recordCanonFact(pc.campaign_id, characterId, 'event', hero,
    `${hero} died. ${listed(names)} ${place ? `carried the body to ${place.name}` : 'stayed with the body'}, and ${by} brought ${hero} back to life. The price: ${listed(paid)}.`, sessionId, pc.game_day, 'major');
  if ((await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [pc.campaign_id]))?.build_kind !== 'rows') return;
  const chapter = await dbGet("SELECT number FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [pc.campaign_id]);
  const times = Number((await dbGet("SELECT COUNT(*) AS n FROM campaign_events WHERE campaign_id = ? AND type = 'hero_returned'", [pc.campaign_id])).n);
  await recordEvent(pc.campaign_id, 'hero_returned', `pc:${characterId}:returned:${times + 1}`, {
    chapter: chapter?.number ?? null, knownTo: ['pc', ...people.map((c) => Number(c.npc_id))], subjectKind: 'person', subjectId: Number(characterId), subjectName: hero,
    detail: { by, place: place?.name ?? null, carriers: names },
  });
}
