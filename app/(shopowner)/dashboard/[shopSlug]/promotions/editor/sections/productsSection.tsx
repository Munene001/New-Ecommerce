'use client';

// Products on offer, in two questions: how much off, and on which products. Nothing is saved
// until the page is.
import { useEffect, useRef, useState } from "react";
import { Plus, Tag } from "lucide-react";
import Switch from "@/app/components/ui/switch";
import { ProductPick, ShopProduct } from "../form";
import { Choice, ErrorText, Section } from "../ui";
import type { DiscountType } from "../../hooks/usePromotions";
import DiscountInput, { DISCOUNT_TYPES, DiscountResult } from "./discountInput";
import ProductPicker from "./productPicker";
import ProductRow from "./productRow";
import type { SectionProps } from "./types";

const PAGE = 50; // rows drawn at a time

const Question = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-sm font-semibold text-black">{children}</h3>
);

export default function ProductsSection({ form, errors, update, products }: SectionProps & { products: ShopProduct[] }) {
  const [picking, setPicking] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  // Point of Sale links straight to its switch, which is only drawn once the promotion has loaded
  const posSwitch = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash === '#pos-prices') posSwitch.current?.scrollIntoView({ block: 'center' });
  }, []);

  const picks = new Map(form.products.map((p) => [p.productId, p]));
  const inPromotion = products.filter((p) => picks.has(p.product_id));
  const hasErrors = form.products.some((p) => errors[`product:${p.productId}`]);
  // A product with a problem is always drawn, or its message couldn't be found
  const shown = inPromotion.filter((p, i) => i < limit || errors[`product:${p.product_id}`]);

  const add = (added: ShopProduct[]) => update({
    products: [...form.products, ...added.map((p): ProductPick => ({ productId: p.product_id, type: null, value: '' }))],
  });
  const remove = (id: number) => update({ products: form.products.filter((p) => p.productId !== id) });
  const edit = (pick: ProductPick) =>
    update({ products: form.products.map((p) => (p.productId === pick.productId ? pick : p)) });

  // The number is cleared when the type changes: 10% must not turn into KSh 10
  const chooseType = (type: DiscountType) => update({
    hasDiscount: true, discountType: type, discountValue: type === form.discountType ? form.discountValue : '',
  });

  return (
    <Section icon={Tag} title="Products on offer"
      hint="Optional. Skip this if the promotion is only about delivery or a message.">
      <div className="space-y-3">
        <Question>1. Do you want to lower prices?</Question>
        <div role="radiogroup" aria-label="Lower prices" className="space-y-3">
          <Choice selected={!form.hasDiscount} onSelect={() => update({ hasDiscount: false })} title="No, keep prices as they are" />
          {DISCOUNT_TYPES.map(({ type, title, example }) => (
            <Choice key={type} selected={form.hasDiscount && form.discountType === type} onSelect={() => chooseType(type)}
              title={title} hint={example}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <DiscountInput id="promo-discount" label={title} type={type} value={form.discountValue}
                  error={errors.discountValue} onChange={(discountValue) => update({ discountValue })} />
                <DiscountResult type={type} value={form.discountValue} />
              </div>
              {errors.discountValue && <ErrorText>{errors.discountValue}</ErrorText>}
            </Choice>
          ))}
        </div>
        {form.hasDiscount && (
          <p className="text-sm leading-6 text-black">
            Taken off the price a product sells at now, even if it already has a discount. When the promotion
            ends, prices go back by themselves.
          </p>
        )}
      </div>

      <div className="space-y-3 border-t border-gray-200 pt-5">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Question>2. Which products? {inPromotion.length > 0 && `(${inPromotion.length})`}</Question>
          {!picking && inPromotion.length > 0 && (
            <button type="button" onClick={() => setPicking(true)}
              className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-three px-4 text-sm font-semibold text-white hover:bg-three/90">
              <Plus size={17} /> Add products
            </button>
          )}
        </div>

        {picking && hasErrors && (
          <ErrorText>
            Some discounts need fixing.{' '}
            <button type="button" onClick={() => setPicking(false)} className="underline">Show them</button>
          </ErrorText>
        )}

        {picking ? (
          <ProductPicker products={products} picked={new Set(picks.keys())} onAdd={add} onRemove={remove}
            onDone={() => setPicking(false)} />
        ) : inPromotion.length === 0 ? (
          <button type="button" onClick={() => setPicking(true)}
            className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-three bg-orange-50 px-4 py-8 text-black transition-colors hover:bg-orange-100">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-three text-white"><Plus size={20} /></span>
            <span className="text-sm font-semibold">Add products</span>
            <span className="text-sm">{form.hasDiscount ? 'The discount needs at least one product' : 'They show together on your shop'}</span>
          </button>
        ) : (
          <ul className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-300">
            {shown.map((p) => (
              <ProductRow key={p.product_id} product={p} pick={picks.get(p.product_id)!} form={form}
                error={errors[`product:${p.product_id}`]} onRemove={() => remove(p.product_id)} onEdit={edit} />
            ))}
            {inPromotion.length > limit && (
              <li>
                <button type="button" onClick={() => setLimit(limit + PAGE)}
                  className="h-11 w-full text-sm font-semibold text-orange-700 hover:bg-orange-50">
                  Show more ({inPromotion.length - shown.length})
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      {inPromotion.length > 0 && (
        <div ref={posSwitch} id="pos-prices" className="flex items-center justify-between gap-4 border-t border-gray-200 pt-5">
          <div>
            <Question>3. Same prices in Point of Sale?</Question>
            <p className="text-sm leading-6 text-black">
              {form.applyInPos ? 'Yes. Turn this off if you want the promotion online only.' : 'No. The promotion is online only: in-store sales keep the normal prices.'}
            </p>
          </div>
          <Switch checked={form.applyInPos} onCheckedChange={(applyInPos) => update({ applyInPos })} />
        </div>
      )}
    </Section>
  );
}
