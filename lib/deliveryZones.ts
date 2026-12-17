// lib/deliveryZones.ts
//
// Server-only: the one rule for a shop's delivery zones (delivery_tiers), used by checkout's zone
// list and by the order route.
//
//   live promotion with its own zones → only those zones
//   otherwise                         → the shop's normal zones (promotion_id IS NULL)
//   delivery switched off             → none
//
// A promotion's zones are saved with the promotion (validateZones, saveZones).
// The names and fees are whatever the shop owner typed. "Live" is the same as for prices
// (lib/promotions.ts).
import pool from './db';
import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { PoolConnection } from 'mysql2/promise';
import { PROMOTION_LIVE_SQL } from './promotions';

export interface DeliveryZone {
  tier_id: number;
  shop_id: number;
  promotion_id: number | null; // null = a normal zone
  tier_name: string;
  fee: number;
  created_at: string;
  updated_at: string;
}

interface DeliveryZoneRow extends RowDataPacket, Omit<DeliveryZone, 'fee'> {
  fee: string | number; // DECIMAL comes back as a string
}

const COLUMNS_SQL = `
  dt.tier_id, dt.shop_id, dt.promotion_id, dt.tier_name, dt.fee, dt.created_at, dt.updated_at`;

const toZone = (row: DeliveryZoneRow): DeliveryZone => ({ ...row, fee: Number(row.fee) || 0 });

/** The shop's normal zones, cheapest first (dashboard delivery settings). */
export async function loadNormalZones(shopId: number): Promise<DeliveryZone[]> {
  const [rows] = await pool.query<DeliveryZoneRow[]>(
    `SELECT ${COLUMNS_SQL}
     FROM delivery_tiers dt
     WHERE dt.shop_id = ? AND dt.promotion_id IS NULL
     ORDER BY dt.fee ASC, dt.tier_id ASC`,
    [shopId]
  );
  return rows.map(toZone);
}

/** The zones a customer can choose right now, cheapest first. Empty when delivery is off. */
export async function loadZonesInForce(shopId: number): Promise<DeliveryZone[]> {
  // The subquery gives the live promotion that has zones, or NULL; `<=>` also matches NULL with
  // NULL, so no such promotion means the normal zones.
  const [rows] = await pool.query<DeliveryZoneRow[]>(
    `SELECT ${COLUMNS_SQL}
     FROM delivery_tiers dt
     JOIN shops s ON s.shop_id = dt.shop_id AND COALESCE(s.delivery_enabled, 1) <> 0
     WHERE dt.shop_id = ?
       AND dt.promotion_id <=> (
         SELECT pr.promotion_id
         FROM promotions pr
         WHERE pr.shop_id = ? AND ${PROMOTION_LIVE_SQL}
           AND EXISTS (SELECT 1 FROM delivery_tiers z WHERE z.promotion_id = pr.promotion_id)
         ORDER BY pr.ends_at ASC, pr.promotion_id ASC
         LIMIT 1
       )
     ORDER BY dt.fee ASC, dt.tier_id ASC`,
    [shopId, shopId]
  );
  return rows.map(toZone);
}

export type DeliveryChoice =
  | { valid: true; fee: number; zoneName: string | null }
  | { valid: false; reason: 'changed' | 'missing' };

/**
 * The fee and name of the zone chosen at checkout, read from the database. Refused when
 *   - the zone isn't in force now, or its fee isn't the one the customer saw ('changed': its
 *     promotion started or ended, or the shop owner edited or deleted it);
 *   - no zone was chosen although the shop has some ('missing').
 * A shop without zones takes orders with no fee; the seller confirms it after the order.
 */
export async function resolveDeliveryChoice(
  shopId: number, tierId: number | null, seenFee?: number | null
): Promise<DeliveryChoice> {
  const zones = await loadZonesInForce(shopId);
  if (!tierId) {
    return zones.length ? { valid: false, reason: 'missing' } : { valid: true, fee: 0, zoneName: null };
  }
  const zone = zones.find((z) => z.tier_id === Number(tierId));
  // The seen fee only guards against a surprise; what is charged always comes from the database
  const surprise = typeof seenFee === 'number' && seenFee !== zone?.fee;
  return zone && !surprise
    ? { valid: true, fee: zone.fee, zoneName: zone.tier_name }
    : { valid: false, reason: 'changed' };
}

// ---------------------------------------------------------------------------------------------
// A promotion's own zones (dashboard)
// ---------------------------------------------------------------------------------------------

/** A zone as the promotion form sends it: with its id when it already exists. */
export interface ZoneInput {
  tierId: number | null;
  name: string;
  fee: number;
}

const MAX_ZONES = 50;
const MAX_FEE = 1_000_000;

/** Checks the form's list ([] = use the normal zones). Returns { zones } or { error }. */
export function validateZones(raw: unknown): { zones?: ZoneInput[]; error?: string } {
  if (!Array.isArray(raw)) return { error: 'Delivery zones must be a list' };
  if (raw.length > MAX_ZONES) return { error: `At most ${MAX_ZONES} delivery zones` };

  const zones: ZoneInput[] = [];
  const names = new Set<string>();
  const ids = new Set<number>();
  for (const item of raw) {
    const z = (item ?? {}) as Record<string, unknown>;

    const name = typeof z.name === 'string' ? z.name.trim() : '';
    if (!name) return { error: 'Every delivery zone needs a name' };
    if (name.length > 100) return { error: 'A delivery zone name can have at most 100 characters' };
    if (names.has(name.toLowerCase())) return { error: `There are two delivery zones named "${name}"` };
    names.add(name.toLowerCase());

    // An empty fee is a mistake, not free delivery: free is an explicit 0
    const typed = typeof z.fee === 'number' || (typeof z.fee === 'string' && z.fee.trim() !== '');
    const fee = typed ? Number(z.fee) : NaN;
    if (!Number.isFinite(fee) || fee < 0 || fee > MAX_FEE) {
      return { error: `Enter a delivery fee for "${name}" (0 for free)` };
    }

    let tierId: number | null = null;
    if (z.tierId !== null && z.tierId !== undefined) {
      tierId = Number(z.tierId);
      if (!Number.isInteger(tierId) || tierId <= 0 || ids.has(tierId)) return { error: 'Invalid delivery zone' };
      ids.add(tierId);
    }
    zones.push({ tierId, name, fee: Math.round(fee * 100) / 100 });
  }
  return { zones };
}

/**
 * Makes `zones` the promotion's zones, inside the caller's transaction: existing ones are updated
 * (keeping their id, so an open checkout still works), new ones added, the rest deleted. The
 * caller has checked that the promotion is the shop's. Returns an error message or null; on an
 * error nothing was written.
 */
export async function saveZones(
  connection: PoolConnection, shopId: number, promotionId: number, zones: ZoneInput[]
): Promise<string | null> {
  const [rows] = await connection.query<(RowDataPacket & { tier_id: number })[]>(
    'SELECT tier_id FROM delivery_tiers WHERE promotion_id = ? AND shop_id = ? FOR UPDATE',
    [promotionId, shopId]
  );
  const existing = new Set(rows.map((r) => r.tier_id));
  if (zones.some((z) => z.tierId !== null && !existing.has(z.tierId))) {
    return 'The delivery zones were changed elsewhere. Reopen the promotion and try again.';
  }

  const kept = new Set(zones.map((z) => z.tierId));
  for (const tierId of existing) {
    if (kept.has(tierId)) continue;
    await connection.query<ResultSetHeader>(
      'DELETE FROM delivery_tiers WHERE tier_id = ? AND promotion_id = ? AND shop_id = ?',
      [tierId, promotionId, shopId]
    );
  }
  for (const z of zones) {
    if (z.tierId !== null) {
      await connection.query<ResultSetHeader>(
        'UPDATE delivery_tiers SET tier_name = ?, fee = ? WHERE tier_id = ? AND promotion_id = ? AND shop_id = ?',
        [z.name, z.fee, z.tierId, promotionId, shopId]
      );
    } else {
      await connection.query<ResultSetHeader>(
        'INSERT INTO delivery_tiers (shop_id, promotion_id, tier_name, fee) VALUES (?, ?, ?, ?)',
        [shopId, promotionId, z.name, z.fee]
      );
    }
  }
  return null;
}

/** The shop's promotion zones by promotion, cheapest first (all promotions, or one). */
export async function loadPromotionZones(
  shopId: number, promotionId?: number
): Promise<Map<number, DeliveryZone[]>> {
  const [rows] = await pool.query<DeliveryZoneRow[]>(
    `SELECT ${COLUMNS_SQL}
     FROM delivery_tiers dt
     WHERE dt.shop_id = ? AND ${promotionId ? 'dt.promotion_id = ?' : 'dt.promotion_id IS NOT NULL'}
     ORDER BY dt.fee ASC, dt.tier_id ASC`,
    promotionId ? [shopId, promotionId] : [shopId]
  );
  const zones = new Map<number, DeliveryZone[]>();
  for (const row of rows) {
    const list = zones.get(row.promotion_id!) ?? [];
    list.push(toZone(row));
    zones.set(row.promotion_id!, list);
  }
  return zones;
}
