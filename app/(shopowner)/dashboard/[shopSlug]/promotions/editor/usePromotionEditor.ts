'use client';

// Loads what the editor needs (the promotion, products, normal delivery zones, shop's colour) and
// saves it. The form itself is in form.ts.
import { useCallback, useEffect, useState } from "react";
import type { Promotion } from "../hooks/usePromotions";
import type { NormalZone, PromotionForm, ShopProduct } from "./form";
import { toPayload } from "./form";

export interface EditorData {
  promotion: Promotion | null; // null = new
  products: ShopProduct[];
  normalZones: NormalZone[];
  deliveryEnabled: boolean;
  shopColor: string;
}

async function getJson(url: string) {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load the promotion');
  return data;
}

async function fetchEditorData(shopId: number, shopSlug: string, promotionId: number | null): Promise<EditorData> {
  const [promo, products, zones, toggle, shop] = await Promise.all([
    promotionId ? getJson(`/api/shopowner/promotions?shopId=${shopId}&id=${promotionId}`) : null,
    getJson(`/api/shopowner/promotions/products?shopId=${shopId}${promotionId ? `&promotionId=${promotionId}` : ''}`),
    getJson(`/api/shopowner/payments/delivery?shop_id=${shopId}&zones=normal`),
    getJson(`/api/shopowner/payments/delivery/toggle?shop_id=${shopId}`),
    getJson(`/api/shops/${shopSlug}`).catch(() => ({})), // without it the colours start at black
  ]);
  return {
    promotion: promo?.promotion ?? null,
    products: products.products ?? [],
    normalZones: zones.data ?? [],
    deliveryEnabled: toggle.data?.delivery_enabled === 1,
    shopColor: /^#[0-9A-Fa-f]{6}$/.test(shop.secondaryColor) ? shop.secondaryColor : '#000000',
  };
}

export function usePromotionEditor(shopId: number, shopSlug: string, promotionId: number | null) {
  const [data, setData] = useState<EditorData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(() => fetchEditorData(shopId, shopSlug, promotionId).then(
    (loaded) => { setData(loaded); setLoadError(null); },
    (err) => setLoadError(err instanceof Error ? err.message : 'Could not load the promotion'),
  ), [shopId, shopSlug, promotionId]);

  useEffect(() => { load(); }, [load]);

  const save = async (form: PromotionForm): Promise<{ id?: number; error?: string }> => {
    try {
      const res = await fetch(`/api/shopowner/promotions${promotionId ? `?id=${promotionId}` : ''}`, {
        method: promotionId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId, ...toPayload(form) }),
      });
      const result = await res.json().catch(() => ({}));
      return res.ok ? { id: result.promotion_id } : { error: result.error || 'Could not save the promotion' };
    } catch {
      return { error: 'Network error, please try again' };
    }
  };

  return { data, loadError, load, save };
}
