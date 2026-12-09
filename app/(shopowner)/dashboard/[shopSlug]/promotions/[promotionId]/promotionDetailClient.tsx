'use client';

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import SimpleToast from "@/app/components/ui/simpleToast";
import LinkedProductsList, { LinkedProduct } from "../components/linkedProductsList";
import ProductPicker, { CandidateProduct } from "../components/productPicker";
import StateBadge from "../components/stateBadge";
import ConfirmModal, { ConfirmRequest } from "../components/confirmModal";
import { Promotion, DiscountType, discountLabel, formatPromoDate } from "../hooks/usePromotions";
import { promotionColor } from "@/lib/promotions";

interface Props { shopId: number; shopSlug: string; promotionId: number; }

export default function PromotionDetailClient({ shopId, shopSlug, promotionId }: Props) {
  const [promotion, setPromotion] = useState<Promotion | null>(null);
  const [linked, setLinked] = useState<LinkedProduct[]>([]);
  const [candidates, setCandidates] = useState<CandidateProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const productsUrl = `/api/shopowner/promotions/${promotionId}/products`;

  const load = useCallback(async () => {
    try {
      const [promoRes, productsRes] = await Promise.all([
        fetch(`/api/shopowner/promotions?shopId=${shopId}&id=${promotionId}`),
        fetch(`${productsUrl}?shopId=${shopId}`),
      ]);
      const promoData = await promoRes.json();
      const productsData = await productsRes.json();
      setPromotion(promoData.promotion ?? null);
      setLinked(productsData.linked || []);
      setCandidates(productsData.candidates || []);
    } catch (err) {
      console.error('[Promotions] detail load error:', err);
    } finally {
      setLoading(false);
    }
  }, [shopId, promotionId, productsUrl]);

  useEffect(() => { load(); }, [load]);

  const run = async (request: Promise<Response>, success: string) => {
    setBusy(true);
    try {
      const res = await request;
      const data = await res.json().catch(() => ({}));
      setMessage(res.ok ? { type: 'success', text: success } : { type: 'error', text: data.error || 'Something went wrong' });
      if (res.ok) await load();
    } catch {
      setMessage({ type: 'error', text: 'Network error, please try again' });
    } finally {
      setBusy(false);
    }
  };

  const handleLink = (products: CandidateProduct[]) => {
    const link = () => run(fetch(productsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shopId, productIds: products.map((p) => p.product_id) }),
    }), `Added ${products.length} product${products.length === 1 ? '' : 's'}`);

    const withSale = products.filter((p) => p.has_sale_price);
    if (!withSale.length) { link(); return; }
    setConfirming({
      title: 'Remove discount prices?',
      message: `${withSale.length === 1 ? `"${withSale[0].product_name}" has` : `${withSale.length} products have`} ` +
        `a discount price. It will be removed: a product has one discount, the promotion's.`,
      confirmLabel: 'Add anyway',
      onConfirm: link,
    });
  };

  const handleUnlink = (product: LinkedProduct) => setConfirming({
    title: 'Remove product',
    message: `Remove "${product.product_name}" from this promotion? It goes back to its regular price.`,
    confirmLabel: 'Remove',
    danger: true,
    onConfirm: () => run(fetch(`${productsUrl}?shopId=${shopId}&productId=${product.product_id}`, { method: 'DELETE' }),
      `"${product.product_name}" removed`),
  });

  const handleSetDiscount = (product: LinkedProduct, discount: { type: DiscountType; value: number } | null) => {
    run(fetch(productsUrl, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopId, productId: product.product_id,
        discountType: discount?.type ?? null, discountValue: discount?.value ?? null,
      }),
    }), 'Discount saved');
  };

  if (loading) return <div className="p-6 text-gray-500">Loading…</div>;
  if (!promotion) return <div className="p-6 text-rose-500">Promotion not found</div>;

  const ended = promotion.state === 'ended';

  return (
    <div className="md:p-4 px-2 py-6 font-[Poppins]">
      <Link href={`/dashboard/${shopSlug}/promotions`} className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-black mb-4">
        <ArrowLeft size={16} /> Back to Promotions
      </Link>

      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="w-4 h-4 rounded-full" style={{ backgroundColor: promotionColor({ theme: promotion.theme, themeColor: promotion.theme_color }) }} />
          <h1 className="text-2xl font-semibold">{promotion.name}</h1>
          {promotion.theme === 'christmas' && <span title="Christmas theme">🎄</span>}
          <StateBadge state={promotion.state} />
        </div>
        <p className="text-sm text-gray-600 mt-1">
          {discountLabel(promotion.discount_type, promotion.discount_value)}
          {' · '}{formatPromoDate(promotion.starts_at)} to {formatPromoDate(promotion.ends_at)}
        </p>
      </div>

      <SimpleToast message={message} onClose={() => setMessage(null)} />
      <ConfirmModal request={confirming} onClose={() => setConfirming(null)} />

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="text-lg font-semibold mb-1">In this promotion ({linked.length})</h2>
          <p className="text-xs text-gray-500 mb-3">Regular price → price while the promotion is live.</p>
          <LinkedProductsList products={linked} busy={busy} onUnlink={handleUnlink} onSetDiscount={handleSetDiscount} />
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="text-lg font-semibold mb-1">Add products</h2>
          {ended ? (
            <p className="text-sm text-gray-500 py-6">This promotion has ended. Create a new one to add products.</p>
          ) : (
            <>
              <p className="text-xs text-gray-500 mb-3">A product&apos;s own discount price is removed when it joins.</p>
              <ProductPicker products={candidates} onLink={handleLink} busy={busy} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
