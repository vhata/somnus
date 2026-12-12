-- Per-user history. One user today (whoever Cloudflare Access lets in), but
-- every row is keyed by user so sign-in can be added without a migration.
CREATE TABLE seen (
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  at REAL NOT NULL,
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE skipped (
  user_id TEXT NOT NULL,
  grp TEXT NOT NULL,
  at REAL NOT NULL,
  PRIMARY KEY (user_id, grp)
);

CREATE TABLE serial (
  user_id TEXT PRIMARY KEY,
  grp TEXT NOT NULL,
  idx INTEGER NOT NULL,
  position_s REAL NOT NULL
);
