'use client';

import { Icon } from "@iconify/react";

/** Same-size product image for the promotion screens. */
export default function ProductThumb({ src, alt }: { src: string | null; alt: string }) {
  return (
    <div className="w-16 h-16 bg-gray-100 rounded-sm overflow-hidden flex-shrink-0">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-gray-400">
          <Icon icon="mdi:image-off" className="w-6 h-6" />
        </div>
      )}
    </div>
  );
}

export function formatRange(min: number, max: number): string {
  const f = (n: number) => `KSh ${Number(n).toLocaleString()}`;
  return min === max ? f(min) : `${f(min)} – ${f(max)}`;
}
