'use client';

import DashCard from "@/app/components/ui/dashCard";
import { Tag, Power, PowerOff, Package } from "lucide-react";

interface Props { total: number; active: number; inactive: number; linkedProducts: number; }

export default function PromotionsStatsCards({ total, active, inactive, linkedProducts }: Props) {
  const statsData = [
    { title: "Total Promotions", value: total, icon: Tag, subtitle: "All promotions" },
    { title: "Active", value: active, icon: Power, subtitle: "Currently running" },
    { title: "Inactive", value: inactive, icon: PowerOff, subtitle: "Paused" },
    { title: "Linked Products", value: linkedProducts, icon: Package, subtitle: "Across all promos" },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 md:gap-4 gap-2 mb-8">
      {statsData.map((data) => (
        <DashCard key={data.title} title={data.title} value={data.value} icon={data.icon} subtitle={data.subtitle} />
      ))}
    </div>
  );
}
