import { getOnlinePaymentOptions } from '@/lib/payments/onlinePaymentOptions';

// Incomplete payments: online orders where the customer was sent to pay by M-Pesa prompt
// (STK push or KopoKopo) and never finished. They are kept out of the normal orders list, its
// counts and the new-order badge, and listed on their own for the shop owner to follow up.
//
// Only for shops whose active payment type sends a prompt. With direct M-Pesa we can't know
// whether the customer paid, so those orders stay in the normal list.
//
// The functions below return SQL. `alias` is the orders table's name or alias in the caller's
// query: always a fixed string in our code, never input.

// How long after the last attempt an order is listed, so nobody is called while still paying.
export const INCOMPLETE_AFTER_MINUTES = 5;

// Older ones are not listed: too late to call the customer. They stay out of the normal list too.
export const FOLLOW_UP_DAYS = 30;

export async function shopSendsPaymentPrompt(shopId: number): Promise<boolean> {
  const { mpesaType } = await getOnlinePaymentOptions(shopId);
  return mpesaType === 'stk_push' || mpesaType === 'kopokopo';
}

// Not paid, and not yet handled by the owner: once they mark it paid, move its status on or cancel
// it, it is a normal order. A completed transaction means money came in, so it is never one of these.
export function incompletePaymentSql(alias: string): string {
  return `(
    ${alias}.source = 'online'
    AND ${alias}.payment_method = 'mpesa'
    AND ${alias}.payment_status = 'pending'
    AND ${alias}.order_status = 'pending'
    AND NOT EXISTS (
      SELECT 1 FROM stk_push_transactions paid_t
      WHERE paid_t.order_id = ${alias}.order_id AND paid_t.status = 'completed'
    )
  )`;
}

// For the normal lists. IS NOT TRUE keeps rows where a column is NULL.
export function notIncompletePaymentSql(alias: string): string {
  return `(${incompletePaymentSql(alias)} IS NOT TRUE)`;
}

// The last 9 digits, so 0712..., 254712... and +254 712... are the same phone.
export function phoneKeySql(column: string): string {
  return `RIGHT(REPLACE(REPLACE(${column}, ' ', ''), '-', ''), 9)`;
}

// The incomplete payments worth following up: from the last 30 days, no attempt in the last few
// minutes, and the same customer has no later order with the same products. A later online order replaces this one
// whatever became of it (paid, cash on delivery, a newer failed try, or cancelled); a POS sale
// only when it was paid.
export function followUpSql(alias: string): string {
  const phone = phoneKeySql(`${alias}.customer_phone`);
  return `(
    ${incompletePaymentSql(alias)}
    AND ${alias}.created_at >= NOW() - INTERVAL ${FOLLOW_UP_DAYS} DAY
    AND ${alias}.created_at <= NOW() - INTERVAL ${INCOMPLETE_AFTER_MINUTES} MINUTE
    AND NOT EXISTS (
      SELECT 1 FROM stk_push_transactions recent_t
      WHERE recent_t.order_id = ${alias}.order_id
        AND recent_t.created_at > NOW() - INTERVAL ${INCOMPLETE_AFTER_MINUTES} MINUTE
    )
    AND NOT EXISTS (
      SELECT 1 FROM orders later
      WHERE later.shop_id = ${alias}.shop_id
        AND later.order_id > ${alias}.order_id
        AND (later.source = 'online' OR later.payment_status = 'paid')
        AND (
          (CHAR_LENGTH(${phone}) = 9 AND ${phoneKeySql('later.customer_phone')} = ${phone})
          OR (${alias}.customer_email <> '' AND LOWER(later.customer_email) = LOWER(${alias}.customer_email))
        )
        AND NOT EXISTS (
          SELECT 1 FROM order_items wanted
          WHERE wanted.order_id = ${alias}.order_id
            AND NOT EXISTS (
              SELECT 1 FROM order_items bought
              WHERE bought.order_id = later.order_id AND bought.product_id = wanted.product_id
            )
        )
    )
  )`;
}

// Why the payment didn't go through, in the shop owner's words. `status` is the last
// transaction's, null when no prompt was ever sent.
export function incompleteReason(status: string | null, resultCode: number | string | null): string {
  if (!status) return "Didn't start the payment";
  if (status === 'pending') return 'No response';

  const reasons: Record<number, string> = {
    1: 'Not enough balance',
    1032: 'Cancelled on phone',
    1037: 'No response',
    2001: 'Wrong PIN',
  };
  return (resultCode !== null && reasons[Number(resultCode)]) || 'Payment failed';
}
