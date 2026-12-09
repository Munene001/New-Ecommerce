// app/api/shops/[shopSlug]/route.ts
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { RowDataPacket } from "mysql2";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { effectivePriceSql, LIVE_PROMO_JOIN_SQL } from "@/lib/pricing";
import { loadLivePromotions } from "@/lib/promotionsServer";

interface Category {
  id: string;
  name: string;
}

interface Banner {
  banner_id: number;
  banner_url: string;
  link_url: string | null;
  category_id: number | null;
  is_active: number;
}

interface ShopRow extends RowDataPacket {
  shop_id: number;
  shop_name: string;
  shop_slug: string;
  shop_type: string;
  description: string | null; // <-- ADDED DESCRIPTION INTERFACE
  contact_email: string;
  contact_phone: string;
  business_town: string;
  business_address: string;
  primary_color: string | null;
  secondary_color: string | null;
  logo_url: string | null;
  whatsapp_number: string | null;
  header_message: string | null;
  product_card_style: string | null;
  cart_icon: string | null;
  max_price: number | null;
  categories: string | Category[] | null;
  active_banner: string | Banner | null;
  account_status: string;
  status_expiry_date: string | null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ shopSlug: string }> }
) {
  const { shopSlug } = await params;

  if (!shopSlug || shopSlug === "undefined") {
    return NextResponse.json({ error: "Invalid shop slug" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  try {
    const query = `
    SELECT 
      -- Shop info
      s.shop_id, 
      s.shop_name,
      s.shop_slug, 
      s.shop_type,
      s.description, -- <--- ADDED DESCRIPTION HERE
      s.contact_email,
      s.contact_phone,
      s.business_town,
      s.business_address,
      
      -- Settings info
      ss.primary_color,
      ss.secondary_color,
      ss.logo_url,
      ss.whatsapp_number,
      ss.header_message,
      ss.product_card_style,
      ss.cart_icon,
      
      -- ===== FIX: Max price from products INCLUDING VARIANTS =====
      (
        SELECT MAX(
          CASE 
            WHEN p.product_type = 'simple' THEN ${effectivePriceSql('p.price', 'p.discount_price')}
            WHEN p.product_type = 'variable' THEN (
              SELECT MAX(${effectivePriceSql('pv.price', 'pv.discount_price')})
              FROM product_variants pv
              WHERE pv.product_id = p.product_id
            )
          END
        )
        FROM products p
        ${LIVE_PROMO_JOIN_SQL}
        WHERE p.shop_id = s.shop_id AND p.status = 'published'
      ) as max_price,
      
      -- Categories belonging to this shop
      (
        SELECT JSON_ARRAYAGG(
          JSON_OBJECT('id', c.category_id, 'name', c.category_name)
        )
        FROM categories c
        WHERE c.category_id IN (
          SELECT DISTINCT pc.category_id
          FROM product_categories pc
          JOIN products p ON pc.product_id = p.product_id
          WHERE p.shop_id = s.shop_id
        )
      ) as categories,
      
      -- Active banner (single banner) - no date checks
      (
        SELECT JSON_OBJECT(
          'banner_id', sb.banner_id,
          'banner_url', sb.banner_url,
          'link_url', sb.link_url,
          'category_id', sb.category_id,
          'is_active', sb.is_active
        )
        FROM shop_banners sb
        WHERE sb.shop_id = s.shop_id
          AND sb.is_active = 1
        LIMIT 1
      ) as active_banner,
      
      -- Ownership check: owner OR affiliate who referred this tenant
      (
        EXISTS (
          SELECT 1 
          FROM tenant t
          JOIN users u ON t.user_id = u.user_id
          WHERE t.tenant_id = s.tenant_id 
          AND u.supabase_uid = ?
        )
        OR
        EXISTS (
          SELECT 1
          FROM tenant t
          JOIN affiliate a ON t.affiliate_id = a.affiliate_id
          WHERE t.tenant_id = s.tenant_id
          AND a.user_id = (SELECT user_id FROM users WHERE supabase_uid = ?)
        )
        OR
        -- Affiliate given this shop in affiliate_shop_access (temporary, no staff role yet)
        EXISTS (
          SELECT 1
          FROM affiliate_shop_access asa
          JOIN affiliate a ON asa.affiliate_id = a.affiliate_id
          WHERE asa.shop_id = s.shop_id
          AND a.user_id = (SELECT user_id FROM users WHERE supabase_uid = ?)
        )
      ) as is_owner,
      
      -- Tenant account status
      t.account_status,
      t.status_expiry_date
      
    FROM shops s
    LEFT JOIN shop_settings ss ON s.shop_id = ss.shop_id
    INNER JOIN tenant t ON s.tenant_id = t.tenant_id
    WHERE s.shop_slug = ?
    `;

    const [rows] = await pool.query<ShopRow[]>(query, [user?.id || null, user?.id || null, user?.id || null, shopSlug]);

    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    }

    const shop = rows[0];
    
    const isAuthenticated = !!user && !authError;
    const isOwner = shop.is_owner === 1;

    // Parse JSON strings
    const banner = shop.active_banner
      ? typeof shop.active_banner === "string"
        ? JSON.parse(shop.active_banner)
        : shop.active_banner
      : null;
      
    const categories = shop.categories
      ? typeof shop.categories === "string"
        ? JSON.parse(shop.categories)
        : shop.categories
      : [];

    // Live promotions (promotion cards, filter, festive theme), ending soonest first
    const livePromotions = await loadLivePromotions(shop.shop_id);

    // Return complete shop data with ownership info and tenant status
    return NextResponse.json({
      shopId: shop.shop_id,
      shopName: shop.shop_name,
      shopSlug: shop.shop_slug,
      shopType: shop.shop_type,
      description: shop.description, // <--- RETURN DESCRIPTION HERE
      contactEmail: shop.contact_email,
      contactPhone: shop.contact_phone,
      businessTown: shop.business_town,
      businessAddress: shop.business_address,

      // Settings with defaults
      primaryColor: shop.primary_color || "#000000",
      secondaryColor: shop.secondary_color || "#000000",
      logoUrl: shop.logo_url,
      whatsappNumber: shop.whatsapp_number,
      headerMessage: shop.header_message,
      productCardStyle: shop.product_card_style || "standard",
      cartIcon: shop.cart_icon || "cart",
      maxPrice: shop.max_price || 150000,
      categories,
      banner,
      livePromotions,
      
      isAuthenticated,
      isOwner,
      
      // Tenant status
      tenantStatus: shop.account_status,
      statusExpiryDate: shop.status_expiry_date,
    });
  } catch (error) {
    console.error("Database error:", error);
    return NextResponse.json(
      { error: "Failed to fetch shop" },
      { status: 500 }
    );
  }
}