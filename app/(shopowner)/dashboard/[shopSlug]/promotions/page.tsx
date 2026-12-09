'use client';

import { useParams } from "next/navigation";
import { useShop } from "../../../shopownerContext";
import PromotionsClient from "./promotionsClient";
import DashboardSkeleton from "@/app/components/layout/skeletonDash";

export default function PromotionsPage() {
  const params = useParams();
  const shopSlug = params?.shopSlug as string;
  const shop = useShop();
  const shopId = shop?.shopId;

  if (!shopId) return <DashboardSkeleton />;
  return <PromotionsClient shopId={shopId} shopSlug={shopSlug} />;
}
