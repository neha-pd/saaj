-- Customers, offers and messages.

-- One row per mobile number. Made by the first order, or when someone creates an account.
CREATE TABLE customers (
  id           TEXT PRIMARY KEY,
  phone        TEXT UNIQUE,                  -- 10 digits
  name         TEXT NOT NULL DEFAULT '',
  email        TEXT NOT NULL DEFAULT '',
  google_id    TEXT UNIQUE,                  -- set when they sign in with Google
  pin_hash     TEXT NOT NULL DEFAULT '',     -- set when they choose a PIN
  pin_tries    INTEGER NOT NULL DEFAULT 0,
  pin_locked   TEXT NOT NULL DEFAULT '',     -- no more tries before this time
  wants_offers INTEGER NOT NULL DEFAULT 0,   -- they said yes to offers and news
  offers_at    TEXT NOT NULL DEFAULT '',     -- when they said yes
  note         TEXT NOT NULL DEFAULT '',     -- private, by the team
  created_at   TEXT NOT NULL,
  last_seen    TEXT NOT NULL
);

CREATE TABLE customer_sessions (
  token_hash  TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);

ALTER TABLE orders ADD COLUMN customer_id TEXT REFERENCES customers (id);
-- 1 = placed while signed in, or added with the order's private link. Only these show in the account,
-- because a typed mobile number alone doesn't prove whose it is.
ALTER TABLE orders ADD COLUMN in_account INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN offer_code TEXT NOT NULL DEFAULT '';
CREATE INDEX orders_customer ON orders (customer_id);

INSERT INTO customers (id, phone, name, email, created_at, last_seen)
  SELECT lower(hex(randomblob(12))), phone, customer_name, email, MIN(created_at), MAX(created_at) FROM orders GROUP BY phone;
UPDATE orders SET customer_id = (SELECT c.id FROM customers c WHERE c.phone = orders.phone);

-- The usual price, shown crossed out beside the selling price.
ALTER TABLE sarees ADD COLUMN mrp INTEGER CHECK (mrp IS NULL OR mrp > 0);

CREATE TABLE offers (
  code       TEXT PRIMARY KEY,               -- WELCOME10
  title      TEXT NOT NULL,                  -- "10% off your first saree"
  percent    INTEGER CHECK (percent IS NULL OR percent BETWEEN 1 AND 90),
  amount     INTEGER CHECK (amount IS NULL OR amount > 0),
  min_total  INTEGER NOT NULL DEFAULT 0,
  audience   TEXT NOT NULL CHECK (audience IN ('everyone','first','second','regular')),
  ends_on    TEXT NOT NULL DEFAULT '',
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  CHECK ((percent IS NULL) <> (amount IS NULL))
);

CREATE TABLE messages (
  id         TEXT PRIMARY KEY,
  audience   TEXT NOT NULL,
  subject    TEXT NOT NULL,
  body       TEXT NOT NULL,
  photo      TEXT NOT NULL DEFAULT '',
  link       TEXT NOT NULL DEFAULT '',
  link_label TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE message_sends (
  message_id  TEXT NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','sent','failed')),
  sent_at     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (message_id, customer_id)
);
CREATE INDEX message_sends_waiting ON message_sends (status, message_id);

-- Try-on previews made each day, to stay inside the free daily allowance.
CREATE TABLE usage (
  day   TEXT NOT NULL,
  who   TEXT NOT NULL,                       -- 'all', or a customer or staff id
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
);

-- The first screen becomes a set of slides.
UPDATE settings SET value = json_set(value, '$.slides', json_array(json_extract(value, '$.hero'))) WHERE key = 'site' AND json_extract(value, '$.hero') IS NOT NULL;
