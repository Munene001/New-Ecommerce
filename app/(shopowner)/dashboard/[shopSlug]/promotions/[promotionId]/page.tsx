'use client';

import { useParams } from "next/navigation";
import { useShop } from "../../../../shopownerContext";
import PromotionDetailClient from "./promotionDetailClient";
import DashboardSkeleton from "@/app/components/layout/skeletonDash";

export default function PromotionDetailPage() {
  const params = useParams();
  const shopSlug = params?.shopSlug as string;
  const promotionId = params?.promotionId as string;
  const shop = useShop();
  const shopId = shop?.shopId;

  if (!shopId) return <DashboardSkeleton />;
  const id = parseInt(promotionId, 10);
  if (isNaN(id)) return <div className="p-6 text-rose-500">Invalid promotion</div>;

  return <PromotionDetailClient shopId={shopId} shopSlug={shopSlug} promotionId={id} />;
}
