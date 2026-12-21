// What the shop owner sends a customer who didn't finish paying.

export interface IncompleteItem {
  product_name: string;
  variant_name: string | null;
  quantity: number;
  price_at_time: number;
}

// Variant names are saved as JSON, e.g. {"Size":"M"} -> "Size: M"
export function variantLabel(variantName: string | null): string | null {
  if (!variantName) return null;
  try {
    const parsed: unknown = JSON.parse(variantName);
    if (typeof parsed === 'object' && parsed !== null) {
      return Object.entries(parsed).map(([key, value]) => `${key}: ${value}`).join(', ');
    }
    return String(parsed);
  } catch {
    return variantName;
  }
}

// WhatsApp needs the full number, digits only: 0712... and 712... become 254712...
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return digits;
}

export function followUpLink(
  order: { customer_name: string; customer_phone: string; total: number; items: IncompleteItem[] },
  shopName: string
): string {
  const firstName = order.customer_name.trim().split(/\s+/)[0];
  const goods = order.items.map((item) => `${item.quantity} x ${item.product_name}`).join(', ');
  const message =
    `Hi ${firstName}, this is ${shopName}. Your order${goods ? ` for ${goods}` : ''} ` +
    `(KSh ${order.total.toLocaleString('en-KE')}) didn't go through because the payment wasn't completed. ` +
    `Would you like us to help you finish it?`;
  return `https://wa.me/${whatsappNumber(order.customer_phone)}?text=${encodeURIComponent(message)}`;
}
