'use client';

import { Icon } from "@iconify/react";
import Link from "next/link";
import Switch from "@/app/components/ui/switch";
import StateBadge from "./stateBadge";
import { Promotion, discountLabel, formatPromoDate } from "../hooks/usePromotions";
import { promotionColor } from "@/lib/promotions";

interface Props {
  promotions: Promotion[];
  loading: boolean;
  shopSlug: string;
  onEdit: (promotion: Promotion) => void;
  onDelete: (promotion: Promotion) => void;
  onToggle: (promotion: Promotion) => void;
}

const SkeletonRow = () => (
  <div className="flex flex-row border-b border-gray-300 h-[72px] items-center w-full">
    <div className="w-[24%] px-4"><div className="h-4 bg-gray-200 rounded w-32 animate-pulse"></div></div>
    <div className="w-[14%] px-4"><div className="h-4 bg-gray-200 rounded w-20 animate-pulse"></div></div>
    <div className="w-[18%] px-4"><div className="h-4 bg-gray-200 rounded w-28 animate-pulse"></div></div>
    <div className="w-[10%] px-4"><div className="h-6 bg-gray-200 rounded-full w-16 animate-pulse"></div></div>
    <div className="w-[10%] px-4"><div className="h-4 bg-gray-200 rounded w-12 animate-pulse"></div></div>
    <div className="w-[8%] px-4"><div className="h-6 bg-gray-200 rounded-full w-12 animate-pulse"></div></div>
    <div className="w-[16%] px-4"><div className="h-4 bg-gray-200 rounded w-24 animate-pulse"></div></div>
  </div>
);

const isOn = (p: Promotion) => p.status === 'active' && p.state !== 'ended';
const canDelete = (p: Promotion) => !isOn(p) && Number(p.sales_count) === 0;
const deleteHint = (p: Promotion) =>
  isOn(p) ? 'Turn it off to delete'
    : Number(p.sales_count) > 0 ? 'Has sales: it stays for your orders (it does nothing while off)'
    : 'Delete';

export default function PromotionsTable({ promotions, loading, shopSlug, onEdit, onDelete, onToggle }: Props) {
  return (
    <div className="w-full relative">
      <div className="w-full overflow-x-auto">
        <div className="min-w-[1000px] md:min-w-0">
          <div className="flex flex-row border-b border-gray-400 h-[52px] items-center text-gray-700 font-semibold text-sm bg-gray-100 w-full">
            <div className="w-[24%] px-4">Promotion</div>
            <div className="w-[14%] px-4">Discount</div>
            <div className="w-[18%] px-4">Dates</div>
            <div className="w-[10%] px-4">Status</div>
            <div className="w-[10%] px-4">Products</div>
            <div className="w-[8%] px-4">On</div>
            <div className="w-[16%] px-4">Actions</div>
          </div>

          {loading && promotions.length === 0 ? (
            <div className="mt-2">{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}</div>
          ) : promotions.length > 0 ? (
            <div className="mt-2">
              {promotions.map((p) => (
                <div key={p.promotion_id}
                  className="flex flex-row border-b border-gray-300 min-h-[72px] items-center hover:bg-gray-100 transition-colors w-full">
                  <div className="w-[24%] px-4 min-w-0">
                    <Link href={`/dashboard/${shopSlug}/promotions/${p.promotion_id}`} className="flex items-center gap-2 group">
                      <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: promotionColor({ theme: p.theme, themeColor: p.theme_color }) }} />
                      <span className="font-medium text-gray-900 text-sm truncate group-hover:underline">{p.name}</span>
                      {p.theme === 'christmas' && <span title="Christmas theme">🎄</span>}
                    </Link>
                    {p.message && <div className="text-gray-500 text-xs truncate mt-0.5">{p.message}</div>}
                  </div>

                  <div className="w-[14%] px-4 text-sm text-gray-900">
                    {discountLabel(p.discount_type, p.discount_value)}
                  </div>

                  <div className="w-[18%] px-4">
                    <div className="text-gray-900 text-sm">{formatPromoDate(p.starts_at)}</div>
                    <div className="text-gray-500 text-xs">to {formatPromoDate(p.ends_at)}</div>
                  </div>

                  <div className="w-[10%] px-4"><StateBadge state={p.state} /></div>

                  <div className="w-[10%] px-4">
                    <Link href={`/dashboard/${shopSlug}/promotions/${p.promotion_id}`}
                      className="text-sm text-gray-900 underline-offset-2 hover:underline">
                      {p.product_count} {p.product_count === 1 ? 'product' : 'products'}
                    </Link>
                  </div>

                  <div className="w-[8%] px-4">
                    <Switch checked={p.status === 'active'} disabled={p.state === 'ended'}
                      onCheckedChange={() => onToggle(p)} />
                  </div>

                  <div className="w-[16%] px-4 flex gap-2">
                    <Link href={`/dashboard/${shopSlug}/promotions/${p.promotion_id}`}
                      className="text-xs px-3 py-1 rounded border border-black text-black hover:bg-gray-50">Products</Link>
                    <button onClick={() => onEdit(p)}
                      className="text-xs px-3 py-1 rounded border border-black text-black hover:bg-gray-50">Edit</button>
                    {/* Delete: only when off or ended, and without sales (those stay, for the orders) */}
                    <button onClick={() => onDelete(p)} disabled={!canDelete(p)}
                      title={deleteHint(p)}
                      className="text-xs px-2 py-1 rounded border border-rose-400 text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed">
                      <Icon icon="mdi:delete-outline" className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col justify-center items-center h-64 text-gray-600">
              <Icon icon="mdi:tag-outline" className="w-16 h-16 mb-4 text-gray-500" />
              <p className="text-lg font-medium">No promotions yet</p>
              <p className="text-sm">Create one, then add products to it</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
