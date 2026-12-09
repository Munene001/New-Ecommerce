'use client';

import DashCard from "@/app/components/ui/dashCard";
import { Tag, Zap, CalendarClock, Package } from "lucide-react";

interface Props { total: number; live: number; scheduled: number; linkedProducts: number; }

export default function PromotionsStatsCards({ total, live, scheduled, linkedProducts }: Props) {
  const statsData = [
    { title: "Total Promotions", value: total, icon: Tag, subtitle: "All promotions" },
    { title: "Live", value: live, icon: Zap, subtitle: "Running now" },
    { title: "Scheduled", value: scheduled, icon: CalendarClock, subtitle: "Starting later" },
    { title: "Products on Promotion", value: linkedProducts, icon: Package, subtitle: "Live or scheduled" },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 md:gap-4 gap-2 mb-8">
      {statsData.map((data) => (
        <DashCard key={data.title} title={data.title} value={data.value} icon={data.icon} subtitle={data.subtitle} />
      ))}
    </div>
  );
}
