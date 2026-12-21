"use client";

import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useToast } from "@/context/toastContext";
import { LEAD_STATUSES, type OutreachLead } from "@/lib/outreach/leads";
import type { LeadFilter } from "@/lib/outreach/list";
import AddLeadForm from "./addLeadForm";
import LeadCard from "./leadCard";
import { contactLabel, STATUS_LABELS } from "./labels";
import { useOutreach } from "./useOutreach";

const FILTERS: LeadFilter[] = ["all", "due", ...LEAD_STATUSES];

/** The shared outreach list. The same page for super_admin and for affiliates who are switched on. */
export default function OutreachClient() {
  const [filter, setFilter] = useState<LeadFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const outreach = useOutreach(filter, search);
  const { list, error, loading } = outreach;
  const { showToast } = useToast();

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const total = list ? Object.values(list.counts).reduce((a, b) => a + b, 0) : 0;
  const countOf = (f: LeadFilter) => (f === "all" ? total : f === "due" ? list?.due ?? 0 : list?.counts[f] ?? 0);
  const labelOf = (f: LeadFilter) => (f === "all" ? "All" : f === "due" ? "Follow up now" : STATUS_LABELS[f]);

  const showExisting = (lead: OutreachLead) => {
    setAdding(false);
    setFilter("all");
    setSearchText(contactLabel(lead.contact_type, lead.contact));
  };

  const handleMore = async () => {
    const failed = await outreach.loadMore();
    if (failed) showToast(failed, "error");
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold">Outreach leads</h1>
        {!adding && (
          <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 bg-black text-white rounded-lg px-4 py-2.5 text-sm font-medium">
            <Plus className="w-4 h-4" /> Add lead
          </button>
        )}
      </div>

      {adding && (
        <AddLeadForm
          addLead={outreach.addLead}
          onAdded={() => { setAdding(false); showToast("Lead added"); }}
          onCancel={() => setAdding(false)}
          onShowExisting={showExisting}
        />
      )}

      <div className="relative mb-3">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search" placeholder="Search name, phone, link or notes" aria-label="Search leads"
          value={searchText} onChange={(e) => setSearchText(e.target.value)}
          className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-base md:text-sm focus:outline-none focus:border-gray-600"
        />
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map((f) => (
          <button
            key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
            className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
              filter === f ? "bg-black text-white border-black" : "bg-white text-gray-700 border-gray-300 hover:border-gray-500"
            }`}
          >
            {labelOf(f)} <span className="opacity-70">({countOf(f)})</span>
          </button>
        ))}
      </div>

      {error && !loading && (
        <div role="alert" className="mb-4 text-sm text-red-600">
          {error} <button onClick={outreach.reload} className="underline font-medium">Try again</button>
        </div>
      )}
      {!list && loading && <p className="py-6 text-center text-gray-500">Loading...</p>}
      {list && !loading && !error && list.leads.length === 0 && (
        <p className="py-6 text-center text-gray-500">
          {total === 0 ? "No leads yet. Add the first business you want to contact." : "No leads match."}
        </p>
      )}
      {list && (
        <ul className={`space-y-3 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {list.leads.map((lead) => <LeadCard key={lead.lead_id} lead={lead} outreach={outreach} />)}
        </ul>
      )}
      {list?.hasMore && !loading && (
        <button
          onClick={handleMore} disabled={outreach.loadingMore}
          className="mt-4 w-full border border-gray-300 bg-white rounded-lg py-2.5 text-sm text-gray-700 disabled:opacity-50"
        >
          {outreach.loadingMore ? "Loading..." : "Show more"}
        </button>
      )}
    </div>
  );
}
