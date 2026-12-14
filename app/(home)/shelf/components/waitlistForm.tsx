"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Hash, MapPin, Phone, User } from "lucide-react";
import FormInput from "@/app/components/ui/formInput";
import Button from "@/app/components/ui/button";
import { useShopOwnerTracking } from "@/lib/hooks/useShopOwnerTracking";

const EMPTY = { fullName: "", phone: "", location: "", vendorCount: "", website: "" };

export default function WaitlistForm() {
  const { track } = useShopOwnerTracking();
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { alreadyRegistered: boolean }>(null);

  useEffect(() => {
    track("shelf_waitlist_view");
  }, [track]);

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (form.fullName.trim().length < 2 || form.phone.trim() === "") {
      setError("Please enter your name and WhatsApp number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/shelf-waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      setDone({ alreadyRegistered: Boolean(data.alreadyRegistered) });
      setForm(EMPTY);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="waitlist" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 scroll-mt-24">
      <div className="max-w-xl mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-3">Join the waitlist</h2>
          <p className="text-gray-300 text-lg">
            No account needed. Just your name and WhatsApp number.
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8 border border-gray-100 mb-10">
          {done ? (
            <div className="text-center py-6 space-y-3">
              <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto" />
              <h3 className="text-xl font-bold text-gray-900">
                {done.alreadyRegistered ? "You're already on the list" : "You're on the list!"}
              </h3>
              <p className="text-gray-700">
                We&apos;ll WhatsApp you as soon as it&apos;s ready.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <FormInput
                label="Your name"
                name="fullName"
                value={form.fullName}
                onChange={handleChange}
                placeholder="Jane Wanjiku"
                required
                icon={<User className="w-4 h-4 text-gray-500" />}
              />
              <FormInput
                label="WhatsApp number"
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="0712 345 678"
                required
                icon={<Phone className="w-4 h-4 text-gray-500" />}
              />
              <FormInput
                label="Where is your shop? (optional)"
                name="location"
                value={form.location}
                onChange={handleChange}
                placeholder="e.g. Star Mall, CBD"
                icon={<MapPin className="w-4 h-4 text-gray-500" />}
              />
              <FormInput
                label="How many vendors do you host? (optional)"
                name="vendorCount"
                type="tel"
                value={form.vendorCount}
                onChange={(field, value) => handleChange(field, value.replace(/\D/g, ""))}
                placeholder="e.g. 15"
                icon={<Hash className="w-4 h-4 text-gray-500" />}
              />

              {/* Honeypot: hidden from people, bots fill it in. */}
              <input
                type="text"
                name="website"
                value={form.website}
                onChange={(e) => handleChange("website", e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />

              {error && <p className="text-sm text-red-600">{error}</p>}

              <Button type="submit" variant="primary" disabled={submitting} className="w-full">
                {submitting ? "Sending..." : "Join the waitlist"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
