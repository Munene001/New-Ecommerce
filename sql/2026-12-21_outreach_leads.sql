-- 2026-12-21: outreach leads (dev: newecommerce, then production: newecommerce_production)
--
-- One shared list of businesses we are contacting. super_admin always sees it; an affiliate sees
-- and edits it only when affiliate.can_access_outreach = 1 (switched on from /view/affiliates).
--
-- Run on dev first. Run on production BEFORE the code is merged into main. Two new tables and one
-- new column with a default: no existing data changes and the current code keeps working.

-- 0. Pre-checks: both must return nothing. If either returns a row, stop.
SHOW TABLES LIKE 'outreach_%';
SHOW COLUMNS FROM affiliate LIKE 'can_access_outreach';

-- 1. The switch, off for every affiliate
ALTER TABLE affiliate
  ADD COLUMN can_access_outreach TINYINT(1) NOT NULL DEFAULT 0;

-- 2. The leads
CREATE TABLE outreach_leads (
  lead_id        INT AUTO_INCREMENT PRIMARY KEY,
  business_name  VARCHAR(150) NOT NULL,
  contact_type   ENUM('phone','link') NOT NULL,     -- worked out by the server from what was typed
  contact        VARCHAR(255) NOT NULL,             -- 2547XXXXXXXX / 2541XXXXXXXX, or a cleaned link
  status         ENUM('new','contacted','interested','signed_up','not_interested') NOT NULL DEFAULT 'new',
  follow_up_on   DATE NULL,                         -- Nairobi date
  created_by     INT NULL,                          -- NULL if that user is deleted later
  updated_by     INT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_outreach_leads_contact (contact),   -- the same number or link only once
  KEY idx_outreach_leads_status_created (status, created_at),
  KEY idx_outreach_leads_follow_up (follow_up_on),
  CONSTRAINT fk_outreach_leads_created_by FOREIGN KEY (created_by) REFERENCES users (user_id) ON DELETE SET NULL,
  CONSTRAINT fk_outreach_leads_updated_by FOREIGN KEY (updated_by) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 3. Their notes (deleted together with the lead)
CREATE TABLE outreach_lead_notes (
  note_id     INT AUTO_INCREMENT PRIMARY KEY,
  lead_id     INT NOT NULL,
  note        VARCHAR(1000) NOT NULL,
  created_by  INT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_outreach_lead_notes_lead (lead_id, note_id),
  CONSTRAINT fk_outreach_lead_notes_lead FOREIGN KEY (lead_id)    REFERENCES outreach_leads (lead_id) ON DELETE CASCADE,
  CONSTRAINT fk_outreach_lead_notes_user FOREIGN KEY (created_by) REFERENCES users (user_id)          ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 4. Check: two tables, and switched_on must be 0
SHOW TABLES LIKE 'outreach_%';
SELECT COUNT(*) AS affiliates, COALESCE(SUM(can_access_outreach), 0) AS switched_on FROM affiliate;

-- Undo (deletes every lead and note):
-- DROP TABLE outreach_lead_notes;
-- DROP TABLE outreach_leads;
-- ALTER TABLE affiliate DROP COLUMN can_access_outreach;
