-- Add 'sidewalk_hazard' to tickets.category CHECK constraint

PRAGMA foreign_keys = OFF;

CREATE TABLE tickets_new (
  id TEXT PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  lgu_id TEXT NOT NULL REFERENCES lgus(id),
  barangay_id TEXT NOT NULL REFERENCES barangays(id),
  department_id TEXT NOT NULL REFERENCES departments(id),
  category TEXT NOT NULL CHECK (category IN (
    'garbage',
    'pothole',
    'streetlight',
    'drainage',
    'illegal_dumping',
    'traffic_signage',
    'sidewalk_hazard',
    'other'
  )),
  description TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  address_hint TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'assigned', 'in_progress', 'resolved')),
  assigned_officer_id TEXT REFERENCES lgu_officers(id) ON DELETE SET NULL,
  reporter_contact TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  assigned_at TEXT,
  resolved_at TEXT,
  sla_due_at TEXT NOT NULL
);

INSERT INTO tickets_new SELECT * FROM tickets;
DROP TABLE tickets;
ALTER TABLE tickets_new RENAME TO tickets;

CREATE INDEX IF NOT EXISTS idx_tickets_lgu_status ON tickets(lgu_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_dept_status ON tickets(department_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_barangay ON tickets(barangay_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_code ON tickets(ticket_code);

PRAGMA foreign_keys = ON;
