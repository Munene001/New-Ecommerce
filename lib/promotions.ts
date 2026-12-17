// lib/promotions.ts
//
// Promotion input checks and SQL shared by the promotions routes. Dates are Nairobi wall-clock
// time, exchanged as 'YYYY-MM-DDTHH:MM' (what <input type="datetime-local"> gives) and stored in
// DATETIME columns. See lib/pricing.ts for how a live promotion prices a product.

import { NAIROBI_NOW_SQL, DiscountType, nairobiNow, promotionLiveSql } from './pricing';

export type PromotionTheme = 'none' | 'christmas';
export const PROMOTION_THEMES: PromotionTheme[] = ['none', 'christmas'];

export interface PromotionInput {
  name: string;
  slug: string;
  description: string | null;
  startsAt: string | null; // 'YYYY-MM-DD HH:MM:SS' (Nairobi), null = starts at once
  endsAt: string; // 'YYYY-MM-DD HH:MM:SS' (Nairobi)
  status: 'active' | 'inactive';
  themeColor: string;
  discountType: DiscountType | null; // null = no discount (theme only)
  discountValue: number | null;
  applyInPos: boolean; // its prices are used in Point of Sale too
  theme: PromotionTheme;
  message: string | null;
}

/** "Christmas Sale!" → "christmas-sale" ("promotion" when nothing is left). */
export function slugify(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'promotion';
}

const HEX = /^#[0-9A-Fa-f]{6}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATETIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2})?$/;

/** 'YYYY-MM-DDTHH:MM' or 'YYYY-MM-DD HH:MM[:SS]' → 'YYYY-MM-DD HH:MM:00', or null if invalid. */
export function toSqlDateTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = value.trim().match(DATETIME);
  if (!m) return null;
  const s = `${m[1]} ${m[2]}:00`;
  // Reject impossible dates such as 2026-02-31
  const d = new Date(`${m[1]}T${m[2]}:00Z`);
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 16).replace('T', ' ') !== s.slice(0, 16)) return null;
  return s;
}

/** Checks a discount; returns an error message or null. */
export function checkDiscount(type: unknown, value: unknown, allowNone = true): string | null {
  if (type === null || type === undefined || type === '') {
    return allowNone ? null : 'Discount type is required';
  }
  if (type !== 'percent' && type !== 'amount_off') return 'Discount type must be percent or amount_off';
  const v = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(v) || v <= 0) {
    return 'Discount must be greater than 0';
  }
  if (type === 'percent' && v >= 100) return 'A percent discount must be less than 100';
  return null;
}

/**
 * Validates a full promotion (after merging an update onto the stored row).
 * Returns { input } or { error }.
 */
export function validatePromotion(raw: Record<string, unknown>): { input?: PromotionInput; error?: string } {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || name.length > 150) return { error: 'Name is required (at most 150 characters)' };

  // Link name: made from the name when not given (the route keeps it unique in the shop)
  const slug = typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : slugify(name);
  if (slug.length > 100 || !SLUG.test(slug)) {
    return { error: 'Slug must be lowercase letters, numbers and dashes (at most 100 characters)' };
  }

  const description = typeof raw.description === 'string' && raw.description.trim() ? raw.description.trim() : null;

  let startsAt: string | null = null;
  if (raw.startsAt !== null && raw.startsAt !== undefined && raw.startsAt !== '') {
    startsAt = toSqlDateTime(raw.startsAt);
    if (!startsAt) return { error: 'Invalid start date' };
  }
  const endsAt = toSqlDateTime(raw.endsAt);
  if (!endsAt) return { error: 'An end date is required' };
  if (startsAt && endsAt <= startsAt) return { error: 'The end date must be after the start date' };

  const status = raw.status ?? 'inactive';
  if (status !== 'active' && status !== 'inactive') return { error: 'Invalid status' };

  const themeColor = (raw.themeColor as string) || '#111111';
  if (!HEX.test(themeColor)) return { error: 'Theme colour must be #RRGGBB' };

  const discountError = checkDiscount(raw.discountType, raw.discountValue);
  if (discountError) return { error: discountError };
  const discountType = (raw.discountType || null) as DiscountType | null;
  const discountValue = discountType ? Number(raw.discountValue) : null;

  // true/false from the form, 1/0 from the stored row; on unless switched off
  const applyInPos = raw.applyInPos === undefined || raw.applyInPos === null ? true : !!Number(raw.applyInPos);

  const theme = (raw.theme || 'none') as PromotionTheme;
  if (!PROMOTION_THEMES.includes(theme)) return { error: 'Invalid theme' };

  const message = typeof raw.message === 'string' && raw.message.trim() ? raw.message.trim() : null;
  if (message && message.length > 120) return { error: 'Message must be at most 120 characters' };

  return {
    input: {
      name, slug, description, startsAt, endsAt, status, themeColor,
      discountType, discountValue, applyInPos, theme, message,
    },
  };
}

/** Promotion columns for SELECTs, with dates as Nairobi 'YYYY-MM-DDTHH:MM' strings and a state. */
export const PROMOTION_COLUMNS_SQL = `
  pr.promotion_id, pr.shop_id, pr.name, pr.slug, pr.description,
  DATE_FORMAT(pr.starts_at, '%Y-%m-%dT%H:%i') AS starts_at,
  DATE_FORMAT(pr.ends_at, '%Y-%m-%dT%H:%i') AS ends_at,
  pr.status, pr.theme_color, pr.discount_type, pr.discount_value, pr.apply_in_pos, pr.theme, pr.message,
  CASE
    WHEN pr.ends_at <= ${NAIROBI_NOW_SQL} THEN 'ended'
    WHEN pr.status = 'inactive' THEN 'off'
    WHEN pr.starts_at IS NOT NULL AND pr.starts_at > ${NAIROBI_NOW_SQL} THEN 'scheduled'
    ELSE 'live'
  END AS state`;

// ---------------------------------------------------------------------------------------------
// Storefront: live promotions and the festive theme
// ---------------------------------------------------------------------------------------------

/** A product in a promotion card's carousel. */
export interface LivePromotionProduct {
  id: number;
  name: string;
  slug: string;
  isVariable: boolean; // prices are "from" (lowest variant)
  image: string | null;
  regularPrice: number | null;
  promoPrice: number | null;
  stock: number; // total across variants for a variable product
}

/** A live promotion as the storefront gets it with the shop data. */
export interface LivePromotion {
  id: number;
  name: string;
  slug: string;
  message: string | null;
  description: string | null;
  themeColor: string;
  theme: PromotionTheme;
  discountType: DiscountType | null;
  discountValue: number | null;
  endsAt: string; // Nairobi 'YYYY-MM-DDTHH:MM'
  productCount: number;
  /** Largest saving among its products (whole percent, rounded down), or null */
  maxPercentOff: number | null;
  /** First products, for the card's carousel */
  products: LivePromotionProduct[];
}

/** WHERE condition: promotion `pr` is live now. */
export const PROMOTION_LIVE_SQL = promotionLiveSql('pr');

interface ThemeableShop {
  secondaryColor: string;
  headerMessage?: string | null;
  livePromotions?: LivePromotion[];
}

/**
 * The decorated themes offered in the dashboard form. Without one ('none') a promotion has one
 * colour: the shop's, or a different one the owner picks. A new theme (Valentine's, Black Friday...) = a value in PromotionTheme (and the
 * column's ENUM), its palette in promotionPalette, its decorations, and a card here.
 */
export const THEME_PRESETS: { id: PromotionTheme; label: string; icon: string; blurb: string }[] = [
  { id: 'christmas', label: 'Christmas', icon: '🎄', blurb: 'Green, red and gold, with snow and bells' },
];

/**
 * A custom promotion's message (or name) goes in the top message bar; the shop's colours stay.
 * While a themed promotion is live, the shop wears it: the top strip shows its message and the
 * shop's secondary colour becomes the theme's main colour (Christmas: green), with its accent
 * (Christmas: red) for small touches. Applied once, where the shop data is loaded, so the header
 * components need no changes. Only one themed promotion can be on at a time.
 */
export function applyLiveTheme<T extends ThemeableShop>(
  shop: T
): T & { activeTheme: PromotionTheme; themeAccent: string | null } {
  const themed = shop.livePromotions?.find((p) => p.theme !== 'none');
  if (!themed) {
    const custom = shop.livePromotions?.[0];
    return {
      ...shop,
      ...(custom ? { headerMessage: custom.message || custom.name } : {}),
      activeTheme: 'none',
      themeAccent: null,
    };
  }
  const palette = promotionPalette(themed);
  return {
    ...shop,
    secondaryColor: palette.bg,
    headerMessage: themed.message || themed.name,
    activeTheme: themed.theme,
    themeAccent: palette.accent,
  };
}

/** The colour a promotion shows in (dashboard dots, links): the theme's for themed ones. */
export function promotionColor(p: { theme?: string | null; themeColor?: string | null }): string {
  return p.theme === 'christmas' ? CHRISTMAS.bg : (p.themeColor || '#111111');
}

/** "Up to 35% off" from the most discounted product, or null. */
export function upToLabel(p: Pick<LivePromotion, 'maxPercentOff'>): string | null {
  return p.maxPercentOff ? `Up to ${p.maxPercentOff}% off` : null;
}

/** "20% off", "KSh 200 off", or null. */
export function liveDiscountLabel(p: Pick<LivePromotion, 'discountType' | 'discountValue'>): string | null {
  if (!p.discountType || !p.discountValue) return null;
  return p.discountType === 'percent'
    ? `${Number(p.discountValue)}% off`
    : `KSh ${Number(p.discountValue).toLocaleString()} off`;
}

// ---------------------------------------------------------------------------------------------
// Look of a promotion on the storefront
// ---------------------------------------------------------------------------------------------

export interface PromotionPalette {
  bg: string; // card background
  text: string; // text on bg
  accent: string; // badges ("Up to X% off")
  accentText: string;
  soft: string; // image backdrop, dots
  highlight: string; // small bright details (countdown digits, "View all")
  highlightText: string;
}

/** Black or white, whichever reads better on `hex`. */
export function readableTextOn(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (!Number.isFinite(n)) return '#FFFFFF';
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111111' : '#FFFFFF';
}

/** The Christmas palette, balanced: pine green base, holly red accents, gold details, snow white. */
export const CHRISTMAS: PromotionPalette = {
  bg: '#14532D', text: '#FFFFFF', accent: '#B91C1C', accentText: '#FFFFFF', soft: '#F0FDF4',
  highlight: '#E8B923', highlightText: '#14532D',
};

/** Christmas: mostly green, with red accents. Others: the promotion's own colour. */
export function promotionPalette(p: Pick<LivePromotion, 'theme' | 'themeColor'>): PromotionPalette {
  if (p.theme === 'christmas') return CHRISTMAS;
  const text = readableTextOn(p.themeColor);
  return {
    bg: p.themeColor, text, accent: text, accentText: p.themeColor, soft: '#F3F4F6',
    highlight: text, highlightText: p.themeColor,
  };
}

/** Live countdown with seconds until a Nairobi 'YYYY-MM-DDTHH:MM': "2d 04:12:09", "04:12:09"; null once ended. */
export function countdownLabel(endsAt: string, now: Date): string | null {
  const end = new Date(`${endsAt}:00Z`).getTime(); // Nairobi wall clock, compared with nairobiNow()
  const total = Math.floor((end - nairobiNow(now).getTime()) / 1000);
  if (total <= 0) return null;
  const d = Math.floor(total / 86400);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hms = `${pad(Math.floor((total % 86400) / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  return d > 0 ? `${d}d ${hms}` : hms;
}
