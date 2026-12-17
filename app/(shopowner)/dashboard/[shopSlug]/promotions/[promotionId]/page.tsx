'use client';

import { useParams, useSearchParams } from "next/navigation";
import { useShop } from "../../../../shopownerContext";
import PromotionEditor from "../editor/promotionEditor";

export default function EditPromotionPage() {
  const { shopSlug, promotionId } = useParams<{ shopSlug: string; promotionId: string }>();
  const { shopId } = useShop();
  const created = useSearchParams().get('created') === '1';

  const id = parseInt(promotionId, 10);
  if (isNaN(id)) return <div className="p-6 text-rose-500">Invalid promotion</div>;
  return <PromotionEditor key={id} shopId={shopId} shopSlug={shopSlug} promotionId={id} justCreated={created} />;
}
