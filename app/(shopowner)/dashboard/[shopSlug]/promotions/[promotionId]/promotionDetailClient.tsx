'use client';

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import SimpleToast from "@/app/components/ui/simpleToast";
import LinkedProductsList from "../components/linkedProductsList";
import ProductPicker from "../components/productPicker";

interface Props { shopId: number; shopSlug: string; promotionId: number; }

export default function PromotionDetailClient({ shopId, shopSlug, promotionId }: Props) {
  const [promotion, setPromotion] = useState<any>(null);
  const [linked, setLinked] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [promoRes, linkedRes, candRes] = await Promise.all([
        fetch(`/api/shopowner/promotions?shopId=${shopId}&id=${promotionId}`),
        fetch(`/api/shopowner/products?shopId=${shopId}&promotionId=${promotionId}&limit=100`),
        fetch(`/api/shopowner/products?shopId=${shopId}&promotionId=none&hasDiscount=true&limit=100`),
      ]);
      const promoData = await promoRes.json();
      const linkedData = await linkedRes.json();
      const candData = await candRes.json();

      setPromotion(promoData.promotion);
      setLinked(linkedData.products || []);
      setCandidates(candData.products || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [shopId, promotionId]);

  useEffect(() => { load(); }, [load]);

  const handleLink = async (productIds: number[]) => {
    setBusy(true);
    try {
      const res = await fetch('/api/shopowner/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId, promotionId, productIds, action: 'link' }),
      });
      if (res.ok) {
        setMessage({ type: 'success', text: `Linked ${productIds.length} product(s)` });
        await load();
      } else {
        setMessage({ type: 'error', text: 'Failed to link products' });
      }
    } finally { setBusy(false); }
  };

  const handleUnlink = async (productId: number) => {
    setBusy(true);
    try {
      const res = await fetch('/api/shopowner/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId, productIds: [productId], action: 'unlink' }),
      });
      if (res.ok) {
        setMessage({ type: 'success', text: 'Product unlinked' });
        await load();
      } else {
        setMessage({ type: 'error', text: 'Failed to unlink product' });
      }
    } finally { setBusy(false); }
  };

  if (loading) return <div className="p-6 text-gray-500">Loading…</div>;
  if (!promotion) return <div className="p-6 text-rose-500">Promotion not found</div>;

  return (
    <div className="md:p-4 px-2 py-6 font-[Poppins]">
      <Link href={`/dashboard/${shopSlug}/promotions`} className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-black mb-4">
        <ArrowLeft size={16} /> Back to Promotions
      </Link>

      <div className="mb-6">
        <div className="flex items-center gap-3">
          <span className="w-4 h-4 rounded-full" style={{ backgroundColor: promotion.theme_color }} />
          <h1 className="text-2xl font-semibold">{promotion.name}</h1>
          <span className={`text-xs px-2 py-1 rounded-full border font-medium ${
            promotion.status === 'active' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-gray-100 text-gray-800 border-gray-300'
          }`}>{promotion.status}</span>
        </div>
        <p className="text-sm text-gray-500 mt-1">
          <code className="bg-gray-100 px-2 py-0.5 rounded">{promotion.slug}</code>
          {promotion.starts_at && <> · {new Date(promotion.starts_at).toLocaleDateString()} — {promotion.ends_at ? new Date(promotion.ends_at).toLocaleDateString() : '∞'}</>}
        </p>
      </div>

      <SimpleToast message={message} onClose={() => setMessage(null)} />

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="text-lg font-semibold mb-3">Linked Products ({linked.length})</h2>
          <LinkedProductsList products={linked} onUnlink={handleUnlink} busy={busy} />
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="text-lg font-semibold mb-3">Add Products</h2>
          <ProductPicker products={candidates} onLink={handleLink} busy={busy} />
        </div>
      </div>
    </div>
  );
}
