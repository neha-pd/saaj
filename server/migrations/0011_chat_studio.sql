-- Photos and posters by chat, vouchers with limits and results, and closing the shop for a while.

-- Photos sent in for chat to use: for a new saree, a poster or the home page. Ones nobody used are cleared away after two weeks.
CREATE TABLE tray (
  id         TEXT PRIMARY KEY,               -- also its name in the photo store: /photos/<id>
  link       TEXT NOT NULL,                  -- the link or box it came through
  staff_id   TEXT NOT NULL,
  name       TEXT NOT NULL DEFAULT '',
  kind       TEXT NOT NULL DEFAULT 'photo' CHECK (kind IN ('photo','poster')),
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  colours    TEXT NOT NULL DEFAULT '[]',     -- measured by the browser that sent it
  used_for   TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX tray_staff ON tray (staff_id, created_at DESC);

CREATE TABLE tray_links (
  token_hash TEXT PRIMARY KEY,
  staff_id   TEXT NOT NULL,
  poster     TEXT NOT NULL DEFAULT '',       -- JSON: the poster this link is meant to draw
  expires_at TEXT NOT NULL
);

-- An offer can start later, run out, belong to one person, or be one of a set of single-use vouchers.
ALTER TABLE offers ADD COLUMN starts_on    TEXT NOT NULL DEFAULT '';
ALTER TABLE offers ADD COLUMN max_uses     INTEGER;                    -- NULL = no limit
ALTER TABLE offers ADD COLUMN per_person   INTEGER;                    -- NULL = no limit
ALTER TABLE offers ADD COLUMN max_discount INTEGER;                    -- the most a percentage can take off
ALTER TABLE offers ADD COLUMN on_site      INTEGER NOT NULL DEFAULT 1; -- 1 = the website shows the code to visitors
ALTER TABLE offers ADD COLUMN phone        TEXT NOT NULL DEFAULT '';   -- only this customer can use it
ALTER TABLE offers ADD COLUMN batch        TEXT NOT NULL DEFAULT '';   -- the name of the set it was made in
CREATE INDEX offers_phone ON offers (phone) WHERE phone <> '';
CREATE INDEX orders_offer ON orders (offer_code) WHERE offer_code <> '';

-- How often a code's link was opened, and how often it was typed in. Counts only.
CREATE TABLE offer_days (
  day   TEXT NOT NULL,
  code  TEXT NOT NULL,
  kind  TEXT NOT NULL CHECK (kind IN ('open','try','refused')),
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, code, kind)
);

-- Two people can't both use the last one, even in the same second.
CREATE TRIGGER offer_limits BEFORE INSERT ON orders WHEN NEW.offer_code <> ''
BEGIN
  SELECT RAISE(ABORT, 'offer_used_up') FROM offers f WHERE f.code = NEW.offer_code AND (
    (f.max_uses IS NOT NULL AND (SELECT COUNT(*) FROM orders o WHERE o.offer_code = f.code AND o.status <> 'cancelled') >= f.max_uses)
    OR (f.per_person IS NOT NULL AND (SELECT COUNT(*) FROM orders o WHERE o.offer_code = f.code AND o.status <> 'cancelled' AND (o.phone = NEW.phone OR o.customer_id = NEW.customer_id)) >= f.per_person));
END;
