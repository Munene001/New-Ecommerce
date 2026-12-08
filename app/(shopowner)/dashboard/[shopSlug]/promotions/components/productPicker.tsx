'use client';

import { useState } from "react";
import { Icon } from "@iconify/react";
import Button from "@/app/components/ui/button";

interface Product {
  product_id: number; product_name: string; price: number;
  discount_price: number | null; primary_image: string | null;
}

interface Props { products: Product[]; onLink: (productIds: number[]) => void; busy: boolean; }

export default function ProductPicker({ products, onLink, busy }: Props) {
  const [selected, setSelected] = useState<number[]>([]);

  const toggle = (id: number) => {
    setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const handleAdd = () => {
    if (!selected.length) return;
    onLink(selected);
    setSelected([]);
  };

  if (!products.length) {
    return (
      <div className="text-center py-8 text-gray-500 text-sm">
        No eligible products. Products must have a discount price and not already be in a promotion.
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-2 max-h-96 overflow-y-auto">
        {products.map((p) => (
          <label key={p.product_id} className="flex items-center gap-3 p-2 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
            <input type="checkbox" checked={selected.includes(p.product_id)}
              onChange={() => toggle(p.product_id)} className="w-4 h-4" />
            <div className="w-12 h-12 bg-gray-100 rounded overflow-hidden flex-shrink-0">
              {p.primary_image ? (
                <img src={p.primary_image} alt={p.product_name} className="w-full h-full object-cover" />
              ) : (
                <Icon icon="mdi:image-off" className="w-full h-full p-2 text-gray-400" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-gray-800 truncate">{p.product_name}</div>
              <div className="text-xs text-gray-500">
                KSh {Number(p.price).toLocaleString()}
                {p.discount_price != null && (
                  <span className="ml-2 text-emerald-600">→ KSh {Number(p.discount_price).toLocaleString()}</span>
                )}
              </div>
            </div>
          </label>
        ))}
      </div>
      <div className="mt-4 flex justify-end">
        <Button onClick={handleAdd} disabled={busy || !selected.length}>
          Add {selected.length ? `${selected.length} ` : ""}selected
        </Button>
      </div>
    </div>
  );
}
