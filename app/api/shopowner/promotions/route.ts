import { NextRequest, NextResponse } from 'next/server';
import { verifyShopAccess } from '@/lib/role/helper';
import pool from '@/lib/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

interface PromotionRow extends RowDataPacket {
  promotion_id: number;
  shop_id: number;
  name: string;
  slug: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  status: 'active' | 'inactive';
  theme_color: string;
  created_at: string;
  updated_at: string;
  product_count?: number;
}

const HEX = /^#[0-9A-Fa-f]{6}$/;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = parseInt(searchParams.get('shopId') || '', 10);
    if (isNaN(shopId)) return NextResponse.json({ error: 'shopId required' }, { status: 400 });

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    const id = searchParams.get('id');

    if (id) {
      const idNum = parseInt(id, 10);
      if (isNaN(idNum)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

      const [rows] = await pool.query<PromotionRow[]>(
        `SELECT pr.*, (SELECT COUNT(*) FROM products p WHERE p.promotion_id = pr.promotion_id) AS product_count
         FROM promotions pr WHERE pr.promotion_id = ? AND pr.shop_id = ?`,
        [idNum, shopId]
      );
      if (!rows.length) return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });
      return NextResponse.json({ success: true, promotion: rows[0] });
    }

    const [rows] = await pool.query<PromotionRow[]>(
      `SELECT pr.*, (SELECT COUNT(*) FROM products p WHERE p.promotion_id = pr.promotion_id) AS product_count
       FROM promotions pr WHERE pr.shop_id = ? ORDER BY pr.created_at DESC`,
      [shopId]
    );
    return NextResponse.json({ success: true, promotions: rows });
  } catch (error) {
    console.error('GET promotions error:', error);
    return NextResponse.json({ error: 'Failed to fetch promotions' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      shopId, name, slug, description = null,
      startsAt = null, endsAt = null,
      status = 'inactive',
      themeColor = '#111111',
    } = body;

    if (!shopId || !name || !slug) {
      return NextResponse.json({ error: 'shopId, name, slug required' }, { status: 400 });
    }
    if (themeColor && !HEX.test(themeColor)) {
      return NextResponse.json({ error: 'themeColor must be #RRGGBB' }, { status: 400 });
    }
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      return NextResponse.json({ error: 'endsAt must be after startsAt' }, { status: 400 });
    }
    if (!['active', 'inactive'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    try {
      const [result] = await pool.query<ResultSetHeader>(
        `INSERT INTO promotions
           (shop_id, name, slug, description, starts_at, ends_at, status, theme_color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [shopId, name, slug, description, startsAt, endsAt, status, themeColor]
      );
      return NextResponse.json({ success: true, promotion_id: result.insertId }, { status: 201 });
    } catch (err: any) {
      if (err.code === 'ER_DUP_ENTRY') {
        return NextResponse.json({ error: 'A promotion with this slug already exists for this shop' }, { status: 409 });
      }
      throw err;
    }
  } catch (error) {
    console.error('POST promotions error:', error);
    return NextResponse.json({ error: 'Failed to create promotion' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idNum = parseInt(searchParams.get('id') || '', 10);
    if (isNaN(idNum)) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const body = await req.json();
    const {
      shopId, name, slug, description,
      startsAt, endsAt, status, themeColor,
    } = body;

    if (!shopId) return NextResponse.json({ error: 'shopId required' }, { status: 400 });
    if (themeColor && !HEX.test(themeColor)) {
      return NextResponse.json({ error: 'themeColor must be #RRGGBB' }, { status: 400 });
    }
    if (status && !['active', 'inactive'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    await pool.query<ResultSetHeader>(
      `UPDATE promotions
       SET name        = COALESCE(?, name),
           slug        = COALESCE(?, slug),
           description = COALESCE(?, description),
           starts_at   = COALESCE(?, starts_at),
           ends_at     = COALESCE(?, ends_at),
           status      = COALESCE(?, status),
           theme_color = COALESCE(?, theme_color)
       WHERE promotion_id = ? AND shop_id = ?`,
      [name ?? null, slug ?? null, description ?? null,
       startsAt ?? null, endsAt ?? null, status ?? null,
       themeColor ?? null, idNum, shopId]
    );

    return NextResponse.json({ success: true, promotion_id: idNum });
  } catch (error) {
    console.error('PUT promotions error:', error);
    return NextResponse.json({ error: 'Failed to update promotion' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = parseInt(searchParams.get('shopId') || '', 10);
    const idNum = parseInt(searchParams.get('id') || '', 10);
    if (isNaN(shopId) || isNaN(idNum)) {
      return NextResponse.json({ error: 'shopId and id required' }, { status: 400 });
    }

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM promotions WHERE promotion_id = ? AND shop_id = ?',
      [idNum, shopId]
    );
    if (result.affectedRows === 0) {
      return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, deleted: idNum });
  } catch (error) {
    console.error('DELETE promotions error:', error);
    return NextResponse.json({ error: 'Failed to delete promotion' }, { status: 500 });
  }
}
