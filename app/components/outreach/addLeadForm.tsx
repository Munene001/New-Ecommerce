"use client";

import { useState, type FormEvent } from "react";
import { CONTACT_MAX, NAME_MAX, NOTE_MAX, type OutreachLead } from "@/lib/outreach/leads";
import { STATUS_LABELS } from "./labels";
import type { Outreach } from "./useOutreach";

const INPUT = "w-full border border-gray-300 rounded-lg px-3 py-2.5 text-base md:text-sm focus:outline-none focus:border-gray-600";

interface AddLeadFormProps {
  addLead: Outreach["addLead"];
  onAdded: () => void;
  onCancel: () => void;
  onShowExisting: (lead: OutreachLead) => void;
}

export default function AddLeadForm({ addLead, onAdded, onCancel, onShowExisting }: AddLeadFormProps) {
  const [businessName, setBusinessName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<OutreachLead | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setExisting(null);
    const result = await addLead({ businessName, contact, note });
    setSaving(false);
    if (result.error) {
      setError(result.error);
      setExisting(result.existing ?? null);
      return;
    }
    onAdded();
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-4 mb-4 space-y-3">
      <input
        className={INPUT} placeholder="Business name" aria-label="Business name" autoFocus required
        maxLength={NAME_MAX} value={businessName} onChange={(e) => setBusinessName(e.target.value)}
      />
      <input
        className={INPUT} placeholder="Phone, link or @instagram" aria-label="Phone, link or Instagram handle" required
        maxLength={CONTACT_MAX * 2} autoCapitalize="none" autoCorrect="off"
        value={contact} onChange={(e) => setContact(e.target.value)}
      />
      <input
        className={INPUT} placeholder="Note (optional), e.g. sells shoes, Star Mall" aria-label="Note"
        maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)}
      />
      {error && (
        <div role="alert" className="text-sm text-red-600">
          {existing
            ? `Already in the list as ${existing.business_name} (${STATUS_LABELS[existing.status]}${
                existing.created_by_name ? `, added by ${existing.created_by_name}` : ""}).`
            : error}
          {existing && (
            <button type="button" onClick={() => onShowExisting(existing)} className="ml-2 underline font-medium">
              Show it
            </button>
          )}
        </div>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="bg-black text-white rounded-lg px-5 py-2.5 text-sm font-medium disabled:opacity-50">
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-100">
          Cancel
        </button>
      </div>
    </form>
  );
}
