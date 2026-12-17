import { describe, expect, it, vi } from 'vitest';
vi.mock('./db', () => ({ default: {} }));
import { validateProducts } from './promotionProducts';

describe('validateProducts', () => {
  it('keeps an own discount, and null for the promotion\'s', () => {
    expect(validateProducts([{ productId: 1 }, { productId: '2', discountType: 'percent', discountValue: '25' }])).toEqual({
      products: [
        { productId: 1, discountType: null, discountValue: null },
        { productId: 2, discountType: 'percent', discountValue: 25 },
      ],
    });
    expect(validateProducts([])).toEqual({ products: [] });
  });

  it.each([
    ['not a list', {}], ['null item', [null]], ['bad id', [{ productId: 'x' }]],
    ['same product twice', [{ productId: 1 }, { productId: 1 }]],
    ['100%', [{ productId: 1, discountType: 'percent', discountValue: 100 }]],
    ['no value', [{ productId: 1, discountType: 'amount_off', discountValue: '' }]],
    ['unknown type', [{ productId: 1, discountType: 'free', discountValue: 1 }]],
  ])('refuses: %s', (_label, raw) => expect(validateProducts(raw).error).toBeTruthy());
});
