import { beforeEach, describe, expect, it, vi } from 'vitest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('./db', () => ({ default: { query } }));

import { loadNormalZones, loadZonesInForce, resolveDeliveryChoice, validateZones } from './deliveryZones';

const row = (tier_id: number, tier_name: string, fee: string, promotion_id: number | null = null) => ({
  tier_id, shop_id: 1, promotion_id, tier_name, fee, created_at: '', updated_at: '',
});

beforeEach(() => query.mockReset());

describe('zone lists', () => {
  it('returns fees as numbers', async () => {
    query.mockResolvedValue([[row(1, 'CBD', '200.00'), row(2, 'Upcountry', '450.50')]]);
    expect((await loadZonesInForce(1)).map((z) => z.fee)).toEqual([200, 450.5]);
    expect((await loadNormalZones(1)).map((z) => z.fee)).toEqual([200, 450.5]);
  });

  it('filters both the zones and the promotion by shop', async () => {
    query.mockResolvedValue([[]]);
    await loadZonesInForce(42);
    expect(query.mock.calls[0][1]).toEqual([42, 42]);
  });
});

describe('resolveDeliveryChoice', () => {
  it('gives the fee and name from the database, including a fee of 0', async () => {
    query.mockResolvedValue([[row(9, 'Free delivery up to KSh 300', '0.00', 7)]]);
    expect(await resolveDeliveryChoice(1, 9)).toEqual({
      valid: true, fee: 0, zoneName: 'Free delivery up to KSh 300',
    });
  });

  it('refuses a zone that is not in force now', async () => {
    query.mockResolvedValue([[row(9, 'Free delivery up to KSh 300', '0.00', 7)]]);
    expect(await resolveDeliveryChoice(1, 1)).toEqual({ valid: false, reason: 'changed' });
  });

  it('refuses when the fee is not the one the customer saw', async () => {
    query.mockResolvedValue([[row(1, 'CBD', '200.00')]]);
    expect(await resolveDeliveryChoice(1, 1, 0)).toEqual({ valid: false, reason: 'changed' });
    expect(await resolveDeliveryChoice(1, 1, 200)).toMatchObject({ valid: true, fee: 200 });
  });

  it('accepts a zone id sent as text', async () => {
    query.mockResolvedValue([[row(1, 'CBD', '200.00')]]);
    expect(await resolveDeliveryChoice(1, '1' as unknown as number)).toMatchObject({ valid: true, fee: 200 });
  });

  it('allows no zone only when the shop has none', async () => {
    query.mockResolvedValue([[]]);
    expect(await resolveDeliveryChoice(1, null)).toEqual({ valid: true, fee: 0, zoneName: null });
    query.mockResolvedValue([[row(1, 'CBD', '200.00')]]);
    expect(await resolveDeliveryChoice(1, null)).toEqual({ valid: false, reason: 'missing' });
  });
});

describe('validateZones', () => {
  it('cleans names and fees, and keeps ids', () => {
    expect(validateZones([{ tierId: 4, name: '  Free up to 300 ', fee: 0 }, { name: 'Upcountry', fee: '250.555' }]))
      .toEqual({ zones: [
        { tierId: 4, name: 'Free up to 300', fee: 0 },
        { tierId: null, name: 'Upcountry', fee: 250.56 },
      ] });
    expect(validateZones([])).toEqual({ zones: [] });
  });

  it.each([
    ['not a list', 'x'],
    ['null item', [null]],
    ['no name', [{ name: ' ', fee: 0 }]],
    ['name too long', [{ name: 'a'.repeat(101), fee: 0 }]],
    ['empty fee', [{ name: 'A', fee: '' }]],
    ['missing fee', [{ name: 'A' }]],
    ['null fee', [{ name: 'A', fee: null }]],
    ['negative fee', [{ name: 'A', fee: -1 }]],
    ['fee not a number', [{ name: 'A', fee: 'free' }]],
    ['same name twice', [{ name: 'CBD', fee: 1 }, { name: 'cbd', fee: 2 }]],
    ['same id twice', [{ tierId: 1, name: 'A', fee: 1 }, { tierId: 1, name: 'B', fee: 2 }]],
  ])('refuses: %s', (_label, raw) => {
    expect(validateZones(raw).error).toBeTruthy();
  });
});
