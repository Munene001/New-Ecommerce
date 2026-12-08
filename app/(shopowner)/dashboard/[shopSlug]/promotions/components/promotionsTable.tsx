'use client';

import { useRef, useCallback } from "react";
import { Icon } from "@iconify/react";
import Link from "next/link";

interface Promotion {
  promotion_id: number; name: string; slug: string; description: string | null;
  starts_at: string | null; ends_at: string | null;
  status: 'active' | 'inactive'; theme_color: string; product_count: number;
}

interface Props {
  promotions: Promotion[]; loading: boolean; hasMore: boolean; loadMore: () => void;
  onEdit: (id: number) => void; onDelete: (id: number) => void;
  onToggle: (id: number, current: 'active' | 'inactive') => void; shopSlug: string;
}

const SkeletonRow = () => (
  <div className="flex flex-row border-b border-gray-300 h-[72px] items-center w-full">
    <div className="w-[22%] px-4"><div className="h-4 bg-gray-300 rounded w-32 animate-pulse"></div></div>
    <div className="w-[18%] px-4"><div className="h-4 bg-gray-300 rounded w-24 animate-pulse"></div></div>
    <div className="w-[16%] px-4"><div className="h-4 bg-gray-300 rounded w-28 animate-pulse"></div></div>
    <div className="w-[12%] px-4"><div className="h-6 bg-gray-300 rounded-full w-20 animate-pulse"></div></div>
    <div className="w-[10%] px-4"><div className="h-4 bg-gray-300 rounded w-12 animate-pulse"></div></div>
    <div className="w-[22%] px-4"><div className="h-4 bg-gray-300 rounded w-32 animate-pulse"></div></div>
  </div>
);

const formatDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export default function PromotionsTable({
  promotions, loading, hasMore, loadMore, onEdit, onDelete, onToggle, shopSlug,
}: Props) {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const lastRef = useCallback((node: HTMLDivElement | null) => {
    if (loading) return;
    if (observerRef.current) observerRef.current.disconnect();
    observerRef.current = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasMore) loadMore();
    });
    if (node) observerRef.current.observe(node);
  }, [loading, hasMore, loadMore]);

  return (
    <div className="w-full relative">
      <div className="w-full overflow-x-auto">
        <div className="min-w-[1000px] md:min-w-0">
          <div className="flex flex-row border-b border-gray-400 h-[52px] items-center text-gray-700 font-semibold text-sm bg-gray-100 w-full">
            <div className="w-[22%] px-4 text-left">Promotion</div>
            <div className="w-[18%] px-4 text-left">Slug</div>
            <div className="w-[16%] px-4 text-left">Duration</div>
            <div className="w-[12%] px-4 text-left">Status</div>
            <div className="w-[10%] px-4 text-left">Products</div>
            <div className="w-[22%] px-4 text-left">Actions</div>
          </div>

          {loading && promotions.length === 0 ? (
            <div className="mt-2">{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}</div>
          ) : promotions.length > 0 ? (
            <div className="mt-2">
              {promotions.map((p, index) => (
                <div key={p.promotion_id} ref={index === promotions.length - 1 ? lastRef : null}
                  className="flex flex-row border-b border-gray-300 min-h-[72px] items-center hover:bg-gray-100 transition-colors w-full">
                  <div className="w-[22%] px-4 text-left">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.theme_color }} />
                      <span className="font-semibold text-gray-800 text-sm truncate">{p.name}</span>
                    </div>
                    {p.description && <div className="text-gray-500 text-xs truncate">{p.description}</div>}
                  </div>

                  <div className="w-[18%] px-4 text-left">
                    <code className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-700">{p.slug}</code>
                  </div>

                  <div className="w-[16%] px-4 text-left">
                    <div className="text-black text-sm">{formatDate(p.starts_at)}</div>
                    <div className="text-gray-500 text-xs">to {formatDate(p.ends_at)}</div>
                  </div>

                  <div className="w-[12%] px-4 text-left">
                    <span className={`text-xs px-2 py-1 rounded-full border font-medium ${
                      p.status === 'active' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-gray-100 text-gray-800 border-gray-300'
                    }`}>{p.status}</span>
                  </div>

                  <div className="w-[10%] px-4 text-left">
                    <Link href={`/dashboard/${shopSlug}/promotions/${p.promotion_id}`}
                      className="text-sm text-blue-600 hover:underline">{p.product_count} products</Link>
                  </div>

                  <div className="w-[22%] px-4 text-left flex gap-2">
                    <button onClick={() => onToggle(p.promotion_id, p.status)} className="text-xs px-3 py-1 rounded border border-gray-400 hover:bg-gray-50">
                      {p.status === 'active' ? 'Pause' : 'Activate'}
                    </button>
                    <button onClick={() => onEdit(p.promotion_id)} className="text-xs px-3 py-1 rounded border border-gray-400 hover:bg-gray-50">Edit</button>
                    <button onClick={() => onDelete(p.promotion_id)} className="text-xs px-3 py-1 rounded border border-rose-400 text-rose-600 hover:bg-rose-50">Delete</button>
                  </div>
                </div>
              ))}
              {loading && promotions.length > 0 && (
                <div className="flex justify-center items-center py-4"><Icon icon="mdi:loading" className="animate-spin w-6 h-6 text-amber-700" /></div>
              )}
              {!hasMore && promotions.length > 0 && (
                <div className="text-center py-4 text-gray-600 text-sm">No more promotions to load</div>
              )}
            </div>
          ) : (
            <div className="flex flex-col justify-center items-center h-64 text-gray-600">
              <Icon icon="mdi:tag-outline" className="w-16 h-16 mb-4 text-gray-500" />
              <p className="text-lg font-medium">No promotions found</p>
              <p className="text-sm">Create your first promotion to get started</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
