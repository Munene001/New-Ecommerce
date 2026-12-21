'use client';

import { useCallback, useEffect, useState } from 'react';
import type { IncompleteItem } from '../contact';

export interface IncompleteOrder {
  order_id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_fee: number;
  delivery_zone: string | null;
  total: number;
  created_at: string;
  reason: string;
  items: IncompleteItem[];
}

interface IncompleteData {
  enabled: boolean;
  summary: { orders: number; customers: number; amount: number };
  orders: IncompleteOrder[];
}

const PAGE = 20;
export const MOST_SHOWN = 100; // the API's limit

export function useIncompletePayments(shopId: number) {
  const [data, setData] = useState<IncompleteData | null>(null);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/shopowner/orders/incomplete?shop_id=${shopId}&limit=${limit}`);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      setData(await res.json());
      setFailed(false);
    } catch (error) {
      console.error('Failed to fetch incomplete payments:', error);
      setFailed(true);
    }
  }, [shopId, limit]);

  // Now, every 30 seconds, and on coming back to the tab: a customer may have paid meanwhile
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const first = setTimeout(refresh, 0);
    const interval = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // Returns an error message, or null when it worked
  const update = async (orderId: number, body: Record<string, unknown>): Promise<string | null> => {
    let error: string | null = null;
    try {
      const res = await fetch(`/api/shopowner/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) error = (await res.json().catch(() => null))?.error ?? 'Something went wrong. Please try again.';
    } catch {
      error = 'Could not connect. Please try again.';
    }
    await refresh();
    return error;
  };

  const shown = data?.orders.length ?? 0;
  const remaining = (data?.summary.orders ?? 0) - shown;

  return {
    data,
    failed,
    refresh,
    remaining,
    canShowMore: remaining > 0 && limit < MOST_SHOWN,
    showMore: () => setLimit((current) => Math.min(MOST_SHOWN, current + PAGE)),
    markPaid: (orderId: number) => update(orderId, { action: 'payment', value: 'paid' }),
    // Refused if the customer has just paid
    cancelUnpaid: (orderId: number) => update(orderId, { action: 'cancel', unpaidOnly: true }),
  };
}
