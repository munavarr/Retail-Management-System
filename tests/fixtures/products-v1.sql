-- Installed product schema before sales support. Keep this fixture at version 1.
PRAGMA foreign_keys = ON;

  CREATE TABLE categories (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    name TEXT NOT NULL CHECK(length(trim(name)) > 0),
    name_key TEXT NOT NULL UNIQUE
  );
  CREATE TABLE products (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    name TEXT NOT NULL CHECK(length(trim(name)) > 0),
    category_id TEXT NOT NULL REFERENCES categories(id),
    brand TEXT,
    description TEXT,
    sku TEXT COLLATE NOCASE UNIQUE,
    barcode TEXT UNIQUE,
    primary_unit TEXT NOT NULL,
    purchase_price_minor TEXT NOT NULL CHECK(purchase_price_minor <> '' AND purchase_price_minor NOT GLOB '*[^0-9]*'),
    selling_price_minor TEXT NOT NULL CHECK(selling_price_minor <> '' AND selling_price_minor NOT GLOB '*[^0-9]*'),
    secondary_unit TEXT,
    secondary_quantity TEXT,
    secondary_selling_price_minor TEXT,
    tracking_mode TEXT NOT NULL CHECK(tracking_mode IN ('combined', 'separate')),
    created_at TEXT NOT NULL,
    CHECK (
      (secondary_unit IS NULL AND secondary_quantity IS NULL AND secondary_selling_price_minor IS NULL)
      OR (secondary_unit IS NOT NULL AND secondary_quantity IS NOT NULL
        AND secondary_quantity <> '0' AND secondary_selling_price_minor IS NOT NULL
        AND secondary_unit <> primary_unit)
    )
  );
  CREATE TABLE opening_balances (
    product_id TEXT NOT NULL REFERENCES products(id),
    unit_code TEXT NOT NULL,
    quantity TEXT NOT NULL,
    PRIMARY KEY (product_id, unit_code)
  );
  CREATE TABLE cut_pieces (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    product_id TEXT NOT NULL REFERENCES products(id),
    unit_code TEXT NOT NULL,
    quantity TEXT NOT NULL CHECK(quantity <> '0'),
    created_at TEXT NOT NULL
  );
  CREATE INDEX cut_pieces_product ON cut_pieces(product_id);
  CREATE TABLE stock_movements (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    product_id TEXT NOT NULL REFERENCES products(id),
    kind TEXT NOT NULL CHECK(kind = 'opening'),
    unit_code TEXT NOT NULL,
    quantity TEXT NOT NULL CHECK(quantity <> '0'),
    cut_piece_id TEXT UNIQUE REFERENCES cut_pieces(id),
    created_at TEXT NOT NULL
  );
  CREATE INDEX stock_movements_product ON stock_movements(product_id);
  PRAGMA user_version = 1;
