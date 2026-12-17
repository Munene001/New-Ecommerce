"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/authcontext";
import { useCart } from "@/context/shopCartContext";
import { useShop } from "@/app/(shop)/ShopContext";
import { useToast } from "@/context/toastContext";
import { User, ShoppingBag } from "lucide-react";
import PageBar from "@/app/components/layout/pageBar";
import CheckoutForm from "./component/checkoutForm";
import OrderSummary from "./component/orderSummary";
import CheckoutSkeleton from "./component/checkoutSkeleton";

interface DeliveryTier {
  tier_id: number;
  tier_name: string;
  fee: number;
}

async function fetchDeliveryTiers(shopId: number): Promise<DeliveryTier[]> {
  const response = await fetch(`/api/shopowner/payments/delivery?shop_id=${shopId}`, {
    credentials: "include",
  });
  const result = await response.json();
  if (!result.success) throw new Error(result.error || "Failed to fetch delivery tiers");
  return result.data;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { user, profile, isAuthenticated, loading: authLoading } = useAuth();
  const { items, subtotal, totalItems, clearCart, verifyCart } = useCart();
  const { shop, trackEvent } = useShop();

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    city: "",
    address: "",
    specialInstructions: "",
  });

  const [paymentMethod, setPaymentMethod] = useState<"mpesa" | "cod">("mpesa");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [codEnabled, setCodEnabled] = useState(true);
  const [mpesaEnabled, setMpesaEnabled] = useState(false);
  // "loading" until the shop's payment settings arrive; "error" if they can't be read.
  const [paymentSettingsStatus, setPaymentSettingsStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [hasTrackedPageView, setHasTrackedPageView] = useState(false);

  // Delivery state
  const [deliveryTiers, setDeliveryTiers] = useState<DeliveryTier[]>([]);
  const [selectedDeliveryTier, setSelectedDeliveryTier] = useState<DeliveryTier | null>(null);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [loadingDelivery, setLoadingDelivery] = useState(false);
  const [deliveryNotice, setDeliveryNotice] = useState<string | null>(null);
  const [priceNotice, setPriceNotice] = useState<string | null>(null);

  const orderPlacedRef = useRef(false);

  // Track page view
  useEffect(() => {
    if (shop?.shopId && !hasTrackedPageView && items.length > 0) {
      trackEvent('checkout_page_view');
      setHasTrackedPageView(true);
    }
  }, [shop?.shopId, items.length, hasTrackedPageView, trackEvent]);

  // Fetch payment settings
  useEffect(() => {
    const fetchPaymentSettings = async () => {
      if (!shop?.shopId) return;

      try {
        const response = await fetch(
          `/api/shops/payments?shop_id=${shop.shopId}`,
          {
            credentials: 'include',
          }
        );
        const result = await response.json();

        if (result.success) {
          // /api/shops/payments answers has_mpesa: true only when the active
          // M-Pesa method has its details saved (paybill/till, STK, KopoKopo).
          const hasMpesa = result.data.has_mpesa === true;
          const hasCod = result.data.cod_enabled === true;
          setMpesaEnabled(hasMpesa);
          setCodEnabled(hasCod);
          setPaymentMethod(hasMpesa ? "mpesa" : "cod");
          setPaymentSettingsStatus("ready");
        } else {
          setPaymentSettingsStatus("error");
        }
      } catch (error) {
        console.error("Failed to fetch payment settings:", error);
        setPaymentSettingsStatus("error");
      }
    };

    fetchPaymentSettings();
  }, [shop?.shopId]);

  // The zones a customer can choose now: the live promotion's own, else the shop's normal ones.
  // The chosen zone stays chosen if it is still there; otherwise the cheapest (the first) is.
  const applyDeliveryTiers = (tiers: DeliveryTier[], chosenId?: number) => {
    const chosen = tiers.find((t) => t.tier_id === chosenId) ?? tiers[0] ?? null;
    setDeliveryTiers(tiers);
    setDeliveryEnabled(tiers.length > 0);
    setSelectedDeliveryTier(chosen);
    setDeliveryFee(chosen?.fee ?? 0);
  };

  useEffect(() => {
    const loadDeliveryTiers = async () => {
      if (!shop?.shopId) return;

      setLoadingDelivery(true);
      try {
        applyDeliveryTiers(await fetchDeliveryTiers(shop.shopId));
      } catch (error) {
        console.error("Failed to fetch delivery tiers:", error);
        setDeliveryEnabled(false);
      } finally {
        setLoadingDelivery(false);
      }
    };

    loadDeliveryTiers();
  }, [shop?.shopId]);

  // The order was refused because the zones changed while the customer was here (or hadn't loaded
  // yet): show the ones in force now.
  // The customer checks the total and places the order again; it is never sent for them.
  const refreshDelivery = async () => {
    if (!shop?.shopId) return;
    verifyCart(true); // a promotion that changed the zones may have changed prices too
    try {
      applyDeliveryTiers(await fetchDeliveryTiers(shop.shopId), selectedDeliveryTier?.tier_id);
      setDeliveryNotice(
        (selectedDeliveryTier ? "Delivery options have changed. " : "") +
        "Check your delivery and total, then place your order again."
      );
      document.getElementById("checkout-delivery")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      console.error("Failed to refresh delivery tiers:", error);
      showToast("Delivery options have changed. Please refresh the page.", "error");
    }
  };

  // The same when a price changed: the cart takes the current prices, and the customer orders again.
  const refreshPrices = async () => {
    await verifyCart(true);
    setPriceNotice("Prices have changed. Check your new total, then place your order again.");
    requestAnimationFrame(() =>
      document.getElementById("checkout-summary")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // Auto-fill form for authenticated users
  useEffect(() => {
    if (!authLoading && isAuthenticated && profile) {
      setFormData({
        fullName: profile.fullName || "",
        email: user?.email || "",
        phone: profile.phone || "",
        city: "",
        address: "",
        specialInstructions: "",
      });
    }
  }, [authLoading, isAuthenticated, profile, user]);

  // Redirect if cart is empty
  useEffect(() => {
    if (!orderPlacedRef.current && !authLoading && items.length === 0) {
      router.push(`/${shop?.shopSlug}`);
    }
  }, [items, authLoading, router, shop]);

  const handleFormChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleDeliveryChange = (tier: DeliveryTier) => {
    setSelectedDeliveryTier(tier);
    setDeliveryFee(tier.fee);
  };

  const noPaymentMethod =
    paymentSettingsStatus === "ready" && !mpesaEnabled && !codEnabled;

  const handlePlaceOrder = async () => {
    if (paymentSettingsStatus === "loading") {
      showToast("Loading payment options, please try again in a moment", "error");
      return;
    }
    if (paymentSettingsStatus === "error") {
      showToast("Couldn't load payment options. Please refresh the page.", "error");
      return;
    }
    if (noPaymentMethod) {
      showToast("This shop isn't accepting orders right now", "error");
      return;
    }
    if (
      (paymentMethod === "mpesa" && !mpesaEnabled) ||
      (paymentMethod === "cod" && !codEnabled)
    ) {
      showToast("Please choose a payment method", "error");
      return;
    }

    if (
      !formData.fullName ||
      !formData.email ||
      !formData.phone
    ) {
      showToast("Please fill in all required fields (Name, Email, Phone)", "error");
      return;
    }

    setIsSubmitting(true);
    setDeliveryNotice(null);
    setPriceNotice(null);

    trackEvent('order_placed');

    try {
      // ✅ FIX: Normalize all items before sending to API
      const normalizedItems = items.map((item) => ({
        product_id: Number(item.product_id), // ✅ Ensure number
        variant_id: item.variant_id ? Number(item.variant_id) : null, // ✅ Ensure number or null
        quantity: Number(item.quantity), // ✅ Ensure number
        price: Number(item.discount_price ?? item.price), // ✅ Ensure number
        product_name: String(item.product_name || ''),
        variant_name: item.variant_name ? String(item.variant_name) : null,
      }));

      // ✅ FIX: Ensure all numeric values are actually numbers
      const orderData = {
        shop_id: Number(shop?.shopId), // ✅ Ensure number
        customer_name: String(formData.fullName).trim(),
        customer_email: String(formData.email).trim(),
        customer_phone: String(formData.phone).trim(),
        customer_city: formData.city ? String(formData.city).trim() : null,
        customer_address: formData.address ? String(formData.address).trim() : null,
        special_instructions: formData.specialInstructions ? String(formData.specialInstructions).trim() : undefined,
        payment_method: paymentMethod === "cod" ? "cash_on_delivery" : "mpesa",
        subtotal: Number(subtotal), // ✅ Ensure number
        delivery_fee: Number(deliveryFee), // ✅ Ensure number
        delivery_tier_id: selectedDeliveryTier?.tier_id ? Number(selectedDeliveryTier.tier_id) : null,
        delivery_zone: selectedDeliveryTier?.tier_name ? String(selectedDeliveryTier.tier_name) : null,
        items: normalizedItems,
      };

 

      const response = await fetch("/api/shops/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify(orderData),
      });

      const result = await response.json();

      if (result.success) {
        const token = result.data.order_token;
        if (token) {
          localStorage.setItem(`guest_order_token_${result.data.order_id}`, token);
        }

        orderPlacedRef.current = true;
        clearCart(true);
        showToast(result.data.message, "success");

        const paymentUrl = token 
          ? `/${shop?.shopSlug}/checkout/payment?order_id=${result.data.order_id}&token=${encodeURIComponent(token)}`
          : `/${shop?.shopSlug}/checkout/payment?order_id=${result.data.order_id}`;

        router.push(paymentUrl);
      } else if (result.code === "DELIVERY_CHANGED") {
        await refreshDelivery();
      } else if (result.code === "PRICE_CHANGED") {
        await refreshPrices();
      } else {
        showToast(result.error || "Failed to place order", "error");
      }
    } catch (error) {
      console.error("Place order error:", error);
      showToast("Network error. Please try again.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (authLoading) {
    return <CheckoutSkeleton />;
  }

  if (items.length === 0 && !orderPlacedRef.current) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <ShoppingBag className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500">Your cart is empty</p>
          <Link
            href={`/${shop?.shopSlug}`}
            className="inline-block mt-4 px-6 py-2 rounded-lg text-white"
            style={{ backgroundColor: shop?.secondaryColor }}
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageBar breadcrumb="shop / checkout" itemCount={totalItems} />

      <div className="min-h-screen py-6 md:py-10 bg-gray-50">
        <div className="mx-auto px-4 md:px-6">
          {!isAuthenticated && (
            <div className="bg-blue-50 border-l-4 p-4 mb-6 rounded-r-lg">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <User className="w-5 h-5 text-black" />
                  <p className="text-sm text-black">
                    <strong>Already have an account?</strong> Sign in for faster
                    checkout
                  </p>
                </div>
                <Link
                  href={`/auth/login?context=customer&redirect=/${shop?.shopSlug}/checkout`}
                  className="px-4 py-2 bg-black text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Sign In
                </Link>
              </div>
            </div>
          )}

          {(noPaymentMethod || paymentSettingsStatus === "error") && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 rounded-r-lg">
              <p className="text-sm text-red-800">
                {noPaymentMethod
                  ? "This shop isn't accepting orders right now. Please contact the shop."
                  : "Couldn't load payment options. Please refresh the page."}
              </p>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:gap-8">
            <div className="lg:flex-1 order-1 lg:order-1">
              <CheckoutForm
                formData={formData}
                onChange={handleFormChange}
                paymentMethod={paymentMethod}
                onPaymentMethodChange={setPaymentMethod}
                secondaryColor={shop?.secondaryColor}
                codEnabled={codEnabled}
                mpesaEnabled={mpesaEnabled}
                deliveryTiers={deliveryTiers}
                deliveryEnabled={deliveryEnabled}
                selectedDeliveryTier={selectedDeliveryTier}
                onDeliveryChange={handleDeliveryChange}
                loadingDelivery={loadingDelivery}
                deliveryNotice={deliveryNotice}
              />
            </div>

            <div id="checkout-summary" className="scroll-mt-4 lg:w-[420px] order-2 lg:order-2 mt-6 lg:mt-0">
              {priceNotice && (
                <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {priceNotice}
                </p>
              )}
              <OrderSummary
                items={items}
                subtotal={subtotal}
                totalItems={totalItems}
                onContinue={handlePlaceOrder}
                isSubmitting={isSubmitting}
                secondaryColor={shop?.secondaryColor}
                deliveryFee={deliveryFee}
                selectedDeliveryTier={selectedDeliveryTier}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}