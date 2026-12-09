// lib/pricing.ts
//
// The one price rule, used by every place that prices a product (orders, cart, storefront,
// product pages, POS, promotion page).
//
//   live promotion with a discount  → regular price less the product's own promotion discount,
//                                     else the promotion's discount
//   otherwise                       → discount_price if > 0, else the regular price
//
// A product has either its own discount_price or a promotion, never both (linking a product to a
// promotion clears discount_price on the product and its variants). A product's discount applies
// the same to all its variants. Prices are whole shillings and never below 1: a discount that
// would bring a price to 0 or less is ignored.
//
// "Live" = status 'active' and starts_at <= now < ends_at, with dates stored in Nairobi time.
//
// The SQL fragments below compute the same thing inside a query (for listing, filtering and
// sorting by price). Keep the two in step; lib/pricing.test.ts checks the TypeScript side.

export type DiscountType = 'percent' | 'amount_off';

export interface Discount {
  type: DiscountType;
  value: number;
}

/** Nairobi is UTC+3 all year (no daylight saving). */
const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Now, as a Nairobi wall-clock Date (compare with DATETIME values read from MySQL as Nairobi). */
export function nairobiNow(now: Date = new Date()): Date {
  return new Date(now.getTime() + NAIROBI_OFFSET_MS);
}

/** Nairobi now as 'YYYY-MM-DD HH:MM:SS', for comparing with DATETIME columns in JS. */
export function nairobiNowString(now: Date = new Date()): string {
  return nairobiNow(now).toISOString().slice(0, 19).replace('T', ' ');
}

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Price after a discount, or null when the discount doesn't apply (invalid, or price would be < 1). */
export function applyDiscount(price: number, discount: Discount | null): number | null {
  if (!discount) return null;
  const value = toNumber(discount.value);
  if (value === null || value <= 0) return null;

  let result: number;
  if (discount.type === 'percent') {
    if (value >= 100) return null;
    result = Math.round((price * (100 - value)) / 100);
  } else if (discount.type === 'amount_off') {
    result = Math.round(price - value);
  } else {
    return null;
  }
  return result >= 1 ? result : null;
}

/** The live promotion a product belongs to, as read with LIVE_PROMO_COLUMNS_SQL. */
export interface LivePromotionFields {
  live_promotion_id?: number | null;
  live_discount_type?: DiscountType | null;
  live_discount_value?: number | string | null;
}

/** The discount that applies to a product right now, or null. */
export function liveDiscount(fields: LivePromotionFields): Discount | null {
  if (!fields.live_promotion_id || !fields.live_discount_type) return null;
  const value = toNumber(fields.live_discount_value);
  if (value === null) return null;
  return { type: fields.live_discount_type, value };
}

export interface PriceResult {
  /** What the customer pays for one unit. */
  unitPrice: number;
  /** The discounted price to show, or null when the regular price applies. */
  discountPrice: number | null;
  /** Set when the promotion's price is the one used. */
  promotionId: number | null;
}

/**
 * Price of one unit.
 * @param price          the product's or variant's regular price
 * @param discountPrice  the product's or variant's own discount_price
 * @param promo          the product's live promotion fields (from LIVE_PROMO_COLUMNS_SQL)
 */
export function priceFor(
  price: number | string,
  discountPrice: number | string | null | undefined,
  promo: LivePromotionFields = {},
): PriceResult {
  const regular = toNumber(price) ?? 0;

  const discount = liveDiscount(promo);
  const promoPrice = discount ? applyDiscount(regular, discount) : null;
  if (promoPrice !== null) {
    return { unitPrice: promoPrice, discountPrice: promoPrice, promotionId: Number(promo.live_promotion_id) };
  }

  const own = toNumber(discountPrice);
  if (own !== null && own > 0) {
    return { unitPrice: own, discountPrice: own, promotionId: null };
  }
  return { unitPrice: regular, discountPrice: null, promotionId: null };
}

// ---------------------------------------------------------------------------------------------
// SQL. Every query that uses these needs the products table as `p` and LIVE_PROMO_JOIN_SQL.
// ---------------------------------------------------------------------------------------------

/** Nairobi now inside MySQL (no time-zone tables needed). */
export const NAIROBI_NOW_SQL = '(UTC_TIMESTAMP() + INTERVAL 3 HOUR)';

/** Joins the product's promotion as `lp`, only while it is live. */
export const LIVE_PROMO_JOIN_SQL = `
  LEFT JOIN promotions lp
    ON lp.promotion_id = p.promotion_id
   AND lp.status = 'active'
   AND (lp.starts_at IS NULL OR lp.starts_at <= ${NAIROBI_NOW_SQL})
   AND lp.ends_at > ${NAIROBI_NOW_SQL}`;

/**
 * The discount type and value in force: the product's own, else the promotion's.
 * `products` and `promotions` have different collations (utf8mb4_unicode_ci vs utf8mb4_0900_ai_ci),
 * so the type picked from either is given one explicit collation before it is compared.
 */
const DTYPE = `((CASE WHEN p.promo_discount_type IS NOT NULL THEN p.promo_discount_type ELSE lp.discount_type END) COLLATE utf8mb4_unicode_ci)`;
const DVALUE = `(CASE WHEN p.promo_discount_type IS NOT NULL THEN p.promo_discount_value ELSE lp.discount_value END)`;

/** Columns giving the live promotion's fields, to pass to priceFor() / liveDiscount(). */
export const LIVE_PROMO_COLUMNS_SQL = `
  lp.promotion_id AS live_promotion_id,
  CASE WHEN lp.promotion_id IS NOT NULL THEN ${DTYPE} END AS live_discount_type,
  CASE WHEN lp.promotion_id IS NOT NULL THEN ${DVALUE} END AS live_discount_value,
  lp.name AS live_promotion_name,
  lp.slug AS live_promotion_slug,
  lp.theme_color AS live_promotion_color,
  lp.theme AS live_promotion_theme`;

/** Promotion price of `priceCol`, or NULL when no live discount applies (same rule as applyDiscount). */
function promoPriceSql(priceCol: string): string {
  const raw = `(CASE
      WHEN ${DTYPE} = 'percent' AND ${DVALUE} > 0 AND ${DVALUE} < 100
        THEN ROUND(${priceCol} * (100 - ${DVALUE}) / 100)
      WHEN ${DTYPE} = 'amount_off' AND ${DVALUE} > 0
        THEN ROUND(${priceCol} - ${DVALUE})
    END)`;
  return `(CASE WHEN lp.promotion_id IS NOT NULL AND ${raw} >= 1 THEN ${raw} END)`;
}

/**
 * The discounted price to show (NULL when the regular price applies), for the product (`p.price`,
 * `p.discount_price`) or a variant (`pv.price`, `pv.discount_price`).
 */
export function discountPriceSql(priceCol: string, discountCol: string): string {
  return `COALESCE(${promoPriceSql(priceCol)}, NULLIF(${discountCol}, 0))`;
}

/** What the customer pays for one unit. */
export function effectivePriceSql(priceCol: string, discountCol: string): string {
  return `COALESCE(${discountPriceSql(priceCol, discountCol)}, ${priceCol})`;
}
