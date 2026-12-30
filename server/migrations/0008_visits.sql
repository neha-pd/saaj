-- Counts only: how many visits, from where, and which sarees were looked at. Nothing about who.
CREATE TABLE visits (
  day   TEXT NOT NULL,                       -- the date in India
  kind  TEXT NOT NULL CHECK (kind IN ('visit','view','bag')),
  key   TEXT NOT NULL,                       -- where a visit came from, or the saree's slug
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, key)
);
