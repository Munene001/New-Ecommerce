import { describe, it, expect } from 'vitest';
import { applyDiscount, priceFor, nairobiNowString } from './pricing';

const live = (type: 'percent' | 'amount_off', value: number | string, id = 7) => ({
  live_promotion_id: id,
  live_discount_type: type,
  live_discount_value: value,
});

describe('applyDiscount', () => {
  it('takes a percent off and rounds to whole shillings', () => {
    expect(applyDiscount(2000, { type: 'percent', value: 20 })).toBe(1600);
    expect(applyDiscount(1999, { type: 'percent', value: 20 })).toBe(1599); // 1599.2
    expect(applyDiscount(1999, { type: 'percent', value: 15 })).toBe(1699); // 1699.15
  });

  it('takes an amount off', () => {
    expect(applyDiscount(2000, { type: 'amount_off', value: 200 })).toBe(1800);
  });

  it('ignores discounts that are zero, negative, 100% or more, or bring the price below 1', () => {
    expect(applyDiscount(2000, { type: 'percent', value: 0 })).toBeNull();
    expect(applyDiscount(2000, { type: 'percent', value: -5 })).toBeNull();
    expect(applyDiscount(2000, { type: 'percent', value: 100 })).toBeNull();
    expect(applyDiscount(2000, { type: 'amount_off', value: 2000 })).toBeNull();
    expect(applyDiscount(500, { type: 'amount_off', value: 600 })).toBeNull();
    expect(applyDiscount(2000, null)).toBeNull();
  });
});

describe('priceFor', () => {
  it('regular price when there is no discount', () => {
    expect(priceFor(2000, null)).toEqual({ unitPrice: 2000, discountPrice: null, promotionId: null });
  });

  it("the product's own sale price when it is not in a live promotion", () => {
    expect(priceFor('2000.00', '1500.00')).toEqual({ unitPrice: 1500, discountPrice: 1500, promotionId: null });
  });

  it('a discount_price of 0 counts as none', () => {
    expect(priceFor(2000, 0).unitPrice).toBe(2000);
  });

  it('the promotion price while the promotion is live', () => {
    expect(priceFor(2000, null, live('percent', '20.00'))).toEqual({
      unitPrice: 1600, discountPrice: 1600, promotionId: 7,
    });
  });

  it("goes on top of the product's own discount price", () => {
    expect(priceFor(1000, 800, live('percent', 10)).unitPrice).toBe(720);
    expect(priceFor('1000.00', '800.00', live('amount_off', '100.00')).unitPrice).toBe(700);
  });

  it('never raises a price: without a usable discount, the discount price stays', () => {
    const none = { live_promotion_id: 7, live_discount_type: null, live_discount_value: null };
    expect(priceFor(1000, 800, none)).toEqual({ unitPrice: 800, discountPrice: 800, promotionId: null });
    // 900 off: fine for 1000, but not for the 800 it sells at
    expect(priceFor(1000, 800, live('amount_off', 900)).unitPrice).toBe(800);
  });

  it('applies the same discount to each variant price', () => {
    const promo = live('percent', 20);
    expect(priceFor(1000, null, promo).unitPrice).toBe(800);
    expect(priceFor(1200, null, promo).unitPrice).toBe(960);
  });

  it('a promotion with no discount (theme only) leaves the price alone', () => {
    expect(priceFor(2000, null, { live_promotion_id: 7, live_discount_type: null, live_discount_value: null }))
      .toEqual({ unitPrice: 2000, discountPrice: null, promotionId: null });
  });

  it('an amount off larger than a variant price is ignored for that variant', () => {
    const promo = live('amount_off', 600);
    expect(priceFor(2000, null, promo).unitPrice).toBe(1400);
    expect(priceFor(500, null, promo)).toEqual({ unitPrice: 500, discountPrice: null, promotionId: null });
  });

  it('no live promotion → no promotion price, even with discount fields', () => {
    expect(priceFor(2000, null, { live_promotion_id: null, live_discount_type: 'percent', live_discount_value: 20 }).unitPrice)
      .toBe(2000);
  });
});

describe('nairobiNowString', () => {
  it('is UTC+3', () => {
    expect(nairobiNowString(new Date('2026-12-24T22:30:00Z'))).toBe('2026-12-25 01:30:00');
  });
});
