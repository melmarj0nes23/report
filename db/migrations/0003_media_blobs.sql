-- Fallback media storage in D1 when R2 bucket (UPLOADS) is not bound (e.g., test Cloudflare account)

CREATE TABLE IF NOT EXISTS media_blobs (
  r2_key TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (r2_key, chunk_index)
);
