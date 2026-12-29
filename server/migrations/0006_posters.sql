-- A notice's picture can be a finished poster that already carries the words.
ALTER TABLE notices ADD COLUMN is_poster INTEGER NOT NULL DEFAULT 0;
