import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import pool from '@/lib/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { sendBuyerOrderEmail, sendSellerOrderEmail } from '@/lib/email/ordermail';
import jwt from 'jsonwebtoken';
import { priceFor, LIVE_PROMO_COLUMNS_SQL, LIVE_PROMO_JOIN_SQL, POS_PROMO_JOIN_SQL, LivePromotionFields, PriceResult } from '@/lib/pricing';
import { getOnlinePaymentOptions } from '@/lib/payments/onlinePaymentOptions';
import { resolveDeliveryChoice, DeliveryChoice } from '@/lib/deliveryZones';

interface OrderItem {
  product_id: number;
  variant_id?: number | null;
  quantity: number;
  product_name?: string;
  variant_name?: string | null;
}

interface OrderBody {
  shop_id: number;
  source?: 'online' | 'pos';
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  customer_city?: string | null;
  customer_address?: string | null;
  special_instructions?: string;
  payment_method: 'mpesa' | 'cash_on_delivery' | 'cash' | 'pos_direct_mpesa';
  delivery_tier_id?: number | null;
  delivery_fee?: number; // the fee the customer saw: never charged, only compared
  subtotal?: number; // the items' total the customer saw: never charged, only compared
  items: OrderItem[];
}

interface ProductRow extends RowDataPacket, LivePromotionFields {
  product_id: number;
  product_name: string;
  price: number;
  discount_price: number | null;
  shop_id: number;
  product_type: 'simple' | 'variable';
  stock_quantity: number;
}

interface VariantRow extends RowDataPacket {
  variant_id: number;
  product_id: number;
  attributes: string | object;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
}

interface ShopRow extends RowDataPacket {
  shop_id: number;
  shop_name: string;
  contact_email: string;
  contact_phone: string;
}

interface UserRow extends RowDataPacket {
  user_id: number;
}

async function getInternalUserId(supabaseUserId: string): Promise<number | null> {
  const [rows] = await pool.query<UserRow[]>(
    'SELECT user_id FROM users WHERE supabase_uid = ?',
    [supabaseUserId]
  );
  return rows.length ? rows[0].user_id : null;
}

async function generateOrderNumber(shopId: number, source: 'online' | 'pos'): Promise<string> {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) as count FROM orders 
     WHERE shop_id = ? AND DATE(created_at) = CURDATE() AND source = ?`,
    [shopId, source]
  );
  
  const count = (rows[0]?.count || 0) + 1;
  const sequence = String(count).padStart(3, '0');
  const prefix = source === 'pos' ? 'POS' : 'ORD';
  
  return `${prefix}-${shopId}-${dateStr}-${sequence}`;
}

// Server-side price of one unit (lib/pricing.ts). A variant takes its product's live promotion.
function getPrice(product: ProductRow | undefined, variant: VariantRow | undefined): PriceResult {
  if (variant) return priceFor(variant.price, variant.discount_price, product ?? {});
  if (product) return priceFor(product.price, product.discount_price, product);
  return { unitPrice: 0, discountPrice: null, promotionId: null };
}

function normalizeId(id: any): number | null {
  if (id === null || id === undefined) return null;
  const num = Number(id);
  return isNaN(num) ? null : num;
}

function findVariantSafe(variants: VariantRow[], variantId: any): VariantRow | undefined {
  const normalizedId = normalizeId(variantId);
  if (normalizedId === null) return undefined;
  return variants.find(v => Number(v.variant_id) === normalizedId);
}

function findProductSafe(products: ProductRow[], productId: any): ProductRow | undefined {
  const normalizedId = normalizeId(productId);
  if (normalizedId === null) return undefined;
  return products.find(p => Number(p.product_id) === normalizedId);
}

async function validateProductsAndStock(shopId: number, items: OrderItem[], source: 'online' | 'pos'): Promise<{ 
  valid: boolean; 
  products: ProductRow[]; 
  variants: VariantRow[]; 
  error?: string 
}> {
  const productIds = items.map(item => normalizeId(item.product_id)).filter(id => id !== null) as number[];
  const variantIds = items
    .filter(item => item.variant_id)
    .map(item => normalizeId(item.variant_id))
    .filter(id => id !== null) as number[];
  
  const uniqueProductIds = [...new Set(productIds)];
  const productPlaceholders = uniqueProductIds.map(() => '?').join(',');
  const [products] = await pool.query<ProductRow[]>(
    `SELECT p.product_id, p.product_name, p.price, p.discount_price, p.shop_id, p.product_type,
            p.stock_quantity, ${LIVE_PROMO_COLUMNS_SQL}
     FROM products p
     ${source === 'pos' ? POS_PROMO_JOIN_SQL : LIVE_PROMO_JOIN_SQL}
     WHERE p.product_id IN (${productPlaceholders}) AND p.shop_id = ?`,
    [...uniqueProductIds, shopId]
  );
  
  if (products.length !== uniqueProductIds.length) {
    return { valid: false, products: [], variants: [], error: 'One or more products not found' };
  }

  let variants: VariantRow[] = [];
  if (variantIds.length > 0) {
    const uniqueVariantIds = [...new Set(variantIds)];
    const variantPlaceholders = uniqueVariantIds.map(() => '?').join(',');
    const [variantRows] = await pool.query<VariantRow[]>(
      `SELECT variant_id, product_id, attributes, price, discount_price, stock_quantity
       FROM product_variants 
       WHERE variant_id IN (${variantPlaceholders})`,
      uniqueVariantIds
    );
    variants = variantRows;
    
    if (variants.length !== uniqueVariantIds.length) {
      return { valid: false, products: [], variants: [], error: 'One or more variants not found' };
    }
  }

  for (const item of items) {
    const product = findProductSafe(products, item.product_id);
    const variant = item.variant_id ? findVariantSafe(variants, item.variant_id) : null;
    
    if (item.variant_id && !variant) {
      return { 
        valid: false, 
        products: [], 
        variants: [], 
        error: `Variant ${item.variant_id} not found for product ${product?.product_name || 'unknown'}` 
      };
    }
    
    const availableStock = variant ? variant.stock_quantity : product?.stock_quantity || 0;
    
    if (item.quantity > availableStock) {
      return { 
        valid: false, 
        products: [], 
        variants: [], 
        error: `Insufficient stock for ${product?.product_name || 'item'}. Available: ${availableStock}` 
      };
    }
  }
  
  return { valid: true, products, variants };
}

async function getShopDetails(shopId: number): Promise<{ shop_name: string; contact_email: string; contact_phone: string } | null> {
  const [rows] = await pool.query<ShopRow[]>(
    'SELECT shop_id, shop_name, contact_email, contact_phone FROM shops WHERE shop_id = ?',
    [shopId]
  );
  return rows.length ? rows[0] : null;
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  
  let customerId: number | null = null;
  if (!authError && user) {
    customerId = await getInternalUserId(user.id);
  }

  let body: OrderBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  let parsedItems = body.items;
  if (typeof parsedItems === 'string') {
    try {
      parsedItems = JSON.parse(parsedItems);
    } catch {
      return NextResponse.json({ error: 'Invalid items format' }, { status: 400 });
    }
  }

  const source = body.source === 'pos' ? 'pos' : 'online';
  
  const customer_name = body.customer_name || (source === 'pos' ? 'Walk-in Customer' : '');
  const customer_email = body.customer_email || (source === 'pos' ? 'pos@store.local' : '');
  const customer_phone = body.customer_phone || (source === 'pos' ? '0000000000' : '');
  const { customer_city, customer_address, payment_method, delivery_tier_id } = body;

  const items = parsedItems;

  if (!body.shop_id || !payment_method || !items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  if (source === 'online' && (!customer_name || !customer_email || !customer_phone)) {
    return NextResponse.json({ error: 'Missing required customer information' }, { status: 400 });
  }

  const allowedMethods = source === 'pos' 
    ? ['cash', 'pos_direct_mpesa', 'mpesa'] 
    : ['mpesa', 'cash_on_delivery'];

  if (!allowedMethods.includes(payment_method)) {
    return NextResponse.json({ error: `Invalid payment method for ${source}` }, { status: 400 });
  }

  for (const item of items) {
    if (item.quantity <= 0) {
      return NextResponse.json({ error: 'Quantity must be greater than 0' }, { status: 400 });
    }
  }

  // Online orders: refuse a payment method the shop can't take (e.g. M-Pesa
  // with no M-Pesa details saved), so no order is created that can't be paid.
  // Checked before the transaction; POS sales are not affected.
  if (source === 'online') {
    try {
      const options = await getOnlinePaymentOptions(Number(body.shop_id));
      const accepted =
        (payment_method === 'mpesa' && options.mpesaEnabled) ||
        (payment_method === 'cash_on_delivery' && options.codEnabled);
      if (!accepted) {
        return NextResponse.json(
          {
            error:
              options.mpesaEnabled || options.codEnabled
                ? 'This payment method is not available for this shop. Please choose another.'
                : "This shop isn't accepting orders right now.",
          },
          { status: 400 }
        );
      }
    } catch (err) {
      console.error('[Orders] Payment options check failed:', err);
      return NextResponse.json({ error: 'Could not check payment options. Please try again.' }, { status: 500 });
    }
  }

  const isInstantPosSale = source === 'pos' && (payment_method === 'cash' || payment_method === 'pos_direct_mpesa');
  const initialPaymentStatus = isInstantPosSale ? 'paid' : 'pending';
  const initialOrderStatus = isInstantPosSale ? 'delivered' : 'pending';
  const stockDeducted = isInstantPosSale ? 1 : 0;

  try {
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      const shopDetails = await getShopDetails(body.shop_id);
      if (!shopDetails) {
        await connection.rollback();
        connection.release();
        return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
      }

      const productValidation = await validateProductsAndStock(body.shop_id, items, source);
      if (!productValidation.valid) {
        await connection.rollback();
        connection.release();
        return NextResponse.json({ error: productValidation.error }, { status: 400 });
      }

      // The zone must be in force now (a live promotion may have its own); its fee and name come
      // from the database. An online order must name one if the shop has any. POS sales have no
      // delivery.
      const deliveryResult: DeliveryChoice = source === 'pos'
        ? { valid: true, fee: 0, zoneName: null }
        : await resolveDeliveryChoice(body.shop_id, delivery_tier_id || null, body.delivery_fee);

      if (!deliveryResult.valid) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          {
            error: deliveryResult.reason === 'missing'
              ? 'Please choose a delivery option. Refresh the page if you don\'t see any.'
              : 'Delivery options have changed. Please refresh the page and choose again.',
            code: 'DELIVERY_CHANGED',
          },
          { status: 409 }
        );
      }
      const deliveryFee = deliveryResult.fee;
      const delivery_zone = deliveryResult.zoneName;

      let realSubtotal = 0;
      
      const orderItemsWithDetails = items.map(item => {
        const product = findProductSafe(productValidation.products, item.product_id);
        const variant = item.variant_id ? findVariantSafe(productValidation.variants, item.variant_id) : undefined;
        
        if (item.variant_id && !variant) {
          throw new Error(`Variant ${item.variant_id} not found. Please check your cart.`);
        }
        
        const priced = getPrice(product, variant);
        const realPrice = priced.unitPrice;
        const productName = product?.product_name || '';
        const variantAttributes = variant?.attributes || null;
        
        let variantName: string | null = null;
        if (variantAttributes) {
          try {
            if (typeof variantAttributes === 'string') {
              const parsed = JSON.parse(variantAttributes);
              variantName = typeof parsed === 'object' ? JSON.stringify(parsed) : String(parsed);
            } else {
              variantName = JSON.stringify(variantAttributes);
            }
          } catch {
            variantName = String(variantAttributes);
          }
        }
        
        realSubtotal += Number(realPrice) * Number(item.quantity);
        
        return {
          product_id: Number(item.product_id),
          quantity: Number(item.quantity),
          product_name: productName,
          price_at_time: realPrice,
          promotion_id: priced.promotionId,
          variant_id: item.variant_id ? Number(item.variant_id) : null,
          variant_name: variantName,
          variant_attributes: typeof variantAttributes === 'string' 
            ? variantAttributes 
            : (variantAttributes ? JSON.stringify(variantAttributes) : null)
        };
      });

      // A price changed since the customer (or cashier) saw it, such as a promotion starting or
      // ending: they check the new total and order again. Nothing has been written yet.
      const seenSubtotal = Number(body.subtotal);
      if (body.subtotal != null && Number.isFinite(seenSubtotal) && Math.abs(seenSubtotal - realSubtotal) > 0.01) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          { error: 'Prices have changed. Please refresh the page and check your total.', code: 'PRICE_CHANGED' },
          { status: 409 }
        );
      }

      const total = Number(realSubtotal) + Number(deliveryFee);
      const orderNumber = await generateOrderNumber(body.shop_id, source);

      const [orderResult] = await connection.query<ResultSetHeader>(
        `INSERT INTO orders (
          order_number, shop_id, customer_id, customer_name, customer_email, 
          customer_phone, customer_city, customer_address, special_instructions, 
          subtotal, delivery_fee, delivery_zone, total, payment_method, payment_status, order_status,
          source, stock_deducted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderNumber, body.shop_id, customerId, customer_name, customer_email,
          customer_phone, customer_city || null, customer_address || null, body.special_instructions || null,
          realSubtotal, deliveryFee, delivery_zone || null, total, payment_method, 
          initialPaymentStatus, initialOrderStatus, source, stockDeducted
        ]
      );

      const orderId = orderResult.insertId;

      for (const item of orderItemsWithDetails) {
        await connection.query<ResultSetHeader>(
          `INSERT INTO order_items (
            order_id, product_id, product_name, quantity, price_at_time, promotion_id,
            variant_id, variant_name, variant_attributes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId, item.product_id, item.product_name, item.quantity,
            item.price_at_time, item.promotion_id, item.variant_id, item.variant_name, item.variant_attributes
          ]
        );

        if (isInstantPosSale) {
          if (item.variant_id) {
            await connection.query(
              `UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE variant_id = ?`,
              [item.quantity, item.variant_id]
            );
          } else {
            await connection.query(
              `UPDATE products SET stock_quantity = stock_quantity - ? WHERE product_id = ?`,
              [item.quantity, item.product_id]
            );
          }
        }
      }

      await connection.commit();
      connection.release();

      if (source === 'online' && payment_method === 'cash_on_delivery') {
        const formattedAddress = customer_address && customer_city 
          ? `${customer_address}, ${customer_city}` 
          : customer_address || customer_city || '';

        const emailItems = orderItemsWithDetails.map(item => ({
          product_name: item.product_name,
          variant_name: item.variant_name,
          quantity: item.quantity,
          price_at_time: item.price_at_time
        }));

        try {
          const emailPromises: Promise<any>[] = [
            sendBuyerOrderEmail({
              to: customer_email,
              customer_name,
              order_number: orderNumber,
              items: emailItems,
              subtotal: realSubtotal,
              delivery_fee: deliveryFee,
              delivery_zone,
              total,
              seller_name: shopDetails.shop_name,
              seller_email: shopDetails.contact_email,
              seller_phone: shopDetails.contact_phone,
            })
          ];

          if (shopDetails.contact_email) {
            emailPromises.push(
              sendSellerOrderEmail({
                to: shopDetails.contact_email,
                customer_name,
                customer_email,
                customer_phone,
                customer_address: formattedAddress,
                order_number: orderNumber,
                items: emailItems,
                subtotal: realSubtotal,
                delivery_fee: deliveryFee,
                delivery_zone,
                total,
                special_instructions: body.special_instructions,
                payment_method,
              })
            );
          }

          await Promise.allSettled(emailPromises);
        } catch (emailError) {
          console.error('Email sending failed:', emailError);
        }
      }

      const orderToken = jwt.sign(
        { orderId, orderNumber },
        process.env.JWT_SECRET!,
        { expiresIn: '7d' }
      );

      return NextResponse.json({
        success: true,
        data: {
          order_id: orderId,
          order_number: orderNumber,
          order_token: orderToken,
          total_amount: total,
          message: isInstantPosSale 
            ? 'POS sale completed successfully' 
            : payment_method === 'cash_on_delivery' 
              ? 'Order placed successfully' 
              : 'Order created. Complete payment to confirm your order.'
        }
      });

    } catch (error) {
      await connection.rollback();
      connection.release();
      
      if (error instanceof Error) {
        console.error('Order creation error:', error.message);
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw error;
    }

  } catch (error) {
    const errorMessage = error instanceof Error 
      ? error.message 
      : typeof error === 'object' 
        ? JSON.stringify(error) 
        : String(error);

    console.error('Create order outer error:', errorMessage);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}