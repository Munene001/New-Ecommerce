import { describe, it, expect } from 'vitest';
import {
  validatePromotion, toSqlDateTime, checkDiscount, promotionPalette, readableTextOn,
  applyLiveTheme, promotionColor, LivePromotion, countdownLabel,
} from './promotions';

const base = {
  name: 'Christmas Sale',
  slug: 'christmas-sale',
  startsAt: '2026-12-12T08:00',
  endsAt: '2026-12-26T00:00',
  status: 'active',
  themeColor: '#B91C1C',
  discountType: 'percent',
  discountValue: 20,
  theme: 'christmas',
  message: 'Up to 20% off',
};

describe('toSqlDateTime', () => {
  it('accepts datetime-local and SQL forms', () => {
    expect(toSqlDateTime('2026-12-12T08:00')).toBe('2026-12-12 08:00:00');
    expect(toSqlDateTime('2026-12-12 08:00:30')).toBe('2026-12-12 08:00:00');
  });
  it('rejects bad dates', () => {
    expect(toSqlDateTime('2026-02-31T08:00')).toBeNull();
    expect(toSqlDateTime('12/12/2026')).toBeNull();
    expect(toSqlDateTime(null)).toBeNull();
  });
});

describe('checkDiscount', () => {
  it('allows no discount', () => expect(checkDiscount(null, null)).toBeNull());
  it('needs a positive value', () => expect(checkDiscount('percent', 0)).toMatch(/greater than 0/));
  it('percent below 100', () => expect(checkDiscount('percent', 100)).toMatch(/less than 100/));
  it('amount off any positive value', () => expect(checkDiscount('amount_off', 5000)).toBeNull());
  it('unknown type', () => expect(checkDiscount('free', 10)).toMatch(/percent or amount_off/));
});

describe('validatePromotion', () => {
  it('accepts a full promotion', () => {
    const { input, error } = validatePromotion(base);
    expect(error).toBeUndefined();
    expect(input).toMatchObject({
      startsAt: '2026-12-12 08:00:00', endsAt: '2026-12-26 00:00:00',
      discountType: 'percent', discountValue: 20, theme: 'christmas',
    });
  });

  it('a promotion without a discount (theme only)', () => {
    const { input } = validatePromotion({ ...base, discountType: null, discountValue: 15 });
    expect(input?.discountType).toBeNull();
    expect(input?.discountValue).toBeNull();
  });

  it('needs an end date', () => {
    expect(validatePromotion({ ...base, endsAt: null }).error).toMatch(/end date/);
  });

  it('end after start', () => {
    expect(validatePromotion({ ...base, endsAt: '2026-12-12T08:00' }).error).toMatch(/after the start/);
  });

  it('no start = starts at once', () => {
    expect(validatePromotion({ ...base, startsAt: '' }).input?.startsAt).toBeNull();
  });

  it('slug made from the name when not given', () => {
    expect(validatePromotion({ ...base, slug: undefined }).input?.slug).toBe('christmas-sale');
    expect(validatePromotion({ ...base, slug: '', name: '🎄🎄' }).input?.slug).toBe('promotion');
  });
  it('slug format', () => {
    expect(validatePromotion({ ...base, slug: 'Christmas Sale' }).error).toMatch(/Slug/);
  });

  it('theme and message', () => {
    expect(validatePromotion({ ...base, theme: 'halloween' }).error).toMatch(/theme/);
    expect(validatePromotion({ ...base, message: 'x'.repeat(121) }).error).toMatch(/120/);
  });
});


describe('storefront look', () => {
  it('Christmas is green with red accents; others use their colour', () => {
    expect(promotionPalette({ theme: 'christmas', themeColor: '#B91C1C' }).bg).toBe('#14532D');
    expect(promotionPalette({ theme: 'none', themeColor: '#FFFFFF' }).text).toBe('#111111');
    expect(readableTextOn('#000000')).toBe('#FFFFFF');
  });
});

describe('applyLiveTheme', () => {
  const promo = (over: Partial<LivePromotion>): LivePromotion => ({
    id: 1, name: 'Christmas Sale', slug: 'christmas-sale', message: null, description: null,
    themeColor: '#B91C1C', theme: 'christmas', discountType: 'percent', discountValue: 20,
    endsAt: '2026-12-26T00:00', productCount: 3, maxPercentOff: 20, products: [], ...over,
  });
  const shop = { secondaryColor: '#123456', headerMessage: 'Welcome' };

  it('Christmas: green strip, red accent, promotion message (stored red colour ignored)', () => {
    const t = applyLiveTheme({ ...shop, livePromotions: [promo({ message: 'Merry deals' })] });
    expect(t).toMatchObject({ secondaryColor: '#14532D', themeAccent: '#B91C1C', headerMessage: 'Merry deals', activeTheme: 'christmas' });
    expect(promotionColor({ theme: 'christmas', themeColor: '#B91C1C' })).toBe('#14532D');
  });
  it('custom promotion: its message (or name) in the top bar, shop colours unchanged', () => {
    const t = applyLiveTheme({ ...shop, livePromotions: [promo({ theme: 'none', name: 'Easter Deals' })] });
    expect(t).toMatchObject({ secondaryColor: '#123456', headerMessage: 'Easter Deals', activeTheme: 'none', themeAccent: null });
    const m = applyLiveTheme({ ...shop, livePromotions: [promo({ theme: 'none', message: 'Eggs-tra savings' })] });
    expect(m.headerMessage).toBe('Eggs-tra savings');
  });
  it('no live promotion: shop unchanged', () => {
    const t = applyLiveTheme({ ...shop, livePromotions: [] });
    expect(t).toMatchObject({ secondaryColor: '#123456', headerMessage: 'Welcome', activeTheme: 'none', themeAccent: null });
  });
});

describe('countdownLabel', () => {
  it('ticks with seconds, in Nairobi time', () => {
    // 2026-12-20 09:00:00 UTC = 12:00:00 Nairobi
    expect(countdownLabel('2026-12-22T16:12', new Date('2026-12-20T09:00:00Z'))).toBe('2d 04:12:00');
    expect(countdownLabel('2026-12-20T16:12', new Date('2026-12-20T09:00:51Z'))).toBe('04:11:09');
    expect(countdownLabel('2026-12-20T12:00', new Date('2026-12-20T09:00:00Z'))).toBeNull();
  });
});
