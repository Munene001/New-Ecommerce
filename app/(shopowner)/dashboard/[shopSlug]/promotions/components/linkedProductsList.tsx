'use client';

import { Icon } from "@iconify/react";

interface Product {
  product_id: number; product_name: string; price: number;
  discount_price: number | null; primary_image: string | null;
}

interface Props { products: Product[]; onUnlink: (productId: number) => void; busy: boolean; }

export default function LinkedProductsList({ products, onUnlink, busy }: Props) {
  if (!products.length) {
    return <div className="text-center py-8 text-gray-500 text-sm">No products linked yet. Add some from below.</div>;
  }

  return (
    <div className="space-y-2">
      {products.map((p) => (
        <div key={p.product_id} className="flex items-center gap-3 p-2 border border-gray-200 rounded-lg hover:bg-gray-50">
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
          <button onClick={() => onUnlink(p.product_id)} disabled={busy}
            className="text-xs px-3 py-1 rounded border border-rose-400 text-rose-600 hover:bg-rose-50 disabled:opacity-50">
            Unlink
          </button>
        </div>
      ))}
    </div>
  );
}
