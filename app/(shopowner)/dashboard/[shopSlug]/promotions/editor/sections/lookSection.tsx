'use client';

import { Palette } from "lucide-react";
import HeaderMessage from "@/app/components/layout/headerMessage";
import { CHRISTMAS, promotionPalette, THEME_PRESETS } from "@/lib/promotions";
import { Choice, ErrorText, Field, Section, inputClass } from "../ui";
import type { SectionProps } from "./types";

const Title = ({ color, children }: { color: string; children: React.ReactNode }) => (
  <span className="flex items-center gap-2">
    <span className="h-[18px] w-[18px] rounded-full border border-black/20" style={{ backgroundColor: color }} />
    {children}
  </span>
);

export default function LookSection({ form, errors, update, shopColor }: SectionProps & { shopColor: string }) {
  const christmas = form.theme === 'christmas';
  const picked = /^#[0-9A-Fa-f]{6}$/.test(form.themeColor) ? form.themeColor : shopColor;
  const strip = promotionPalette({ theme: form.theme, themeColor: picked });
  const name = form.name.trim() || 'Your promotion';

  // The storefront's own top bar (see applyLiveTheme): a theme recolours it, a picked colour
  // doesn't. Under it, the strip with the promotion's products, which does take that colour.
  const preview = (
    <>
      <div className="overflow-hidden rounded-lg border border-gray-300 bg-white">
        <HeaderMessage message={form.message.trim() || form.name.trim() || 'Your message'}
          secondaryColor={christmas ? CHRISTMAS.bg : shopColor} icon={christmas ? '🎄' : undefined}
          accentColor={christmas ? CHRISTMAS.accent : null} bells={christmas} />
        {form.products.length > 0 ? (
          <div className="m-3 rounded-lg p-3" style={{ backgroundColor: strip.bg, color: strip.text }}>
            <p className="truncate text-xs font-semibold">{name}</p>
            <div className="mt-2 grid grid-cols-3 gap-2" aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-12 rounded bg-white/90" />)}
            </div>
          </div>
        ) : (
          <div className="m-3 grid grid-cols-3 gap-2" aria-hidden="true">
            {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded bg-gray-200" />)}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs leading-5 text-black">
        {christmas ? 'The shop turns green, with snow and bells.'
          : form.ownColor ? "Your colour is used on the promotion's products. The top bar stays in your shop's colour."
          : "Everything stays in your shop's colour."}
      </p>
    </>
  );

  return (
    <Section icon={Palette} title="Look and message" hint="How the shop announces it." preview={preview}>
      <div role="radiogroup" aria-label="Look" className="space-y-3">
        <Choice selected={!christmas && !form.ownColor} title={<Title color={shopColor}>My shop&apos;s colour</Title>}
          onSelect={() => update({ theme: 'none', ownColor: false, themeColor: shopColor })} />

        <Choice selected={!christmas && form.ownColor} title="Use a different colour"
          onSelect={() => update({ theme: 'none', ownColor: true })}>
          <div className="flex gap-2">
            <input type="color" aria-label="Pick a colour" value={picked}
              onChange={(e) => update({ themeColor: e.target.value })}
              className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-gray-400 bg-white p-1" />
            <input id="promo-color" aria-label="Colour code" value={form.themeColor} maxLength={7}
              onChange={(e) => update({ themeColor: e.target.value })}
              className={`${inputClass(errors.themeColor)} !w-28 font-mono`} />
          </div>
          {errors.themeColor && <ErrorText>{errors.themeColor}</ErrorText>}
        </Choice>

        {THEME_PRESETS.map((t) => (
          <Choice key={t.id} selected={form.theme === t.id} title={<>{t.icon} {t.label}</>} hint={t.blurb}
            onSelect={() => update({ theme: t.id, ownColor: false, themeColor: shopColor })} />
        ))}
      </div>

      <Field label="Top bar message" htmlFor="promo-message"
        hint={form.message ? `${form.message.length}/120` : "Empty = the promotion's name"}>
        <input id="promo-message" value={form.message} maxLength={120} className={inputClass()}
          onChange={(e) => update({ message: e.target.value })} placeholder="Free delivery up to KSh 300" />
      </Field>
    </Section>
  );
}
