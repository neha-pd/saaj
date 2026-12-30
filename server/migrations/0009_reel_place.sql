-- Where staff put a reel: a group's hashtag, for example 'review'. Empty = sorted by its hashtags or caption.
ALTER TABLE reels ADD COLUMN placed TEXT NOT NULL DEFAULT '';
