import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { RowDataPacket } from 'mysql2';
import {
  effectivePriceSql, discountPriceSql, LIVE_PROMO_JOIN_SQL, LIVE_PROMO_COLUMNS_SQL,
} from '@/lib/pricing';

// Prices with a live promotion applied (lib/pricing.ts); queries join the promotion as `lp`.
const EP_P = effectivePriceSql('p.price', 'p.discount_price');
const EP_PV = effectivePriceSql('pv.price', 'pv.discount_price');
const DP_P = discountPriceSql('p.price', 'p.discount_price');
const DP_PV = discountPriceSql('pv.price', 'pv.discount_price');

interface ShopRow extends RowDataPacket {
  shop_id: number;
}

interface CountResult extends RowDataPacket {
  total: number;
}

interface ProductImage {
  image_id: number;
  image_path: string;
  is_primary: boolean;
  created_at: string;
  updated_at?: number; // 👈 ADD THIS
}

interface ProductVariant {
  variant_id: number;
  attributes: Record<string, any>;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
}

interface ProductRow extends RowDataPacket {
  live_promotion_id: number | null;
  live_promotion_name: string | null;
  live_promotion_slug: string | null;
  live_promotion_color: string | null;
  live_promotion_theme: 'none' | 'christmas' | null;
  product_id: number;
  product_name: string;
  product_slug: string;
  description: string;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
  product_type: 'simple' | 'variable';
  created_at: Date;
  images: string | ProductImage[] | null;
  variants: string | ProductVariant[] | null;
  min_effective_price: number | null;
  max_effective_price: number | null;
  min_original_price: number | null;
  max_original_price: number | null;
  total_stock: number | null;
  in_stock_status: number;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ shopSlug: string }> }
) {
  const { shopSlug } = await params;

  const searchParams = req.nextUrl.searchParams;
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '20');
  const offset = (page - 1) * limit;

  const search = searchParams.get('search') || '';
  const categoriesParam = searchParams.get('categories');
  const minPrice = searchParams.get('minPrice');
  const maxPrice = searchParams.get('maxPrice');
  const sortBy = searchParams.get('sortBy') || 'newest';
  const inStock = searchParams.get('inStock') === 'true';
  // Only the products of this live promotion (the promotion page)
  const promotionSlug = searchParams.get('promotion');
  
  const seed = parseInt(searchParams.get('seed') || Date.now().toString(), 10);

  try {
    const [shopRows] = await pool.query<ShopRow[]>(
      'SELECT shop_id FROM shops WHERE shop_slug = ?',
      [shopSlug]
    );
    if (shopRows.length === 0) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }
    const shopId = shopRows[0].shop_id;

    let whereClause = 'WHERE p.shop_id = ? AND p.status = "published"';
    const queryParams: (string | number)[] = [shopId];

    if (promotionSlug) {
      whereClause += ' AND lp.slug = ?';
      queryParams.push(promotionSlug);
    }

    if (search) {
      const searchTerm = `%${search}%`;
      whereClause += ` AND (p.product_name LIKE ? OR p.description LIKE ?)`;
      queryParams.push(searchTerm, searchTerm);
    }

    if (categoriesParam) {
      const categories = categoriesParam.split(',');
      const placeholders = categories.map(() => '?').join(',');
      whereClause += ` AND EXISTS (
        SELECT 1 FROM product_categories pc
        WHERE pc.product_id = p.product_id AND pc.category_id IN (${placeholders})
      )`;
      queryParams.push(...categories);
    }

    // ===== PRICE RANGE FIX: Uses variant pricing correctly =====
    if (minPrice && maxPrice) {
      whereClause += ` AND (
        (p.product_type = 'simple' AND ${EP_P} BETWEEN ? AND ?) OR
        (p.product_type = 'variable' AND EXISTS (
          SELECT 1 FROM product_variants pv 
          WHERE pv.product_id = p.product_id 
          AND ${EP_PV} BETWEEN ? AND ?
        ))
      )`;
      queryParams.push(Number(minPrice), Number(maxPrice));
      queryParams.push(Number(minPrice), Number(maxPrice));
    } else if (minPrice) {
      whereClause += ` AND (
        (p.product_type = 'simple' AND ${EP_P} >= ?) OR
        (p.product_type = 'variable' AND EXISTS (
          SELECT 1 FROM product_variants pv 
          WHERE pv.product_id = p.product_id 
          AND ${EP_PV} >= ?
        ))
      )`;
      queryParams.push(Number(minPrice));
      queryParams.push(Number(minPrice));
    } else if (maxPrice) {
      whereClause += ` AND (
        (p.product_type = 'simple' AND ${EP_P} <= ?) OR
        (p.product_type = 'variable' AND EXISTS (
          SELECT 1 FROM product_variants pv 
          WHERE pv.product_id = p.product_id 
          AND ${EP_PV} <= ?
        ))
      )`;
      queryParams.push(Number(maxPrice));
      queryParams.push(Number(maxPrice));
    }

    if (inStock) {
      whereClause += ` AND (
        (p.product_type = 'simple' AND p.stock_quantity > 0) OR
        (p.product_type = 'variable' AND EXISTS (
          SELECT 1 FROM product_variants pv 
          WHERE pv.product_id = p.product_id 
          AND pv.stock_quantity > 0
        ))
      )`;
    }

    // ===== ORDER BY FIX: Out of stock at bottom =====
    let orderByClause = 'ORDER BY ';
    
    // Helper for in_stock status (derived column)
    const inStockCase = `
      CASE 
        WHEN p.product_type = 'simple' THEN 
          CASE WHEN p.stock_quantity > 0 THEN 1 ELSE 0 END
        WHEN p.product_type = 'variable' THEN 
          CASE WHEN (
            SELECT SUM(pv.stock_quantity) 
            FROM product_variants pv 
            WHERE pv.product_id = p.product_id
          ) > 0 THEN 1 ELSE 0 END
        ELSE 0
      END
    `;

    switch (sortBy) {
      case 'price_low':
        orderByClause += `
          ${inStockCase} DESC,
          COALESCE(
            (SELECT MIN(${EP_PV})
             FROM product_variants pv 
             WHERE pv.product_id = p.product_id),
            ${EP_P}
          ) ASC
        `;
        break;
      case 'price_high':
        orderByClause += `
          ${inStockCase} DESC,
          COALESCE(
            (SELECT MAX(${EP_PV})
             FROM product_variants pv 
             WHERE pv.product_id = p.product_id),
            ${EP_P}
          ) DESC
        `;
        break;
      case 'oldest':
        orderByClause += `
          ${inStockCase} DESC,
          p.created_at ASC
        `;
        break;
      case 'newest':
        orderByClause += `
          ${inStockCase} DESC,
          p.created_at DESC
        `;
        break;
      case 'random':
        orderByClause += `
          ${inStockCase} DESC,
          RAND(${seed})
        `;
        break;
      default:
        orderByClause += `
          ${inStockCase} DESC,
          p.created_at DESC
        `;
        break;
    }

    const [countResult] = await pool.query<CountResult[]>(
      `SELECT COUNT(*) as total FROM products p ${LIVE_PROMO_JOIN_SQL} ${whereClause}`,
      queryParams
    );
    const totalCount = countResult[0].total;

    // ===== MAIN QUERY WITH in_stock_status AND updated_at =====
    const [products] = await pool.query<ProductRow[]>(
      `SELECT 
        p.product_id,
        p.product_name,
        p.product_slug,
        p.description,
        p.price,
        ${DP_P} AS discount_price,
        p.stock_quantity,
        p.product_type,
        ${LIVE_PROMO_COLUMNS_SQL},
        p.created_at,
        ${inStockCase} as in_stock_status,
        (
          SELECT JSON_ARRAYAGG(
            JSON_OBJECT(
              'image_id', pi.image_id,
              'image_path', pi.image_path,
              'is_primary', pi.is_primary,
              'created_at', pi.created_at,
              'updated_at', UNIX_TIMESTAMP(pi.updated_at)  -- 👈 ADD THIS
            )
          )
          FROM product_images pi
          WHERE pi.product_id = p.product_id
        ) as images,
        (
          SELECT JSON_ARRAYAGG(
            JSON_OBJECT(
              'variant_id', pv.variant_id,
              'attributes', pv.attributes,
              'price', pv.price,
              'discount_price', ${DP_PV},
              'stock_quantity', pv.stock_quantity
            )
          )
          FROM product_variants pv
          WHERE pv.product_id = p.product_id
        ) as variants,
        (
          SELECT MIN(${EP_PV})
          FROM product_variants pv
          WHERE pv.product_id = p.product_id
        ) as min_effective_price,
        (
          SELECT MAX(${EP_PV})
          FROM product_variants pv
          WHERE pv.product_id = p.product_id
        ) as max_effective_price,
        (
          SELECT MIN(pv.price)
          FROM product_variants pv
          WHERE pv.product_id = p.product_id
        ) as min_original_price,
        (
          SELECT MAX(pv.price)
          FROM product_variants pv
          WHERE pv.product_id = p.product_id
        ) as max_original_price,
        (
          SELECT SUM(pv.stock_quantity)
          FROM product_variants pv
          WHERE pv.product_id = p.product_id
        ) as total_stock
      FROM products p
      ${LIVE_PROMO_JOIN_SQL}
      ${whereClause}
      ${orderByClause}
      LIMIT ? OFFSET ?`,
      [...queryParams, limit, offset]
    );

    const formattedProducts = products.map((p) => {
      const images = typeof p.images === 'string' ? JSON.parse(p.images) : p.images;
      const variants = typeof p.variants === 'string' ? JSON.parse(p.variants) : p.variants;

      let displayPrice;
      let stockInfo;
      let inStock;

      if (p.product_type === 'variable') {
        const minEffective = p.min_effective_price || 0;
        const maxEffective = p.max_effective_price || 0;
        const minOriginal = p.min_original_price || 0;
        const maxOriginal = p.max_original_price || 0;
        
        const hasDiscount = minOriginal !== minEffective || maxOriginal !== maxEffective;
        
        const effectiveFormatted = minEffective === maxEffective 
          ? `${minEffective}` 
          : `${minEffective} - ${maxEffective}`;
        
        let originalFormatted = null;
        if (hasDiscount) {
          originalFormatted = minOriginal === maxOriginal 
            ? `${minOriginal}` 
            : `${minOriginal} - ${maxOriginal}`;
        }
        
        displayPrice = {
          min: minEffective,
          max: maxEffective,
          formatted: effectiveFormatted,
          isRange: minEffective !== maxEffective,
          original_min: hasDiscount ? minOriginal : null,
          original_max: hasDiscount ? maxOriginal : null,
          original_formatted: originalFormatted,
          hasDiscount: hasDiscount
        };

        const totalStock = p.total_stock || 0;
        stockInfo = {
          type: 'varies',
          total: totalStock
        };

        inStock = totalStock > 0;
      } else {
        const effectivePrice = p.discount_price || p.price;
        const originalPrice = p.price;
        const hasDiscount = p.discount_price && p.discount_price < p.price;
        
        displayPrice = {
          min: effectivePrice,
          max: effectivePrice,
          formatted: `${effectivePrice}`,
          isRange: false,
          original_min: hasDiscount ? originalPrice : null,
          original_max: hasDiscount ? originalPrice : null,
          original_formatted: hasDiscount ? `${originalPrice}` : null,
          hasDiscount: hasDiscount
        };
        
        stockInfo = {
          type: 'simple',
          quantity: p.stock_quantity
        };

        inStock = p.stock_quantity > 0;
      }

      return {
        product_id: p.product_id,
        product_name: p.product_name,
        product_slug: p.product_slug,
        description: p.description,
        price: p.product_type === 'variable' ? 0 : p.price,
        discount_price: p.product_type === 'variable' ? null : p.discount_price,
        stock_quantity: p.product_type === 'variable' ? 0 : p.stock_quantity,
        product_type: p.product_type,
        created_at: p.created_at,
        images: images || [],
        variants: variants || [],
        display_price: displayPrice,
        stock_info: stockInfo,
        in_stock: inStock,
        promotion: p.live_promotion_id
          ? {
              id: p.live_promotion_id,
              name: p.live_promotion_name,
              slug: p.live_promotion_slug,
              color: p.live_promotion_color,
              theme: p.live_promotion_theme,
            }
          : null,
      };
    });

    return NextResponse.json({
      products: formattedProducts,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalCount / limit),
        totalCount,
        limit
      }
    });
  } catch (error) {
    console.error('Public products error:', error);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}