// lib/promotionsServer.ts
//
// Server-only: loads a shop's live promotions for the storefront (shop data route), with
//   - "up to X% off": the largest saving the promotion itself gives among its published products
//     and their variants, from the price before it (not from a regular price already discounted);
//   - its first products for the promotion strip (image, name, regular → promotion price, stock),
//     in-stock products first.
// Prices come from the same SQL as everywhere else (lib/pricing.ts).
import pool from './db';
import { RowDataPacket } from 'mysql2';
import { currentPriceSql, effectivePriceSql, LIVE_PROMO_JOIN_SQL } from './pricing';
import { LivePromotion, LivePromotionProduct, PROMOTION_LIVE_SQL, PromotionTheme } from './promotions';

/** Products shown in each promotion strip. */
export const CARD_PRODUCTS = 12;

interface PromotionRow extends RowDataPacket {
  promotion_id: number;
  name: string;
  slug: string;
  message: string | null;
  description: string | null;
  theme_color: string;
  theme: PromotionTheme;
  discount_type: 'percent' | 'amount_off' | null;
  discount_value: string | null;
  ends_at: string;
  product_count: number;
}

interface MaxPercentRow extends RowDataPacket {
  promotion_id: number;
  max_pct: string | null;
}

interface CardProductRow extends RowDataPacket {
  promotion_id: number;
  product_id: number;
  product_name: string;
  product_slug: string;
  product_type: 'simple' | 'variable';
  regular_price: string | null;
  promo_price: string | null;
  stock: string | number | null;
  image_version: number | null;
}

/** 'Up to' percent: the largest saving, rounded down so it is never overstated. */
export function toUpToPercent(maxPct: string | number | null): number | null {
  if (maxPct === null || maxPct === undefined) return null;
  const n = Math.floor(Number(maxPct));
  return Number.isFinite(n) && n >= 1 ? n : null;
}

export async function loadLivePromotions(shopId: number): Promise<LivePromotion[]> {
  const [promoRows] = await pool.query<PromotionRow[]>(
    `SELECT pr.promotion_id, pr.name, pr.slug, pr.message, pr.description, pr.theme_color, pr.theme,
            pr.discount_type, pr.discount_value,
            DATE_FORMAT(pr.ends_at, '%Y-%m-%dT%H:%i') AS ends_at,
            (SELECT COUNT(*) FROM promotion_products pp
              JOIN products p ON p.product_id = pp.product_id
              WHERE pp.promotion_id = pr.promotion_id AND p.status = 'published') AS product_count
     FROM promotions pr
     WHERE pr.shop_id = ? AND ${PROMOTION_LIVE_SQL}
     ORDER BY pr.ends_at ASC, pr.promotion_id ASC
     LIMIT 1`, // one live promotion at a time (the dashboard refuses overlaps; this is the backstop)
    [shopId]
  );
  if (!promoRows.length) return [];

  // Largest saving per promotion: simple products and every variant of variable ones
  const [pctRows] = await pool.query<MaxPercentRow[]>(
    `SELECT x.promotion_id, MAX(x.pct) AS max_pct FROM (
       SELECT lp.promotion_id,
              (1 - ${effectivePriceSql('p.price', 'p.discount_price')} / ${currentPriceSql('p.price', 'p.discount_price')}) * 100 AS pct
       FROM products p ${LIVE_PROMO_JOIN_SQL}
       WHERE p.shop_id = ? AND p.status = 'published' AND p.product_type = 'simple'
         AND lp.promotion_id IS NOT NULL AND p.price > 0
       UNION ALL
       SELECT lp.promotion_id,
              (1 - ${effectivePriceSql('pv.price', 'pv.discount_price')} / ${currentPriceSql('pv.price', 'pv.discount_price')}) * 100 AS pct
       FROM product_variants pv
       JOIN products p ON p.product_id = pv.product_id
       ${LIVE_PROMO_JOIN_SQL}
       WHERE p.shop_id = ? AND p.status = 'published' AND p.product_type = 'variable'
         AND lp.promotion_id IS NOT NULL AND pv.price > 0
     ) x
     GROUP BY x.promotion_id`,
    [shopId, shopId]
  );
  const maxPct = new Map(pctRows.map((r) => [r.promotion_id, toUpToPercent(r.max_pct)]));

  // First products of each promotion for the card's carousel (newest first)
  const [cardRows] = await pool.query<CardProductRow[]>(
    `SELECT * FROM (
       SELECT lp.promotion_id, p.product_id, p.product_name, p.product_slug, p.product_type,
              CASE WHEN p.product_type = 'variable'
                   THEN (SELECT MIN(pv.price) FROM product_variants pv WHERE pv.product_id = p.product_id)
                   ELSE p.price END AS regular_price,
              CASE WHEN p.product_type = 'variable'
                   THEN (SELECT MIN(${effectivePriceSql('pv.price', 'pv.discount_price')})
                         FROM product_variants pv WHERE pv.product_id = p.product_id)
                   ELSE ${effectivePriceSql('p.price', 'p.discount_price')} END AS promo_price,
              CASE WHEN p.product_type = 'variable'
                   THEN (SELECT COALESCE(SUM(GREATEST(pv.stock_quantity, 0)), 0)
                         FROM product_variants pv WHERE pv.product_id = p.product_id)
                   ELSE p.stock_quantity END AS stock,
              (SELECT UNIX_TIMESTAMP(COALESCE(pi.updated_at, pi.created_at)) FROM product_images pi
                WHERE pi.product_id = p.product_id ORDER BY pi.is_primary DESC, pi.created_at DESC LIMIT 1)
                AS image_version,
              ROW_NUMBER() OVER (
                PARTITION BY lp.promotion_id
                ORDER BY (CASE WHEN p.product_type = 'variable'
                               THEN EXISTS (SELECT 1 FROM product_variants pv
                                             WHERE pv.product_id = p.product_id AND pv.stock_quantity > 0)
                               ELSE p.stock_quantity > 0 END) DESC,
                         p.updated_at DESC
              ) AS rn
       FROM products p
       ${LIVE_PROMO_JOIN_SQL}
       WHERE p.shop_id = ? AND p.status = 'published' AND lp.promotion_id IS NOT NULL
     ) t
     WHERE t.rn <= ${CARD_PRODUCTS}
     ORDER BY t.promotion_id, t.rn`,
    [shopId]
  );
  const products = new Map<number, LivePromotionProduct[]>();
  for (const r of cardRows) {
    const list = products.get(r.promotion_id) ?? [];
    list.push({
      id: r.product_id,
      name: r.product_name,
      slug: r.product_slug,
      isVariable: r.product_type === 'variable',
      image: r.image_version !== null
        ? `/api/shopowner/products/${r.product_id}/images/primary?w=300&v=${r.image_version}`
        : null,
      regularPrice: r.regular_price !== null ? Number(r.regular_price) : null,
      promoPrice: r.promo_price !== null ? Number(r.promo_price) : null,
      stock: Number(r.stock ?? 0),
    });
    products.set(r.promotion_id, list);
  }

  return promoRows.map((r) => ({
    id: r.promotion_id,
    name: r.name,
    slug: r.slug,
    message: r.message,
    description: r.description,
    themeColor: r.theme_color,
    theme: r.theme,
    discountType: r.discount_type,
    discountValue: r.discount_value !== null ? Number(r.discount_value) : null,
    endsAt: r.ends_at,
    productCount: Number(r.product_count),
    maxPercentOff: maxPct.get(r.promotion_id) ?? null,
    products: products.get(r.promotion_id) ?? [],
  }));
}
