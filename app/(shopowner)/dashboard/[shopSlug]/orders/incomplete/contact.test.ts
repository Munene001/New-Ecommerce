import { describe, expect, it } from 'vitest';
import { followUpLink, variantLabel, whatsappNumber } from './contact';

describe('whatsappNumber', () => {
  it.each([
    ['0712 345 678', '254712345678'],
    ['0112345678', '254112345678'],
    ['712345678', '254712345678'],
    ['+254712345678', '254712345678'],
    ['+256712345678', '256712345678'],
  ])('%s -> %s', (phone, expected) => expect(whatsappNumber(phone)).toBe(expected));
});

describe('variantLabel', () => {
  it('reads the saved JSON, plain text and nothing', () => {
    expect(variantLabel('{"Size":"M","Color":"Red"}')).toBe('Size: M, Color: Red');
    expect(variantLabel('Large')).toBe('Large');
    expect(variantLabel(null)).toBeNull();
  });
});

describe('followUpLink', () => {
  it('writes the message for the customer', () => {
    const link = new URL(followUpLink({
      customer_name: 'Jane Wanjiru', customer_phone: '0712345678', total: 2400,
      items: [{ product_name: 'Bag & Strap', variant_name: null, quantity: 2, price_at_time: 1200 }],
    }, 'Yobra'));
    expect(link.pathname).toBe('/254712345678');
    expect(link.searchParams.get('text')).toBe(
      "Hi Jane, this is Yobra. Your order for 2 x Bag & Strap (KSh 2,400) didn't go through because the payment wasn't completed. Would you like us to help you finish it?"
    );
  });
});
