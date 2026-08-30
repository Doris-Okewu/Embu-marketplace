-- Embu Marketplace database schema
-- Two tables is all the MVP needs. Resist adding more.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  phone         TEXT    NOT NULL,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('farmer', 'buyer')),
  location      TEXT    NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS listings (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  farmer_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop        TEXT    NOT NULL,
  description TEXT    NOT NULL,
  quantity    REAL    NOT NULL,          -- how many units are available
  unit        TEXT    NOT NULL,          -- bag, basket, crate, kg, tuber
  price       INTEGER NOT NULL,          -- naira per single unit
  location    TEXT    NOT NULL,          -- state or market town
  image       TEXT,                      -- filename inside /public/uploads
  status      TEXT    NOT NULL DEFAULT 'available'
              CHECK (status IN ('available', 'sold')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_listings_farmer ON listings(farmer_id);
CREATE INDEX IF NOT EXISTS idx_listings_crop   ON listings(crop);

-- Filtering is always by status first, then ordered by created_at, so the
-- board query and the dashboard query both read straight off an index instead
-- of scanning the table.
CREATE INDEX IF NOT EXISTS idx_listings_status  ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_created ON listings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_email      ON users(email);
