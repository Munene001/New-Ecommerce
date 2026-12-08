import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { RowDataPacket } from 'mysql2';

interface PromotionRow extends RowDataPacket {
  promotion_id: number;
  name: string;
  slug: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  theme_color: string;
}

interface BannerRow extends RowDataPacket {
  banner_url: string;
  link_url: string | null;
}

interface ProductRow extends RowDataPacket {
  product_id: number;
  product_name: string;
  product_slug: string;
  price: string;
  discount_price: string;
  primary_image: string | null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(req.url);
    const shopId = parseInt(searchParams.get('shopId') || '', 10);
    if (isNaN(shopId)) return NextResponse.json({ error: 'shopId required' }, { status: 400 });

    const [promoRows] = await pool.query<PromotionRow[]>(
      `SELECT promotion_id, name, slug, description, starts_at, ends_at, theme_color
       FROM promotions
       WHERE shop_id = ? AND slug = ? AND status = 'active'
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at   IS NULL OR ends_at   >= NOW())
       LIMIT 1`,
      [shopId, slug]
    );
    if (!promoRows.length) {
      return NextResponse.json({ error: 'Promotion not found or inactive' }, { status: 404 });
    }
    const promotion = promoRows[0];

    const [bannerRows] = await pool.query<BannerRow[]>(
      `SELECT banner_url, link_url
       FROM shop_banners
       WHERE shop_id = ? AND banner_type = 'promotion'
         AND promotion_id = ? AND is_active = 1
       LIMIT 1`,
      [shopId, promotion.promotion_id]
    );

    const [products] = await pool.query<ProductRow[]>(
      `SELECT p.product_id, p.product_name, p.product_slug,
              p.price, p.discount_price,
              (SELECT image_path FROM product_images
                WHERE product_id = p.product_id AND is_primary = 1 LIMIT 1) AS primary_image
       FROM products p
       WHERE p.promotion_id = ? AND p.status = 'published'
         AND p.discount_price IS NOT NULL
       ORDER BY p.updated_at DESC
       LIMIT 60`,
      [promotion.promotion_id]
    );

    return NextResponse.json(
      {
        success: true,
        promotion,
        banner: bannerRows[0] || null,
        products,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  } catch (error) {
    console.error('GET public promotion error:', error);
    return NextResponse.json({ error: 'Failed to fetch promotion' }, { status: 500 });
  }
}
