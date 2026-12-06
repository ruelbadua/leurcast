-- cuedeck: foreign-keys-off
-- Round 43b: a "motion" category for imported motion loops (SVG, GIF). SQLite cannot change a CHECK constraint in place, so
-- the table is rebuilt the way SQLite documents it: with foreign keys switched off for this migration only (the runner does
-- that outside the transaction, so dropping the old table never clears the slides that point at a picture), every row and id
-- copied as they are, and a foreign key check before the change is committed.
CREATE TABLE media_assets_new (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('image','video','audio','logo','background','motion','other')),
  display_name TEXT NOT NULL,
  relative_path TEXT NOT NULL UNIQUE,   -- relative to the managed media directory
  sha256 TEXT,
  size_bytes INTEGER,
  width INTEGER, height INTEGER, duration_ms INTEGER,
  thumbnail_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT,
  mime TEXT,
  probe_error TEXT,
  owner TEXT,
  markers_json TEXT
);
INSERT INTO media_assets_new (id, kind, display_name, relative_path, sha256, size_bytes, width, height, duration_ms, thumbnail_path, created_at, deleted_at, mime, probe_error, owner, markers_json)
  SELECT id, kind, display_name, relative_path, sha256, size_bytes, width, height, duration_ms, thumbnail_path, created_at, deleted_at, mime, probe_error, owner, markers_json FROM media_assets;
DROP TABLE media_assets;
ALTER TABLE media_assets_new RENAME TO media_assets;
CREATE INDEX idx_media_sha ON media_assets(sha256);
