"use client";

import { useEffect, useState } from "react";
import type { OutreachLead, OutreachNote } from "@/lib/outreach/leads";
import { appendPage, removeLead, replaceLead, type LeadFilter, type LeadList } from "@/lib/outreach/list";

const PAGE_SIZE = 50; // as in lib/outreach/queries.ts

interface ApiData {
  error?: string;
  code?: string;
  lead?: OutreachLead | null;
  notes?: OutreachNote[];
}

async function send(path: string, method: string, body?: unknown): Promise<{ ok: boolean; data: ApiData }> {
  try {
    const res = await fetch(`/api/outreach${path}`, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = (await res.json().catch(() => ({}))) as ApiData;
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "No connection. Please try again." } };
  }
}

async function fetchPage(filter: LeadFilter, search: string, page: number): Promise<LeadList> {
  const params = new URLSearchParams({ page: String(page) });
  if (filter === "due") params.set("due", "1");
  else if (filter !== "all") params.set("status", filter);
  if (search) params.set("q", search);
  const res = await fetch(`/api/outreach?${params}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Failed to load leads");
  return data as LeadList;
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : "Failed to load leads");

export type SaveResult = { error: string | null; existing?: OutreachLead | null };

/** The shared outreach list, for super_admin and for affiliates who are switched on. */
export function useOutreach(filter: LeadFilter, search: string) {
  const [version, setVersion] = useState(0);
  const key = JSON.stringify([filter, search, version]);
  const [loaded, setLoaded] = useState<{ key: string; list: LeadList | null; error: string | null }>({
    key: "", list: null, error: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false; // an older, slower answer must not replace a newer one
    fetchPage(filter, search, 1)
      .then((list) => { if (!cancelled) setLoaded({ key, list, error: null }); })
      .catch((err) => { if (!cancelled) setLoaded((prev) => ({ key, list: prev.list, error: messageOf(err) })); });
    return () => { cancelled = true; };
  }, [filter, search, key]);

  const reload = () => setVersion((v) => v + 1);
  const change = (fn: (list: LeadList) => LeadList) =>
    setLoaded((prev) => (prev.list ? { ...prev, list: fn(prev.list) } : prev));

  /** Returns an error message, or null on success. */
  const loadMore = async (): Promise<string | null> => {
    if (!loaded.list || loadingMore) return null;
    setLoadingMore(true);
    try {
      // Counted from what is left in the list, so leads that dropped out don't make us skip others.
      const next = await fetchPage(filter, search, Math.floor(loaded.list.leads.length / PAGE_SIZE) + 1);
      setLoaded((prev) => (prev.key === key && prev.list ? { ...prev, list: appendPage(prev.list, next) } : prev));
      return null;
    } catch (err) {
      return messageOf(err);
    } finally {
      setLoadingMore(false);
    }
  };

  const addLead = async (values: { businessName: string; contact: string; note: string }): Promise<SaveResult> => {
    const { ok, data } = await send("", "POST", values);
    if (!ok) return { error: data.error || "Failed to add the lead", existing: data.lead };
    reload();
    return { error: null };
  };

  const updateLead = async (
    leadId: number,
    changes: { businessName?: string; contact?: string; status?: string; followUpOn?: string | null }
  ): Promise<SaveResult> => {
    const { ok, data } = await send(`/${leadId}`, "PATCH", changes);
    if (!ok) return { error: data.error || "Failed to save the lead", existing: data.lead };
    const lead = data.lead;
    if (lead) change((list) => replaceLead(list, lead, filter));
    else reload();
    return { error: null };
  };

  const deleteLead = async (leadId: number): Promise<string | null> => {
    const { ok, data } = await send(`/${leadId}`, "DELETE");
    if (!ok) return data.error || "Failed to delete the lead";
    change((list) => removeLead(list, leadId));
    return null;
  };

  const loadNotes = async (leadId: number): Promise<{ notes: OutreachNote[] | null; error: string | null }> => {
    const { ok, data } = await send(`/${leadId}`, "GET");
    if (!ok || !data.notes) return { notes: null, error: data.error || "Failed to load the notes" };
    const lead = data.lead;
    if (lead) change((list) => replaceLead(list, lead, filter));
    return { notes: data.notes, error: null };
  };

  const addNote = async (leadId: number, note: string): Promise<string | null> => {
    const { ok, data } = await send(`/${leadId}/notes`, "POST", { note });
    return ok ? null : data.error || "Failed to add the note";
  };

  return {
    list: loaded.list,
    error: loaded.error,
    loading: loaded.key !== key,
    loadingMore, reload, loadMore, addLead, updateLead, deleteLead, loadNotes, addNote,
  };
}

export type Outreach = ReturnType<typeof useOutreach>;
