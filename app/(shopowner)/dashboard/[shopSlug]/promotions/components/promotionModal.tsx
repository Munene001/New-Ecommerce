'use client';

// New / edit promotion. Order: theme first (🎄 Christmas = everything preset; Custom = one colour),
// then name, dates, discount, an optional top-bar message, and On. The link name is made by the
// server from the name; the description isn't asked for (old ones are kept).
import { useState } from "react";
import { X } from "lucide-react";
import Button from "@/app/components/ui/button";
import Switch from "@/app/components/ui/switch";
import { Promotion, DiscountType } from "../hooks/usePromotions";
import { CHRISTMAS, THEME_CHOICES, PromotionTheme } from "@/lib/promotions";

interface Props {
  promotion: Promotion | null; // null = new
  onClose: () => void;
  onSave: (data: Record<string, unknown>) => Promise<string | null>; // returns an error or null
}

const inputClass = "w-full border border-gray-600 rounded-lg px-3 h-[50px] bg-white text-black focus:outline-none focus:ring-1 focus:ring-black";
const labelClass = "block text-sm font-medium text-gray-800 mb-1";

// A new promotion starts on Christmas in December, Custom otherwise
const defaultTheme = (): PromotionTheme => (new Date().getMonth() === 11 ? "christmas" : "none");

export default function PromotionModal({ promotion, onClose, onSave }: Props) {
  const [theme, setTheme] = useState<PromotionTheme>(promotion?.theme ?? defaultTheme);
  const [name, setName] = useState(promotion?.name ?? "");
  const [startsAt, setStartsAt] = useState(promotion?.starts_at ?? "");
  const [endsAt, setEndsAt] = useState(promotion?.ends_at ?? "");
  const [hasDiscount, setHasDiscount] = useState(promotion ? !!promotion.discount_type : true);
  const [discountType, setDiscountType] = useState<DiscountType>(promotion?.discount_type ?? "percent");
  const [discountValue, setDiscountValue] = useState(promotion?.discount_value ? String(promotion.discount_value) : "");
  const [themeColor, setThemeColor] = useState(
    promotion && promotion.theme === "none" ? promotion.theme_color : "#111111"
  );
  const [message, setMessage] = useState(promotion?.message ?? "");
  const [active, setActive] = useState(promotion ? promotion.status === 'active' : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!endsAt) { setError("Choose when the promotion ends"); return; }
    if (hasDiscount && !(Number(discountValue) > 0)) { setError("Enter the discount"); return; }
    if (hasDiscount && discountType === 'percent' && Number(discountValue) >= 100) {
      setError("A percent discount must be less than 100"); return;
    }

    setSaving(true);
    const err = await onSave({
      name,
      startsAt: startsAt || null, endsAt,
      discountType: hasDiscount ? discountType : null,
      discountValue: hasDiscount ? Number(discountValue) : null,
      // A preset theme has its own colours; the colour is only chosen for Custom
      themeColor: theme === 'christmas' ? CHRISTMAS.bg : themeColor,
      theme, message: message || null,
      status: active ? 'active' : 'inactive',
    });
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 font-[Poppins]">
      <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-xl font-semibold">{promotion ? "Edit Promotion" : "New Promotion"}</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded"><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Theme first */}
          <div>
            <label className={labelClass}>Theme</label>
            <div className="grid grid-cols-2 gap-3" role="radiogroup">
              {THEME_CHOICES.map((t) => {
                const selected = theme === t.id;
                return (
                  <button key={t.id} type="button" role="radio" aria-checked={selected} onClick={() => setTheme(t.id)}
                    className={`text-left rounded-lg border-2 p-3 transition-colors ${
                      selected ? "border-black bg-gray-50" : "border-gray-300 hover:border-gray-500"}`}>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="text-xl">{t.icon}</span>{t.label}
                    </div>
                    <div className="text-xs text-gray-600 mt-1">{t.blurb}</div>
                    <div className="flex gap-1 mt-2">
                      {t.id === 'christmas'
                        ? [CHRISTMAS.bg, CHRISTMAS.accent, CHRISTMAS.highlight].map((c) => (
                            <span key={c} className="w-4 h-4 rounded-full" style={{ backgroundColor: c }} />
                          ))
                        : <span className="w-4 h-4 rounded-full border border-gray-300" style={{ backgroundColor: themeColor }} />}
                    </div>
                  </button>
                );
              })}
            </div>
            {theme === 'none' && (
              <div className="mt-3">
                <label className={labelClass}>Colour</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={themeColor} onChange={(e) => setThemeColor(e.target.value)}
                    className="w-12 h-[50px] rounded border border-gray-600 cursor-pointer" />
                  <input value={themeColor} onChange={(e) => setThemeColor(e.target.value)}
                    className={`${inputClass} font-mono text-sm`} />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={150}
              className={inputClass} placeholder={theme === 'christmas' ? "Christmas Sale" : "Easter Deals"} />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Starts</label>
              <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)}
                className={`${inputClass} text-sm`} />
              <p className="text-xs text-gray-500 mt-1">Empty = starts now</p>
            </div>
            <div>
              <label className={labelClass}>Ends</label>
              <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required
                className={`${inputClass} text-sm`} />
              <p className="text-xs text-gray-500 mt-1">Nairobi time</p>
            </div>
          </div>

          {/* Discount */}
          <div className="border border-gray-300 rounded-lg p-4 space-y-3">
            <Switch checked={hasDiscount} onCheckedChange={setHasDiscount} label="Discount"
              description="The same for every product, unless you set a product's own on the promotion page." />
            {hasDiscount && (
              <div className="grid grid-cols-2 gap-3">
                <select value={discountType} onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                  className={inputClass}>
                  <option value="percent">Percent off (%)</option>
                  <option value="amount_off">Amount off (KSh)</option>
                </select>
                <input type="number" min="1" step="any" value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)} className={inputClass}
                  placeholder={discountType === 'percent' ? "20" : "200"} />
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>Message on the shop&apos;s top bar <span className="text-gray-500 font-normal">(optional)</span></label>
            <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={120}
              className={inputClass} placeholder={name || "Empty = the promotion's name"} />
          </div>

          <Switch checked={active} onCheckedChange={setActive} label="On"
            description="Off = saved but not shown, and prices stay regular." />

          {error && <div className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={saving}>{promotion ? "Save changes" : "Create"}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
