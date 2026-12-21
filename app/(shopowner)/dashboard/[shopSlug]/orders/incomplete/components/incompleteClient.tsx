'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import { ArrowLeft, Users, Wallet } from 'lucide-react';
import Button from '@/app/components/ui/button';
import DashCard from '@/app/components/ui/dashCard';
import SimpleToast from '@/app/components/ui/simpleToast';
import ConfirmModal, { ConfirmRequest } from '../../../promotions/components/confirmModal';
import IncompleteCard from './incompleteCard';
import { IncompleteOrder, useIncompletePayments } from '../hooks/useIncompletePayments';

interface Props {
  shopId: number;
  shopName: string;
  shopSlug: string;
}

function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="flex flex-col justify-center items-center h-64 text-gray-600 text-center">
      <Icon icon={icon} className="w-16 h-16 mb-4 text-gray-500" />
      <p className="text-lg font-medium">{title}</p>
      <p className="text-sm">{text}</p>
    </div>
  );
}

export default function IncompleteClient({ shopId, shopName, shopSlug }: Props) {
  const { data, failed, refresh, remaining, canShowMore, showMore, markPaid, cancelUnpaid } =
    useIncompletePayments(shopId);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const closeMessage = useCallback(() => setMessage(null), []);

  const run = async (orderId: number, change: (id: number) => Promise<string | null>, done: string) => {
    setBusyId(orderId);
    const error = await change(orderId);
    setBusyId(null);
    setMessage(error ? { type: 'error', text: error } : { type: 'success', text: done });
  };

  const askMarkPaid = (order: IncompleteOrder) => setConfirming({
    title: 'Mark as paid',
    message: `Have you received KSh ${order.total.toLocaleString()} from ${order.customer_name}? The order moves to Orders and its stock is deducted.`,
    confirmLabel: 'Yes, paid',
    cancelLabel: 'Not yet',
    onConfirm: () => run(order.order_id, markPaid, `${order.order_number} is paid. Find it in Orders.`),
  });

  const askCancel = (order: IncompleteOrder) => setConfirming({
    title: 'Cancel order',
    message: `Cancel ${order.customer_name}'s order ${order.order_number}? It leaves this page and shows as cancelled in Orders.`,
    confirmLabel: 'Cancel order',
    cancelLabel: 'Keep it',
    danger: true,
    onConfirm: () => run(order.order_id, cancelUnpaid, `${order.order_number} cancelled`),
  });

  return (
    <div className="md:p-4 px-2 py-6 font-[Poppins] relative">
      <Link href={`/dashboard/${shopSlug}/orders`}
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-black hover:text-orange-700">
        <ArrowLeft size={18} /> Back to orders
      </Link>

      <h1 className="text-2xl font-semibold text-gray-800">Incomplete payments</h1>
      <p className="text-gray-700 text-sm mt-1 mb-6">
        These customers didn&apos;t finish paying in the last 30 days. Don&apos;t deliver yet: call or WhatsApp them to help them complete the order.
      </p>

      <SimpleToast message={message} onClose={closeMessage} />

      {!data ? (
        failed ? (
          <div className="flex flex-col items-center">
            <EmptyState icon="mdi:alert-circle-outline" title="Couldn't load this page" text="Check your connection and try again" />
            <Button onClick={refresh}>Try again</Button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Loading">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-64 rounded-lg border border-gray-300 bg-gray-200 animate-pulse" />
            ))}
          </div>
        )
      ) : !data.enabled ? (
        <EmptyState icon="mdi:cellphone-off" title="Not used by your shop"
          text="This page is for shops that take M-Pesa by STK push or KopoKopo" />
      ) : data.orders.length === 0 ? (
        <EmptyState icon="mdi:check-circle-outline" title="No incomplete payments"
          text="Everyone who tried to pay has finished" />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 md:gap-4 gap-2 mb-6">
            <DashCard title="Customers" value={data.summary.customers} icon={Users} subtitle="Didn't finish paying" />
            <DashCard title="Amount" value={`KSh ${data.summary.amount.toLocaleString()}`} icon={Wallet} subtitle="Waiting to be paid" />
          </div>

          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {data.orders.map((order) => (
              <IncompleteCard key={order.order_id} order={order} shopName={shopName}
                busy={busyId !== null}
                onMarkPaid={() => askMarkPaid(order)} onCancel={() => askCancel(order)} />
            ))}
          </div>

          {canShowMore ? (
            <div className="flex justify-center mt-6">
              <Button onClick={showMore}>Show more ({remaining})</Button>
            </div>
          ) : remaining > 0 && (
            <p className="text-center text-sm text-gray-600 mt-6">
              Showing the latest {data.orders.length}. {remaining} older ones appear as you clear these.
            </p>
          )}
        </>
      )}

      <ConfirmModal request={confirming} onClose={() => setConfirming(null)} />
    </div>
  );
}
