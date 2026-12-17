'use client';

// A product of the promotion: what it costs now and during the promotion, and its own discount.
import { Trash2 } from "lucide-react";
import ProductThumb, { formatRange } from "../../components/productThumb";
import { ProductPick, promotionPrices, PromotionForm, ShopProduct } from "../form";
import { ErrorText } from "../ui";
import DiscountInput, { DISCOUNT_TYPES } from "./discountInput";

export function ProductInfo({ product: p, children }: { product: ShopProduct; children: React.ReactNode }) {
  return (
    <>
      <span className="[&>div]:h-14 [&>div]:w-14 [&>div]:rounded-lg"><ProductThumb src={p.image} alt="" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-black">{p.product_name}</span>
        {children}
      </span>
    </>
  );
}

interface Props {
  product: ShopProduct;
  pick: ProductPick;
  form: PromotionForm;
  error?: string;
  onRemove: () => void;
  onEdit: (pick: ProductPick) => void;
}

const linkClass = "text-sm font-semibold text-orange-700 underline-offset-2 hover:underline";

export default function ProductRow({ product: p, pick, form, error, onRemove, onEdit }: Props) {
  const promo = promotionPrices(p, pick, form);
  const now = formatRange(p.current_min, p.current_max);
  const during = formatRange(promo.min, promo.max);

  return (
    <li className="p-3 sm:px-4">
      <div className="flex items-center gap-3">
        <ProductInfo product={p}>
          {during === now ? (
            <span className="mt-0.5 block text-sm text-black">{now} <span className="text-xs">(no change)</span></span>
          ) : (
            <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm text-black">
              <span className="line-through decoration-black/60">{now}</span>
              <span className="text-base font-bold text-orange-700">{during}</span>
            </span>
          )}
          {p.status !== 'published' && <span className="block text-xs text-black">Draft, not on the shop</span>}
        </ProductInfo>
        {!pick.type && (
          <button type="button" className={`${linkClass} hidden shrink-0 sm:block`}
            onClick={() => onEdit({ ...pick, type: form.discountType, value: '' })}>
            Different discount
          </button>
        )}
        <button type="button" onClick={onRemove} aria-label={`Remove ${p.product_name} from this promotion`}
          title="Remove from this promotion"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-black hover:bg-rose-50 hover:text-rose-600">
          <Trash2 size={17} />
        </button>
      </div>

      {pick.type ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 sm:pl-[68px]">
          {DISCOUNT_TYPES.map(({ type, title }) => (
            <label key={type} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium text-black">
              <input type="radio" name={`discount-type-${p.product_id}`} checked={pick.type === type}
                onChange={() => onEdit({ ...pick, type, value: '' })} className="h-[18px] w-[18px] accent-three" />
              {title}
            </label>
          ))}
          <DiscountInput label={`Discount for ${p.product_name}`} type={pick.type} value={pick.value} error={error}
            onChange={(value) => onEdit({ ...pick, value })} />
          <button type="button" className={linkClass} onClick={() => onEdit({ ...pick, type: null, value: '' })}>
            {form.hasDiscount ? 'Use the same discount as the rest' : 'Remove discount'}
          </button>
        </div>
      ) : (
        <button type="button" className={`${linkClass} mt-1 block pl-[68px] sm:hidden`}
          onClick={() => onEdit({ ...pick, type: form.discountType, value: '' })}>
          Different discount
        </button>
      )}
      {error && <div className="sm:pl-[68px]"><ErrorText>{error}</ErrorText></div>}
    </li>
  );
}
