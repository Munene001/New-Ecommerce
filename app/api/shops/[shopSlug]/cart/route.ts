
import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { RowDataPacket } from 'mysql2';
import { discountPriceSql, LIVE_PROMO_JOIN_SQL, POS_PROMO_JOIN_SQL } from '@/lib/pricing';

interface ShopRow extends RowDataPacket {
  shop_id: number;
}

interface SimpleProductRow extends RowDataPacket {
  product_id: number;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
  status: string;
  promotion_name: string | null;
}

interface VariantRow extends RowDataPacket {
  variant_id: number;
  product_id: number;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
  status: string;
  promotion_name: string | null;
}

interface CartItemPayload {
  product_id: number;
  variant_id?: number | null;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ shopSlug: string }> }
) {
  const { shopSlug } = await params;

  try {
    const body = await req.json();
    const items: CartItemPayload[] = body.items || [];
    // The dashboard's Point of Sale sends 'pos': same prices as the order route gives it
    const promoJoin = body.source === 'pos' ? POS_PROMO_JOIN_SQL : LIVE_PROMO_JOIN_SQL;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ products: [], variants: [] });
    }

    // 1. Resolve Shop
    const [shopRows] = await pool.query<ShopRow[]>(
      'SELECT shop_id FROM shops WHERE shop_slug = ?',
      [shopSlug]
    );

    if (shopRows.length === 0) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }
    const shopId = shopRows[0].shop_id;

    // 2. Separate Simple Product IDs and Variant IDs
    const simpleProductIds = Array.from(
      new Set(
        items
          .filter((i) => !i.variant_id)
          .map((i) => Number(i.product_id))
          .filter(Boolean)
      )
    );

    const variantIds = Array.from(
      new Set(
        items
          .filter((i) => i.variant_id)
          .map((i) => Number(i.variant_id))
          .filter(Boolean)
      )
    );

    let simpleProducts: SimpleProductRow[] = [];
    let variants: VariantRow[] = [];

    // 3. Batch query simple products
    if (simpleProductIds.length > 0) {
      const placeholders = simpleProductIds.map(() => '?').join(',');
      const [pRows] = await pool.query<SimpleProductRow[]>(
        `SELECT 
          p.product_id, 
          p.price, 
          ${discountPriceSql('p.price', 'p.discount_price')} AS discount_price, 
          p.stock_quantity, 
          p.status,
          CASE WHEN COALESCE(lpp.discount_type, lp.discount_type) IS NOT NULL THEN lp.name END AS promotion_name
         FROM products p
         ${promoJoin}
         WHERE p.shop_id = ? AND p.product_id IN (${placeholders})`,
        [shopId, ...simpleProductIds]
      );
      simpleProducts = pRows;
    }

    // 4. Batch query variant items
    if (variantIds.length > 0) {
      const placeholders = variantIds.map(() => '?').join(',');
      const [vRows] = await pool.query<VariantRow[]>(
        `SELECT 
          pv.variant_id, 
          pv.product_id, 
          pv.price, 
          ${discountPriceSql('pv.price', 'pv.discount_price')} AS discount_price, 
          pv.stock_quantity, 
          p.status,
          CASE WHEN COALESCE(lpp.discount_type, lp.discount_type) IS NOT NULL THEN lp.name END AS promotion_name
         FROM product_variants pv
         JOIN products p ON pv.product_id = p.product_id
         ${promoJoin}
         WHERE p.shop_id = ? AND pv.variant_id IN (${placeholders})`,
        [shopId, ...variantIds]
      );
      variants = vRows;
    }

    return NextResponse.json({
      products: simpleProducts.map((p) => ({
        product_id: p.product_id,
        price: Number(p.price),
        discount_price: p.discount_price !== null ? Number(p.discount_price) : null,
        stock_quantity: p.stock_quantity,
        in_stock: p.stock_quantity > 0 && p.status === 'published',
        is_published: p.status === 'published',
        promotion_name: p.promotion_name,
      })),
      variants: variants.map((v) => ({
        variant_id: v.variant_id,
        product_id: v.product_id,
        price: Number(v.price),
        discount_price: v.discount_price !== null ? Number(v.discount_price) : null,
        stock_quantity: v.stock_quantity,
        in_stock: v.stock_quantity > 0 && v.status === 'published',
        is_published: v.status === 'published',
        promotion_name: v.promotion_name,
      })),
    });
  } catch (error) {
    console.error('Cart verification error:', error);
    return NextResponse.json(
      { error: 'Failed to verify cart items' },
      { status: 500 }
    );
  }
}