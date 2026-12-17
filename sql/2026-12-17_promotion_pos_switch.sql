-- 2026-12-17: per promotion, use its prices in Point of Sale or not
--
-- Run on dev (newecommerce) first. Run on production (newecommerce_production) BEFORE the code is
-- merged into main. Every existing promotion gets 1 (prices apply in POS), as it works today.

-- 0. Pre-check: must return nothing. If it returns a row, the column is already there: stop.
SHOW COLUMNS FROM promotions LIKE 'apply_in_pos';

-- 1. The switch
ALTER TABLE promotions
  ADD COLUMN apply_in_pos TINYINT(1) NOT NULL DEFAULT 1 AFTER discount_value;

-- 2. Check: both numbers must be the same
SELECT COUNT(*) AS promotions, COALESCE(SUM(apply_in_pos), 0) AS applied_in_pos FROM promotions;

-- Undo:
-- ALTER TABLE promotions DROP COLUMN apply_in_pos;
