'use client';

// Tick products in or out of the promotion. It opens in place of the list, not over the page.
import { useState } from "react";
import { Search } from "lucide-react";
import { formatRange } from "../../components/productThumb";
import type { ShopProduct } from "../form";
import { inputClass } from "../ui";
import { ProductInfo } from "./productRow";

const PAGE = 50; // rows drawn at a time

interface Props {
  products: ShopProduct[];
  picked: Set<number>;
  onAdd: (products: ShopProduct[]) => void;
  onRemove: (id: number) => void;
  onDone: () => void;
}

export default function ProductPicker({ products, picked, onAdd, onRemove, onDone }: Props) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const term = search.trim().toLowerCase();
  const matching = products.filter((p) => p.product_name.toLowerCase().includes(term));
  const addable = matching.filter((p) => !picked.has(p.product_id));

  return (
    <div className="overflow-hidden rounded-xl border-2 border-three">
      <div className="space-y-3 border-b border-orange-200 bg-orange-50 p-3 sm:px-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-black">Tick the products to include</p>
          {addable.length > 0 && (
            <button type="button" onClick={() => onAdd(addable)}
              className="shrink-0 text-sm font-semibold text-orange-700 underline-offset-2 hover:underline">
              {term ? 'Tick these' : 'Tick all'} {addable.length}
            </button>
          )}
        </div>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black" />
          <input aria-label="Search products" value={search} placeholder="Search products"
            onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }}
            onKeyDown={(e) => { if (e.key === 'Escape') setSearch(''); }}
            className={`${inputClass()} !pl-9`} />
        </div>
      </div>

      {matching.length === 0 && (
        <p className="px-4 py-10 text-center text-sm text-black">
          {term ? 'No products match your search.' : 'You have no published products yet.'}
        </p>
      )}
      <ul className="max-h-[440px] divide-y divide-gray-200 overflow-y-auto">
        {matching.slice(0, limit).map((p) => {
          const ticked = picked.has(p.product_id);
          return (
            <li key={p.product_id}>
              <label className={`flex cursor-pointer items-center gap-3 p-3 sm:px-4 ${
                ticked ? "bg-orange-50/60" : "hover:bg-orange-50/60"}`}>
                <input type="checkbox" checked={ticked}
                  onChange={() => (ticked ? onRemove(p.product_id) : onAdd([p]))}
                  className="h-5 w-5 shrink-0 accent-three" />
                <ProductInfo product={p}>
                  <span className="mt-0.5 block text-sm text-black">
                    {formatRange(p.current_min, p.current_max)}
                  </span>
                </ProductInfo>
              </label>
            </li>
          );
        })}
        {matching.length > limit && (
          <li>
            <button type="button" onClick={() => setLimit(limit + PAGE)}
              className="h-11 w-full text-sm font-semibold text-orange-700 hover:bg-orange-50">
              Show more ({matching.length - limit})
            </button>
          </li>
        )}
      </ul>

      <div className="flex items-center justify-between gap-3 border-t border-orange-200 bg-orange-50 p-3 sm:px-4">
        <p className="text-sm font-semibold text-black">{picked.size} ticked</p>
        <button type="button" onClick={onDone}
          className="h-11 rounded-lg bg-three px-6 text-sm font-semibold text-white hover:bg-three/90">
          Done
        </button>
      </div>
    </div>
  );
}
