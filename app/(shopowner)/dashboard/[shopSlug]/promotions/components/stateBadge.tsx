'use client';

import { PromotionState } from "../hooks/usePromotions";

const STYLES: Record<PromotionState, { label: string; className: string }> = {
  live: { label: "Live", className: "bg-green-100 text-green-800" },
  scheduled: { label: "Scheduled", className: "bg-blue-100 text-blue-800" },
  off: { label: "Off", className: "bg-yellow-100 text-yellow-800" },
  ended: { label: "Ended", className: "bg-gray-100 text-gray-600" },
};

export default function StateBadge({ state }: { state: PromotionState }) {
  const s = STYLES[state] ?? STYLES.off;
  return <span className={`inline-block px-2 py-1 text-xs rounded-full font-medium ${s.className}`}>{s.label}</span>;
}
