'use client';

import { Icon } from '@iconify/react';
import { CheckCircle, Phone, X } from 'lucide-react';
import { followUpLink, variantLabel } from '../contact';
import type { IncompleteOrder } from '../hooks/useIncompletePayments';

interface Props {
  order: IncompleteOrder;
  shopName: string;
  busy: boolean;
  onMarkPaid: () => void;
  onCancel: () => void;
}

const formatDate = (dateString: string) =>
  new Date(dateString).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });

const action = 'flex items-center justify-center gap-2 h-11 rounded-lg text-sm font-medium transition-colors';

export default function IncompleteCard({ order, shopName, busy, onMarkPaid, onCancel }: Props) {
  return (
    <div className="bg-white rounded-lg border border-gray-300 overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-gray-300 bg-gray-100 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-gray-800 truncate">{order.customer_name}</p>
          <p className="text-sm text-gray-700">{order.customer_phone}</p>
        </div>
        <span className="text-xs px-2 py-1 rounded-full border font-medium whitespace-nowrap bg-amber-100 text-amber-800 border-amber-300">
          {order.reason}
        </span>
      </div>

      <div className="px-4 py-3 flex-1 space-y-2">
        {order.items.map((item, index) => {
          const variant = variantLabel(item.variant_name);
          return (
            <div key={index} className="flex justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="text-gray-800">{item.quantity} x {item.product_name}</p>
                {variant && <p className="text-xs text-gray-500">{variant}</p>}
              </div>
              <span className="text-gray-800 whitespace-nowrap">
                KSh {(item.quantity * item.price_at_time).toLocaleString()}
              </span>
            </div>
          );
        })}
        {order.delivery_fee > 0 && (
          <div className="flex justify-between gap-3 text-sm text-gray-600">
            <span className="min-w-0">Delivery{order.delivery_zone ? `: ${order.delivery_zone}` : ''}</span>
            <span className="whitespace-nowrap">KSh {order.delivery_fee.toLocaleString()}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-gray-300 pt-2 font-bold text-gray-900">
          <span>Total</span>
          <span>KSh {order.total.toLocaleString()}</span>
        </div>
        <p className="text-xs text-gray-500">{order.order_number} · {formatDate(order.created_at)}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 px-4 pb-4">
        <a href={`tel:${order.customer_phone.replace(/\s/g, '')}`} className={`${action} bg-black text-white hover:bg-black/90`}>
          <Phone size={16} /> Call
        </a>
        <a href={followUpLink(order, shopName)} target="_blank" rel="noopener noreferrer"
          className={`${action} bg-magenta text-white hover:bg-magenta-dark`}>
          <Icon icon="mdi:whatsapp" className="w-5 h-5" /> WhatsApp
        </a>
        <button type="button" onClick={onMarkPaid} disabled={busy}
          className={`${action} border border-black text-black hover:bg-gray-50 disabled:opacity-40`}>
          <CheckCircle size={16} /> Mark as paid
        </button>
        <button type="button" onClick={onCancel} disabled={busy}
          className={`${action} border border-rose-400 text-rose-600 hover:bg-rose-50 disabled:opacity-40`}>
          <X size={16} /> Cancel order
        </button>
      </div>
    </div>
  );
}
