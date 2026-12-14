"use client";

import { useState } from "react";
import { ClipboardList, MessageCircle, PhoneCall, UserCheck } from "lucide-react";
import DashCard from "@/app/components/ui/dashCard";
import { useToast } from "@/context/toastContext";
import { WAITLIST_STATUSES, type WaitlistStatus } from "@/lib/shelfWaitlist";
import { useProspects } from "./hooks/useProspects";

const STATUS_LABELS: Record<WaitlistStatus, string> = {
  new: "New",
  contacted: "Contacted",
  onboarded: "Onboarded",
  not_interested: "Not interested",
};

const STATUS_STYLES: Record<WaitlistStatus, string> = {
  new: "bg-orange-50 text-orange-700 border-orange-200",
  contacted: "bg-blue-50 text-blue-700 border-blue-200",
  onboarded: "bg-green-50 text-green-700 border-green-200",
  not_interested: "bg-gray-100 text-gray-600 border-gray-200",
};

const WHATSAPP_GREETING =
  "Hi! This is PaziaTech. Thanks for joining the waitlist for our shelf-shop system. Do you have a few minutes to talk about your shop?";

function formatPhone(phone: string) {
  // 254712345678 -> +254 712 345 678
  return `+${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}`;
}

export default function ProspectsPage() {
  const [filter, setFilter] = useState<WaitlistStatus | "all">("all");
  const { prospects, counts, loading, error, updateStatus } = useProspects(filter);
  const { showToast } = useToast();
  const [savingId, setSavingId] = useState<number | null>(null);

  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;

  const handleStatus = async (id: number, status: WaitlistStatus) => {
    setSavingId(id);
    const err = await updateStatus(id, status);
    setSavingId(null);
    showToast(err ?? `Marked as ${STATUS_LABELS[status].toLowerCase()}`, err ? "error" : "success");
  };

  const tabs: (WaitlistStatus | "all")[] = ["all", ...WAITLIST_STATUSES];

  return (
    <div className="p-4 md:p-6">
      <h1 className="text-2xl font-bold mb-1">Shelf-shop prospects</h1>
      <p className="text-gray-600 mb-6">
        People who joined the waitlist on <span className="font-medium">/shelf</span>.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <DashCard title="All prospects" value={total} icon={ClipboardList} />
        <DashCard title="New (not contacted)" value={counts?.new ?? 0} icon={PhoneCall} />
        <DashCard title="Onboarded" value={counts?.onboarded ?? 0} icon={UserCheck} />
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
              filter === t
                ? "bg-black text-white border-black"
                : "bg-white text-gray-700 border-gray-300 hover:border-gray-500"
            }`}
          >
            {t === "all" ? "All" : STATUS_LABELS[t]}
            <span className="ml-1 opacity-70">({t === "all" ? total : counts?.[t] ?? 0})</span>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">WhatsApp</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vendors</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Joined</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-500">Loading...</td></tr>
              )}
              {!loading && error && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-red-500">{error}</td></tr>
              )}
              {!loading && !error && prospects.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-500">No prospects yet.</td></tr>
              )}
              {!loading && !error && prospects.map((p) => (
                <tr key={p.waitlist_id}>
                  <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{p.full_name}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm">
                    <a
                      href={`https://wa.me/${p.phone}?text=${encodeURIComponent(WHATSAPP_GREETING)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-green-700 hover:text-green-900"
                      title="Open WhatsApp chat"
                    >
                      <MessageCircle className="w-4 h-4" />
                      {formatPhone(p.phone)}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{p.location ?? "-"}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">{p.vendor_count ?? "-"}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                    {new Date(p.created_at).toLocaleDateString("en-KE", {
                      timeZone: "Africa/Nairobi",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm">
                    <select
                      value={p.status}
                      disabled={savingId === p.waitlist_id}
                      onChange={(e) => handleStatus(p.waitlist_id, e.target.value as WaitlistStatus)}
                      className={`border rounded-full px-2 py-1 text-xs font-medium disabled:opacity-50 ${STATUS_STYLES[p.status]}`}
                    >
                      {WAITLIST_STATUSES.map((s) => (
                        <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
