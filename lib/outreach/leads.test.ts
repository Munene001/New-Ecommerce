import { describe, expect, it } from 'vitest';
import { nairobiDate, parseContact, parseLeadChanges, parseNewLead, searchPatterns } from './leads';

const contact = (input: unknown) => {
  const result = parseContact(input);
  return result.ok ? result.value : null;
};

describe('parseContact', () => {
  it('reads Kenyan numbers in any usual form', () => {
    for (const input of ['0712345678', '+254 712 345 678', '0712-345-678', 'https://wa.me/254712345678']) {
      expect(contact(input)).toEqual({ type: 'phone', value: '254712345678' });
    }
  });

  it('gives the same link for the same page', () => {
    for (const input of [
      '@mary.shoes', 'instagram.com/mary.shoes', 'https://www.instagram.com/mary.shoes/?igsh=abc123',
      'http://m.instagram.com/mary.shoes#x',
    ]) {
      expect(contact(input)).toEqual({ type: 'link', value: 'https://instagram.com/mary.shoes' });
    }
  });

  it('keeps the parts of a link that name the page', () => {
    expect(contact('https://www.facebook.com/profile.php?id=100&mibextid=Z')?.value)
      .toBe('https://facebook.com/profile.php?id=100');
  });

  it('refuses anything else', () => {
    for (const input of ['', '  ', null, 5, '12345', 'mary shoes', 'maryshoes', 'mary@gmail.com', 'javascript:alert(1)', 'mary shoes.com']) {
      expect(contact(input)).toBeNull();
    }
    expect(contact(`example.com/${'a'.repeat(300)}`)).toBeNull();
  });
});

describe('parseNewLead', () => {
  it('needs a name and a contact; the note is optional', () => {
    expect(parseNewLead({ businessName: ' Mary   Shoes ', contact: '0712345678', note: '  ' })).toEqual({
      ok: true,
      value: { businessName: 'Mary Shoes', contact: { type: 'phone', value: '254712345678' }, note: null },
    });
    expect(parseNewLead({ contact: '0712345678' }).ok).toBe(false);
    expect(parseNewLead({ businessName: 'Mary' }).ok).toBe(false);
    expect(parseNewLead({ businessName: 'Mary', contact: '0712345678', note: 'a'.repeat(1001) }).ok).toBe(false);
    expect(parseNewLead(null).ok).toBe(false);
  });
});

describe('parseLeadChanges', () => {
  it('returns only what was sent, and null clears the follow-up', () => {
    expect(parseLeadChanges({ status: 'contacted' })).toEqual({ ok: true, value: { status: 'contacted' } });
    expect(parseLeadChanges({ followUpOn: null })).toEqual({ ok: true, value: { followUpOn: null } });
  });

  it('refuses bad values, impossible dates and empty changes', () => {
    for (const body of [{}, { created_by: 1 }, { status: 'won' }, { followUpOn: '2026-02-30' }, { followUpOn: 'soon' }, { businessName: '' }]) {
      expect(parseLeadChanges(body).ok).toBe(false);
    }
  });
});

describe('nairobiDate', () => {
  it('moves to the next day at midnight in Nairobi', () => {
    expect(nairobiDate(0, new Date('2026-12-21T20:59:00Z'))).toBe('2026-12-21');
    expect(nairobiDate(0, new Date('2026-12-21T21:00:00Z'))).toBe('2026-12-22');
    expect(nairobiDate(3, new Date('2026-12-30T08:00:00Z'))).toBe('2027-01-02');
  });
});

describe('searchPatterns', () => {
  it('finds a stored number typed the local way, and escapes wildcards', () => {
    expect(searchPatterns('0712 345')).toEqual(['%0712 345%', '%254712345%']);
    expect(searchPatterns('50%_off')).toEqual(['%50\\%\\_off%']);
    expect(searchPatterns('  ')).toEqual([]);
  });
});
