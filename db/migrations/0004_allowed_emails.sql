-- Email allowlist for LGU account onboarding

CREATE TABLE IF NOT EXISTS allowed_emails (
  email TEXT PRIMARY KEY,
  lgu_id TEXT NOT NULL REFERENCES lgus(id) ON DELETE CASCADE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  default_role TEXT NOT NULL DEFAULT 'officer' CHECK (default_role IN ('officer', 'dept_head', 'mayor', 'superadmin')),
  added_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed existing LGU officer emails into the allowlist
INSERT OR IGNORE INTO allowed_emails (email, lgu_id, department_id, default_role, added_by)
SELECT LOWER(email), lgu_id, department_id, role, 'system' FROM lgu_officers;
