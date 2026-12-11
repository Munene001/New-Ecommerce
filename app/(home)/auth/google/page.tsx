"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import Input from "@/app/components/ui/input";
import Button from "@/app/components/ui/button";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";

type UserType = "shop_owner" | "customer" | "admin";

export default function AuthCallbackPage() {
  const router = useRouter();
  const hasRun = useRef(false);
  const executionCount = useRef(0);

  const [businessName, setBusinessName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("+254");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [needsBusinessName, setNeedsBusinessName] = useState(false);
  const [needsPhoneNumber, setNeedsPhoneNumber] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    executionCount.current += 1;

    if (hasRun.current) {
      console.warn(
        `🛑 [OAUTH DIAGNOSTIC] Guard activated! Blocked duplicate execution #${executionCount.current}.`,
      );

      return;
    }
    hasRun.current = true;

    const handleCallback = async () => {
      try {
        const supabase = createSupabaseBrowserClient();

        // ✅ FIX: getUser() validates the token against Supabase's auth
        // server instead of trusting unverified local storage/cookies.
        const {
          data: { user: authUser },
          error: sessionError,
        } = await supabase.auth.getUser();

        if (sessionError) {
          console.error(`❌ [OAUTH DIAGNOSTIC] Session error:`, sessionError);
          throw sessionError;
        }

        if (!authUser) {
          console.warn(
            `⚠️ [OAUTH DIAGNOSTIC] No active session found. Redirecting to /auth/login`,
          );
          router.push("/auth/login");
          return;
        }

        const userEmail = authUser.email || "";
        const cleanUser = {
          id: authUser.id,
          email: userEmail,
          aud: authUser.aud || "authenticated",
          role: authUser.role || "authenticated",
          user_metadata: {
            full_name:
              authUser.user_metadata?.full_name ||
              userEmail.split("@")[0] ||
              "User",
            avatar_url: authUser.user_metadata?.avatar_url || "",
          },
        };

        // sessionStorage is set by the Google button; ?type=customer is used
        // when a customer is sent back here to finish a half-made sign-up.
        const typeParam = new URLSearchParams(window.location.search).get(
          "type",
        );
        let userType = (sessionStorage.getItem("oauth_user_type") ||
          typeParam) as UserType | null;

        if (
          !userType ||
          (userType !== "shop_owner" && userType !== "customer")
        ) {
          userType = "shop_owner";
        }
        sessionStorage.removeItem("oauth_user_type");

        const startTime = Date.now();
        const response = await fetch("/api/auth/user-info", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        const duration = Date.now() - startTime;

        if (!response.ok && response.status !== 404) {
          throw new Error(`Server returned status ${response.status}`);
        }

        const userInfo = await response.json();

        if (userInfo.success) {
          const role = userInfo.role;
          const storedRedirect = sessionStorage.getItem("oauthRedirectUrl");
          sessionStorage.removeItem("oauthRedirectUrl");

          let targetPath = "/";
          if (storedRedirect) {
            targetPath = storedRedirect;
          } else if (role === "shop_owner") {
            targetPath = userInfo.shopSlug
              ? `/dashboard/${userInfo.shopSlug}`
              : "/shopType";
          } else if (role === "customer") {
            const currentShopSlug = sessionStorage.getItem("currentShopSlug");
            targetPath = currentShopSlug ? `/${currentShopSlug}` : "/";
          } else if (role === "super_admin") {
            targetPath = "/view";
          }

          router.push(targetPath);
          return;
        }

        if (userType === "shop_owner") {
          setUser(cleanUser);
          setNeedsBusinessName(true);
        } else if (userType === "customer") {
          setUser(cleanUser);
          setNeedsPhoneNumber(true);
        } else {
          await createAccount(cleanUser, userType);
        }
      } catch (err) {
        console.error(
          `💥 [OAUTH DIAGNOSTIC] Fatal error in handleCallback:`,
          err,
        );
        setError("Authentication failed. Please try again.");
      }
    };

    handleCallback();
  }, [router]);

  const createAccount = async (
    user: any,
    type: UserType,
    extraData?: { business_name?: string; phone?: string },
  ) => {
    try {
      const payload: any = {
        email: user.email,
        userType: type,
      };
      if (type === "shop_owner" && extraData?.business_name) {
        payload.business_name = extraData.business_name;
      }
      if (type === "customer" && extraData?.phone) {
        payload.phone = extraData.phone;
      }

      const response = await fetch("/api/auth/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        const storedRedirect = sessionStorage.getItem("oauthRedirectUrl");
        sessionStorage.removeItem("oauthRedirectUrl");

        let targetPath = "/";
        if (storedRedirect) {
          targetPath = storedRedirect;
        } else if (type === "shop_owner") {
          targetPath = "/shopType";
        } else {
          const currentShopSlug = sessionStorage.getItem("currentShopSlug");
          targetPath = currentShopSlug ? `/${currentShopSlug}` : "/";
        }

        router.push(targetPath);
      } else {
        console.error(
          `❌ [OAUTH DIAGNOSTIC] Account creation failed:`,
          data.error,
        );
        setError(data.error || "Failed to create account");
      }
    } catch (err) {
      console.error("Account creation exception:", err);
      setError("Failed to create account. Please try again.");
    }
  };

  const handleBusinessSubmit = () => {
    if (!businessName.trim()) return;
    createAccount(user, "shop_owner", { business_name: businessName });
  };

  // Leave without finishing: sign out so the shop doesn't keep sending the
  // customer back here, and return to where they came from.
  const handleCancelSignup = async () => {
    const storedRedirect = sessionStorage.getItem("oauthRedirectUrl");
    sessionStorage.removeItem("oauthRedirectUrl");
    try {
      await createSupabaseBrowserClient().auth.signOut();
    } catch (err) {
      console.error("Sign out error:", err);
    }
    window.location.assign(
      storedRedirect && storedRedirect.startsWith("/") && !storedRedirect.startsWith("//")
        ? storedRedirect
        : "/",
    );
  };

  const handlePhoneSubmit = () => {
    const digits = phoneNumber.replace(/\D/g, "");
    if (digits.length < 9) {
      setError("Please enter a valid phone number (at least 9 digits)");
      return;
    }
    createAccount(user, "customer", { phone: phoneNumber });
  };

  if (error) {
    return (
      <div className="flex md:min-h-screen font-[Plus_Jakarta_Sans] md:items-center justify-start md:justify-center bg-transparent p-4 overflow-auto">
        <div className="w-full max-w-md p-8 border border-gray-100/30 rounded-xl md:bg-black/60 bg-black/20 shadow-md">
          <div className="text-center">
            <h2 className="text-xl font-semibold text-red-400 mb-2">Error</h2>
            <p className="text-red-300 mb-4">{error}</p>
            <Button
              onClick={() => router.push("/auth/login")}
              variant="secondary"
              className="bg-yellow hover:bg-[#d1901e] font-semibold"
            >
              Back to Login
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (needsBusinessName) {
    return (
      <div className="flex md:min-h-screen font-[Plus_Jakarta_Sans] md:items-center justify-start md:justify-center bg-transparent p-4 overflow-auto">
        <div className="w-full max-w-md p-8 border border-gray-100/30 rounded-xl md:bg-black/60 bg-black/20 shadow-md">
          <h2 className="text-3xl font-bold text-white mb-2">Welcome!</h2>
          <p className="text-white/90 mb-6">
            One more detail to set up your shop
          </p>

          <Input
            label="Business Name"
            type="text"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Your business name"
            className="w-full"
            required
            autoFocus
          />
          <p className="text-xs text-gray-200 mt-1">
            You can change this later in settings
          </p>

          <Button
            onClick={handleBusinessSubmit}
            disabled={!businessName.trim()}
            variant="secondary"
            className="w-full mt-6 bg-yellow hover:bg-[#d1901e] font-semibold"
          >
            Continue
          </Button>
        </div>
      </div>
    );
  }

  if (needsPhoneNumber) {
    return (
      <div className="flex md:min-h-screen font-[Plus_Jakarta_Sans] md:items-center justify-start md:justify-center bg-transparent p-4 overflow-auto">
        <div className="w-full max-w-md p-8 border border-gray-100/30 rounded-xl md:bg-black/60 bg-black/20 shadow-md">
          <h2 className="text-3xl font-bold text-white mb-2">Welcome!</h2>
          <p className="text-white/90 mb-6">
            We need your phone number for order updates.
          </p>

          <div className="mb-4">
            <label className="block text-sm font-medium mb-2 text-white">
              Phone Number *
            </label>
            <PhoneInput
              international
              defaultCountry="KE"
              value={phoneNumber}
              onChange={(value) => {
                setPhoneTouched(true);
                setPhoneNumber(value || "+254");
              }}
              placeholder="+254XXXXXXXXX"
              className="bg-transparent"
            />
            {phoneTouched && phoneNumber.length < 9 && (
              <p className="mt-1 text-sm text-red-400">
                Please enter a valid phone number (at least 9 digits)
              </p>
            )}
          </div>

          <Button
            onClick={handlePhoneSubmit}
            disabled={phoneNumber.length < 9}
            variant="secondary"
            className="w-full bg-yellow hover:bg-[#d1901e] font-semibold"
          >
            Continue
          </Button>

          <button
            type="button"
            onClick={handleCancelSignup}
            className="w-full mt-4 text-sm text-white/80 hover:underline"
          >
            Cancel and sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex md:min-h-screen font-[Plus_Jakarta_Sans] md:items-center justify-start md:justify-center bg-transparent p-4 overflow-auto">
      <div className="w-full max-w-md p-8 border border-gray-100/30 rounded-xl md:bg-black/60 bg-black/20 shadow-md text-center">
        <div className="w-12 h-12 border-4 border-gray-600 border-t-yellow-500 rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-400">Completing sign in...</p>
      </div>
    </div>
  );
}