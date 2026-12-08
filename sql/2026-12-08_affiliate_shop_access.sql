-- 2026-12-08: affiliate_shop_access
--
-- Temporary workaround while there is no staff role: lets more than one affiliate reach a shop.
-- tenant.affiliate_id still says who referred the tenant; this table gives extra affiliates
-- access to a shop. Read by lib/role/helper.ts (AFFILIATE_SHOP_IDS_SQL, AFFILIATE_TENANT_IDS_SQL,
-- verifyShopAccess) and the is_owner flag in app/api/shops/[shopSlug]/route.ts.
--
-- Run on dev (newecommerce) first, then on production (newecommerce_production)
-- BEFORE the code that reads it is deployed to main.

-- 1. The table (safe to run twice)
CREATE TABLE IF NOT EXISTS affiliate_shop_access (
  affiliate_id INT NOT NULL,
  shop_id      INT NOT NULL,
  granted_at   TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (affiliate_id, shop_id),
  CONSTRAINT fk_asa_affiliate FOREIGN KEY (affiliate_id) REFERENCES affiliate (affiliate_id) ON DELETE CASCADE,
  CONSTRAINT fk_asa_shop      FOREIGN KEY (shop_id)      REFERENCES shops (shop_id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2. Give an affiliate access to a shop. Replace SHOP_SLUG and AFFILIATE_EMAIL.
--    "0 rows affected" means the slug or the email didn't match; nothing is changed.
INSERT IGNORE INTO affiliate_shop_access (affiliate_id, shop_id)
SELECT a.affiliate_id, s.shop_id
FROM affiliate a
JOIN users u ON u.user_id = a.user_id
JOIN shops s ON s.shop_slug = 'SHOP_SLUG'
WHERE u.email = 'AFFILIATE_EMAIL';

-- 3. Check: who has extra access to which shop
SELECT u.full_name, u.email, s.shop_name, s.shop_slug, x.granted_at
FROM affiliate_shop_access x
JOIN affiliate a ON a.affiliate_id = x.affiliate_id
JOIN users u ON u.user_id = a.user_id
JOIN shops s ON s.shop_id = x.shop_id;

-- To take access away again:
-- DELETE x FROM affiliate_shop_access x
-- JOIN affiliate a ON a.affiliate_id = x.affiliate_id
-- JOIN users u ON u.user_id = a.user_id
-- JOIN shops s ON s.shop_id = x.shop_id
-- WHERE u.email = 'AFFILIATE_EMAIL' AND s.shop_slug = 'SHOP_SLUG';
