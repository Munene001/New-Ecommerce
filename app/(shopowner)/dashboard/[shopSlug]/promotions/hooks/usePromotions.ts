'use client';

import { useCallback, useEffect, useState } from "react";

export type PromotionState = 'live' | 'scheduled' | 'off' | 'ended';
export type DiscountType = 'percent' | 'amount_off';

export interface Promotion {
  promotion_id: number;
  name: string;
  slug: string;
  description: string | null;
  starts_at: string | null; // Nairobi time, 'YYYY-MM-DDTHH:MM'
  ends_at: string;
  status: 'active' | 'inactive';
  state: PromotionState;
  theme_color: string;
  discount_type: DiscountType | null;
  discount_value: number | null;
  theme: 'none' | 'christmas';
  message: string | null;
  product_count: number;
  sales_count: number;
}

export interface SaveResult { ok: boolean; error?: string }

async function send(url: string, method: string, body?: unknown): Promise<SaveResult> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || 'Something went wrong' };
  } catch {
    return { ok: false, error: 'Network error, please try again' };
  }
}

/** "20% off", "KSh 200 off" or "No discount". */
export function discountLabel(type: DiscountType | null, value: number | null): string {
  if (!type || !value) return 'No discount';
  return type === 'percent' ? `${Number(value)}% off` : `KSh ${Number(value).toLocaleString()} off`;
}

/** Nairobi 'YYYY-MM-DDTHH:MM' → "12 Dec 2026, 08:00". */
export function formatPromoDate(value: string | null): string {
  if (!value) return 'Now';
  const [date, time] = value.split('T');
  const [y, m, d] = date.split('-').map(Number);
  const month = new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  return `${d} ${month} ${y}${time ? `, ${time}` : ''}`;
}

export function usePromotions(shopId: string) {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshPromotions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/shopowner/promotions?shopId=${shopId}`);
      const data = await res.json();
      setPromotions(data.promotions || []);
    } catch (err) {
      console.error('[Promotions] refresh error:', err);
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => { refreshPromotions(); }, [refreshPromotions]);

  const createPromotion = (data: Record<string, unknown>) =>
    send('/api/shopowner/promotions', 'POST', { shopId: Number(shopId), ...data });

  const updatePromotion = (id: number, data: Record<string, unknown>) =>
    send(`/api/shopowner/promotions?id=${id}`, 'PUT', { shopId: Number(shopId), ...data });

  const deletePromotion = (id: number) =>
    send(`/api/shopowner/promotions?shopId=${shopId}&id=${id}`, 'DELETE');

  const toggleStatus = (id: number, status: 'active' | 'inactive') => updatePromotion(id, { status });

  const stats = {
    total: promotions.length,
    live: promotions.filter((p) => p.state === 'live').length,
    scheduled: promotions.filter((p) => p.state === 'scheduled').length,
    linkedProducts: promotions
      .filter((p) => p.state !== 'ended')
      .reduce((sum, p) => sum + (p.product_count || 0), 0),
  };

  return {
    promotions, stats, loading,
    refreshPromotions, createPromotion, updatePromotion, deletePromotion, toggleStatus,
  };
}
