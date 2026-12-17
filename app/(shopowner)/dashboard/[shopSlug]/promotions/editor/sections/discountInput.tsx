'use client';

// The discount's number, with its unit in the box, and what it does to a price.
import { applyDiscount } from "@/lib/pricing";
import type { DiscountType } from "../../hooks/usePromotions";
import { inputClass } from "../ui";

export const DISCOUNT_TYPES: { type: DiscountType; title: string; example: string }[] = [
  { type: 'percent', title: 'Percentage off', example: 'Example: 10% off, so KSh 1,000 becomes KSh 900' },
  { type: 'amount_off', title: 'Fixed amount off', example: 'Example: KSh 200 off, so KSh 1,000 becomes KSh 800' },
];

interface Props {
  id?: string;
  label: string; // for screen readers
  type: DiscountType;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

export default function DiscountInput({ id, label, type, value, error, onChange }: Props) {
  const percent = type === 'percent';
  return (
    <div className="relative w-36">
      {!percent && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-black">KSh</span>}
      <input id={id} aria-label={label} type="number" inputMode="decimal" min="1" step="any" value={value}
        onChange={(e) => onChange(e.target.value)} placeholder={percent ? '10' : '200'}
        className={`${inputClass(error)} font-semibold ${percent ? '!pr-9' : '!pl-12'}`} />
      {percent && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-black">%</span>}
    </div>
  );
}

/** "A KSh 1,000 product will sell at KSh 900", as the discount is typed. */
export function DiscountResult({ type, value }: { type: DiscountType; value: string }) {
  const price = type === 'amount_off' && Number(value) >= 1000 ? Number(value) * 2 : 1000;
  const result = applyDiscount(price, { type, value: Number(value) });
  if (result === null) return null;
  return (
    <p className="text-sm text-black">
      A KSh {price.toLocaleString()} product will sell at{' '}
      <span className="font-bold text-orange-700">KSh {result.toLocaleString()}</span>
    </p>
  );
}
