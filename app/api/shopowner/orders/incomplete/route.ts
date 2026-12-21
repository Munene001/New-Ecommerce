import { NextRequest, NextResponse } from 'next/server';
import { RowDataPacket } from 'mysql2';
import pool from '@/lib/db';
import { verifyShopAccess } from '@/lib/role/helper';
import {
  followUpSql,
  incompleteReason,
  phoneKeySql,
  shopSendsPaymentPrompt,
} from '@/lib/payments/incompletePayments';

interface SummaryRow extends RowDataPacket {
  orders: number;
  customers: number;
  amount: number | string;
}

interface IncompleteRow extends RowDataPacket {
  order_id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  subtotal: number | string;
  delivery_fee: number | string;
  delivery_zone: string | null;
  total: number | string;
  created_at: string;
}

interface AttemptRow extends RowDataPacket {
  order_id: number;
  status: string;
  result_code: number | string | null;
}

interface ItemRow extends RowDataPacket {
  order_id: number;
  product_name: string;
  variant_name: string | null;
  quantity: number;
  price_at_time: number | string;
}

function positiveInt(value: string | null, fallback: number): number {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

// GET /api/shopowner/orders/incomplete?shop_id=1&page=1&limit=20
// Customers who didn't finish an STK push or KopoKopo payment, newest first.
// `enabled` is false for shops that don't send payment prompts.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = positiveInt(searchParams.get('shop_id'), 0);
    if (!shopId) {
      return NextResponse.json({ error: 'A valid shop_id is required' }, { status: 400 });
    }

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    const page = positiveInt(searchParams.get('page'), 1);
    const limit = Math.min(100, positiveInt(searchParams.get('limit'), 20));

    if (!(await shopSendsPaymentPrompt(shopId))) {
      return NextResponse.json({
        success: true,
        enabled: false,
        summary: { orders: 0, customers: 0, amount: 0 },
        orders: [],
        pagination: { currentPage: 1, totalPages: 0, totalCount: 0, limit },
      });
    }

    const where = `WHERE o.shop_id = ? AND ${followUpSql('o')}`;

    const [[summaryRows], [rows]] = await Promise.all([
      pool.query<SummaryRow[]>(
        `SELECT COUNT(*) AS orders,
                COUNT(DISTINCT ${phoneKeySql('o.customer_phone')}) AS customers,
                COALESCE(SUM(o.total), 0) AS amount
         FROM orders o ${where}`,
        [shopId]
      ),
      pool.query<IncompleteRow[]>(
        `SELECT o.order_id, o.order_number, o.customer_name, o.customer_email, o.customer_phone,
                o.subtotal, o.delivery_fee, o.delivery_zone, o.total, o.created_at
         FROM orders o ${where}
         ORDER BY o.order_id DESC
         LIMIT ? OFFSET ?`,
        [shopId, limit, (page - 1) * limit]
      ),
    ]);

    const lastAttempt = new Map<number, AttemptRow>();
    const itemsByOrder = new Map<number, ItemRow[]>();

    if (rows.length > 0) {
      const orderIds = rows.map((row) => row.order_id);
      const [[attempts], [items]] = await Promise.all([
        pool.query<AttemptRow[]>(
          `SELECT order_id, status, result_code FROM stk_push_transactions
           WHERE order_id IN (?) ORDER BY transaction_id`,
          [orderIds]
        ),
        pool.query<ItemRow[]>(
          `SELECT order_id, product_name, variant_name, quantity, price_at_time
           FROM order_items WHERE order_id IN (?)`,
          [orderIds]
        ),
      ]);
      // Oldest first, so the last one set is the latest attempt
      for (const attempt of attempts) lastAttempt.set(Number(attempt.order_id), attempt);
      for (const item of items) {
        const key = Number(item.order_id);
        itemsByOrder.set(key, [...(itemsByOrder.get(key) ?? []), item]);
      }
    }

    const summary = summaryRows[0];
    const totalCount = Number(summary?.orders) || 0;

    return NextResponse.json({
      success: true,
      enabled: true,
      summary: {
        orders: totalCount,
        customers: Number(summary?.customers) || 0,
        amount: Number(summary?.amount) || 0,
      },
      orders: rows.map((row) => {
        const orderId = Number(row.order_id);
        const attempt = lastAttempt.get(orderId);
        return {
          ...row,
          order_id: orderId,
          subtotal: Number(row.subtotal) || 0,
          delivery_fee: Number(row.delivery_fee) || 0,
          total: Number(row.total) || 0,
          reason: incompleteReason(attempt?.status ?? null, attempt?.result_code ?? null),
          items: (itemsByOrder.get(orderId) ?? []).map((item) => ({
            product_name: item.product_name,
            variant_name: item.variant_name,
            quantity: Number(item.quantity),
            price_at_time: Number(item.price_at_time) || 0,
          })),
        };
      }),
      pagination: { currentPage: page, totalPages: Math.ceil(totalCount / limit), totalCount, limit },
    });
  } catch (error) {
    console.error('[Orders] Incomplete payments error:', error);
    return NextResponse.json({ error: 'Failed to fetch incomplete payments' }, { status: 500 });
  }
}
