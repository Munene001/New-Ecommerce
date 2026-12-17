'use client';

// Delivery during the promotion: the normal zones, an edited copy of them, or new ones. The
// promotion's zones are its own rows, so the shop's normal zones are never changed here.
import Link from "next/link";
import { AlertTriangle, Truck } from "lucide-react";
import { DeliveryMode, NormalZone, ownZones, ZoneRow } from "../form";
import { Choice, ErrorText, Section } from "../ui";
import ZoneList from "./zoneList";
import ZonesPreview, { PreviewZone } from "./zonesPreview";
import type { SectionProps } from "./types";

interface Props extends SectionProps {
  normalZones: NormalZone[];
  deliveryEnabled: boolean;
  settingsHref: string;
}

export default function DeliverySection({
  form, errors, update, normalZones, deliveryEnabled, settingsHref,
}: Props) {
  const mode = form.deliveryMode;

  const choices: { id: DeliveryMode; title: string; hint: string; disabled?: boolean }[] = [
    { id: 'normal', title: 'Keep normal zones', hint: 'Delivery stays as it is' },
    {
      id: 'copy', title: 'Edit my normal zones', disabled: !normalZones.length && mode !== 'copy',
      hint: normalZones.length ? 'Start from a copy of them' : 'You have no normal zones yet',
    },
    { id: 'new', title: 'Create new zones', hint: 'Start from an empty list' },
  ];

  const setZones = (zones: ZoneRow[]) => {
    if (mode !== 'normal') update({ zones: { ...form.zones, [mode]: zones } });
  };

  const shown: PreviewZone[] = mode === 'normal'
    ? normalZones.map((z) => ({ key: String(z.tier_id), name: z.tier_name, fee: z.fee }))
    : ownZones(form)
        .filter((z) => z.name.trim() && z.fee.trim() !== '' && Number.isFinite(Number(z.fee)))
        .map((z) => ({ key: z.key, name: z.name.trim(), fee: Number(z.fee) }));

  return (
    <Section icon={Truck} title="Delivery" hint="Applies to every online order while the promotion is live."
      preview={<ZonesPreview zones={deliveryEnabled ? shown : []}
        emptyText={deliveryEnabled && mode !== 'normal' ? 'Your zones show here as you type.' : 'No delivery zones at checkout.'} />}>
      {!deliveryEnabled && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p>
            Delivery is switched off for your shop, so customers won&apos;t see any zones.{' '}
            <Link href={settingsHref} className="font-semibold underline">Switch it on</Link>
          </p>
        </div>
      )}

      <div role="radiogroup" aria-label="Delivery during this promotion" className="grid gap-3 sm:grid-cols-3">
        {choices.map((c) => (
          <Choice key={c.id} selected={mode === c.id} onSelect={() => update({ deliveryMode: c.id })}
            title={c.title} hint={c.hint} disabled={c.disabled} />
        ))}
      </div>

      {mode !== 'normal' && (
        <>
          <ZoneList zones={form.zones[mode]} errors={errors} onChange={setZones} />
          {errors.zones && <ErrorText>{errors.zones}</ErrorText>}
          <p className="text-sm text-black">
            Your normal zones aren&apos;t changed. They come back when the promotion ends.
          </p>
        </>
      )}
    </Section>
  );
}
