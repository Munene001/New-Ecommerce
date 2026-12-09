'use client';

import { useState } from "react";
import { Icon } from "@iconify/react";
import Button from "@/app/components/ui/button";
import ProductThumb, { formatRange } from "./productThumb";

export interface CandidateProduct {
  product_id: number;
  product_name: string;
  product_type: 'simple' | 'variable';
  status: string;
  image: string | null;
  in_other_promotion: string | null;
  has_sale_price: boolean;
  sale_price: number | null;
  regular_min: number;
  regular_max: number;
  promo_min: number;
  promo_max: number;
}

interface Props { products: CandidateProduct[]; onLink: (products: CandidateProduct[]) => void; busy: boolean; }

export default function ProductPicker({ products, onLink, busy }: Props) {
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState("");

  const toggle = (id: number) =>
    setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const visible = products.filter((p) => p.product_name.toLowerCase().includes(search.toLowerCase()));

  const handleAdd = () => {
    const chosen = products.filter((p) => selected.includes(p.product_id));
    if (!chosen.length) return;
    onLink(chosen);
    setSelected([]);
  };

  return (
    <div>
      <div className="relative mb-3">
        <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products..."
          className="w-full border border-gray-600 px-4 h-[44px] pl-10 rounded-lg bg-white text-black text-sm" />
        <Icon icon="mdi:magnify" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-5 h-5" />
      </div>

      {!visible.length ? (
        <div className="text-center py-10 text-gray-500 text-sm">No products to add.</div>
      ) : (
        <div className="divide-y divide-gray-200 max-h-[520px] overflow-y-auto">
          {visible.map((p) => {
            const blocked = !!p.in_other_promotion;
            const checked = selected.includes(p.product_id);
            const discounted = p.promo_min !== p.regular_min || p.promo_max !== p.regular_max;
            return (
              <label key={p.product_id}
                className={`flex items-center gap-3 py-3 px-1 ${blocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50'}`}>
                <input type="checkbox" checked={checked} disabled={blocked}
                  onChange={() => toggle(p.product_id)} className="w-4 h-4 accent-black" />
                <ProductThumb src={p.image} alt={p.product_name} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">{p.product_name}</div>
                  <div className="text-sm">
                    <span className="text-gray-900">{formatRange(p.regular_min, p.regular_max)}</span>
                    {discounted && !blocked && (
                      <span className="text-gray-500"> → {formatRange(p.promo_min, p.promo_max)}</span>
                    )}
                  </div>
                  {blocked ? (
                    <div className="text-xs text-gray-600">In &quot;{p.in_other_promotion}&quot;</div>
                  ) : p.has_sale_price ? (
                    <div className="text-xs text-amber-700">
                      {p.sale_price ? `Discount price KSh ${p.sale_price.toLocaleString()}` : 'Has discount prices'} — will be removed
                    </div>
                  ) : null}
                </div>
              </label>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button onClick={handleAdd} disabled={busy || !selected.length}>
          Add {selected.length ? `${selected.length} ` : ""}to promotion
        </Button>
      </div>
    </div>
  );
}
