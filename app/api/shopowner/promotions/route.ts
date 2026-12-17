// app/api/shopowner/promotions/route.ts
//
// A shop's promotions: list, read, create, update, delete. Saved with the promotion, in one
// transaction, each as the full list (left out = no change):
//   products       [{ productId, discountType?, discountValue? }] (its own discount, if any)
//   deliveryZones  [{ tierId?, name, fee }] ([] = the normal zones)
// Rules: plan/10-current-app-work.md section 2; pricing: lib/pricing.ts.
import { NextRequest, NextResponse } from 'next/server';
import { verifyShopAccess } from '@/lib/role/helper';
import pool from '@/lib/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { PoolConnection } from 'mysql2/promise';
import { validatePromotion, PromotionInput, PROMOTION_COLUMNS_SQL } from '@/lib/promotions';
import { NAIROBI_NOW_SQL } from '@/lib/pricing';
import { DeliveryZone, loadPromotionZones, saveZones, validateZones } from '@/lib/deliveryZones';
import { checkAmountsOff, saveProducts, validateProducts } from '@/lib/promotionProducts';

interface PromotionRow extends RowDataPacket {
  promotion_id: number;
  shop_id: number;
  name: string;
  slug: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string;
  status: 'active' | 'inactive';
  theme_color: string;
  discount_type: 'percent' | 'amount_off' | null;
  discount_value: string | null;
  apply_in_pos: number;
  theme: 'none' | 'christmas';
  message: string | null;
  state: 'live' | 'scheduled' | 'off' | 'ended';
  product_count: number;
  sales_count: number;
}

interface NameRow extends RowDataPacket {
  name: string;
}

interface CountRow extends RowDataPacket {
  count: number;
}

const SELECT_SQL = `
  SELECT ${PROMOTION_COLUMNS_SQL},
         (SELECT COUNT(*) FROM promotion_products pp WHERE pp.promotion_id = pr.promotion_id) AS product_count,
         (SELECT COUNT(*) FROM order_items oi WHERE oi.promotion_id = pr.promotion_id) AS sales_count
  FROM promotions pr`;

function formatRow(row: PromotionRow, zones: DeliveryZone[] = []) {
  return {
    ...row,
    delivery_zones: zones.map((z) => ({ tier_id: z.tier_id, tier_name: z.tier_name, fee: z.fee })),
    discount_value: row.discount_value !== null ? Number(row.discount_value) : null,
    apply_in_pos: !!row.apply_in_pos,
    product_count: Number(row.product_count),
    sales_count: Number(row.sales_count),
  };
}

/**
 * Only one promotion may be on at a time in a shop: no two switched-on promotions with
 * overlapping dates (ended ones don't count; no start date = from now). An error message or null.
 * Run it first in the saving transaction: it locks the shop, so two saves at once can't both pass.
 */
async function checkOverlap(connection: PoolConnection, shopId: number, input: PromotionInput, promotionId: number | null): Promise<string | null> {
  await connection.query('SELECT shop_id FROM shops WHERE shop_id = ? FOR UPDATE', [shopId]);
  if (input.status === 'active') {
    const [rows] = await connection.query<NameRow[]>(
      `SELECT name FROM promotions
       WHERE shop_id = ? AND status = 'active'
         AND promotion_id <> ?
         AND ends_at > ${NAIROBI_NOW_SQL}
         AND ? > ${NAIROBI_NOW_SQL}
         AND COALESCE(starts_at, '1000-01-01') < ?
         AND ends_at > COALESCE(?, ${NAIROBI_NOW_SQL})
       LIMIT 1`,
      [shopId, promotionId ?? 0, input.endsAt, input.endsAt, input.startsAt]
    );
    if (rows.length) {
      return `"${rows[0].name}" is on during these dates. Only one promotion can run at a time: ` +
        `change the dates, or turn "${rows[0].name}" off first.`;
    }
  }
  return null;
}

function toParams(input: PromotionInput) {
  return [
    input.name, input.slug, input.description, input.startsAt, input.endsAt, input.status,
    input.themeColor, input.discountType, input.discountValue, input.applyInPos ? 1 : 0,
    input.theme, input.message,
  ];
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = parseInt(searchParams.get('shopId') || '', 10);
    if (isNaN(shopId)) return NextResponse.json({ error: 'shopId required' }, { status: 400 });

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    const id = searchParams.get('id');
    if (id) {
      const idNum = parseInt(id, 10);
      if (isNaN(idNum)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

      const [rows] = await pool.query<PromotionRow[]>(
        `${SELECT_SQL} WHERE pr.promotion_id = ? AND pr.shop_id = ?`,
        [idNum, shopId]
      );
      if (!rows.length) return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });
      const zones = await loadPromotionZones(shopId, idNum);
      return NextResponse.json({ success: true, promotion: formatRow(rows[0], zones.get(idNum)) });
    }

    const [rows] = await pool.query<PromotionRow[]>(
      `${SELECT_SQL} WHERE pr.shop_id = ? ORDER BY pr.created_at DESC`,
      [shopId]
    );
    const zones = await loadPromotionZones(shopId);
    return NextResponse.json({
      success: true,
      promotions: rows.map((r) => formatRow(r, zones.get(r.promotion_id))),
    });
  } catch (error) {
    console.error('[Promotions] GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch promotions' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const shopId = Number(body.shopId);
    if (!shopId) return NextResponse.json({ error: 'shopId required' }, { status: 400 });

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    const { input, error } = validatePromotion(body);
    if (!input) return NextResponse.json({ error }, { status: 400 });
    const { zones, error: zonesError } = validateZones(body.deliveryZones ?? []);
    if (!zones) return NextResponse.json({ error: zonesError }, { status: 400 });
    const { products, error: productsError } = validateProducts(body.products ?? []);
    if (!products) return NextResponse.json({ error: productsError }, { status: 400 });

    // The form doesn't ask for a link name: keep the one made from the name unique in the shop
    if (!body.slug) input.slug = await uniqueSlug(shopId, input.slug);

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const overlap = await checkOverlap(connection, shopId, input, null);
      if (overlap) {
        await connection.rollback();
        return NextResponse.json({ error: overlap }, { status: 409 });
      }
      const [result] = await connection.query<ResultSetHeader>(
        `INSERT INTO promotions
           (name, slug, description, starts_at, ends_at, status, theme_color,
            discount_type, discount_value, apply_in_pos, theme, message, shop_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...toParams(input), shopId]
      );
      const saveError =
        (await saveZones(connection, shopId, result.insertId, zones)) ??
        (await saveProducts(connection, shopId, result.insertId, products)) ??
        (await checkAmountsOff(connection, shopId, result.insertId));
      if (saveError) {
        await connection.rollback();
        return NextResponse.json({ error: saveError }, { status: 409 });
      }
      await connection.commit();
      return NextResponse.json({ success: true, promotion_id: result.insertId }, { status: 201 });
    } catch (err) {
      await connection.rollback();
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
        return NextResponse.json({ error: 'A promotion with this slug already exists in this shop' }, { status: 409 });
      }
      throw err;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('[Promotions] POST error:', error);
    return NextResponse.json({ error: 'Failed to create promotion' }, { status: 500 });
  }
}

/** `base`, or `base-2`, `base-3`... whichever is free in the shop. */
async function uniqueSlug(shopId: number, base: string): Promise<string> {
  const [rows] = await pool.query<(RowDataPacket & { slug: string })[]>(
    `SELECT slug FROM promotions WHERE shop_id = ? AND (slug = ? OR slug LIKE ?)`,
    [shopId, base, `${base}-%`]
  );
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

// Fields a PUT may change (body key → column in the stored row, read as PromotionRow)
const UPDATABLE: Record<string, keyof PromotionRow> = {
  name: 'name', slug: 'slug', description: 'description', startsAt: 'starts_at', endsAt: 'ends_at',
  status: 'status', themeColor: 'theme_color', discountType: 'discount_type',
  discountValue: 'discount_value', applyInPos: 'apply_in_pos', theme: 'theme', message: 'message',
};

export async function PUT(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idNum = parseInt(searchParams.get('id') || '', 10);
    if (isNaN(idNum)) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const body = await req.json();
    const shopId = Number(body.shopId);
    if (!shopId) return NextResponse.json({ error: 'shopId required' }, { status: 400 });

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    const [rows] = await pool.query<PromotionRow[]>(
      `${SELECT_SQL} WHERE pr.promotion_id = ? AND pr.shop_id = ?`,
      [idNum, shopId]
    );
    if (!rows.length) return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });

    // Merge: a key sent in the body replaces the stored value (null clears it); others are kept.
    const merged: Record<string, unknown> = {};
    for (const [key, column] of Object.entries(UPDATABLE)) {
      merged[key] = key in body ? body[key] : rows[0][column];
    }
    if ('discountType' in body && !body.discountType) merged.discountValue = null;

    const { input, error } = validatePromotion(merged);
    if (!input) return NextResponse.json({ error }, { status: 400 });
    const zonesSent = body.deliveryZones !== undefined;
    const { zones, error: zonesError } = validateZones(zonesSent ? body.deliveryZones : []);
    if (!zones) return NextResponse.json({ error: zonesError }, { status: 400 });
    const productsSent = body.products !== undefined;
    const { products, error: productsError } = validateProducts(productsSent ? body.products : []);
    if (!products) return NextResponse.json({ error: productsError }, { status: 400 });
    // Not on a plain on/off switch: that must always work
    const discountsSent = productsSent || 'discountType' in body || 'discountValue' in body;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const overlap = await checkOverlap(connection, shopId, input, idNum);
      if (overlap) {
        await connection.rollback();
        return NextResponse.json({ error: overlap }, { status: 409 });
      }
      await connection.query<ResultSetHeader>(
        `UPDATE promotions
         SET name = ?, slug = ?, description = ?, starts_at = ?, ends_at = ?, status = ?,
             theme_color = ?, discount_type = ?, discount_value = ?, apply_in_pos = ?,
             theme = ?, message = ?
         WHERE promotion_id = ? AND shop_id = ?`,
        [...toParams(input), idNum, shopId]
      );
      const saveError =
        (zonesSent ? await saveZones(connection, shopId, idNum, zones) : null) ??
        (productsSent ? await saveProducts(connection, shopId, idNum, products) : null) ??
        (discountsSent ? await checkAmountsOff(connection, shopId, idNum) : null);
      if (saveError) {
        await connection.rollback();
        return NextResponse.json({ error: saveError }, { status: 409 });
      }
      await connection.commit();
    } catch (err) {
      await connection.rollback();
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
        return NextResponse.json({ error: 'A promotion with this slug already exists in this shop' }, { status: 409 });
      }
      throw err;
    } finally {
      connection.release();
    }

    return NextResponse.json({ success: true, promotion_id: idNum });
  } catch (error) {
    console.error('[Promotions] PUT error:', error);
    return NextResponse.json({ error: 'Failed to update promotion' }, { status: 500 });
  }
}

// A promotion that has sales can't be deleted (reports keep it); switch it off instead.
export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const shopId = parseInt(searchParams.get('shopId') || '', 10);
  const idNum = parseInt(searchParams.get('id') || '', 10);
  if (isNaN(shopId) || isNaN(idNum)) {
    return NextResponse.json({ error: 'shopId and id required' }, { status: 400 });
  }

  const { authorized, response } = await verifyShopAccess(req, shopId);
  if (!authorized) return response;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [found] = await connection.query<(NameRow & { switched_on: number })[]>(
      `SELECT name, (status = 'active' AND ends_at > ${NAIROBI_NOW_SQL}) AS switched_on
       FROM promotions WHERE promotion_id = ? AND shop_id = ? FOR UPDATE`,
      [idNum, shopId]
    );
    if (!found.length) {
      await connection.rollback();
      return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });
    }
    // Only a promotion that is off or has ended can be deleted
    if (Number(found[0].switched_on) === 1) {
      await connection.rollback();
      return NextResponse.json({ error: 'Turn the promotion off before deleting it.' }, { status: 409 });
    }

    const [sales] = await connection.query<CountRow[]>(
      'SELECT COUNT(*) AS count FROM order_items WHERE promotion_id = ?',
      [idNum]
    );
    if (Number(sales[0].count) > 0) {
      await connection.rollback();
      return NextResponse.json(
        { error: 'This promotion has sales, so it is kept for your reports. Switch it off instead.' },
        { status: 409 }
      );
    }

    // Its product links and delivery zones go with it (CASCADE)
    await connection.query<ResultSetHeader>(
      'DELETE FROM promotions WHERE promotion_id = ? AND shop_id = ?',
      [idNum, shopId]
    );

    await connection.commit();
    return NextResponse.json({ success: true, deleted: idNum });
  } catch (error) {
    await connection.rollback();
    console.error('[Promotions] DELETE error:', error);
    return NextResponse.json({ error: 'Failed to delete promotion' }, { status: 500 });
  } finally {
    connection.release();
  }
}
