import { describe, expect, it } from 'vitest';
import { isWaitlistStatus, normalizeKenyanPhone, parseWaitlistInput } from './shelfWaitlist';

describe('normalizeKenyanPhone', () => {
  it('accepts the common Kenyan formats', () => {
    expect(normalizeKenyanPhone('0712345678')).toBe('254712345678');
    expect(normalizeKenyanPhone('712345678')).toBe('254712345678');
    expect(normalizeKenyanPhone('+254 712 345 678')).toBe('254712345678');
    expect(normalizeKenyanPhone('0112345678')).toBe('254112345678');
  });

  it('rejects numbers that are not Kenyan mobiles', () => {
    expect(normalizeKenyanPhone('0212345678')).toBeNull();
    expect(normalizeKenyanPhone('07123')).toBeNull();
    expect(normalizeKenyanPhone('')).toBeNull();
  });
});

describe('parseWaitlistInput', () => {
  it('needs only a name and phone', () => {
    expect(parseWaitlistInput({ fullName: '  Jane  Wanjiku ', phone: '0712345678' })).toEqual({
      ok: true,
      value: { fullName: 'Jane Wanjiku', phone: '254712345678', location: null, vendorCount: null },
    });
  });

  it('keeps the optional fields', () => {
    const r = parseWaitlistInput({
      fullName: 'Jane',
      phone: '0712345678',
      location: ' Star Mall, CBD ',
      vendorCount: '12',
    });
    expect(r).toEqual({
      ok: true,
      value: { fullName: 'Jane', phone: '254712345678', location: 'Star Mall, CBD', vendorCount: 12 },
    });
  });

  it('treats an empty vendor count as not given', () => {
    const r = parseWaitlistInput({ fullName: 'Jane', phone: '0712345678', vendorCount: '' });
    expect(r.ok && r.value.vendorCount).toBeNull();
  });

  it('refuses bad input', () => {
    expect(parseWaitlistInput(null).ok).toBe(false);
    expect(parseWaitlistInput({ phone: '0712345678' }).ok).toBe(false);
    expect(parseWaitlistInput({ fullName: 'J', phone: '0712345678' }).ok).toBe(false);
    expect(parseWaitlistInput({ fullName: 'Jane', phone: '123' }).ok).toBe(false);
    expect(parseWaitlistInput({ fullName: 'x'.repeat(121), phone: '0712345678' }).ok).toBe(false);
    expect(parseWaitlistInput({ fullName: 'Jane', phone: '0712345678', vendorCount: 0 }).ok).toBe(false);
    expect(parseWaitlistInput({ fullName: 'Jane', phone: '0712345678', vendorCount: 2.5 }).ok).toBe(false);
    expect(parseWaitlistInput({ fullName: 'Jane', phone: '0712345678', vendorCount: 'ten' }).ok).toBe(false);
  });
});

describe('isWaitlistStatus', () => {
  it('knows the four statuses', () => {
    expect(isWaitlistStatus('contacted')).toBe(true);
    expect(isWaitlistStatus('deleted')).toBe(false);
    expect(isWaitlistStatus(undefined)).toBe(false);
  });
});
