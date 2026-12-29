-- What the team controls on the website, and the new-order email.
CREATE TABLE notices (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,                 -- "Diwali exhibition"
  message      TEXT NOT NULL DEFAULT '',
  place        TEXT NOT NULL DEFAULT '',      -- "Krantivira Maidan, Ponda, stall 70"
  timing       TEXT NOT NULL DEFAULT '',      -- "11 am to 8 pm"
  starts_on    TEXT NOT NULL DEFAULT '',      -- YYYY-MM-DD, for exhibitions
  ends_on      TEXT NOT NULL DEFAULT '',      -- shown until the end of this day in India. Empty = until switched off
  photo        TEXT NOT NULL DEFAULT '',
  button_label TEXT NOT NULL DEFAULT '',
  button_link  TEXT NOT NULL DEFAULT '',
  in_popup     INTEGER NOT NULL DEFAULT 0,
  in_bar       INTEGER NOT NULL DEFAULT 0,
  in_home      INTEGER NOT NULL DEFAULT 0,
  active       INTEGER NOT NULL DEFAULT 1,
  updated_at   TEXT NOT NULL
);

-- '' = no email wanted, 'waiting' = to be sent (or tried again), 'sent'
ALTER TABLE orders ADD COLUMN alert TEXT NOT NULL DEFAULT '';
CREATE INDEX orders_alert ON orders (alert) WHERE alert = 'waiting';
