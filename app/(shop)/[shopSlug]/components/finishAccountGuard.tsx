"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/context/authcontext";

// A customer who signed in (e.g. with Google) but left before the phone step
// has a Supabase session and no users row. Send them back to finish it, then
// return them to the page they were on. Shop-owner sign-ups are left alone.
export default function FinishAccountGuard() {
  const { user, loading, accountMissing } = useAuth();
  const sent = useRef(false);

  useEffect(() => {
    if (loading || !user || !accountMissing || sent.current) return;
    if (user.user_metadata?.role === "shop_owner") return;

    sent.current = true;
    sessionStorage.setItem("oauth_user_type", "customer");
    sessionStorage.setItem(
      "oauthRedirectUrl",
      `${window.location.pathname}${window.location.search}`,
    );
    window.location.assign("/auth/google?type=customer");
  }, [loading, user, accountMissing]);

  return null;
}
