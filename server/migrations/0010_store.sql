-- What customers ask first about a saree, beside its fabric, length and blouse piece.
ALTER TABLE sarees ADD COLUMN border TEXT NOT NULL DEFAULT '';
ALTER TABLE sarees ADD COLUMN pallu TEXT NOT NULL DEFAULT '';
-- The saree a reel shows. The website then puts its price and an Add button under the reel.
ALTER TABLE reels ADD COLUMN saree TEXT NOT NULL DEFAULT '';
