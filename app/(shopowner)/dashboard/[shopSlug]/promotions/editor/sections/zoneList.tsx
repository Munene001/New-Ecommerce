'use client';

// An editable list of delivery zones: name and fee in place, remove, add.
import { Plus, Trash2 } from "lucide-react";
import { FormErrors, newZone, ZoneRow } from "../form";
import { ErrorText, inputClass } from "../ui";

interface Props { zones: ZoneRow[]; errors: FormErrors; onChange: (zones: ZoneRow[]) => void }

export default function ZoneList({ zones, errors, onChange }: Props) {
  const edit = (key: string, changes: Partial<ZoneRow>) =>
    onChange(zones.map((z) => (z.key === key ? { ...z, ...changes } : z)));

  return (
    <div className="rounded-xl border border-gray-300">
      {zones.map((z, i) => {
        const nameError = errors[`zone:${z.key}:name`];
        const feeError = errors[`zone:${z.key}:fee`];
        const fee = z.fee.trim() === '' ? null : Number(z.fee);
        const changed = z.normalFee !== null && fee !== z.normalFee;
        return (
          <div key={z.key} className="flex flex-wrap items-start gap-2 border-b border-gray-200 p-3 sm:flex-nowrap">
            <div className="w-full min-w-0 sm:flex-1">
              <input aria-label={`Zone ${i + 1} name`} value={z.name} maxLength={100}
                className={inputClass(nameError)} placeholder="Free delivery up to KSh 300"
                onChange={(e) => edit(z.key, { name: e.target.value })} />
              {nameError && <ErrorText>{nameError}</ErrorText>}
            </div>
            <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-black">KSh</span>
                <input aria-label={`Zone ${i + 1} fee`} type="number" inputMode="decimal" min="0" step="any" value={z.fee}
                  className={`${inputClass(feeError)} !pl-11 !pr-14`} placeholder="0"
                  onChange={(e) => edit(z.key, { fee: e.target.value })} />
                {fee === 0 && (
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">
                    Free
                  </span>
                )}
              </div>
              {feeError ? <ErrorText>{feeError}</ErrorText> : changed && (
                <p className="mt-1 text-xs text-black">Normally KSh {z.normalFee!.toLocaleString()}</p>
              )}
            </div>
            <button type="button" aria-label={`Remove ${z.name || `zone ${i + 1}`}`}
              onClick={() => onChange(zones.filter((x) => x.key !== z.key))}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-black transition-colors hover:bg-rose-50 hover:text-rose-600">
              <Trash2 size={17} />
            </button>
          </div>
        );
      })}
      <button type="button" onClick={() => onChange([...zones, newZone()])}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-orange-700 transition-colors hover:bg-orange-50">
        <Plus size={16} /> Add zone
      </button>
    </div>
  );
}
