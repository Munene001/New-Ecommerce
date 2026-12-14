"use client";

import { useCallback, useEffect, useState } from "react";
import type { WaitlistStatus } from "@/lib/shelfWaitlist";

export interface Prospect {
  waitlist_id: number;
  full_name: string;
  phone: string;
  location: string | null;
  vendor_count: number | null;
  status: WaitlistStatus;
  created_at: string;
}

export type StatusCounts = Record<WaitlistStatus, number>;

/** Shelf-operator prospects for super_admin, with a status filter and status changes. */
export function useProspects(filter: WaitlistStatus | "all") {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [counts, setCounts] = useState<StatusCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filter === "all" ? "" : `?status=${filter}`;
      const res = await fetch(`/api/admin/shelf-waitlist${qs}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load prospects");
      setProspects(data.prospects);
      setCounts(data.counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load prospects");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  /** Returns an error message, or null on success. */
  const updateStatus = useCallback(
    async (id: number, status: WaitlistStatus): Promise<string | null> => {
      const res = await fetch(`/api/admin/shelf-waitlist/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }).catch(() => null);
      if (!res || !res.ok) {
        const data = res ? await res.json().catch(() => ({})) : {};
        return data.error || "Failed to update status";
      }
      await load();
      return null;
    },
    [load]
  );

  return { prospects, counts, loading, error, updateStatus };
}
