-- 2026-12-14: shelf-renter waitlist (dev: newecommerce, then production: newecommerce_production)
--
-- Prospects who leave their details on /shelf for the coming shelf-operator feature (no account,
-- no sign-in: name + WhatsApp number, the rest optional). Listed for super_admin at
-- /view/prospects. A new table only: no existing table or data changes, so it is safe to run on
-- production before the branch is merged into main.

-- 0. Pre-check: must return nothing. If it returns a row, stop.
SHOW TABLES LIKE 'shelf_waitlist';

-- 1. Waitlist
CREATE TABLE shelf_waitlist (
  waitlist_id   INT AUTO_INCREMENT PRIMARY KEY,
  full_name     VARCHAR(120) NOT NULL,
  phone         VARCHAR(20)  NOT NULL,            -- normalised 2547XXXXXXXX / 2541XXXXXXXX
  location      VARCHAR(150) NULL,                -- e.g. "Star Mall, CBD"
  vendor_count  INT NULL,                         -- shelves or vendors they host
  status        ENUM('new','contacted','onboarded','not_interested') NOT NULL DEFAULT 'new',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shelf_waitlist_phone (phone),
  KEY idx_shelf_waitlist_status_created (status, created_at)
);

-- 2. Check
DESCRIBE shelf_waitlist;
