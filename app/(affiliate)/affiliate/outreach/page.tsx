"use client";

import OutreachClient from "@/app/components/outreach/outreachClient";
import { useAffiliate } from "../affiliateContext";

// Only hides the page: the API checks the switch on every request.
export default function AffiliateOutreachPage() {
  const { canAccessOutreach } = useAffiliate();
  if (!canAccessOutreach) {
    return <p className="p-4 md:p-6 text-gray-600">You don&apos;t have access to the outreach leads. Ask PaziaTech to switch it on.</p>;
  }
  return <OutreachClient />;
}
