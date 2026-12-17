import { NextRequest, NextResponse } from 'next/server';
import { verifyShopAccess } from '@/lib/role/helper';
import pool from '@/lib/db';
import { loadNormalZones, loadZonesInForce } from '@/lib/deliveryZones';
import { ResultSetHeader, RowDataPacket } from 'mysql2';

interface ShopRow extends RowDataPacket {
  delivery_enabled: number;
}

// GET /api/shopowner/payments/delivery?shop_id=1 - Public endpoint
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopIdParam = searchParams.get('shop_id');
    
    if (!shopIdParam) {
      return NextResponse.json({ error: 'shop_id required' }, { status: 400 });
    }

    const shopId = parseInt(shopIdParam, 10);
    if (isNaN(shopId)) {
      return NextResponse.json({ error: 'Invalid shop_id' }, { status: 400 });
    }

    // Check if delivery is enabled for this shop
    const [shopResult] = await pool.query<ShopRow[]>(
      'SELECT delivery_enabled FROM shops WHERE shop_id = ?',
      [shopId]
    );

    // If shop not found or delivery is disabled, return empty array
    if (shopResult.length === 0 || shopResult[0].delivery_enabled === 0) {
      return NextResponse.json({
        success: true,
        data: []
      });
    }

    // Checkout gets the zones in force now (a live promotion may have its own); the delivery
    // settings page asks for the normal ones with ?zones=normal
    const zones = searchParams.get('zones') === 'normal'
      ? await loadNormalZones(shopId)
      : await loadZonesInForce(shopId);

    return NextResponse.json({
      success: true,
      data: zones
    });
  } catch (error) {
    console.error('GET delivery tiers error:', error);
    return NextResponse.json({ error: 'Failed to fetch delivery tiers' }, { status: 500 });
  }
}

// POST /api/shopowner/payments/delivery - Create a new delivery tier (Protected)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { shop_id, tier_name, fee } = body;

    if (!shop_id || !tier_name || fee === undefined) {
      return NextResponse.json({ 
        error: 'Missing required fields: shop_id, tier_name, fee' 
      }, { status: 400 });
    }

    const shopId = parseInt(shop_id, 10);
    if (isNaN(shopId)) {
      return NextResponse.json({ error: 'Invalid shop_id' }, { status: 400 });
    }

    // ✅ FIX: Convert fee to Number
    const feeNumber = Number(fee) || 0;

    if (feeNumber < 0) {
      return NextResponse.json({ error: 'Fee cannot be negative' }, { status: 400 });
    }

    if (tier_name.length > 100) {
      return NextResponse.json({ error: 'Tier name must be less than 100 characters' }, { status: 400 });
    }

    // Verify access using helper - ONLY for POST
    const { authorized, response } = await verifyShopAccess(req, shopId);
    
    if (!authorized) {
      return response;
    }

    // Insert new delivery tier
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO delivery_tiers (shop_id, tier_name, fee)
       VALUES (?, ?, ?)`,
      [shopId, tier_name, feeNumber]
    );

    return NextResponse.json({
      success: true,
      message: 'Delivery tier created successfully',
      data: {
        tier_id: result.insertId,
        shop_id: shopId,
        tier_name,
        fee: feeNumber
      }
    }, { status: 201 });
  } catch (error) {
    console.error('POST delivery tier error:', error);
    const mysqlError = error as { code?: string };
    if (mysqlError.code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ error: 'A tier with this name already exists for this shop' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create delivery tier' }, { status: 500 });
  }
}