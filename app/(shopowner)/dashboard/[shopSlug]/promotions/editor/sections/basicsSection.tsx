'use client';

import { CalendarDays } from "lucide-react";
import { Field, Section, inputClass } from "../ui";
import type { SectionProps } from "./types";

export default function BasicsSection({ form, errors, update }: SectionProps) {
  return (
    <Section icon={CalendarDays} title="Name and dates"
      hint="Everything below starts and ends on these dates.">
      <Field label="Name" htmlFor="promo-name" error={errors.name}>
        <input id="promo-name" value={form.name} maxLength={150} className={inputClass(errors.name)}
          onChange={(e) => update({ name: e.target.value })} placeholder="Free Delivery Week" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" htmlFor="promo-starts" hint="Leave empty to start right away">
          <input id="promo-starts" type="datetime-local" value={form.startsAt} className={inputClass()}
            onChange={(e) => update({ startsAt: e.target.value })} />
        </Field>
        <Field label="Ends" htmlFor="promo-ends" hint="Nairobi time" error={errors.endsAt}>
          <input id="promo-ends" type="datetime-local" value={form.endsAt} className={inputClass(errors.endsAt)}
            onChange={(e) => update({ endsAt: e.target.value })} />
        </Field>
      </div>
    </Section>
  );
}
