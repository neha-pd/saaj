-- Money is whole rupees. Times are UTC ISO strings.

CREATE TABLE sarees (
  slug          TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  code          TEXT UNIQUE,                                         -- SAAJ's own code, e.g. SK-102
  price         INTEGER CHECK (price IS NULL OR price > 0),          -- NULL = price on request
  stock         INTEGER CHECK (stock IS NULL OR stock >= 0),         -- NULL = not counted
  description   TEXT NOT NULL DEFAULT '',
  fabric        TEXT NOT NULL DEFAULT '',
  weave         TEXT NOT NULL DEFAULT '',
  length        TEXT NOT NULL DEFAULT '',
  blouse_piece  TEXT NOT NULL DEFAULT '',
  care          TEXT NOT NULL DEFAULT '',
  badge         TEXT NOT NULL DEFAULT '',
  instagram_url TEXT NOT NULL DEFAULT '',
  collections   TEXT NOT NULL DEFAULT '[]',                          -- JSON: ["festive-edit"]
  colours       TEXT NOT NULL DEFAULT '[]',                          -- JSON: [{name,hex}]
  photos        TEXT NOT NULL DEFAULT '[]',                          -- JSON: [{src,alt,width,height}]
  rank          INTEGER NOT NULL DEFAULT 99,
  hidden        INTEGER NOT NULL DEFAULT 1,
  name_is_placeholder INTEGER NOT NULL DEFAULT 0,
  added         TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE orders (
  id              TEXT PRIMARY KEY,                                  -- long random id: also the customer's private link
  number          INTEGER NOT NULL UNIQUE,                           -- shown as SAAJ-1001
  source          TEXT NOT NULL CHECK (source IN ('website','staff')),
  status          TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','shipped','delivered','cancelled')),
  customer_name   TEXT NOT NULL,
  phone           TEXT NOT NULL,                                     -- 10 digits
  email           TEXT NOT NULL DEFAULT '',
  address         TEXT NOT NULL DEFAULT '',
  city            TEXT NOT NULL DEFAULT '',
  state           TEXT NOT NULL DEFAULT '',
  pincode         TEXT NOT NULL DEFAULT '',
  customer_note   TEXT NOT NULL DEFAULT '',
  shipping        INTEGER CHECK (shipping IS NULL OR shipping >= 0), -- NULL = not decided yet
  discount        INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  courier         TEXT NOT NULL DEFAULT '',
  tracking        TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,                                       -- a double tap can't make two orders
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX orders_status ON orders (status, number DESC);
CREATE INDEX orders_phone ON orders (phone);

CREATE TABLE order_items (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders (id),
  slug     TEXT NOT NULL,
  name     TEXT NOT NULL,
  colour   TEXT NOT NULL DEFAULT '',
  photo    TEXT NOT NULL DEFAULT '',
  qty      INTEGER NOT NULL CHECK (qty > 0),
  price    INTEGER CHECK (price IS NULL OR price > 0),
  held     INTEGER NOT NULL DEFAULT 0                                -- 1 = this line took pieces out of stock
);
CREATE INDEX order_items_order ON order_items (order_id);

-- Every payment staff record. A refund is a negative amount.
CREATE TABLE payments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    TEXT NOT NULL REFERENCES orders (id),
  amount      INTEGER NOT NULL CHECK (amount <> 0),
  method      TEXT NOT NULL CHECK (method IN ('upi','bank','cash','other')),
  reference   TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL,
  recorded_by TEXT NOT NULL
);
CREATE INDEX payments_order ON payments (order_id);
CREATE INDEX payments_received ON payments (received_at);

-- Who did what, and when.
CREATE TABLE order_events (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders (id),
  at       TEXT NOT NULL,
  who      TEXT NOT NULL,
  what     TEXT NOT NULL
);
CREATE INDEX order_events_order ON order_events (order_id);

CREATE VIEW order_totals AS
SELECT
  o.id AS order_id,
  (SELECT CASE WHEN COUNT(*) = COUNT(i.price) THEN SUM(i.price * i.qty) END FROM order_items i WHERE i.order_id = o.id) AS items_total,
  (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.order_id = o.id) AS paid
FROM orders o;

CREATE TABLE staff (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('owner','staff')),
  code_hash  TEXT NOT NULL UNIQUE,
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_seen  TEXT
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  staff_id   TEXT NOT NULL REFERENCES staff (id),
  expires_at TEXT NOT NULL
);

CREATE TABLE upload_links (
  token_hash TEXT PRIMARY KEY,
  slug       TEXT NOT NULL REFERENCES sarees (slug) ON DELETE CASCADE,
  created_by TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE subscribers (
  email      TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES
  ('payment_note', 'We will message you on WhatsApp with the final total and how to pay. Your sarees are packed once the payment is in.'),
  ('pay_details', ''),   -- how to pay, added to the WhatsApp message staff send. Never shown on the website.
  ('orders_open', '1');
