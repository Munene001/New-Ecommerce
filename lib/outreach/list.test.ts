import { describe, expect, it } from 'vitest';
import type { OutreachLead } from './leads';
import { appendPage, removeLead, replaceLead, type LeadList } from './list';

const lead = (lead_id: number, over: Partial<OutreachLead> = {}): OutreachLead => ({
  lead_id, business_name: `Shop ${lead_id}`, contact_type: 'phone', contact: `25471234567${lead_id}`, status: 'new',
  follow_up_on: null, is_due: false, latest_note: null, created_by_name: null, updated_by_name: null,
  created_at: 0, updated_at: 0, ...over,
});
const list = (leads: OutreachLead[]): LeadList => ({
  leads, hasMore: false, due: leads.filter((l) => l.is_due).length,
  counts: { new: leads.length, contacted: 0, interested: 0, signed_up: 0, not_interested: 0 },
});

describe('replaceLead', () => {
  it('keeps the place in the list and moves the counts', () => {
    const next = replaceLead(list([lead(1), lead(2, { is_due: true })]), lead(2, { status: 'contacted' }), 'all');
    expect(next.leads.map((l) => [l.lead_id, l.status])).toEqual([[1, 'new'], [2, 'contacted']]);
    expect(next.counts).toMatchObject({ new: 1, contacted: 1 });
    expect(next.due).toBe(0);
  });

  it('drops a lead that no longer fits the filter', () => {
    expect(replaceLead(list([lead(1), lead(2)]), lead(2, { status: 'contacted' }), 'new').leads).toHaveLength(1);
    expect(replaceLead(list([lead(1, { is_due: true })]), lead(1), 'due').leads).toHaveLength(0);
  });
});

describe('removeLead', () => {
  it('takes it out of the list and the counts', () => {
    const next = removeLead(list([lead(1), lead(2, { is_due: true })]), 2);
    expect(next.leads.map((l) => l.lead_id)).toEqual([1]);
    expect(next.counts.new).toBe(1);
    expect(next.due).toBe(0);
  });
});

describe('appendPage', () => {
  it('does not repeat a lead', () => {
    expect(appendPage(list([lead(1), lead(2)]), list([lead(2), lead(3)])).leads.map((l) => l.lead_id)).toEqual([1, 2, 3]);
  });
});
