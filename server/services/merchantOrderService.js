/**
 * Merchant Order Service (M2)
 *
 * Custom-order business logic: commissioning, collecting, cancelling,
 * ready-polling, and narrative queue hand-off. Kept out of the HTTP
 * route layer so living-world tick can invoke the same helpers.
 */

import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { logPrice } from './priceLogService.js';
import { coinWords, listedPrice, maxItemCp } from './campaignBuilder/serviceRules.js';
import { openMerchant } from './merchantService.js';
import { registerThresholdConsumer } from './timeBoundedState.js';
import { getClock } from './scheduleService.js';
import { artifactNamed } from '../data/arcanaItems.js';

/**
 * Commission year-crossing fix (healers-kit-stabilize Part 2, 2026-11-27).
 * An order's timing runs on the ABSOLUTE day counter (world_clock
 * current_day): deadline_abs_day / ready_abs_day. The day-of-year columns
 * (deadline_game_day, ready_game_day) are still written, for the commissions
 * panel. A row migration 120 could not convert (no year recorded) has NULL
 * absolute columns and keeps the day-of-year comparison it always had.
 *
 * The sweep and the tick pass the clock ({ day, dayOfYear }); a bare number
 * means both scales are equal (a campaign still in its first year).
 */
function clockScales(clockOrDay) {
  if (typeof clockOrDay === 'number') return { abs: clockOrDay, doy: clockOrDay };
  const abs = Number(clockOrDay?.day);
  const doy = Number(clockOrDay?.dayOfYear ?? clockOrDay?.day);
  return { abs: clockOrDay?.day != null && Number.isFinite(abs) ? abs : null, doy: Number.isFinite(doy) ? doy : null };
}

/** The absolute day for a day-of-year "now" in the character's campaign
 *  (placement is always in the current year). Null without a campaign clock. */
async function absoluteDayFor(characterId, currentGameDay) {
  const ch = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  if (ch?.campaign_id == null) return null;
  const clock = await getClock(ch.campaign_id);
  if (clock?.day == null || clock?.dayOfYear == null) return null;
  return Number(currentGameDay) + (clock.day - clock.dayOfYear);
}

const CP_PER_GP = 100;
const CP_PER_SP = 10;

function gpSpCpToCp(gp = 0, sp = 0, cp = 0) {
  return gp * CP_PER_GP + sp * CP_PER_SP + cp;
}

function cpToCoins(totalCp) {
  const gp = Math.floor(totalCp / CP_PER_GP);
  const remainder = totalCp % CP_PER_GP;
  const sp = Math.floor(remainder / CP_PER_SP);
  const cp = remainder % CP_PER_SP;
  return { gp, sp, cp };
}

/**
 * Place a commission. Validates the party has enough gold for the deposit,
 * deducts it from the character's purse, credits the merchant, and records
 * the order.
 *
 * @param {object} args
 * @param {number} args.merchantId
 * @param {number} args.characterId
 * @param {string} args.itemName
 * @param {object} [args.itemSpec]       — { description, quality, rarity, ... }
 * @param {number} args.quotedPriceCp    — total price in copper
 * @param {number} args.depositCp        — deposit paid up front (<= total)
 * @param {number} args.leadTimeDays     — how many game days until ready
 * @param {number} args.currentGameDay
 * @param {string} [args.narrativeHook]
 * @returns {Promise<{ok:boolean, order?, error?}>}
 */
export async function placeCommission(args) {
  const {
    merchantId, characterId, itemName, itemSpec = null,
    quotedPriceCp, depositCp, leadTimeDays, currentGameDay = 0,
    currentAbsDay = null,
    narrativeHook = null
  } = args;

  if (!merchantId || !characterId || !itemName) {
    return { ok: false, error: 'merchantId, characterId, and itemName are required' };
  }
  if (artifactNamed(itemName)) return { ok: false, error: `${itemName} is an artifact: nobody can make one to order` };
  if (!Number.isInteger(quotedPriceCp) || quotedPriceCp <= 0) {
    return { ok: false, error: 'quotedPriceCp must be a positive integer (copper)' };
  }
  if (!Number.isInteger(depositCp) || depositCp < 0) {
    return { ok: false, error: 'depositCp must be a non-negative integer' };
  }
  if (depositCp > quotedPriceCp) {
    return { ok: false, error: 'depositCp cannot exceed quotedPriceCp' };
  }
  if (!Number.isInteger(leadTimeDays) || leadTimeDays < 1) {
    return { ok: false, error: 'leadTimeDays must be a positive integer' };
  }

  const merchant = await dbGet('SELECT id FROM merchant_inventories WHERE id = ?', [merchantId]);
  if (!merchant) return { ok: false, error: 'Merchant not found' };

  const character = await dbGet(
    'SELECT id, gold_gp, gold_sp, gold_cp FROM characters WHERE id = ?',
    [characterId]
  );
  if (!character) return { ok: false, error: 'Character not found' };

  const partyCp = gpSpCpToCp(character.gold_gp || 0, character.gold_sp || 0, character.gold_cp || 0);
  if (partyCp < depositCp) {
    return { ok: false, error: 'Party does not have enough gold for the deposit' };
  }

  // Deduct deposit from party purse
  const newPartyCp = partyCp - depositCp;
  const { gp: newGp, sp: newSp, cp: newCp } = cpToCoins(newPartyCp);
  await dbRun(
    `UPDATE characters
     SET gold_gp = ?, gold_sp = ?, gold_cp = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [newGp, newSp, newCp, characterId]
  );

  // Credit merchant (kept in gp only for simplicity; matches existing pattern)
  const depositGp = Math.floor(depositCp / CP_PER_GP);
  if (depositGp > 0) {
    await dbRun(
      `UPDATE merchant_inventories
       SET gold_gp = COALESCE(gold_gp, 0) + ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [depositGp, merchantId]
    );
  }

  // Year-crossing fix: the deadline on the absolute scale, beside the
  // day-of-year one the panel shows.
  const absNow = currentAbsDay != null && Number.isFinite(Number(currentAbsDay))
    ? Number(currentAbsDay)
    : await absoluteDayFor(characterId, currentGameDay);
  const result = await dbRun(
    `INSERT INTO merchant_orders
     (merchant_id, character_id, item_name, item_spec,
      quoted_price_cp, deposit_paid_cp, balance_cp,
      commissioned_game_day, deadline_game_day, deadline_abs_day, narrative_hook, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      merchantId, characterId, itemName,
      itemSpec ? JSON.stringify(itemSpec) : null,
      quotedPriceCp, depositCp, quotedPriceCp - depositCp,
      currentGameDay, currentGameDay + leadTimeDays,
      absNow == null ? null : absNow + leadTimeDays,
      narrativeHook
    ]
  );

  const order = await dbGet('SELECT * FROM merchant_orders WHERE id = ?', [Number(result.lastInsertRowid)]);
  return { ok: true, order };
}

/**
 * Collect a ready order. Validates the party has enough gold for the
 * balance, deducts it, credits the merchant, and adds the commissioned
 * item to the party inventory.
 */
export async function collectOrder(orderId, characterId) {
  const order = await dbGet('SELECT * FROM merchant_orders WHERE id = ?', [orderId]);
  if (!order) return { ok: false, error: 'Order not found' };
  if (order.character_id !== characterId) {
    return { ok: false, error: 'Order belongs to a different character' };
  }
  if (order.status !== 'ready') {
    return { ok: false, error: `Order is ${order.status}, not ready for pickup` };
  }

  const character = await dbGet(
    'SELECT id, inventory, gold_gp, gold_sp, gold_cp FROM characters WHERE id = ?',
    [characterId]
  );
  if (!character) return { ok: false, error: 'Character not found' };

  const partyCp = gpSpCpToCp(character.gold_gp || 0, character.gold_sp || 0, character.gold_cp || 0);
  if (partyCp < order.balance_cp) {
    return { ok: false, error: 'Party does not have enough gold to pay the balance' };
  }

  // Deduct balance
  const newPartyCp = partyCp - order.balance_cp;
  const { gp: newGp, sp: newSp, cp: newCp } = cpToCoins(newPartyCp);

  // Add the item to the party inventory (stack-merge by name)
  const inventory = safeParse(character.inventory, []);
  const itemSpec = safeParse(order.item_spec, {});
  const existing = inventory.find(i => (i.name || '').toLowerCase() === order.item_name.toLowerCase());
  if (existing) {
    existing.quantity = (existing.quantity || 1) + 1;
  } else {
    inventory.push({ name: order.item_name, quantity: 1, ...itemSpec });
  }

  await dbRun(
    `UPDATE characters
     SET inventory = ?, gold_gp = ?, gold_sp = ?, gold_cp = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [JSON.stringify(inventory), newGp, newSp, newCp, characterId]
  );

  // Credit merchant the balance
  const balanceGp = Math.floor(order.balance_cp / CP_PER_GP);
  if (balanceGp > 0) {
    await dbRun(
      `UPDATE merchant_inventories
       SET gold_gp = COALESCE(gold_gp, 0) + ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [balanceGp, order.merchant_id]
    );
  }

  await dbRun(
    `UPDATE merchant_orders
     SET status = 'collected', collected_game_day = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [order.ready_game_day || order.deadline_game_day, orderId]
  );

  const updated = await dbGet('SELECT * FROM merchant_orders WHERE id = ?', [orderId]);
  return { ok: true, order: updated, item: { name: order.item_name, ...itemSpec } };
}

/**
 * Cancel a pending order. Deposit is forfeit — realistic and gives the
 * player a gameplay reason to commit thoughtfully.
 */
export async function cancelOrder(orderId, characterId) {
  const order = await dbGet('SELECT * FROM merchant_orders WHERE id = ?', [orderId]);
  if (!order) return { ok: false, error: 'Order not found' };
  if (order.character_id !== characterId) {
    return { ok: false, error: 'Order belongs to a different character' };
  }
  if (order.status !== 'pending') {
    return { ok: false, error: `Only pending orders can be cancelled (this one is ${order.status})` };
  }

  await dbRun(
    `UPDATE merchant_orders
     SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [orderId]
  );

  const updated = await dbGet('SELECT * FROM merchant_orders WHERE id = ?', [orderId]);
  return { ok: true, order: updated, deposit_forfeit_cp: order.deposit_paid_cp };
}

/**
 * List all orders for a character (all statuses, most recent first).
 */
export async function listOrdersForCharacter(characterId) {
  return dbAll(
    `SELECT o.*, m.merchant_name
     FROM merchant_orders o
     LEFT JOIN merchant_inventories m ON o.merchant_id = m.id
     WHERE o.character_id = ?
     ORDER BY o.created_at DESC`,
    [characterId]
  );
}

// ============================================================
// Phase 3.3 SC-7.5 — Two-stage merchant-order threshold pipeline
// ============================================================
//
// Two registrations per spec §3.3.5: pending → ready (stage 1, threshold=0
// fires when deadline reached); ready → expired (stage 2, threshold=31
// fires when 31+ days past ready_game_day, matching legacy `> 30`).
// SELECT-pre-filter is the idempotency strategy for both — orchestrator
// only loads orders in the pre-fire status; status flip drops them out
// of subsequent ticks.

const MERCHANT_ORDER_DUE_THRESHOLD_CONSUMER = registerThresholdConsumer({
  name: 'merchant_order_due',
  threshold: 0,
  handler: async (contextKey) => {
    const { order, currentGameDay, currentAbsDay = null } = contextKey;
    await dbRun(
      `UPDATE merchant_orders
       SET status = 'ready', ready_game_day = ?, ready_abs_day = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'pending'`,
      [currentGameDay, currentAbsDay, order.id]
    );
    return { ...order, status: 'ready', ready_game_day: currentGameDay, ready_abs_day: currentAbsDay };
  },
  idempotency: {
    async hasFiredRecently() { return false; },  // SELECT pre-filters by status='pending'
    async recordFired() {}
  },
  repository: {
    async readAnchor(contextKey) {
      // Absolute deadline when the row has one; else the legacy day-of-year.
      return contextKey.order?.deadline_abs_day ?? contextKey.order?.deadline_game_day ?? null;
    }
  }
});

const MERCHANT_ORDER_EXPIRE_THRESHOLD_CONSUMER = registerThresholdConsumer({
  name: 'merchant_order_expire',
  threshold: 31,  // legacy: `(currentGameDay - ready_game_day) > 30` → 31+ elapsed
  handler: async (contextKey) => {
    const { order } = contextKey;
    await dbRun(
      `UPDATE merchant_orders
       SET status = 'expired', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'ready'`,
      [order.id]
    );
    return { ...order, status: 'expired' };
  },
  idempotency: {
    async hasFiredRecently() { return false; },  // SELECT pre-filters by status='ready'
    async recordFired() {}
  },
  repository: {
    async readAnchor(contextKey) {
      return contextKey.order?.ready_abs_day ?? contextKey.order?.ready_game_day ?? null;
    }
  }
});

/**
 * Mark pending orders as ready when their deadline has been reached.
 * Called from the living-world tick. Returns the list of orders that
 * just flipped status so the caller can hand them to the narrative
 * queue.
 *
 * Phase 3.3 SC-7.5: per-order threshold check delegates to
 * MERCHANT_ORDER_DUE_THRESHOLD_CONSUMER. SELECT pre-filter retained as
 * the idempotency strategy.
 */
export async function processDueOrders(clockOrDay) {
  const { abs, doy } = clockScales(clockOrDay);
  if (doy == null) return [];
  const due = await dbAll(
    `SELECT o.*, m.merchant_name
     FROM merchant_orders o
     LEFT JOIN merchant_inventories m ON o.merchant_id = m.id
     WHERE o.status = 'pending'
       AND ((o.deadline_abs_day IS NOT NULL AND ? IS NOT NULL AND o.deadline_abs_day <= ?)
         OR (o.deadline_abs_day IS NULL AND o.deadline_game_day <= ?))`,
    [abs, abs, doy]
  );

  const becameReady = [];
  for (const order of due) {
    const now = order.deadline_abs_day != null ? abs : doy;
    const result = await MERCHANT_ORDER_DUE_THRESHOLD_CONSUMER.checkAndFire(
      { order, currentGameDay: doy, currentAbsDay: abs },
      now
    );
    if (result.fired && result.handlerResult) becameReady.push(result.handlerResult);
  }
  return becameReady;
}

/**
 * Expire ready orders that have sat too long (30 game days post-ready).
 * Merchants don't hold stock forever. Returns expired orders for
 * narrative notification.
 *
 * Phase 3.3 SC-7.5: stage 2 of the two-stage threshold pipeline. Per-order
 * check delegates to MERCHANT_ORDER_EXPIRE_THRESHOLD_CONSUMER (threshold=31,
 * matching legacy's `> 30` strict-greater check).
 *
 * Note: legacy supported a `holdDays` parameter to override the 30-day
 * default. The threshold consumer's threshold is config-time fixed at 31.
 * Production callers (livingWorldService) always use the default; the
 * parameter override is removed in this migration. If a future caller
 * needs a different hold time, register a second consumer with that
 * threshold.
 */
export async function expireStaleReadyOrders(clockOrDay) {
  const { abs, doy } = clockScales(clockOrDay);
  if (doy == null) return [];
  const stale = await dbAll(
    `SELECT o.*, m.merchant_name
     FROM merchant_orders o
     LEFT JOIN merchant_inventories m ON o.merchant_id = m.id
     WHERE o.status = 'ready'
       AND ((o.ready_abs_day IS NOT NULL AND ? IS NOT NULL AND (? - o.ready_abs_day) > 30)
         OR (o.ready_abs_day IS NULL AND o.ready_game_day IS NOT NULL AND (? - o.ready_game_day) > 30))`,
    [abs, abs, doy]
  );

  const expired = [];
  for (const order of stale) {
    const now = order.ready_abs_day != null ? abs : doy;
    const result = await MERCHANT_ORDER_EXPIRE_THRESHOLD_CONSUMER.checkAndFire(
      { order, currentGameDay: doy, currentAbsDay: abs },
      now
    );
    if (result.fired && result.handlerResult) expired.push(result.handlerResult);
  }
  return expired;
}

// Exports for direct test access.
export { MERCHANT_ORDER_DUE_THRESHOLD_CONSUMER, MERCHANT_ORDER_EXPIRE_THRESHOLD_CONSUMER };

// ============================================================
// SC-6.4b — MERCHANT_COMMISSION marker handler
// ============================================================

/**
 * MERCHANT_COMMISSION handler — replaces the inline dispatch at the
 * pre-SC-6.4b routes/dmSession.js:1611-1686 site. Per-marker handler
 * (multi-instance markers fire the handler once per instance via the
 * pipeline). Returns a structured result with the success/failure
 * payload + the system note text the route should push to
 * result.messages.
 *
 * Idempotency guard preserved (skip if an active order with the same
 * item name already exists at this merchant for this character — AI
 * may repeat the marker across retries; prevents double-charging).
 *
 * Schema accepts price/deposit in mixed gp/sp/cp denominations per the
 * SC-6.4b schema extension; legacy detect-tolerance preserved.
 */
registerMarkerHandler('MERCHANT_COMMISSION', async (parsed, context) => {
  if (!context?.characterId) return null;

  // Phase 1.2 — commissions are fulfilled by the living-world tick
  // (processDueOrders). With the tick static, a commissioned item would never
  // become ready, so the order is declined rather than silently stranded.
  if (!FEATURE_FLAGS.DEFERRED_RESOLUTION_ACTIONS) return null;
  const character = await dbGet(
    'SELECT campaign_id, game_day FROM characters WHERE id = ?',
    [context.characterId]
  );
  if (!character?.campaign_id) return null;
  // Year-crossing fix: the absolute day, for the deadline the sweep compares.
  const placeClock = await getClock(character.campaign_id);

  const found = await openMerchant(character.campaign_id, { name: parsed.Merchant, type: null });
  if (found.refused) {
    return { type: 'merchant_commission', status: 'failed', line: found.line,
      systemNote: `[SYSTEM: MERCHANT_COMMISSION refused — ${found.reason}. No order was placed and no deposit was taken.]` };
  }
  const dbMerchant = found.merchant;

  // Idempotency: skip if an active order already exists for this item.
  const dupe = await dbGet(
    `SELECT id FROM merchant_orders
     WHERE merchant_id = ? AND character_id = ?
       AND LOWER(item_name) = LOWER(?)
       AND status IN ('pending','ready')
     LIMIT 1`,
    [dbMerchant.id, context.characterId, parsed.Item]
  );
  if (dupe) {
    return {
      type: 'merchant_commission',
      status: 'skipped_duplicate',
      systemNote: `[SYSTEM: MERCHANT_COMMISSION skipped — an order for "${parsed.Item}" at ${parsed.Merchant} is already in progress (order #${dupe.id}). Don't restate the commission.]`
    };
  }

  // A thing with a price of its own costs that; the DM's figure is for what nothing prices (economy-basis).
  const listed = [undefined, null, '', 'standard'].includes(parsed.Quality) ? listedPrice(parsed.Item) : null;
  const quotedCp = listed ? listed.unitCp : (parsed.Price_GP || 0) * 100 + (parsed.Price_SP || 0) * 10 + (parsed.Price_CP || 0);
  const depositCp = Math.min(quotedCp, (parsed.Deposit_GP || 0) * 100 + (parsed.Deposit_SP || 0) * 10 + (parsed.Deposit_CP || 0));
  if (dbMerchant.place_location_id != null && quotedCp > maxItemCp(dbMerchant.place_size)) {
    return { type: 'merchant_commission', status: 'failed', line: `Nobody at ${dbMerchant.location} can make so dear a thing.`,
      systemNote: `[SYSTEM: MERCHANT_COMMISSION refused — a place the size of ${dbMerchant.location} sells nothing dearer than ${coinWords(maxItemCp(dbMerchant.place_size))}. No order was placed and no deposit was taken.]` };
  }

  const placeResult = await placeCommission({
    merchantId: dbMerchant.id,
    characterId: context.characterId,
    itemName: parsed.Item,
    itemSpec: { quality: parsed.Quality, description: parsed.Description, hook: parsed.Hook },
    quotedPriceCp: quotedCp,
    depositCp,
    leadTimeDays: parsed.Lead_Time_Days,
    currentGameDay: character.game_day || 0,
    currentAbsDay: placeClock?.day ?? null,
    narrativeHook: parsed.Hook
  });

  if (!placeResult.ok) {
    return {
      type: 'merchant_commission',
      status: 'failed',
      systemNote: `[SYSTEM: MERCHANT_COMMISSION failed — ${placeResult.error}. Narrate the merchant withdrawing the offer or the player lacking funds. Do NOT tell the player the order was placed.]`
    };
  }

  await logPrice({ campaignId: character.campaign_id, characterId: context.characterId, kind: 'commission', what: parsed.Item, seller: parsed.Merchant, place: dbMerchant.location ?? null, unitCp: quotedCp, chargedCp: depositCp,
    basis: listed ? listed.basis : 'unbased', source: listed ? listed.source : 'named by the DM', note: 'an order: the deposit taken now', day: character.game_day ?? null });

  return {
    type: 'merchant_commission',
    status: 'placed',
    orderId: placeResult.order.id,
    systemNote: `[SYSTEM: Commission recorded. Order #${placeResult.order.id}: ${parsed.Item} from ${parsed.Merchant}, ready in ${parsed.Lead_Time_Days} game days (day ${character.game_day + parsed.Lead_Time_Days}). Deposit: ${Math.ceil(depositCp / 100)} gp. Balance due on pickup: ${Math.ceil((quotedCp - depositCp) / 100)} gp.]`
  };
});
