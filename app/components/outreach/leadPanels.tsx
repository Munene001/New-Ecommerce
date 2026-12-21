"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useToast } from "@/context/toastContext";
import { CONTACT_MAX, NAME_MAX, NOTE_MAX, nairobiDate, type OutreachLead, type OutreachNote } from "@/lib/outreach/leads";
import { contactLabel, timeLabel } from "./labels";
import type { Outreach } from "./useOutreach";

const INPUT = "w-full border border-gray-300 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:border-gray-600";
const PRIMARY = "bg-black text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50";
const CHIP = "border border-gray-300 rounded-full px-3 py-1.5 text-sm text-gray-700 hover:border-gray-500 disabled:opacity-50";

interface PanelProps {
  lead: OutreachLead;
  outreach: Outreach;
  onClose: () => void;
}

export function FollowUpPanel({ lead, outreach, onClose }: PanelProps) {
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState(lead.follow_up_on ?? "");

  const save = async (followUpOn: string | null) => {
    setSaving(true);
    const { error } = await outreach.updateLead(lead.lead_id, { followUpOn });
    setSaving(false);
    showToast(error ?? (followUpOn ? "Follow-up saved" : "Follow-up removed"), error ? "error" : "success");
    if (!error) onClose();
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button disabled={saving} onClick={() => save(nairobiDate(1))} className={CHIP}>Tomorrow</button>
      <button disabled={saving} onClick={() => save(nairobiDate(3))} className={CHIP}>In 3 days</button>
      <button disabled={saving} onClick={() => save(nairobiDate(7))} className={CHIP}>Next week</button>
      <input
        type="date" aria-label="Follow-up date" value={date} onChange={(e) => setDate(e.target.value)}
        className="border border-gray-300 rounded-lg px-2 py-1.5 text-base md:text-sm"
      />
      <button disabled={saving || !date || date === lead.follow_up_on} onClick={() => save(date)} className={PRIMARY}>Set</button>
      {lead.follow_up_on && (
        <button disabled={saving} onClick={() => save(null)} className="text-sm text-gray-600 underline disabled:opacity-50">
          Remove
        </button>
      )}
    </div>
  );
}

export function NotesPanel({ lead, outreach }: Omit<PanelProps, "onClose">) {
  const { showToast } = useToast();
  const [notes, setNotes] = useState<OutreachNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    const result = await outreach.loadNotes(lead.lead_id);
    if (result.notes) setNotes(result.notes);
    setError(result.error);
  };

  useEffect(() => {
    // Once, when the panel opens.
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    const failed = await outreach.addNote(lead.lead_id, text);
    if (failed) {
      showToast(failed, "error");
    } else {
      setText("");
      await refresh();
    }
    setSaving(false);
  };

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex gap-2 mb-3">
        <input
          className={INPUT} placeholder="Add a note" aria-label="Add a note" maxLength={NOTE_MAX}
          value={text} onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={saving || !text.trim()} className={PRIMARY}>{saving ? "..." : "Add"}</button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!notes && !error && <p className="text-sm text-gray-500">Loading...</p>}
      {notes?.length === 0 && <p className="text-sm text-gray-500">No notes yet.</p>}
      <ul className="space-y-2">
        {notes?.map((n) => (
          <li key={n.note_id} className="text-sm">
            <p className="text-gray-800 whitespace-pre-wrap break-words">{n.note}</p>
            <p className="text-xs text-gray-500">{timeLabel(n.created_at)}{n.created_by_name ? `, ${n.created_by_name}` : ""}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EditPanel({ lead, outreach, onClose }: PanelProps) {
  const { showToast } = useToast();
  const [businessName, setBusinessName] = useState(lead.business_name);
  const [contact, setContact] = useState(contactLabel(lead.contact_type, lead.contact));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const result = await outreach.updateLead(lead.lead_id, { businessName, contact });
    setSaving(false);
    if (result.error) {
      setError(result.existing ? `Another lead has this contact: ${result.existing.business_name}.` : result.error);
      return;
    }
    showToast("Lead saved");
    onClose();
  };

  const handleDelete = async () => {
    if (!confirm(`Delete ${lead.business_name} and all its notes? This can't be undone.`)) return;
    setSaving(true);
    const failed = await outreach.deleteLead(lead.lead_id);
    setSaving(false);
    showToast(failed ?? "Lead deleted", failed ? "error" : "success");
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <input
        className={INPUT} aria-label="Business name" required maxLength={NAME_MAX}
        value={businessName} onChange={(e) => setBusinessName(e.target.value)}
      />
      <input
        className={INPUT} aria-label="Phone, link or Instagram handle" required maxLength={CONTACT_MAX * 2}
        autoCapitalize="none" autoCorrect="off" value={contact} onChange={(e) => setContact(e.target.value)}
      />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={saving} className={PRIMARY}>Save</button>
        <button type="button" onClick={onClose} className="px-3 py-2 text-sm text-gray-600">Cancel</button>
        <button type="button" disabled={saving} onClick={handleDelete} className="ml-auto px-3 py-2 text-sm text-red-600 disabled:opacity-50">
          Delete lead
        </button>
      </div>
    </form>
  );
}
