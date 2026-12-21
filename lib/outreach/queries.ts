import type { RowDataPacket } from 'mysql2';
import pool from '@/lib/db';
import {
  CLOSED_STATUSES, LEAD_STATUSES, nairobiDate, searchPatterns,
  type LeadStatus, type OutreachLead, type OutreachNote,
} from './leads';

export const PAGE_SIZE = 50;

type LeadRow = Omit<OutreachLead, 'is_due'> & { is_due: number } & RowDataPacket;
type NoteRow = OutreachNote & RowDataPacket;
interface CountRow extends RowDataPacket { status: LeadStatus; total: number; due: number }

// Takes today's Nairobi date and the closed statuses: dueParams().
const DUE_SQL = `(l.follow_up_on IS NOT NULL AND l.follow_up_on <= ? AND l.status NOT IN (?))`;
const dueParams = () => [nairobiDate(), CLOSED_STATUSES];

// Times are sent as milliseconds, so the database's time zone doesn't matter.
const LEAD_SELECT_SQL = `
  SELECT l.lead_id, l.business_name, l.contact_type, l.contact, l.status,
         DATE_FORMAT(l.follow_up_on, '%Y-%m-%d') AS follow_up_on,
         ${DUE_SQL} AS is_due,
         n.note AS latest_note,
         cu.full_name AS created_by_name, uu.full_name AS updated_by_name,
         UNIX_TIMESTAMP(l.created_at) * 1000 AS created_at,
         UNIX_TIMESTAMP(l.updated_at) * 1000 AS updated_at
    FROM outreach_leads l
    LEFT JOIN outreach_lead_notes n
      ON n.note_id = (SELECT MAX(m.note_id) FROM outreach_lead_notes m WHERE m.lead_id = l.lead_id)
    LEFT JOIN users cu ON cu.user_id = l.created_by
    LEFT JOIN users uu ON uu.user_id = l.updated_by`;

const toLead = (row: LeadRow): OutreachLead => ({ ...row, is_due: Number(row.is_due) === 1 });

/** Follow-ups due first (oldest date first), then the newest leads. */
export async function listLeads(filter: { status: LeadStatus | null; dueOnly: boolean; search: string; page: number }) {
  const where: string[] = [];
  const params: unknown[] = [...dueParams()];

  if (filter.status) {
    where.push('l.status = ?');
    params.push(filter.status);
  }
  if (filter.dueOnly) {
    where.push(DUE_SQL);
    params.push(...dueParams());
  }
  const patterns = searchPatterns(filter.search);
  if (patterns.length > 0) {
    where.push(`(${patterns.map(() => `l.business_name LIKE ? OR l.contact LIKE ? OR EXISTS (
      SELECT 1 FROM outreach_lead_notes s WHERE s.lead_id = l.lead_id AND s.note LIKE ?)`).join(' OR ')})`);
    for (const pattern of patterns) params.push(pattern, pattern, pattern);
  }

  const [rows] = await pool.query<LeadRow[]>(
    `${LEAD_SELECT_SQL}
     ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY is_due DESC, IF(is_due, l.follow_up_on, NULL), l.created_at DESC, l.lead_id DESC
     LIMIT ? OFFSET ?`,
    [...params, PAGE_SIZE + 1, (filter.page - 1) * PAGE_SIZE]
  );
  return { leads: rows.slice(0, PAGE_SIZE).map(toLead), hasMore: rows.length > PAGE_SIZE };
}

/** Totals over the whole list, for the filter buttons. */
export async function countLeads() {
  const [rows] = await pool.query<CountRow[]>(
    `SELECT l.status, COUNT(*) AS total, SUM(${DUE_SQL}) AS due FROM outreach_leads l GROUP BY l.status`,
    dueParams()
  );
  const counts = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0])) as Record<LeadStatus, number>;
  let due = 0;
  for (const row of rows) {
    counts[row.status] = Number(row.total);
    due += Number(row.due);
  }
  return { counts, due };
}

export async function getLead(leadId: number): Promise<OutreachLead | null> {
  const [rows] = await pool.query<LeadRow[]>(`${LEAD_SELECT_SQL} WHERE l.lead_id = ?`, [...dueParams(), leadId]);
  return rows[0] ? toLead(rows[0]) : null;
}

export async function getLeadByContact(contact: string): Promise<OutreachLead | null> {
  const [rows] = await pool.query<LeadRow[]>(`${LEAD_SELECT_SQL} WHERE l.contact = ?`, [...dueParams(), contact]);
  return rows[0] ? toLead(rows[0]) : null;
}

/** Newest first. */
export async function getNotes(leadId: number): Promise<OutreachNote[]> {
  const [rows] = await pool.query<NoteRow[]>(
    `SELECT n.note_id, n.note, u.full_name AS created_by_name, UNIX_TIMESTAMP(n.created_at) * 1000 AS created_at
       FROM outreach_lead_notes n
       LEFT JOIN users u ON u.user_id = n.created_by
      WHERE n.lead_id = ?
      ORDER BY n.note_id DESC`,
    [leadId]
  );
  return rows;
}

export function isDuplicateError(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === 'ER_DUP_ENTRY';
}

export function parseId(value: string): number | null {
  return /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
}
