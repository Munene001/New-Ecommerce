'use client';

// Promotions in Point of Sale: the tag on a product, and the line saying whether promotion prices
// apply here, with a link to the switch on the promotion's page.
import Link from 'next/link';
import { Tag } from 'lucide-react';
import type { POSProduct } from '@/lib/hooks/usePos';

export function PromoTag({ promotion }: { promotion: POSProduct['promotion'] }) {
  if (!promotion?.live || !promotion.has_discount) return null;
  return promotion.in_prices ? (
    <span title={`Promotion price: ${promotion.name}`}
      className="absolute left-1 top-1 max-w-[calc(100%-8px)] truncate rounded bg-three px-1.5 py-0.5 text-[10px] font-bold text-white">
      {promotion.name}
    </span>
  ) : (
    <span title={`${promotion.name} is for online orders only. This is the normal price.`}
      className="absolute left-1 top-1 rounded border border-gray-400 bg-white px-1.5 py-0.5 text-[10px] font-bold text-black">
      Online offer only
    </span>
  );
}

export function PromoBar({ products, shopSlug }: { products: POSProduct[]; shopSlug: string }) {
  // Only one promotion is ever live
  const promotion = products.find((p) => p.promotion?.live && p.promotion.has_discount)?.promotion;
  if (!promotion) return null;
  return (
    <div className="flex-shrink-0 flex items-start gap-2 border-t border-orange-200 bg-orange-50 px-4 py-2 text-xs leading-5 text-black">
      <Tag className="mt-0.5 h-4 w-4 flex-shrink-0 text-three" />
      <p>
        {promotion.in_prices ? (
          <><b>{promotion.name}</b> prices apply here too. Want them online only? </>
        ) : (
          <><b>{promotion.name}</b> is online only, so these are the normal prices. Want it here too? </>
        )}
        <Link href={`/dashboard/${shopSlug}/promotions/${promotion.id}#pos-prices`}
          className="font-bold text-orange-700 underline underline-offset-2">
          {promotion.in_prices ? 'Switch it off in the promotion' : 'Switch it on in the promotion'}
        </Link>
      </p>
    </div>
  );
}
