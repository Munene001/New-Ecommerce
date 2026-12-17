-- 2026-12-17: a product can be in several promotions (only one promotion is ever on at a time)
--
-- Run on dev (newecommerce) first. Run on production (newecommerce_production) BEFORE the code is
-- merged into main. Needs the promotions table (sql/2026-12-09_promotions_*.sql).
--
-- promotion_products: one row per product in a promotion, with its own discount in that promotion
-- (NULL = the promotion's discount). It replaces products.promotion_id and
-- products.promo_discount_type/value, which hold one promotion only.
-- It adds one table and copies the links into it. The products table is not changed, so the code
-- live now is unaffected. The old columns are dropped later, in a separate file, once the new
-- code has been live for a while.

-- 0. Pre-check: the first must return one row, the second nothing. Otherwise stop.
SHOW TABLES LIKE 'promotions';
SHOW TABLES LIKE 'promotion_products';

-- 1. The table. Deleting a promotion or a product deletes its links, never the other side.
CREATE TABLE promotion_products (
  promotion_id   INT NOT NULL,
  product_id     INT NOT NULL,
  discount_type  ENUM('percent','amount_off') NULL,
  discount_value DECIMAL(10,2) NULL,
  created_at     TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (promotion_id, product_id),
  KEY idx_promotion_products_product (product_id),
  CONSTRAINT fk_promotion_products_promotion FOREIGN KEY (promotion_id)
    REFERENCES promotions (promotion_id) ON DELETE CASCADE,
  CONSTRAINT fk_promotion_products_product FOREIGN KEY (product_id)
    REFERENCES products (product_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2. Copy today's links (only where the product and the promotion are the same shop's).
--    Production: if promotions were edited between running this file and merging the code, empty
--    the table (DELETE FROM promotion_products;) and run this INSERT again just before merging.
--    Never after: the new code no longer updates the old columns.
INSERT INTO promotion_products (promotion_id, product_id, discount_type, discount_value)
SELECT p.promotion_id, p.product_id, p.promo_discount_type, p.promo_discount_value
FROM products p
JOIN promotions pr ON pr.promotion_id = p.promotion_id AND pr.shop_id = p.shop_id;

-- 3. Check: both numbers must be the same
SELECT (SELECT COUNT(*) FROM products WHERE promotion_id IS NOT NULL) AS old_links,
       (SELECT COUNT(*) FROM promotion_products) AS new_links;

-- Undo (the old columns still hold the links as they were when this ran):
-- DROP TABLE promotion_products;
