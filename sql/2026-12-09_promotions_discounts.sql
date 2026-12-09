-- 2026-12-09: promotion discounts, Christmas theme, promotion on order lines
--
-- DEV ONLY (newecommerce). Dev already has the promotions table and products.promotion_id.
-- Production has none of the promotions schema yet: it gets one full script before the
-- promotions code is merged to main.
--
-- Rules this supports (see plan/10-current-app-work.md, section 2):
--   - a product has its own sale price (discount_price) OR is in one promotion, never both;
--   - a promotion has an optional discount (NULL = theme only), and each linked product may
--     have its own discount; a product's discount applies the same to all its variants;
--   - dates are Nairobi time; ends_at is required.

-- 0. Check first: promotions with no end date (step 1 gives them one, 30 days after start)
SELECT promotion_id, shop_id, name, starts_at, ends_at FROM promotions WHERE ends_at IS NULL;

UPDATE promotions
SET ends_at = COALESCE(starts_at, NOW()) + INTERVAL 30 DAY
WHERE ends_at IS NULL;

-- 1. Promotions: discount, theme, strip message; end date required
ALTER TABLE promotions
  ADD COLUMN discount_type  ENUM('percent','amount_off') NULL AFTER theme_color,
  ADD COLUMN discount_value DECIMAL(10,2) NULL AFTER discount_type,
  ADD COLUMN theme          ENUM('none','christmas') NOT NULL DEFAULT 'none' AFTER discount_value,
  ADD COLUMN message        VARCHAR(120) NULL AFTER theme,
  MODIFY ends_at DATETIME NOT NULL;

-- 2. Products: own discount inside its promotion (NULL = use the promotion's)
ALTER TABLE products
  ADD COLUMN promo_discount_type  ENUM('percent','amount_off') NULL AFTER promotion_id,
  ADD COLUMN promo_discount_value DECIMAL(10,2) NULL AFTER promo_discount_type;

-- 3. Order lines: the promotion whose price was used (blocks deleting a promotion with sales)
ALTER TABLE order_items
  ADD COLUMN promotion_id INT NULL AFTER price_at_time,
  ADD KEY idx_order_items_promotion (promotion_id),
  ADD CONSTRAINT fk_order_items_promotion FOREIGN KEY (promotion_id)
    REFERENCES promotions (promotion_id) ON DELETE RESTRICT;

-- 4. Products already in a promotion lose their own sale price (one discount per product)
SELECT p.product_id, p.product_name, p.discount_price, p.promotion_id
FROM products p WHERE p.promotion_id IS NOT NULL AND p.discount_price IS NOT NULL;

UPDATE products SET discount_price = NULL WHERE promotion_id IS NOT NULL;
UPDATE product_variants pv JOIN products p ON p.product_id = pv.product_id
SET pv.discount_price = NULL WHERE p.promotion_id IS NOT NULL;

-- 5. Check
SHOW COLUMNS FROM promotions;
SHOW COLUMNS FROM order_items LIKE 'promotion_id';
