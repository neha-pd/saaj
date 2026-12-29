-- Reels copied from SAAJ's own Instagram account (src/instagram.ts).
CREATE TABLE reels (
  id         TEXT PRIMARY KEY,               -- Instagram's id
  code       TEXT NOT NULL,                  -- the part after /reel/ in its link
  caption    TEXT NOT NULL DEFAULT '',
  tags       TEXT NOT NULL DEFAULT '[]',     -- JSON: every hashtag in the caption, lower case
  cover_url  TEXT NOT NULL DEFAULT '',       -- Instagram's links change, so each sync refreshes them
  video_url  TEXT NOT NULL DEFAULT '',       -- empty when Instagram keeps the video back (songs from its library)
  upload     TEXT NOT NULL DEFAULT '',       -- our own copy of the video, added in the dashboard
  hidden     INTEGER NOT NULL DEFAULT 0,
  posted_at  TEXT NOT NULL,
  synced_at  TEXT NOT NULL
);
CREATE INDEX reels_posted ON reels (posted_at DESC);

INSERT INTO settings (key, value) VALUES
  ('reel_tags', '[{"tag":"review","label":"Reviews"},{"tag":"exhibition","label":"Exhibitions"},{"tag":"newarrival","label":"New sarees"},{"tag":"styling","label":"Styling"}]');
