-- =============================================================
--  PHASE 2 MIGRATION — run this AFTER database.sql
--  WHY: the delivery dashboard needs to remember WHICH agent
--  accepted a donation. We add two columns for that.
--  Safe to run once. (If a column already exists, MySQL will warn
--  — that's fine, just ignore "duplicate column" on re-runs.)
-- =============================================================
USE fooddonate;

-- Which agent picked up this donation (their id) and their display name.
ALTER TABLE donations ADD COLUMN agent_id INT DEFAULT NULL;
ALTER TABLE donations ADD COLUMN taken_by VARCHAR(100) DEFAULT NULL;

-- Link agent_id to the delivery_agents table (optional but tidy).
-- If this line errors because the FK already exists, ignore it.
ALTER TABLE donations
  ADD CONSTRAINT fk_agent FOREIGN KEY (agent_id)
  REFERENCES delivery_agents(id) ON DELETE SET NULL;
