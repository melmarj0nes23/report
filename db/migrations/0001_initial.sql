-- CivicTech Service initial D1 schema

CREATE TABLE IF NOT EXISTS lgus (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_code TEXT NOT NULL UNIQUE,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  default_zoom INTEGER NOT NULL DEFAULT 13,
  video_retention_days INTEGER NOT NULL DEFAULT 14,
  sla_hours_default INTEGER NOT NULL DEFAULT 48,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  lgu_id TEXT NOT NULL REFERENCES lgus(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  UNIQUE(lgu_id, code)
);

CREATE TABLE IF NOT EXISTS barangays (
  id TEXT PRIMARY KEY,
  lgu_id TEXT NOT NULL REFERENCES lgus(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  district TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS lgu_officers (
  id TEXT PRIMARY KEY,
  clerk_user_id TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  lgu_id TEXT NOT NULL REFERENCES lgus(id) ON DELETE CASCADE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  role TEXT NOT NULL CHECK (role IN ('officer', 'dept_head', 'mayor', 'superadmin')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tickets (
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

CREATE TABLE IF NOT EXISTS ticket_media (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('citizen_evidence', 'resolution_proof')),
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  r2_key TEXT NOT NULL,
  public_url TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  duration_seconds REAL,
  purged_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ticket_events (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('citizen', 'officer', 'system')),
  actor_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'assigned', 'status_changed', 'remark', 'resolved')),
  note TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tickets_lgu_status ON tickets(lgu_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_dept_status ON tickets(department_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_barangay ON tickets(barangay_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_code ON tickets(ticket_code);
CREATE INDEX IF NOT EXISTS idx_ticket_media_ticket ON ticket_media(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_media_purge ON ticket_media(media_type, purged_at);
CREATE INDEX IF NOT EXISTS idx_ticket_events_ticket ON ticket_events(ticket_id, created_at ASC);
