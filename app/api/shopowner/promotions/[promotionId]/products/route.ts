// app/api/shopowner/promotions/[promotionId]/products/route.ts
//
// Products in a promotion.
//   GET    ?shopId=          linked products (regular → promotion price) and products that can be added
//   POST   { shopId, productIds, discountType?, discountValue? }   link (clears their own sale prices)
//   PATCH  { shopId, productId, discountType, discountValue }     set or clear a product's own discount
//   DELETE ?shopId=&productId=                                    unlink (back to regular price)
//
// One discount per product: linking clears discount_price on the product and all its variants.
// One promotion per product: products.promotion_id; a product in another promotion that hasn't
// ended can't be linked.
import { NextRequest, NextResponse } from 'next/server';
import { verifyShopAccess } from '@/lib/role/helper';
import pool from '@/lib/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { PoolConnection } from 'mysql2/promise';
import { NAIROBI_NOW_SQL, priceFor, DiscountType } from '@/lib/pricing';
import { checkDiscount } from '@/lib/promotions';

interface PromotionRow extends RowDataPacket {
  promotion_id: number;
  name: string;
  discount_type: DiscountType | null;
  discount_value: string | null;
  has_ended: number;
}

interface ProductRow extends RowDataPacket {
  product_id: number;
  product_name: string;
  product_type: 'simple' | 'variable';
  status: string;
  price: string;
  discount_price: string | null;
  min_price: string | null;
  max_price: string | null;
  own_discount_count: number;
  promotion_id: number | null;
  promo_discount_type: DiscountType | null;
  promo_discount_value: string | null;
  other_promotion_name: string | null;
  primary_image_id: number | null;
}

async function getPromotion(promotionId: number, shopId: number, connection?: PoolConnection) {
  const db = connection ?? pool;
  const [rows] = await db.query<PromotionRow[]>(
    `SELECT promotion_id, name, discount_type, discount_value,
            (ends_at <= ${NAIROBI_NOW_SQL}) AS has_ended
     FROM promotions WHERE promotion_id = ? AND shop_id = ?`,
    [promotionId, shopId]
  );
  return rows.length ? rows[0] : null;
}

// Products of a shop with what the picker and the linked list need.
const PRODUCT_SELECT_SQL = `
  SELECT p.product_id, p.product_name, p.product_type, p.status, p.price, p.discount_price,
         CASE WHEN p.product_type = 'variable'
              THEN (SELECT MIN(pv.price) FROM product_variants pv WHERE pv.product_id = p.product_id)
              ELSE p.price END AS min_price,
         CASE WHEN p.product_type = 'variable'
              THEN (SELECT MAX(pv.price) FROM product_variants pv WHERE pv.product_id = p.product_id)
              ELSE p.price END AS max_price,
         (CASE WHEN p.discount_price > 0 THEN 1 ELSE 0 END)
           + (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.product_id AND pv.discount_price > 0)
           AS own_discount_count,
         p.promotion_id, p.promo_discount_type, p.promo_discount_value,
         op.name AS other_promotion_name,
         (SELECT pi.image_id FROM product_images pi WHERE pi.product_id = p.product_id
          ORDER BY pi.is_primary DESC, pi.created_at DESC LIMIT 1) AS primary_image_id
  FROM products p
  LEFT JOIN promotions op
    ON op.promotion_id = p.promotion_id AND op.ends_at > ${NAIROBI_NOW_SQL}`;

function priceRange(row: ProductRow, discount: { type: DiscountType; value: number } | null) {
  const fields = discount
    ? { live_promotion_id: 1, live_discount_type: discount.type, live_discount_value: discount.value }
    : {};
  const min = Number(row.min_price ?? row.price);
  const max = Number(row.max_price ?? row.price);
  return {
    regular_min: min,
    regular_max: max,
    promo_min: priceFor(min, null, fields).unitPrice,
    promo_max: priceFor(max, null, fields).unitPrice,
  };
}

function imageUrl(row: ProductRow) {
  return row.primary_image_id
    ? `/api/shopowner/products/${row.product_id}/images/primary?imageId=${row.primary_image_id}&w=200`
    : null;
}

async function readAccess(req: NextRequest, shopId: number, promotionIdParam: string) {
  const promotionId = parseInt(promotionIdParam, 10);
  if (isNaN(promotionId) || !shopId) {
    return { error: NextResponse.json({ error: 'shopId and promotionId required' }, { status: 400 }) };
  }
  const { authorized, response } = await verifyShopAccess(req, shopId);
  if (!authorized) return { error: response };
  return { promotionId };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ promotionId: string }> }) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = parseInt(searchParams.get('shopId') || '', 10);
    const access = await readAccess(req, shopId, (await params).promotionId);
    if (access.error) return access.error;
    const promotionId = access.promotionId!;

    const promotion = await getPromotion(promotionId, shopId);
    if (!promotion) return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });

    const [rows] = await pool.query<ProductRow[]>(
      `${PRODUCT_SELECT_SQL} WHERE p.shop_id = ? ORDER BY p.product_name`,
      [shopId]
    );

    const promoDiscount = promotion.discount_type
      ? { type: promotion.discount_type, value: Number(promotion.discount_value) }
      : null;

    const linked = rows
      .filter((r) => r.promotion_id === promotionId)
      .map((r) => {
        const own = r.promo_discount_type
          ? { type: r.promo_discount_type, value: Number(r.promo_discount_value) }
          : null;
        return {
          product_id: r.product_id,
          product_name: r.product_name,
          product_type: r.product_type,
          status: r.status,
          image: imageUrl(r),
          own_discount: own,
          ...priceRange(r, own ?? promoDiscount),
        };
      });

    // Only published products can be added (drafts aren't on the shop)
    const candidates = rows
      .filter((r) => r.promotion_id !== promotionId && r.status === 'published')
      .map((r) => ({
        product_id: r.product_id,
        product_name: r.product_name,
        product_type: r.product_type,
        status: r.status,
        image: imageUrl(r),
        // Set when the product is in another promotion that hasn't ended: it can't be added.
        in_other_promotion: r.other_promotion_name,
        // Its own sale price, which linking will remove
        has_sale_price: Number(r.own_discount_count) > 0,
        sale_price: r.product_type === 'simple' && Number(r.discount_price) > 0 ? Number(r.discount_price) : null,
        ...priceRange(r, promoDiscount),
      }));

    return NextResponse.json({ success: true, linked, candidates });
  } catch (error) {
    console.error('[Promotions] products GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}

/** The lowest price among the products (and their variants) that `value` KSh off would reach 0 at. */
async function amountOffTooLarge(
  connection: PoolConnection, shopId: number, productIds: number[], value: number
): Promise<string | null> {
  const placeholders = productIds.map(() => '?').join(',');
  const [rows] = await connection.query<ProductRow[]>(
    `${PRODUCT_SELECT_SQL} WHERE p.shop_id = ? AND p.product_id IN (${placeholders})`,
    [shopId, ...productIds]
  );
  const tooCheap = rows.find((r) => Number(r.min_price ?? r.price) <= value);
  return tooCheap
    ? `KSh ${value} off is not less than the price of "${tooCheap.product_name}" (KSh ${Number(tooCheap.min_price ?? tooCheap.price)}).`
    : null;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ promotionId: string }> }) {
  let body: { shopId?: number; productIds?: unknown; discountType?: unknown; discountValue?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const shopId = Number(body.shopId);
  const access = await readAccess(req, shopId, (await params).promotionId);
  if (access.error) return access.error;
  const promotionId = access.promotionId!;

  const productIds = Array.isArray(body.productIds)
    ? [...new Set(body.productIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : [];
  if (!productIds.length) return NextResponse.json({ error: 'productIds required' }, { status: 400 });

  const ownType = body.discountType || null;
  const discountError = checkDiscount(ownType, body.discountValue);
  if (discountError) return NextResponse.json({ error: discountError }, { status: 400 });
  const ownValue = ownType ? Number(body.discountValue) : null;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const promotion = await getPromotion(promotionId, shopId, connection);
    if (!promotion) {
      await connection.rollback();
      return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });
    }
    if (promotion.has_ended) {
      await connection.rollback();
      return NextResponse.json({ error: 'This promotion has ended' }, { status: 409 });
    }

    const placeholders = productIds.map(() => '?').join(',');
    const [products] = await connection.query<ProductRow[]>(
      `SELECT p.product_id, p.product_name, p.status, p.promotion_id, op.name AS other_promotion_name
       FROM products p
       LEFT JOIN promotions op ON op.promotion_id = p.promotion_id AND op.ends_at > ${NAIROBI_NOW_SQL}
       WHERE p.shop_id = ? AND p.product_id IN (${placeholders})
       FOR UPDATE`,
      [shopId, ...productIds]
    );
    if (products.length !== productIds.length) {
      await connection.rollback();
      return NextResponse.json({ error: 'One or more products not found' }, { status: 404 });
    }
    const draft = products.find((p) => p.status !== 'published');
    if (draft) {
      await connection.rollback();
      return NextResponse.json(
        { error: `"${draft.product_name}" is not published. Publish it before adding it to a promotion.` },
        { status: 400 }
      );
    }
    const busy = products.find((p) => p.other_promotion_name && p.promotion_id !== promotionId);
    if (busy) {
      await connection.rollback();
      return NextResponse.json(
        { error: `"${busy.product_name}" is already in the promotion "${busy.other_promotion_name}".` },
        { status: 409 }
      );
    }

    // An amount off must leave every product (and variant) above 0
    const effectiveType = ownType ?? promotion.discount_type;
    const effectiveValue = ownType ? ownValue : Number(promotion.discount_value);
    if (effectiveType === 'amount_off' && effectiveValue) {
      const tooLarge = await amountOffTooLarge(connection, shopId, productIds, effectiveValue);
      if (tooLarge) {
        await connection.rollback();
        return NextResponse.json({ error: tooLarge }, { status: 400 });
      }
    }

    // One discount per product: their own sale prices go
    await connection.query<ResultSetHeader>(
      `UPDATE product_variants pv JOIN products p ON p.product_id = pv.product_id
       SET pv.discount_price = NULL
       WHERE p.shop_id = ? AND p.product_id IN (${placeholders})`,
      [shopId, ...productIds]
    );
    await connection.query<ResultSetHeader>(
      `UPDATE products
       SET promotion_id = ?, discount_price = NULL, promo_discount_type = ?, promo_discount_value = ?
       WHERE shop_id = ? AND product_id IN (${placeholders})`,
      [promotionId, ownType, ownValue, shopId, ...productIds]
    );

    await connection.commit();
    return NextResponse.json({ success: true, linked: productIds.length });
  } catch (error) {
    await connection.rollback();
    console.error('[Promotions] products POST error:', error);
    return NextResponse.json({ error: 'Failed to add products' }, { status: 500 });
  } finally {
    connection.release();
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ promotionId: string }> }) {
  let body: { shopId?: number; productId?: unknown; discountType?: unknown; discountValue?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const shopId = Number(body.shopId);
  const access = await readAccess(req, shopId, (await params).promotionId);
  if (access.error) return access.error;
  const promotionId = access.promotionId!;

  const productId = Number(body.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: 'productId required' }, { status: 400 });
  }

  // null type = use the promotion's discount again
  const ownType = body.discountType || null;
  const discountError = checkDiscount(ownType, body.discountValue);
  if (discountError) return NextResponse.json({ error: discountError }, { status: 400 });
  const ownValue = ownType ? Number(body.discountValue) : null;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const promotion = await getPromotion(promotionId, shopId, connection);
    if (!promotion) {
      await connection.rollback();
      return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });
    }

    const effectiveType = ownType ?? promotion.discount_type;
    const effectiveValue = ownType ? ownValue : Number(promotion.discount_value);
    if (effectiveType === 'amount_off' && effectiveValue) {
      const tooLarge = await amountOffTooLarge(connection, shopId, [productId], effectiveValue);
      if (tooLarge) {
        await connection.rollback();
        return NextResponse.json({ error: tooLarge }, { status: 400 });
      }
    }

    const [result] = await connection.query<ResultSetHeader>(
      `UPDATE products SET promo_discount_type = ?, promo_discount_value = ?
       WHERE product_id = ? AND shop_id = ? AND promotion_id = ?`,
      [ownType, ownValue, productId, shopId, promotionId]
    );
    if (result.affectedRows === 0) {
      await connection.rollback();
      return NextResponse.json({ error: 'Product is not in this promotion' }, { status: 404 });
    }

    await connection.commit();
    return NextResponse.json({ success: true });
  } catch (error) {
    await connection.rollback();
    console.error('[Promotions] products PATCH error:', error);
    return NextResponse.json({ error: 'Failed to update the discount' }, { status: 500 });
  } finally {
    connection.release();
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ promotionId: string }> }) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = parseInt(searchParams.get('shopId') || '', 10);
    const access = await readAccess(req, shopId, (await params).promotionId);
    if (access.error) return access.error;
    const promotionId = access.promotionId!;

    const productId = parseInt(searchParams.get('productId') || '', 10);
    if (isNaN(productId)) return NextResponse.json({ error: 'productId required' }, { status: 400 });

    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE products SET promotion_id = NULL, promo_discount_type = NULL, promo_discount_value = NULL
       WHERE product_id = ? AND shop_id = ? AND promotion_id = ?`,
      [productId, shopId, promotionId]
    );
    if (result.affectedRows === 0) {
      return NextResponse.json({ error: 'Product is not in this promotion' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Promotions] products DELETE error:', error);
    return NextResponse.json({ error: 'Failed to remove the product' }, { status: 500 });
  }
}
