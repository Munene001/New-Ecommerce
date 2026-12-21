import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ default: { query } }));

import { incompleteReason, shopSendsPaymentPrompt } from './incompletePayments';

const shopWith = (type: string | null, detailsSaved = true) => {
  query.mockResolvedValueOnce([[{ payment_setting_id: 1, cod_enabled: 1, active_payment_type: type }]]);
  query.mockResolvedValueOnce([detailsSaved ? [{ 1: 1 }] : []]);
};

beforeEach(() => query.mockReset());

describe('shopSendsPaymentPrompt', () => {
  it.each(['stk_push', 'kopokopo'])('is true for %s', async (type) => {
    shopWith(type);
    expect(await shopSendsPaymentPrompt(1)).toBe(true);
  });

  it.each(['direct_mpesa', null])('is false for %s', async (type) => {
    shopWith(type);
    expect(await shopSendsPaymentPrompt(1)).toBe(false);
  });

  it('is false when the details were never saved', async () => {
    shopWith('stk_push', false);
    expect(await shopSendsPaymentPrompt(1)).toBe(false);
  });

  it('is false for a shop with no payment settings', async () => {
    query.mockResolvedValueOnce([[]]);
    expect(await shopSendsPaymentPrompt(1)).toBe(false);
  });
});

describe('incompleteReason', () => {
  it.each([
    [null, null, "Didn't start the payment"],
    ['pending', null, 'No response'],
    ['cancelled', 1032, 'Cancelled on phone'],
    ['failed', 1, 'Not enough balance'],
    ['failed', '2001', 'Wrong PIN'],
    ['failed', 1037, 'No response'],
    ['failed', 9999, 'Payment failed'],
    ['failed', null, 'Payment failed'],
  ])('%s / %s -> %s', (status, code, reason) => {
    expect(incompleteReason(status, code)).toBe(reason);
  });
});
