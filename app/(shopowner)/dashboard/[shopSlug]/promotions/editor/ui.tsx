'use client';

// Building blocks of the promotion editor: a numbered section card (with an optional preview
// beside it), a labelled field, and a choice card.
import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

export const inputClass = (error?: string) =>
  `w-full h-11 rounded-lg border bg-white px-3 text-sm text-black placeholder:text-gray-500 transition-shadow
   focus:outline-none focus:ring-2 ${error
    ? "border-rose-400 focus:ring-rose-200"
    : "border-gray-400 hover:border-black focus:border-three focus:ring-three/25"}`;

interface SectionProps {
  icon: LucideIcon;
  title: string;
  hint: string;
  aside?: ReactNode; // right of the title, such as a switch
  preview?: ReactNode; // what the customer sees
  children?: ReactNode;
}

export function Section({ icon: SectionIcon, title, hint, aside, preview, children }: SectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-300 bg-white shadow-sm">
      <header className="flex items-start gap-3 px-4 py-4 sm:px-6">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-three text-white">
          <SectionIcon size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-black">{title}</h2>
          <p className="text-sm leading-6 text-black">{hint}</p>
        </div>
        {aside}
      </header>
      {(children || preview) && (
        <div className={`border-t border-gray-200 ${preview ? "lg:grid lg:grid-cols-[minmax(0,1fr)_320px]" : ""}`}>
          <div className="space-y-5 px-4 py-5 sm:px-6">{children}</div>
          {preview && (
            <aside className="border-t border-orange-100 bg-orange-50/60 px-4 py-5 sm:px-6 lg:border-l lg:border-t-0">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-orange-700">Customers see</p>
              {preview}
            </aside>
          )}
        </div>
      )}
    </section>
  );
}

interface FieldProps { label: string; htmlFor: string; hint?: string; error?: string; children: ReactNode }

export function Field({ label, htmlFor, hint, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-black">{label}</label>
      {children}
      {error ? <ErrorText>{error}</ErrorText> : hint && <p className="mt-1 text-xs text-black">{hint}</p>}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p data-form-error className="mt-1 text-xs font-medium text-rose-600">{children}</p>;
}

interface ChoiceProps {
  selected: boolean;
  onSelect: () => void;
  title: ReactNode;
  hint?: string;
  disabled?: boolean;
  children?: ReactNode; // its settings, shown inside it while it is selected
}

/** One of a set of radio choices; put them in an element with role="radiogroup". */
export function Choice({ selected, onSelect, title, hint, disabled, children }: ChoiceProps) {
  return (
    <div className={`h-full rounded-xl border transition-colors ${selected
      ? "border-three bg-orange-50 ring-1 ring-three"
      : disabled ? "border-gray-400 opacity-50" : "border-gray-400 hover:border-three"}`}>
      <button type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={onSelect}
        className="flex w-full items-start gap-3 rounded-xl p-3 text-left focus:outline-none
          focus-visible:ring-2 focus-visible:ring-three/40 disabled:cursor-not-allowed">
        <span aria-hidden="true" className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 bg-white ${
          selected ? "border-three" : "border-gray-500"}`}>
          {selected && <span className="h-2 w-2 rounded-full bg-three" />}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-black">{title}</span>
          {hint && <span className="mt-0.5 block text-xs leading-5 text-black">{hint}</span>}
        </span>
      </button>
      {selected && children && <div className="px-3 pb-3 sm:pl-[42px]">{children}</div>}
    </div>
  );
}
