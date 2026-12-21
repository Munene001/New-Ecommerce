"use client";

import { useState } from "react";
import { CalendarClock, ExternalLink, MessageCircle, Pencil, Phone, StickyNote } from "lucide-react";
import { useToast } from "@/context/toastContext";
import { LEAD_STATUSES, type LeadStatus, type OutreachLead } from "@/lib/outreach/leads";
import { contactLabel, dayLabel, STATUS_LABELS, STATUS_STYLES, timeLabel } from "./labels";
import { EditPanel, FollowUpPanel, NotesPanel } from "./leadPanels";
import type { Outreach } from "./useOutreach";

type Panel = "followUp" | "notes" | "edit";

const ACTION = "inline-flex items-center gap-1.5 border rounded-lg px-3 py-2 text-sm";

export default function LeadCard({ lead, outreach }: { lead: OutreachLead; outreach: Outreach }) {
  const { showToast } = useToast();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [saving, setSaving] = useState(false);

  const toggle = (next: Panel) => setPanel((current) => (current === next ? null : next));
  const close = () => setPanel(null);

  const handleStatus = async (status: LeadStatus) => {
    setSaving(true);
    const { error } = await outreach.updateLead(lead.lead_id, { status });
    setSaving(false);
    showToast(error ?? `${lead.business_name}: ${STATUS_LABELS[status].toLowerCase()}`, error ? "error" : "success");
  };

  const plain = `${ACTION} border-gray-300 text-gray-700 hover:border-gray-500`;
  const link = `${ACTION} border-green-300 text-green-700 hover:border-green-500`;

  return (
    <li className="bg-white rounded-lg shadow p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-gray-900 break-words">{lead.business_name}</p>
          <p className="text-sm text-gray-600 break-all">{contactLabel(lead.contact_type, lead.contact)}</p>
        </div>
        <select
          value={lead.status} disabled={saving} aria-label={`Status of ${lead.business_name}`}
          onChange={(e) => handleStatus(e.target.value as LeadStatus)}
          className={`shrink-0 border rounded-full px-2 py-1.5 text-xs font-medium disabled:opacity-50 ${STATUS_STYLES[lead.status]}`}
        >
          {LEAD_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      {lead.latest_note && panel !== "notes" && (
        <p className="mt-2 text-sm text-gray-700 line-clamp-2 break-words">{lead.latest_note}</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {lead.contact_type === "phone" ? (
          <>
            <a href={`https://wa.me/${lead.contact}`} target="_blank" rel="noopener noreferrer" className={link}>
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
            <a href={`tel:+${lead.contact}`} className={plain}><Phone className="w-4 h-4" /> Call</a>
          </>
        ) : (
          <a href={lead.contact} target="_blank" rel="noopener noreferrer" className={link}>
            <ExternalLink className="w-4 h-4" /> Open link
          </a>
        )}
        <button
          onClick={() => toggle("followUp")} aria-expanded={panel === "followUp"}
          className={lead.is_due ? `${ACTION} border-red-300 bg-red-50 text-red-700` : plain}
        >
          <CalendarClock className="w-4 h-4" />
          {lead.follow_up_on ? `${lead.is_due ? "Due " : ""}${dayLabel(lead.follow_up_on)}` : "Follow-up"}
        </button>
        <button onClick={() => toggle("notes")} aria-expanded={panel === "notes"} className={plain}>
          <StickyNote className="w-4 h-4" /> Notes
        </button>
        <button onClick={() => toggle("edit")} aria-expanded={panel === "edit"} aria-label={`Edit ${lead.business_name}`} className={plain}>
          <Pencil className="w-4 h-4" />
        </button>
      </div>

      {panel && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          {panel === "followUp" && <FollowUpPanel lead={lead} outreach={outreach} onClose={close} />}
          {panel === "notes" && <NotesPanel lead={lead} outreach={outreach} />}
          {panel === "edit" && <EditPanel lead={lead} outreach={outreach} onClose={close} />}
        </div>
      )}

      <p className="mt-3 text-xs text-gray-500">
        Added {timeLabel(lead.created_at)}{lead.created_by_name ? ` by ${lead.created_by_name}` : ""}
        {lead.updated_at > lead.created_at && ` · Updated ${timeLabel(lead.updated_at)}${lead.updated_by_name ? ` by ${lead.updated_by_name}` : ""}`}
      </p>
    </li>
  );
}
