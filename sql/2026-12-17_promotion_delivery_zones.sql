-- 2026-12-17: a promotion's own delivery zones
--
-- Run on dev (newecommerce) first. Run on production (newecommerce_production) BEFORE the code is
-- merged into main. Needs the promotions table (sql/2026-12-09_promotions_*.sql).
--
-- delivery_tiers.promotion_id:
--   NULL = a normal zone (every existing row stays normal)
--   set  = a zone of that promotion; while it is live, its zones replace the shop's normal ones
-- It adds one empty column, so the code live now is unaffected until promotion zones are created.
-- Deleting a promotion deletes its zones (CASCADE), never the normal ones.

-- 0. Pre-check: the first must return one row, the second nothing. Otherwise stop.
SHOW TABLES LIKE 'promotions';
SHOW COLUMNS FROM delivery_tiers LIKE 'promotion_id';

-- 1. The column, its index and foreign key
ALTER TABLE delivery_tiers
  ADD COLUMN promotion_id INT NULL AFTER shop_id,
  ADD KEY idx_delivery_tiers_shop_promotion (shop_id, promotion_id),
  ADD CONSTRAINT fk_delivery_tiers_promotion FOREIGN KEY (promotion_id)
    REFERENCES promotions (promotion_id) ON DELETE CASCADE;

-- 2. Check: the column is there, and promotion_zones is 0
SHOW COLUMNS FROM delivery_tiers LIKE 'promotion_id';
SELECT COUNT(*) AS all_zones, COUNT(promotion_id) AS promotion_zones FROM delivery_tiers;

-- Undo (also removes any promotion zones, which would otherwise become normal zones):
-- DELETE FROM delivery_tiers WHERE promotion_id IS NOT NULL;
-- ALTER TABLE delivery_tiers
--   DROP FOREIGN KEY fk_delivery_tiers_promotion,
--   DROP KEY idx_delivery_tiers_shop_promotion,
--   DROP COLUMN promotion_id;
