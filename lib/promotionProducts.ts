// lib/promotionProducts.ts
//
// Server-only: the products of a promotion. They are saved with the promotion, as a full list, in
// its transaction (app/api/shopowner/promotions). Linking never touches a product's discount_price:
// the promotion's discount goes on top of it (lib/pricing.ts).
import pool from './db';
import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { PoolConnection } from 'mysql2/promise';
import { currentPriceSql, DiscountType, NAIROBI_NOW_SQL } from './pricing';
import { checkDiscount } from './promotions';

/** A product as the promotion form sends it, with its own discount (null = the promotion's). */
export interface ProductInput {
  productId: number;
  discountType: DiscountType | null;
  discountValue: number | null;
}

const MAX_PRODUCTS = 2000;

/** Checks the form's list ([] = no products). Returns { products } or { error }. */
export function validateProducts(raw: unknown): { products?: ProductInput[]; error?: string } {
  if (!Array.isArray(raw)) return { error: 'Products must be a list' };
  if (raw.length > MAX_PRODUCTS) return { error: `At most ${MAX_PRODUCTS} products in a promotion` };
  const products: ProductInput[] = [];
  const seen = new Set<number>();
  for (const item of raw) {
    const p = (item ?? {}) as Record<string, unknown>;
    const productId = Number(p.productId);
    if (!Number.isInteger(productId) || productId <= 0 || seen.has(productId)) return { error: 'Invalid product' };
    seen.add(productId);
    const error = checkDiscount(p.discountType, p.discountValue);
    if (error) return { error };
    const discountType = (p.discountType || null) as DiscountType | null;
    products.push({ productId, discountType, discountValue: discountType ? Number(p.discountValue) : null });
  }
  return { products };
}

interface LinkRow extends RowDataPacket {
  product_id: number;
  product_name: string;
  status: string;
  linked_id: number | null; // null = not in this promotion
  discount_type: DiscountType | null; // its own discount in this promotion
  discount_value: string | null;
}

/**
 * Makes `products` the promotion's products, inside the caller's transaction (which has checked
 * that the promotion is the shop's, and locked the shop). Only what changed is written. A product
 * may be in other promotions too: only one is ever on at a time. Added products must be published,
 * and can't join an ended promotion. Returns an error message (the caller rolls back) or null.
 */
export async function saveProducts(
  connection: PoolConnection, shopId: number, promotionId: number, products: ProductInput[]
): Promise<string | null> {
  const wanted = new Map(products.map((p) => [p.productId, p]));
  const [rows] = await connection.query<LinkRow[]>(
    `SELECT p.product_id, p.product_name, p.status, pp.product_id AS linked_id, pp.discount_type, pp.discount_value
     FROM products p
     LEFT JOIN promotion_products pp ON pp.product_id = p.product_id AND pp.promotion_id = ?
     WHERE p.shop_id = ? AND (pp.product_id IS NOT NULL OR p.product_id IN (?))`,
    [promotionId, shopId, products.length ? [...wanted.keys()] : [0]]
  );
  const found = new Set(rows.map((r) => r.product_id));
  if (products.some((p) => !found.has(p.productId))) {
    return 'One of the products no longer exists. Reload the page and try again.';
  }

  const removed = rows.filter((r) => !wanted.has(r.product_id));
  const added = rows.filter((r) => wanted.has(r.product_id) && r.linked_id === null);

  if (added.length) {
    const [ended] = await connection.query<RowDataPacket[]>(
      `SELECT 1 FROM promotions WHERE promotion_id = ? AND ends_at <= ${NAIROBI_NOW_SQL}`,
      [promotionId]
    );
    if (ended.length) return 'This promotion has ended. Change its end date to add products.';
  }
  const draft = added.find((r) => r.status !== 'published');
  if (draft) return `"${draft.product_name}" is not published. Publish it before adding it to a promotion.`;

  if (removed.length) {
    await connection.query<ResultSetHeader>(
      'DELETE FROM promotion_products WHERE promotion_id = ? AND product_id IN (?)',
      [promotionId, removed.map((r) => r.product_id)]
    );
  }
  const changed = rows.flatMap((r) => {
    const p = wanted.get(r.product_id);
    if (!p) return [];
    const value = r.discount_value === null ? null : Number(r.discount_value);
    const same = r.linked_id !== null && r.discount_type === p.discountType && value === p.discountValue;
    return same ? [] : [[promotionId, p.productId, p.discountType, p.discountValue]];
  });
  if (changed.length) {
    await connection.query<ResultSetHeader>(
      `INSERT INTO promotion_products (promotion_id, product_id, discount_type, discount_value)
       VALUES ? AS sent
       ON DUPLICATE KEY UPDATE discount_type = sent.discount_type, discount_value = sent.discount_value`,
      [changed]
    );
  }
  return null;
}

// Lowest and highest of a product's regular prices, and of the prices it sells at without a promotion
const range = (fn: 'MIN' | 'MAX', variant: string, simple: string) => `
  CASE WHEN p.product_type = 'variable'
       THEN (SELECT ${fn}(${variant}) FROM product_variants pv WHERE pv.product_id = p.product_id)
       ELSE ${simple} END`;
const CURRENT_P = currentPriceSql('p.price', 'p.discount_price');
const CURRENT_PV = currentPriceSql('pv.price', 'pv.discount_price');

/**
 * An amount off must be less than the lowest current price of every product it applies to. Run it
 * after the promotion and its products are written, in the same transaction. An error, or null.
 */
export async function checkAmountsOff(
  connection: PoolConnection, shopId: number, promotionId: number
): Promise<string | null> {
  const [rows] = await connection.query<(RowDataPacket & { product_name: string; min_current: string; off: string })[]>(
    `SELECT * FROM (
       SELECT p.product_name, ${range('MIN', CURRENT_PV, CURRENT_P)} AS min_current,
              CASE WHEN pp.discount_type IS NULL
                   THEN (CASE WHEN pr.discount_type = 'amount_off' THEN pr.discount_value END)
                   ELSE (CASE WHEN pp.discount_type = 'amount_off' THEN pp.discount_value END) END AS off
       FROM promotion_products pp
       JOIN promotions pr ON pr.promotion_id = pp.promotion_id
       JOIN products p ON p.product_id = pp.product_id
       WHERE pp.promotion_id = ? AND p.shop_id = ?
     ) x WHERE x.off >= x.min_current LIMIT 1`,
    [promotionId, shopId]
  );
  return rows.length
    ? `KSh ${Number(rows[0].off)} off is not less than the price of "${rows[0].product_name}" (KSh ${Number(rows[0].min_current)}).`
    : null;
}

interface ShopProductRow extends LinkRow {
  product_type: 'simple' | 'variable';
  regular_min: string | null;
  regular_max: string | null;
  current_min: string | null;
  current_max: string | null;
  primary_image_id: number | null;
}

/**
 * The shop's products for the promotion form: those in the promotion (null = a new one), and the
 * published ones that could be added.
 */
export async function loadShopProducts(shopId: number, promotionId: number | null) {
  const [rows] = await pool.query<ShopProductRow[]>(
    `SELECT p.product_id, p.product_name, p.product_type, p.status,
            pp.product_id AS linked_id, pp.discount_type, pp.discount_value,
            ${range('MIN', 'pv.price', 'p.price')} AS regular_min,
            ${range('MAX', 'pv.price', 'p.price')} AS regular_max,
            ${range('MIN', CURRENT_PV, CURRENT_P)} AS current_min,
            ${range('MAX', CURRENT_PV, CURRENT_P)} AS current_max,
            (SELECT pi.image_id FROM product_images pi WHERE pi.product_id = p.product_id
             ORDER BY pi.is_primary DESC, pi.created_at DESC LIMIT 1) AS primary_image_id
     FROM products p
     LEFT JOIN promotion_products pp ON pp.product_id = p.product_id AND pp.promotion_id = ?
     WHERE p.shop_id = ? AND (p.status = 'published' OR pp.product_id IS NOT NULL)
     ORDER BY p.product_name, p.product_id`,
    [promotionId ?? 0, shopId]
  );
  return rows.map((r) => {
    const linked = r.linked_id !== null;
    return {
      product_id: r.product_id,
      product_name: r.product_name,
      product_type: r.product_type,
      status: r.status,
      image: r.primary_image_id
        ? `/api/shopowner/products/${r.product_id}/images/primary?imageId=${r.primary_image_id}&w=200`
        : null,
      linked,
      own_discount: r.discount_type
        ? { type: r.discount_type, value: Number(r.discount_value) }
        : null,
      regular_min: Number(r.regular_min ?? 0),
      regular_max: Number(r.regular_max ?? 0),
      current_min: Number(r.current_min ?? 0), // what it sells at without the promotion
      current_max: Number(r.current_max ?? 0),
    };
  });
}

/**
 * The promotion to show for a product in the dashboard, as a subquery giving its id: the live one,
 * else the next one switched on, else one that is off. Ended ones don't count. Needs products `p`.
 */
export const SHOWN_PROMOTION_ID_SQL = `(
  SELECT sp.promotion_id
  FROM promotion_products spp
  JOIN promotions sp ON sp.promotion_id = spp.promotion_id
  WHERE spp.product_id = p.product_id AND sp.ends_at > ${NAIROBI_NOW_SQL}
  ORDER BY (sp.status = 'active') DESC, sp.starts_at IS NOT NULL, sp.starts_at ASC, sp.ends_at ASC, sp.promotion_id ASC
  LIMIT 1
)`;
