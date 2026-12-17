'use client';

import { useParams } from "next/navigation";
import { useShop } from "../../../../shopownerContext";
import PromotionEditor from "../editor/promotionEditor";

export default function NewPromotionPage() {
  const { shopSlug } = useParams<{ shopSlug: string }>();
  const { shopId } = useShop();
  return <PromotionEditor shopId={shopId} shopSlug={shopSlug} promotionId={null} />;
}
