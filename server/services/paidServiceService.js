/**
 * Services bought in play (docs/pm/engine-gaps, 2026-12-22): a bed, a meal, a coach, hired
 * hands, a healer's tending, a spell cast for pay.
 *
 * The DM says what is bought and from whom ([SERVICE_BOUGHT]). The engine knows the price
 * (campaignBuilder/serviceRules.js, or what was settled before with the same person),
 * looks in the purse, takes the coin, rolls what a healer mends, and writes it all down.
 * What cannot be paid for does not happen, and is said not to have happened; what is given
 * on trust is owed, and stays on the page of what is owed until it is paid.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { registerHandler } from './markerPipeline.js';
import { getClock } from './scheduleService.js';
import { outerPlace, placeNow } from './worldAdditionService.js';
import { revivalSpell } from './revivalService.js';
import { safeParse } from '../utils/safeParse.js';
import { logPrice } from './priceLogService.js';
import { handOver, onShelf } from './placeShopService.js';
import { bookPrice, coinWords, highestSpell, itemCp, listedPrice, maxItemCp, rollHiredSpell, rollTending, SERVICE_KINDS, wagePrice } from './campaignBuilder/serviceRules.js';

const PURSE = 'CAST(COALESCE(gold_gp, 0) * 100 + COALESCE(gold_sp, 0) * 10 + COALESCE(gold_cp, 0) AS INTEGER)';
const HIRED = { 'skilled work': 'skilled', 'unskilled work': 'untrained' };
/** Bought again within the hour, these are bought again; anything else is the same purchase told twice. */
const AGAIN = new Set(['ale', 'wine', 'meal', 'toll', 'goods']);
/** Bought once a day from the same hands. */
const DAILY = new Set(['bed', 'tending', 'stabling']);
const HEALS = /\b(?:heal|herb|physic|surgeon|midwife|apothecar|priest|cleric|acolyte|shrine|temple|druid|doctor|leech|barber)/i;

/** Replies in which the engine has passed the healer's hour: time the DM writes for it is that same hour. */
const tendedIn = new WeakSet();
const CARE = /\b(?:tend\w*|treat\w*|heal\w*|bandag\w*|bind\w*|stitch\w*|dress\w*|wounds?|care)\b/i;
export const isHealersHour = (context, reason) => !!context && tendedIn.has(context) && (!String(reason || '').trim() || CARE.test(String(reason)));

export const purseOf = async (characterId) => Number((await dbGet(`SELECT ${PURSE} AS cp FROM characters WHERE id = ?`, [characterId]))?.cp) || 0;

/** Take this much from the purse, all of it or none. The driver binds numbers as reals, so each is cast. */
async function takeCoin(characterId, cp) {
  const left = `(${PURSE} - CAST(? AS INTEGER))`;
  const r = await dbRun(`UPDATE characters SET gold_gp = ${left} / 100, gold_sp = (${left} % 100) / 10, gold_cp = ${left} % 10 WHERE id = ? AND ${PURSE} >= ?`,
    [cp, cp, cp, characterId, cp]);
  return Number(r.changes) > 0;
}

const clean = (s, max = 80) => String(s ?? '').replace(/[<>[\]{}`"“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Everything a character has bought, owes, was given or was refused. */
export const servicesOf = (characterId) => dbAll('SELECT * FROM service_records WHERE character_id = ? ORDER BY id', [characterId]);
const owedRows = (characterId, provider = null) => dbAll(`SELECT * FROM service_records WHERE character_id = ? AND status = 'owed'${provider ? ' AND LOWER(provider) = LOWER(?)' : ''} ORDER BY id`, provider ? [characterId, provider] : [characterId]);

/** The purse, what is owed for services, and prices settled with somebody: for the live block. */
export async function purseLines(characterId) {
  const lines = [`Purse: ${coinWords(await purseOf(characterId))}. That is what is in it now: whatever has been paid or taken in is counted already.`];
  const owed = await owedRows(characterId);
  if (owed.length) lines.push(`Owed for services: ${owed.map((o) => `${coinWords(o.price_cp)} to ${o.provider} for ${o.label}`).join('; ')}. Paid back with [SERVICE_BOUGHT: Service="debt" From="..."].`);
  const settled = await dbAll(`SELECT provider, label, place, unit_cp FROM service_records WHERE id IN (SELECT MIN(id) FROM service_records WHERE character_id = ? AND service = 'other' AND COALESCE(basis, 'unbased') = 'unbased' AND status IN ('paid', 'owed') GROUP BY LOWER(provider), LOWER(label), place) ORDER BY id DESC LIMIT 6`, [characterId]);
  if (settled.length) lines.push(`Prices settled, and the same next time: ${settled.map((s) => `${s.provider}${s.place ? ` at ${s.place}` : ''}, ${s.label}: ${coinWords(s.unit_cp)}`).join('; ')}.`);
  return lines;
}

/** Can this be had here? A reason when it cannot. */
async function lacking(service, { at, provider, spell }) {
  if (!at || !['tending', 'spell'].includes(service)) return null;
  const where = at.holder?.name || 'the road';
  const people = at.here ? await dbAll(`SELECT p.name, p.role, p.public_facts_json, n.occupation FROM chapter_people p JOIN npcs n ON n.id = p.npc_id
    WHERE p.place_id IN (?, ?) AND LOWER(p.name) = LOWER(?) AND COALESCE(n.lifecycle_status, 'alive') = 'alive'`, [at.here.id, at.holder.id, provider]) : [];
  // Where the engine rolled what the place has, the roll decides; elsewhere, who is on record there.
  const healer = at.offers.rolled ? at.offers.healer || at.offers.raises > 0 : people.some((p) => HEALS.test(`${p.occupation} ${p.public_facts_json}`));
  if (!healer) return `nobody at ${where} ${service === 'spell' ? 'casts spells for pay' : 'tends the hurt'}`;
  if (service === 'spell' && spell.level > highestSpell(at.rank)) return `nobody at ${where} can cast a spell of that power`;
  return null;
}

async function patientOf(characterId, name) {
  const pc = await dbGet('SELECT id, name, nickname, current_hp, max_hp, is_dead FROM characters WHERE id = ?', [characterId]);
  const said = clean(name).toLowerCase();
  if (said && said !== 'player' && ![pc.name, pc.nickname, String(pc.name).split(' ')[0]].some((n) => n && n.toLowerCase() === said)) {
    const c = await dbGet(`SELECT c.id, n.name, c.companion_current_hp AS hp, c.companion_max_hp AS max FROM companions c JOIN npcs n ON n.id = c.npc_id
      WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?)`, [characterId, said]);
    return c ? { kind: 'companion', id: c.id, name: c.name, hp: c.hp, max: c.max, dead: false } : null;
  }
  return { kind: 'player', id: pc.id, name: pc.name, hp: pc.current_hp, max: pc.max_hp, dead: !!pc.is_dead };
}

/**
 * One service bought. Returns { success, status, line, note }: `line` is what the player
 * reads, `note` what the DM is told.
 */
export async function buyService(parsed, context) {
  const characterId = context?.characterId;
  const pc = characterId ? await dbGet('SELECT id, campaign_id FROM characters WHERE id = ?', [characterId]) : null;
  if (!pc) return null;
  // Goods come off a shelf that is there, at the shelf's price, whichever word the DM used.
  const listed = ['goods', 'other'].includes(parsed.Service) ? listedPrice(parsed.What) : null;
  const shelved = ['goods', 'other'].includes(parsed.Service) ? await onShelf(pc.campaign_id, parsed.From, parsed.What) : null;
  const service = shelved || listed?.shelved ? 'goods' : parsed.Service;
  const provider = clean(parsed.From) || 'the seller';
  // A hireling is kept by the day; the same words with hours on them are a piece of work.
  const hours = Math.min(1000, Number(parsed.Hours) || 0);
  const byHour = hours > 0 && HIRED[service];
  const count = byHour ? 1 : Math.max(1, Math.min(365, Number(parsed.Count) || 1));
  const pay = parsed.Pay || 'coin';
  const at = await placeNow(pc.campaign_id);
  const clock = await getClock(pc.campaign_id, { characterId });
  const day = clock.day ?? clock.dayOfYear;
  const asked = (Number(parsed.Price_GP) || 0) * 100 + (Number(parsed.Price_SP) || 0) * 10 + (Number(parsed.Price_CP) || 0);
  // The book's price, or the catalogue's; for work neither lists, the wage for its hours (economy-basis).
  const book = (byHour && { ...wagePrice(parsed.Work || byHour, hours, asked), label: clean(parsed.What) || `${service}, ${hours} hour${hours === 1 ? '' : 's'}` })
    || bookPrice(service, { count, quality: parsed.Quality, spell: parsed.Spell })
    || (shelved && { unitCp: itemCp(shelved.item), label: shelved.item.name, basis: shelved.item.basis, source: shelved.item.source })
    || (['goods', 'other'].includes(service) && listed)
    || (service === 'other' && wagePrice(parsed.Work, hours, asked)) || null;
  const label = clean(service === 'other' || !book?.label ? parsed.What || parsed.Spell || service : book.label);
  const row = { service, label, unit: book?.unitCp ?? 0, price: 0, patient: null, healed: null, basis: book?.basis ?? null, source: book?.source ?? null };

  const record = (status, reason = null) => dbRun(`INSERT INTO service_records (campaign_id, character_id, session_id, service, label, provider, place, count, unit_cp, price_cp, status, reason, patient, healed, game_day, game_hour, basis)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [pc.campaign_id ?? null, characterId, context.sessionId ?? null, row.service, row.label, provider, at?.here?.name ?? null, count, row.unit, row.price, status, reason, row.patient, row.healed, day, clock.hour, row.basis]);
  const refuse = async (reason, line = null) => {
    await record('refused', reason);
    return { type: 'service', success: false, status: 'refused', reason, line: `Not bought: ${line || `${label}. ${reason[0].toUpperCase()}${reason.slice(1)}`}.`,
      note: `SERVICE_BOUGHT refused: ${label} from ${provider}: ${reason}. No coin was taken and it did NOT happen. Go on from there: they may offer less, trust the player for it (Pay="debt"), or turn them away.` };
  };

  // What is owed, paid back.
  if (service === 'debt') {
    const owed = await owedRows(characterId, provider);
    if (!owed.length) return { type: 'service', success: false, status: 'nothing_owed', line: null, note: `Nothing is owed to ${provider} for services on record. No coin was taken.` };
    row.price = owed.reduce((n, o) => n + Number(o.price_cp), 0);
    row.label = `what was owed for ${owed.map((o) => o.label).join(' and ')}`;
    if (!(await takeCoin(characterId, row.price))) return refuse(`${coinWords(row.price)} is owed and the purse holds ${coinWords(await purseOf(characterId))}`, `the debt to ${provider}, ${coinWords(row.price)}. The purse holds ${coinWords(await purseOf(characterId))}`);
    await dbRun(`UPDATE service_records SET status = 'repaid' WHERE id IN (${owed.map(() => '?').join(', ')})`, owed.map((o) => o.id));
    await record('paid');
    const purse = coinWords(await purseOf(characterId));
    return { type: 'service', success: true, status: 'paid', priceCp: row.price, line: `Paid ${coinWords(row.price)} to ${provider}: ${row.label}. Purse: ${purse}.`, note: `Paid: ${coinWords(row.price)} to ${provider}, ${row.label}. Nothing more is owed to them. The purse holds ${purse}.` };
  }

  if (service === 'spell' && !book) return refuse(`"${clean(parsed.Spell) || 'no spell named'}" is not a spell on record`);
  if (service === 'spell' && revivalSpell(parsed.Spell)) return refuse('the engine plays a raising of the dead itself, when somebody has died');
  const missing = await lacking(service, { at, provider, spell: book });
  if (missing) return refuse(missing);
  if (book?.goods && at && book.unitCp > maxItemCp(at.rank)) return refuse(`nothing so dear is for sale at ${at.holder?.name || 'a place like this'}`);

  if (service === 'goods') {
    if (!shelved) return refuse(`${clean(parsed.What) || 'it'} is on no shelf ${at ? `at ${at.holder?.name || 'this place'}` : `of ${provider}'s`}`);
    if (count > (shelved.item.quantity ?? 1)) return refuse(`only ${shelved.item.quantity} in stock`);
    // Bought on the shop's own page a moment ago: that sale is done, and its note is the last thing said.
    const said = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [context.sessionId ?? -1]))?.messages, []).slice(-2).map((m) => String(m.content));
    if (said.some((m) => m.includes('[Transaction with ') && m.includes(`x ${shelved.item.name}`))) return { type: 'service', success: false, status: 'already', line: null, note: `${shelved.item.name} was bought on the shop page already, and was not charged again.` };
  }

  // Told twice is bought once.
  const before = AGAIN.has(service) ? null : await dbGet(`SELECT * FROM service_records WHERE character_id = ? AND service = ? AND LOWER(provider) = LOWER(?) AND status IN ('paid', 'owed', 'given')
    AND game_day = ? AND ${DAILY.has(service) ? '1 = 1' : 'LOWER(label) = LOWER(?) AND game_hour = ?'}${service === 'tending' ? " AND LOWER(COALESCE(patient, '')) = LOWER(?)" : ''} ORDER BY id DESC LIMIT 1`,
  [characterId, service, provider, day, ...(DAILY.has(service) ? [] : [label, clock.hour]), ...(service === 'tending' ? [(await patientOf(characterId, parsed.For))?.name ?? ''] : [])]);
  if (before) return { type: 'service', success: false, status: 'already', line: null, note: `${before.label} from ${provider} is on record already today, and was not charged or done again.` };

  // Healing: whom, and is there anything to mend?
  const heals = service === 'tending' || service === 'spell';
  const patient = heals ? await patientOf(characterId, parsed.For) : null;
  if (service === 'tending') {
    if (!patient) return refuse(`"${clean(parsed.For)}" is nobody in the party`);
    row.patient = patient.name;
    if (patient.dead) return refuse(`${patient.name} is dead`);
    if (patient.hp >= patient.max) return refuse(`${patient.name} has no wound to tend`);
    if (await dbGet("SELECT 1 AS ok FROM service_records WHERE character_id = ? AND service = 'tending' AND LOWER(patient) = LOWER(?) AND game_day = ? AND status IN ('paid', 'owed', 'given')", [characterId, patient.name, day])) return refuse(`${patient.name} has been tended today, and only rest or magic does more`);
  }
  if (heals && context.sessionId) {
    const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
    const { getTurnState } = await import('./combatTurnService.js');
    const seq = await getCurrentEncounterSeq(context.sessionId).catch(() => null);
    if (seq && await getTurnState(context.sessionId, seq).catch(() => null)) return refuse('a fight is running');
  }

  // Nothing lists it: what was settled before, with them or in this place; else what the seller now asks.
  if (service === 'other' && (!book || book.basis === 'unbased')) {
    const near = at?.holder ? at.places.filter((p) => Number(outerPlace(p, at.places).id) === Number(at.holder.id)).map((p) => p.name) : [];
    const settled = await dbGet(`SELECT unit_cp FROM service_records WHERE character_id = ? AND service = 'other' AND COALESCE(basis, 'unbased') = 'unbased' AND (LOWER(provider) = LOWER(?)${near.map(() => ' OR place = ?').join('')}) AND LOWER(label) = LOWER(?) AND status IN ('paid', 'owed') ORDER BY id LIMIT 1`, [characterId, provider, ...near, label]);
    if (!settled && !(asked > 0) && pay !== 'gift') return refuse('no price was named for it, nor the hours of work it takes');
    if (settled || !book) row.unit = settled ? Number(settled.unit_cp) : asked;
    row.basis = 'unbased';
    row.source = settled ? 'named by the DM before, and settled' : book?.source ?? 'named by the DM';
  }
  row.price = pay === 'gift' ? 0 : row.unit * count;
  if (pay === 'coin' && !(await takeCoin(characterId, row.price))) {
    const purse = coinWords(await purseOf(characterId));
    return refuse(`it costs ${coinWords(row.price)} and the purse holds ${purse}`, `${label}. It costs ${coinWords(row.price)}, and the purse holds ${purse}`);
  }

  let mended = '';
  const rolled = service === 'tending' ? rollTending() : service === 'spell' ? rollHiredSpell(parsed.Spell) : null;
  if (rolled && patient && !patient.dead) {
    const { applyHealing } = await import('./spellCastService.js');
    row.patient = patient.name;
    row.healed = await applyHealing(patient, rolled.amount, service === 'spell' ? clean(parsed.Spell) : "a healer's tending", { over: service === 'spell' });
    mended = ` ${patient.name}: ${rolled.dice} → ${rolled.amount}, +${row.healed} HP.`;
  }
  if (service === 'goods') await handOver(characterId, shelved, count, pay === 'coin' ? row.price : 0);
  const status = pay === 'coin' ? 'paid' : pay === 'debt' ? 'owed' : 'given';
  await record(status);
  if (status !== 'given') await logPrice({ campaignId: pc.campaign_id ?? null, characterId, kind: service === 'goods' ? 'goods' : 'service', what: label, seller: provider, place: at?.here?.name ?? null, count, unitCp: row.unit, chargedCp: row.price, basis: row.basis, source: row.source, note: status === 'owed' ? 'on trust' : null, day });
  if (service === 'tending') {
    const { advanceTimeForSession } = await import('./restTimeService.js');
    await advanceTimeForSession({ sessionId: context.sessionId ?? null, characterId, hours: 1, reason: `${provider} tending ${patient.name}` });
    tendedIn.add(context);
  }
  const purse = coinWords(await purseOf(characterId));
  const what = {
    paid: `Paid ${coinWords(row.price)} to ${provider}: ${service === 'goods' && count > 1 ? `${count} × ` : ''}${label}. Purse: ${purse}.`,
    owed: `Owed to ${provider}: ${coinWords(row.price)}, for ${label}.`,
    given: `Given freely by ${provider}: ${label}.`,
  }[status];
  return { type: 'service', success: true, status, service, priceCp: row.price, basis: row.basis, healed: row.healed, patient: row.patient, line: `${what}${mended}`,
    note: `${what}${mended} It is done and on record; do not take the coin or heal the wound again.${service === 'tending' ? ' The hour it took has passed on the clock.' : ''}` };
}

registerHandler('SERVICE_BOUGHT', async (parsed, context) => (SERVICE_KINDS.includes(parsed?.Service) ? buyService(parsed, context) : null));

export default { buyService, purseLines, purseOf, servicesOf };
