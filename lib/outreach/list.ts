// The list as the page holds it, kept right after each change without reloading it all.
// Pure functions, no database and no React.
import type { LeadStatus, OutreachLead } from './leads';

export type LeadFilter = LeadStatus | 'all' | 'due';

export interface LeadList {
  leads: OutreachLead[];
  counts: Record<LeadStatus, number>;
  due: number;
  hasMore: boolean;
}

export function matchesFilter(lead: OutreachLead, filter: LeadFilter): boolean {
  if (filter === 'all') return true;
  return filter === 'due' ? lead.is_due : lead.status === filter;
}

/** Put a changed lead back in its place; it leaves the list if it no longer fits the filter. */
export function replaceLead(list: LeadList, lead: OutreachLead, filter: LeadFilter): LeadList {
  const old = list.leads.find((l) => l.lead_id === lead.lead_id);
  if (!old) return list;
  const counts = { ...list.counts };
  counts[old.status] -= 1;
  counts[lead.status] += 1;
  return {
    ...list,
    counts,
    due: list.due - Number(old.is_due) + Number(lead.is_due),
    leads: matchesFilter(lead, filter)
      ? list.leads.map((l) => (l.lead_id === lead.lead_id ? lead : l))
      : list.leads.filter((l) => l.lead_id !== lead.lead_id),
  };
}

export function removeLead(list: LeadList, leadId: number): LeadList {
  const old = list.leads.find((l) => l.lead_id === leadId);
  if (!old) return list;
  return {
    ...list,
    counts: { ...list.counts, [old.status]: list.counts[old.status] - 1 },
    due: list.due - Number(old.is_due),
    leads: list.leads.filter((l) => l.lead_id !== leadId),
  };
}

/** Add the next page, without repeating leads that moved while the list was open. */
export function appendPage(list: LeadList, next: LeadList): LeadList {
  const seen = new Set(list.leads.map((l) => l.lead_id));
  return { ...next, leads: [...list.leads, ...next.leads.filter((l) => !seen.has(l.lead_id))] };
}
