'use client';

// The delivery choice as checkout shows it: cheapest first, the first one selected.
export interface PreviewZone { key: string; name: string; fee: number }

export default function ZonesPreview({ zones, emptyText }: { zones: PreviewZone[]; emptyText: string }) {
  if (!zones.length) return <p className="text-xs text-black">{emptyText}</p>;
  const sorted = [...zones].sort((a, b) => a.fee - b.fee);
  return (
    <ul className="space-y-1.5">
      {sorted.map((z, i) => (
        <li key={z.key} className={`flex items-center gap-2.5 rounded-lg border bg-white p-2.5 ${
          i === 0 ? "border-three" : "border-gray-300"}`}>
          <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
            i === 0 ? "border-three" : "border-gray-300"}`}>
            {i === 0 && <span className="h-1.5 w-1.5 rounded-full bg-three" />}
          </span>
          <span className="min-w-0 flex-1 break-words text-xs font-medium text-black">{z.name}</span>
          <span className={`shrink-0 text-xs font-semibold ${z.fee === 0 ? "text-green-700" : "text-black"}`}>
            {z.fee === 0 ? 'Free' : `KES ${z.fee.toLocaleString()}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
