-- 2026-12-09: promotions, PRODUCTION (newecommerce_production)
--
-- Production has none of the promotions schema yet. This creates all of it, matching dev
-- (newecommerce) after sql/2026-12-09_promotions_discounts.sql. Run it BEFORE dev is merged into
-- main. It adds a new table and new empty columns only (no existing data changes), so the code
-- live on main now is unaffected by it.
-- Left out on purpose: dev's shop_banners.banner_type / promotion_id (banners are for the new app;
-- no code uses them).

-- 0. Pre-check: both must return nothing. If either returns a row, stop and compare with dev.
SHOW TABLES LIKE 'promotions';
SHOW COLUMNS FROM products LIKE 'promotion_id';

-- 1. Promotions
CREATE TABLE promotions (
  promotion_id   INT NOT NULL AUTO_INCREMENT,
  shop_id        INT NOT NULL,
  name           VARCHAR(150) NOT NULL,
  slug           VARCHAR(100) NOT NULL,
  description    TEXT,
  starts_at      DATETIME NULL,
  ends_at        DATETIME NOT NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'inactive',
  theme_color    CHAR(7) NOT NULL DEFAULT '#000000',
  discount_type  ENUM('percent','amount_off') NULL,
  discount_value DECIMAL(10,2) NULL,
  theme          ENUM('none','christmas') NOT NULL DEFAULT 'none',
  message        VARCHAR(120) NULL,
  created_at     TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (promotion_id),
  UNIQUE KEY uq_promotions_shop_slug (shop_id, slug),
  KEY idx_promotions_shop_status (shop_id, status),
  KEY idx_promotions_status_dates (status, starts_at, ends_at),
  CONSTRAINT fk_promotions_shop FOREIGN KEY (shop_id) REFERENCES shops (shop_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2. Products: which promotion, plus an own discount inside it (NULL = the promotion's)
ALTER TABLE products
  ADD COLUMN promotion_id INT NULL,
  ADD COLUMN promo_discount_type  ENUM('percent','amount_off') NULL AFTER promotion_id,
  ADD COLUMN promo_discount_value DECIMAL(10,2) NULL AFTER promo_discount_type,
  ADD KEY idx_products_shop_promotion_status (shop_id, promotion_id, status),
  ADD CONSTRAINT fk_products_promotion FOREIGN KEY (promotion_id)
    REFERENCES promotions (promotion_id) ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Order lines: the promotion whose price was used (blocks deleting a promotion with sales)
ALTER TABLE order_items
  ADD COLUMN promotion_id INT NULL AFTER price_at_time,
  ADD KEY idx_order_items_promotion (promotion_id),
  ADD CONSTRAINT fk_order_items_promotion FOREIGN KEY (promotion_id)
    REFERENCES promotions (promotion_id) ON DELETE RESTRICT;

-- 4. Check
SHOW COLUMNS FROM promotions;
SHOW COLUMNS FROM products LIKE 'promo%';
SHOW COLUMNS FROM order_items LIKE 'promotion_id';
