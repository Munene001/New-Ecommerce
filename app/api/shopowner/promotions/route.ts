// app/api/shopowner/promotions/route.ts
//
// A shop's promotions: list, read, create, update, delete. Products are linked through
// ./[promotionId]/products. Rules: plan/10-current-app-work.md section 2; pricing: lib/pricing.ts.
import { NextRequest, NextResponse } from 'next/server';
import { verifyShopAccess } from '@/lib/role/helper';
import pool from '@/lib/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { validatePromotion, PromotionInput, PROMOTION_COLUMNS_SQL } from '@/lib/promotions';
import { NAIROBI_NOW_SQL } from '@/lib/pricing';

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
  theme: 'none' | 'christmas';
  message: string | null;
  state: 'live' | 'scheduled' | 'off' | 'ended';
  product_count: number;
  sales_count: number;
}

interface NameRow extends RowDataPacket {
  name: string;
}

interface PriceCheckRow extends RowDataPacket {
  product_name: string;
  min_price: string;
}

interface CountRow extends RowDataPacket {
  count: number;
}

const SELECT_SQL = `
  SELECT ${PROMOTION_COLUMNS_SQL},
         (SELECT COUNT(*) FROM products p WHERE p.promotion_id = pr.promotion_id) AS product_count,
         (SELECT COUNT(*) FROM order_items oi WHERE oi.promotion_id = pr.promotion_id) AS sales_count
  FROM promotions pr`;

function formatRow(row: PromotionRow) {
  return {
    ...row,
    discount_value: row.discount_value !== null ? Number(row.discount_value) : null,
    product_count: Number(row.product_count),
    sales_count: Number(row.sales_count),
  };
}

/**
 * Checks that need the database. Returns an error message or null.
 * - Only one promotion may be on at a time in a shop: no two switched-on promotions with
 *   overlapping dates (ended ones don't count; no start date = from now).
 * - An amount off must be less than the lowest price of every linked product using it.
 */
async function checkAgainstShop(shopId: number, input: PromotionInput, promotionId: number | null): Promise<string | null> {
  if (input.status === 'active') {
    const [rows] = await pool.query<NameRow[]>(
      `SELECT name FROM promotions
       WHERE shop_id = ? AND status = 'active'
         AND promotion_id <> ?
         AND ends_at > ${NAIROBI_NOW_SQL}
         AND COALESCE(starts_at, '1000-01-01') < ?
         AND ends_at > COALESCE(?, ${NAIROBI_NOW_SQL})
       LIMIT 1`,
      [shopId, promotionId ?? 0, input.endsAt, input.startsAt]
    );
    if (rows.length) {
      return `"${rows[0].name}" is on during these dates. Only one promotion can run at a time: ` +
        `change the dates, or turn "${rows[0].name}" off first.`;
    }
  }

  if (promotionId && input.discountType === 'amount_off' && input.discountValue) {
    const [rows] = await pool.query<PriceCheckRow[]>(
      `SELECT p.product_name,
              CASE WHEN p.product_type = 'variable'
                   THEN (SELECT MIN(pv.price) FROM product_variants pv WHERE pv.product_id = p.product_id)
                   ELSE p.price END AS min_price
       FROM products p
       WHERE p.promotion_id = ? AND p.shop_id = ? AND p.promo_discount_type IS NULL
       HAVING min_price <= ?
       LIMIT 1`,
      [promotionId, shopId, input.discountValue]
    );
    if (rows.length) {
      return `KSh ${input.discountValue} off is not less than the price of "${rows[0].product_name}" (KSh ${Number(rows[0].min_price)}).`;
    }
  }
  return null;
}

function toParams(input: PromotionInput) {
  return [
    input.name, input.slug, input.description, input.startsAt, input.endsAt, input.status,
    input.themeColor, input.discountType, input.discountValue, input.theme, input.message,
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
      return NextResponse.json({ success: true, promotion: formatRow(rows[0]) });
    }

    const [rows] = await pool.query<PromotionRow[]>(
      `${SELECT_SQL} WHERE pr.shop_id = ? ORDER BY pr.created_at DESC`,
      [shopId]
    );
    return NextResponse.json({ success: true, promotions: rows.map(formatRow) });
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

    const shopError = await checkAgainstShop(shopId, input, null);
    if (shopError) return NextResponse.json({ error: shopError }, { status: 409 });

    // The form doesn't ask for a link name: keep the one made from the name unique in the shop
    if (!body.slug) input.slug = await uniqueSlug(shopId, input.slug);

    try {
      const [result] = await pool.query<ResultSetHeader>(
        `INSERT INTO promotions
           (name, slug, description, starts_at, ends_at, status, theme_color,
            discount_type, discount_value, theme, message, shop_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...toParams(input), shopId]
      );
      return NextResponse.json({ success: true, promotion_id: result.insertId }, { status: 201 });
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
        return NextResponse.json({ error: 'A promotion with this slug already exists in this shop' }, { status: 409 });
      }
      throw err;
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
  discountValue: 'discount_value', theme: 'theme', message: 'message',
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

    const shopError = await checkAgainstShop(shopId, input, idNum);
    if (shopError) return NextResponse.json({ error: shopError }, { status: 409 });

    try {
      await pool.query<ResultSetHeader>(
        `UPDATE promotions
         SET name = ?, slug = ?, description = ?, starts_at = ?, ends_at = ?, status = ?,
             theme_color = ?, discount_type = ?, discount_value = ?, theme = ?, message = ?
         WHERE promotion_id = ? AND shop_id = ?`,
        [...toParams(input), idNum, shopId]
      );
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
        return NextResponse.json({ error: 'A promotion with this slug already exists in this shop' }, { status: 409 });
      }
      throw err;
    }

    return NextResponse.json({ success: true, promotion_id: idNum });
  } catch (error) {
    console.error('[Promotions] PUT error:', error);
    return NextResponse.json({ error: 'Failed to update promotion' }, { status: 500 });
  }
}

// A promotion that has sales can't be deleted (reports keep it); switch it off instead.
// Deleting one without sales returns its products to their regular price.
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

    await connection.query<ResultSetHeader>(
      `UPDATE products SET promotion_id = NULL, promo_discount_type = NULL, promo_discount_value = NULL
       WHERE promotion_id = ? AND shop_id = ?`,
      [idNum, shopId]
    );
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
