'use client';

import { useCallback, useEffect, useState } from "react";

export interface Promotion {
  promotion_id: number; name: string; slug: string; description: string | null;
  starts_at: string | null; ends_at: string | null;
  status: 'active' | 'inactive'; theme_color: string; product_count: number;
}

export function usePromotions(shopId: string) {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const refreshPromotions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/shopowner/promotions?shopId=${shopId}`);
      const data = await res.json();
      setPromotions(data.promotions || []);
      setHasMore(false);
    } catch (err) {
      console.error('usePromotions refresh error:', err);
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => { refreshPromotions(); }, [refreshPromotions]);

  const createPromotion = async (data: any) => {
    try {
      const res = await fetch('/api/shopowner/promotions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId: Number(shopId), ...data }),
      });
      return res.ok;
    } catch { return false; }
  };

  const updatePromotion = async (id: number, data: any) => {
    try {
      const res = await fetch(`/api/shopowner/promotions?id=${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId: Number(shopId), ...data }),
      });
      return res.ok;
    } catch { return false; }
  };

  const deletePromotion = async (id: number) => {
    try {
      const res = await fetch(`/api/shopowner/promotions?shopId=${shopId}&id=${id}`, { method: 'DELETE' });
      return res.ok;
    } catch { return false; }
  };

  const toggleStatus = async (id: number, status: 'active' | 'inactive') => updatePromotion(id, { status });

  const stats = {
    total: promotions.length,
    active: promotions.filter(p => p.status === 'active').length,
    inactive: promotions.filter(p => p.status === 'inactive').length,
    linkedProducts: promotions.reduce((sum, p) => sum + (p.product_count || 0), 0),
  };

  return {
    promotions, stats, loading, hasMore,
    loadMore: async () => {},
    refreshPromotions, createPromotion, updatePromotion, deletePromotion, toggleStatus,
  };
}
