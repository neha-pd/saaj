-- The courier's own tracking link, when staff paste one. Otherwise the shop makes it from the number (src/couriers.ts).
ALTER TABLE orders ADD COLUMN tracking_url TEXT NOT NULL DEFAULT '';
