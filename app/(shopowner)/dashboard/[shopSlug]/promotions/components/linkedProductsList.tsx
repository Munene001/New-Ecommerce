'use client';

import { useState } from "react";
import ProductThumb, { formatRange } from "./productThumb";
import { DiscountType, discountLabel } from "../hooks/usePromotions";

export interface LinkedProduct {
  product_id: number;
  product_name: string;
  product_type: 'simple' | 'variable';
  status: string;
  image: string | null;
  own_discount: { type: DiscountType; value: number } | null;
  regular_min: number;
  regular_max: number;
  promo_min: number;
  promo_max: number;
}

interface Props {
  products: LinkedProduct[];
  busy: boolean;
  onUnlink: (product: LinkedProduct) => void;
  onSetDiscount: (product: LinkedProduct, discount: { type: DiscountType; value: number } | null) => void;
}

function OwnDiscountEditor({ product, busy, onSave, onCancel }: {
  product: LinkedProduct; busy: boolean;
  onSave: (d: { type: DiscountType; value: number } | null) => void; onCancel: () => void;
}) {
  const [type, setType] = useState<DiscountType>(product.own_discount?.type ?? 'percent');
  const [value, setValue] = useState(product.own_discount ? String(product.own_discount.value) : '');

  return (
    <div className="flex flex-wrap items-center gap-2 mt-2">
      <select value={type} onChange={(e) => setType(e.target.value as DiscountType)}
        className="border border-gray-600 rounded-sm h-9 px-2 text-sm bg-white">
        <option value="percent">% off</option>
        <option value="amount_off">KSh off</option>
      </select>
      <input type="number" min="1" step="any" value={value} onChange={(e) => setValue(e.target.value)}
        className="border border-gray-600 rounded-sm h-9 px-2 text-sm w-24" placeholder={type === 'percent' ? '20' : '200'} />
      <button disabled={busy || !(Number(value) > 0)} onClick={() => onSave({ type, value: Number(value) })}
        className="text-xs px-3 h-9 rounded-sm bg-black text-white disabled:opacity-40">Save</button>
      {product.own_discount && (
        <button disabled={busy} onClick={() => onSave(null)}
          className="text-xs px-3 h-9 rounded-sm border border-black">Use the promotion&apos;s</button>
      )}
      <button onClick={onCancel} className="text-xs px-2 h-9 text-gray-600 hover:underline">Cancel</button>
    </div>
  );
}

export default function LinkedProductsList({ products, busy, onUnlink, onSetDiscount }: Props) {
  const [editingId, setEditingId] = useState<number | null>(null);

  if (!products.length) {
    return <div className="text-center py-10 text-gray-500 text-sm">No products yet. Add some from the list.</div>;
  }

  return (
    <div className="divide-y divide-gray-200">
      {products.map((p) => {
        const discounted = p.promo_min !== p.regular_min || p.promo_max !== p.regular_max;
        return (
          <div key={p.product_id} className="flex items-start gap-3 py-3">
            <ProductThumb src={p.image} alt={p.product_name} />
            <div className="flex-1 min-w-0">
              <div className="font-medium text-gray-900 text-sm truncate">{p.product_name}</div>
              <div className="text-sm mt-0.5">
                {discounted ? (
                  <>
                    <span className="text-gray-400 line-through mr-2">{formatRange(p.regular_min, p.regular_max)}</span>
                    <span className="font-semibold text-gray-900">{formatRange(p.promo_min, p.promo_max)}</span>
                  </>
                ) : (
                  <span className="text-gray-900">{formatRange(p.regular_min, p.regular_max)}</span>
                )}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                {p.own_discount ? <>Own discount: {discountLabel(p.own_discount.type, p.own_discount.value)}</> : "Promotion's discount"}
                {p.product_type === 'variable' && ' · every variant'}
                {p.status !== 'published' && <span className="ml-2 text-yellow-700">· draft, not on the shop</span>}
              </div>
              {editingId === p.product_id ? (
                <OwnDiscountEditor product={p} busy={busy} onCancel={() => setEditingId(null)}
                  onSave={(d) => { onSetDiscount(p, d); setEditingId(null); }} />
              ) : (
                <button onClick={() => setEditingId(p.product_id)} disabled={busy}
                  className="text-xs text-gray-700 underline underline-offset-2 mt-1 hover:text-black">
                  {p.own_discount ? 'Change own discount' : 'Set own discount'}
                </button>
              )}
            </div>
            <button onClick={() => onUnlink(p)} disabled={busy}
              className="text-xs px-3 py-1 rounded border border-rose-400 text-rose-600 hover:bg-rose-50 disabled:opacity-50">
              Remove
            </button>
          </div>
        );
      })}
    </div>
  );
}
