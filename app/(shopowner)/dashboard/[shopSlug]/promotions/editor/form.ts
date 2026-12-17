// The promotion editor's form: its values, checks and what is sent to the API. No React here, so
// it can be tested (form.test.ts). Each section of the page edits a part of PromotionForm.
import { CHRISTMAS, PromotionTheme } from '@/lib/promotions';
import { priceFor } from '@/lib/pricing';
import type { DiscountType, Promotion } from '../hooks/usePromotions';

/** Where the promotion's delivery comes from. 'copy' and 'new' differ only in how the list starts. */
export type DeliveryMode = 'normal' | 'copy' | 'new';
export type OwnZonesMode = Exclude<DeliveryMode, 'normal'>;

export interface NormalZone {
  tier_id: number;
  tier_name: string;
  fee: number;
}

export interface ZoneRow {
  key: string; // React key
  tierId: number | null; // set once saved
  name: string;
  fee: string; // as typed
  normalFee: number | null; // the normal zone's fee, to compare with
}

/** A shop product as GET /api/shopowner/promotions/products gives it. */
export interface ShopProduct {
  product_id: number;
  product_name: string;
  product_type: 'simple' | 'variable';
  status: string;
  image: string | null;
  linked: boolean;
  own_discount: { type: DiscountType; value: number } | null;
  regular_min: number;
  regular_max: number;
  current_min: number; // what it sells at without the promotion
  current_max: number;
}

/** A product in the promotion, with its own discount (type null = the promotion's). */
export interface ProductPick {
  productId: number;
  type: DiscountType | null;
  value: string; // as typed
}

export interface PromotionForm {
  name: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
  theme: PromotionTheme;
  ownColor: boolean; // a colour other than the shop's (only with theme 'none')
  themeColor: string;
  message: string;
  hasDiscount: boolean;
  discountType: DiscountType;
  discountValue: string;
  applyInPos: boolean;
  products: ProductPick[];
  deliveryMode: DeliveryMode;
  /** Both lists are kept, so switching between the choices loses nothing */
  zones: Record<OwnZonesMode, ZoneRow[]>;
}

/** Messages by field; a zone's are 'zone:<key>:name' and 'zone:<key>:fee', a product's 'product:<id>'. */
export type FormErrors = Record<string, string>;

let keys = 0;
export function newZone(zone: Partial<ZoneRow> = {}): ZoneRow {
  return { key: `z${++keys}`, tierId: null, name: '', fee: '', normalFee: null, ...zone };
}

export function copyNormalZones(normal: NormalZone[]): ZoneRow[] {
  return normal.map((z) => newZone({ name: z.tier_name, fee: String(z.fee), normalFee: z.fee }));
}

export function formFrom(
  promotion: Promotion | null, normal: NormalZone[], products: ShopProduct[] = [],
  shopColor = '#000000'
): PromotionForm {
  const normalFees = new Map(normal.map((z) => [z.tier_name.toLowerCase(), z.fee]));
  const saved = (promotion?.delivery_zones ?? []).map((z) => newZone({
    tierId: z.tier_id, name: z.tier_name, fee: String(z.fee),
    normalFee: normalFees.get(z.tier_name.toLowerCase()) ?? null,
  }));
  // Which choice made the saved list isn't stored: it shows as a copy when it shares a name
  const savedMode: OwnZonesMode = saved.some((z) => z.normalFee !== null) ? 'copy' : 'new';

  // The shop's colour, unless the promotion was given another
  const themeColor = promotion?.theme === 'none' ? promotion.theme_color : shopColor;

  return {
    name: promotion?.name ?? '',
    startsAt: promotion?.starts_at ?? '',
    endsAt: promotion?.ends_at ?? '',
    active: promotion ? promotion.status === 'active' : true,
    theme: promotion?.theme ?? 'none',
    ownColor: themeColor.toLowerCase() !== shopColor.toLowerCase(),
    themeColor,
    message: promotion?.message ?? '',
    hasDiscount: !!promotion?.discount_type,
    discountType: promotion?.discount_type ?? 'percent',
    discountValue: promotion?.discount_value ? String(promotion.discount_value) : '',
    applyInPos: promotion?.apply_in_pos ?? true,
    products: products.filter((p) => p.linked).map((p) => ({
      productId: p.product_id, type: p.own_discount?.type ?? null, value: p.own_discount ? String(p.own_discount.value) : '',
    })),
    deliveryMode: saved.length ? savedMode : 'normal',
    zones: {
      copy: saved.length && savedMode === 'copy' ? saved : copyNormalZones(normal),
      new: saved.length && savedMode === 'new' ? saved : [newZone()],
    },
  };
}

/** The promotion's own zones as the form has them now ([] = normal zones). */
export function ownZones(form: PromotionForm): ZoneRow[] {
  return form.deliveryMode === 'normal' ? [] : form.zones[form.deliveryMode];
}

/** What a product costs during the promotion, as the form is now (the rule is lib/pricing.ts's). */
export function promotionPrices(product: ShopProduct, pick: ProductPick | null, form: PromotionForm) {
  const own = pick?.type ? { type: pick.type, value: pick.value } : null;
  const discount = own ?? (form.hasDiscount ? { type: form.discountType, value: form.discountValue } : null);
  const fields = discount
    ? { live_promotion_id: 1, live_discount_type: discount.type, live_discount_value: discount.value }
    : {};
  return {
    min: priceFor(product.current_min, null, fields).unitPrice,
    max: priceFor(product.current_max, null, fields).unitPrice,
  };
}

/** The body for POST/PUT /api/shopowner/promotions. */
export function toPayload(form: PromotionForm) {
  return {
    name: form.name.trim(),
    startsAt: form.startsAt || null,
    endsAt: form.endsAt,
    status: form.active ? 'active' : 'inactive',
    theme: form.theme,
    // A preset theme has its own colours; the colour is only chosen for Custom
    themeColor: form.theme === 'christmas' ? CHRISTMAS.bg : form.themeColor,
    message: form.message.trim() || null,
    discountType: form.hasDiscount ? form.discountType : null,
    discountValue: form.hasDiscount ? Number(form.discountValue) : null,
    applyInPos: form.applyInPos,
    // By id, so taking a product out and putting it back is not a change
    products: [...form.products].sort((a, b) => a.productId - b.productId).map((p) => ({
      productId: p.productId, discountType: p.type, discountValue: p.type ? Number(p.value) : null,
    })),
    deliveryZones: ownZones(form).map((z) => ({ tierId: z.tierId, name: z.name.trim(), fee: z.fee.trim() })),
  };
}

export function isDirty(form: PromotionForm, saved: PromotionForm): boolean {
  return JSON.stringify(toPayload(form)) !== JSON.stringify(toPayload(saved));
}

/** True when saving deletes every zone the promotion has now (worth a confirmation). */
export function dropsSavedZones(form: PromotionForm, saved: PromotionForm): boolean {
  const before = ownZones(saved).filter((z) => z.tierId !== null);
  const kept = new Set(ownZones(form).map((z) => z.tierId));
  return before.length > 0 && !before.some((z) => kept.has(z.tierId));
}

/** The same checks as the server's, shown next to the field. {} = fine. */
export function checkForm(form: PromotionForm, products: ShopProduct[] = []): FormErrors {
  const errors: FormErrors = {};
  if (!form.name.trim()) errors.name = 'Give the promotion a name';
  if (!form.endsAt) errors.endsAt = 'Choose when it ends';
  else if (form.startsAt && form.endsAt <= form.startsAt) errors.endsAt = 'It must end after it starts';

  if (form.theme === 'none' && !/^#[0-9A-Fa-f]{6}$/.test(form.themeColor)) {
    errors.themeColor = 'Use a colour like #1D4ED8';
  }

  if (form.hasDiscount) {
    const value = Number(form.discountValue);
    if (!(value > 0)) errors.discountValue = 'Enter the discount';
    else if (form.discountType === 'percent' && value >= 100) errors.discountValue = 'Must be less than 100%';
  }

  const byId = new Map(products.map((p) => [p.product_id, p]));
  for (const pick of form.products) {
    const value = Number(pick.type ? pick.value : form.discountValue);
    const type = pick.type ?? (form.hasDiscount ? form.discountType : null);
    const price = byId.get(pick.productId)?.current_min;
    if (pick.type && !(value > 0)) errors[`product:${pick.productId}`] = 'Enter its discount';
    else if (pick.type === 'percent' && value >= 100) errors[`product:${pick.productId}`] = 'Must be less than 100%';
    else if (type === 'amount_off' && price !== undefined && value >= price) {
      errors[`product:${pick.productId}`] = `KSh ${value.toLocaleString()} off is too much: it sells at KSh ${price.toLocaleString()}`;
    }
  }

  if (form.deliveryMode !== 'normal') {
    const zones = ownZones(form);
    if (!zones.length) errors.zones = 'Add at least one zone, or keep your normal zones';
    const names = new Set<string>();
    for (const z of zones) {
      const name = z.name.trim().toLowerCase();
      if (!name) errors[`zone:${z.key}:name`] = 'Name this zone';
      else if (names.has(name)) errors[`zone:${z.key}:name`] = 'This name is used twice';
      names.add(name);
      const fee = z.fee.trim() === '' ? NaN : Number(z.fee);
      if (!Number.isFinite(fee) || fee < 0) errors[`zone:${z.key}:fee`] = 'Enter a fee (0 = free)';
      else if (fee > 1_000_000) errors[`zone:${z.key}:fee`] = 'This fee is too high';
    }
  }
  return errors;
}
