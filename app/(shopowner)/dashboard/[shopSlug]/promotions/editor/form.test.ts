import { describe, expect, it } from 'vitest';
import type { Promotion } from '../hooks/usePromotions';
import { checkForm, dropsSavedZones, formFrom, isDirty, newZone, promotionPrices, ShopProduct, toPayload } from './form';

const normal = [{ tier_id: 1, tier_name: 'CBD', fee: 200 }, { tier_id: 2, tier_name: 'Upcountry', fee: 450 }];
const promotion = (zones: Promotion['delivery_zones']): Promotion => ({
  promotion_id: 7, name: 'Free week', slug: 'free-week', description: null, starts_at: null,
  ends_at: '2026-12-27T23:59', status: 'active', state: 'live', theme_color: '#123456',
  discount_type: null, discount_value: null, apply_in_pos: true, theme: 'none', message: null,
  product_count: 0, sales_count: 0, delivery_zones: zones,
});

const product = (id: number, more: Partial<ShopProduct> = {}): ShopProduct => ({
  product_id: id, product_name: `P${id}`, product_type: 'simple', status: 'published', image: null,
  linked: false, own_discount: null,
  regular_min: 1000, regular_max: 1000, current_min: 800, current_max: 800, ...more,
});

describe('promotion form: products', () => {
  const shop = [product(1, { linked: true }), product(2, { linked: true, own_discount: { type: 'percent', value: 25 } }), product(3)];
  const form = { ...formFrom(promotion([]), normal, shop), hasDiscount: true, discountValue: '10' };

  it('sends the linked products with their own discounts', () => {
    expect(toPayload(form).products).toEqual([
      { productId: 1, discountType: null, discountValue: null },
      { productId: 2, discountType: 'percent', discountValue: 25 },
    ]);
  });

  it('the order of products is not a change; adding one is', () => {
    expect(isDirty({ ...form, products: [...form.products].reverse() }, form)).toBe(false);
    expect(isDirty({ ...form, products: [...form.products, { productId: 3, type: null, value: '' }] }, form)).toBe(true);
  });

  it('shows the price during the promotion, from the price it sells at now', () => {
    expect(promotionPrices(shop[0], form.products[0], form).min).toBe(720);
    expect(promotionPrices(shop[1], form.products[1], form).min).toBe(600);
    expect(promotionPrices(shop[0], form.products[0], { ...form, hasDiscount: false }).min).toBe(800);
  });

  it("checks own discounts, and amounts against the product's price", () => {
    expect(checkForm(form, shop)).toEqual({});
    expect(checkForm({ ...form, products: [{ productId: 1, type: 'percent', value: '' }] }, shop)['product:1']).toBeTruthy();
    expect(Object.keys(checkForm({ ...form, discountType: 'amount_off', discountValue: '800' }, shop))).toEqual(['product:1']);
  });
});

describe('promotion form', () => {
  it('a promotion without own zones keeps the normal ones, and starts unchanged', () => {
    const form = formFrom(promotion([]), normal);
    expect(form.deliveryMode).toBe('normal');
    expect(toPayload(form).deliveryZones).toEqual([]);
    expect(isDirty(form, formFrom(promotion([]), normal))).toBe(false);
  });

  it('copies of the normal zones are new zones: the normal ids are never sent', () => {
    const form = { ...formFrom(promotion([]), normal), deliveryMode: 'copy' as const };
    expect(toPayload(form).deliveryZones).toEqual([
      { tierId: null, name: 'CBD', fee: '200' }, { tierId: null, name: 'Upcountry', fee: '450' },
    ]);
  });

  it('saved zones keep their ids, and show the normal fee for the same name', () => {
    const form = formFrom(promotion([{ tier_id: 9, tier_name: 'cbd', fee: 0 }]), normal);
    expect(form.deliveryMode).toBe('copy');
    expect(form.zones.copy[0]).toMatchObject({ tierId: 9, fee: '0', normalFee: 200 });
    expect(formFrom(promotion([{ tier_id: 9, tier_name: 'Free', fee: 0 }]), normal).deliveryMode).toBe('new');
  });

  it('warns only when every saved zone would go', () => {
    const saved = formFrom(promotion([{ tier_id: 9, tier_name: 'Free', fee: 0 }]), normal);
    expect(dropsSavedZones(saved, saved)).toBe(false);
    expect(dropsSavedZones({ ...saved, deliveryMode: 'normal' }, saved)).toBe(true);
    expect(dropsSavedZones({ ...saved, deliveryMode: 'copy' }, saved)).toBe(true);
    expect(dropsSavedZones({ ...saved, name: 'x' }, saved)).toBe(false);
  });

  it('checks zones: name, fee, duplicates, at least one; 0 is a valid fee', () => {
    const base = formFrom(promotion([]), normal);
    const own = (zones: ReturnType<typeof newZone>[]) =>
      Object.keys(checkForm({ ...base, deliveryMode: 'new', zones: { ...base.zones, new: zones } }));
    expect(own([newZone({ name: 'Free up to 300', fee: '0' })])).toEqual([]);
    expect(own([])).toEqual(['zones']);
    expect(own([newZone({ key: 'a' })])).toEqual(['zone:a:name', 'zone:a:fee']);
    expect(own([newZone({ name: 'CBD', fee: '1' }), newZone({ key: 'b', name: 'cbd ', fee: '2' })])).toEqual(['zone:b:name']);
  });

  it('the Point of Sale switch: on for a new promotion, kept when saved off', () => {
    expect(toPayload(formFrom(null, normal)).applyInPos).toBe(true);
    const off = formFrom({ ...promotion([]), apply_in_pos: false }, normal);
    expect(toPayload(off).applyInPos).toBe(false);
    expect(isDirty({ ...off, applyInPos: true }, off)).toBe(true);
  });

  it('checks name, dates and discount', () => {
    const form = formFrom(null, normal, [], '#7C2D12');
    expect(form.theme).toBe('none');
    expect(form.themeColor).toBe('#7C2D12'); // the shop's colour first
    expect(form.ownColor).toBe(false);
    expect(formFrom(promotion([]), normal, [], '#7C2D12')).toMatchObject({ ownColor: true, themeColor: '#123456' });
    expect(Object.keys(checkForm(form))).toEqual(['name', 'endsAt']);
    const ok = { ...form, name: 'A', endsAt: '2026-06-10T00:00' };
    expect(checkForm(ok)).toEqual({});
    expect(checkForm({ ...ok, startsAt: '2026-06-11T00:00' }).endsAt).toBeTruthy();
    expect(checkForm({ ...ok, hasDiscount: true, discountValue: '100' }).discountValue).toBeTruthy();
  });
});
