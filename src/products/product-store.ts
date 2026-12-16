import type { SQLiteDatabase } from 'expo-sqlite';

import {
  prepareProduct,
  ProductValidationError,
  type ProductDraft,
} from './product.ts';

// The production connection is private and all access is serialized (local-products.ts).
// This lets transactions retain foreign-key enforcement on the same connection.
export type ProductDatabase = Pick<
  SQLiteDatabase,
  | 'execAsync'
  | 'runAsync'
  | 'getFirstAsync'
  | 'getAllAsync'
  | 'withTransactionAsync'
>;

const schema = `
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
`;

const salesSchema = `
  CREATE TABLE stock_balances (
    product_id TEXT NOT NULL REFERENCES products(id),
    unit_code TEXT NOT NULL,
    quantity TEXT NOT NULL,
    PRIMARY KEY (product_id, unit_code)
  );
  INSERT INTO stock_balances SELECT * FROM opening_balances;
  ALTER TABLE cut_pieces ADD COLUMN remaining_quantity TEXT NOT NULL DEFAULT '0';
  UPDATE cut_pieces SET remaining_quantity = quantity;
  CREATE TABLE sales (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    completed_at TEXT NOT NULL,
    total_minor TEXT NOT NULL CHECK(total_minor <> '' AND total_minor NOT GLOB '*[^0-9]*')
  );
  CREATE TABLE sale_items (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    sale_id TEXT NOT NULL REFERENCES sales(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    position INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    sku TEXT,
    mode TEXT NOT NULL CHECK(mode IN ('complete', 'quantity')),
    source TEXT NOT NULL CHECK(source IN ('stock', 'full', 'piece')),
    cut_piece_id TEXT REFERENCES cut_pieces(id),
    quantity TEXT NOT NULL CHECK(quantity <> '0'),
    unit_code TEXT NOT NULL,
    unit_price_minor TEXT NOT NULL CHECK(unit_price_minor <> '' AND unit_price_minor NOT GLOB '*[^0-9]*'),
    total_minor TEXT NOT NULL CHECK(total_minor <> '' AND total_minor NOT GLOB '*[^0-9]*'),
    CHECK((source = 'piece' AND cut_piece_id IS NOT NULL) OR (source <> 'piece' AND cut_piece_id IS NULL)),
    UNIQUE(sale_id, position)
  );
  CREATE INDEX sales_completed ON sales(completed_at DESC);
  CREATE TABLE stock_movements_next (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    product_id TEXT NOT NULL REFERENCES products(id),
    kind TEXT NOT NULL CHECK(kind IN ('opening', 'sale', 'cut')),
    unit_code TEXT NOT NULL,
    quantity TEXT NOT NULL CHECK(quantity <> '0'),
    cut_piece_id TEXT REFERENCES cut_pieces(id),
    sale_item_id TEXT REFERENCES sale_items(id),
    created_at TEXT NOT NULL
  );
  INSERT INTO stock_movements_next
    (id, product_id, kind, unit_code, quantity, cut_piece_id, created_at)
    SELECT id, product_id, kind, unit_code, quantity, cut_piece_id, created_at FROM stock_movements;
  DROP TABLE stock_movements;
  ALTER TABLE stock_movements_next RENAME TO stock_movements;
  CREATE INDEX stock_movements_product ON stock_movements(product_id);
  CREATE INDEX stock_movements_sale_item ON stock_movements(sale_item_id);
  PRAGMA user_version = 2;
`;

export async function initializeProductDatabase(
  db: ProductDatabase,
): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const version = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version',
  );
  if (!version || version.user_version > 4)
    throw new Error('Unsupported product database version.');
  if (version.user_version < 4) {
    await db.withTransactionAsync(async () => {
      if (version.user_version === 0) await db.execAsync(schema);
      if (version.user_version < 2) await db.execAsync(salesSchema);
      if (version.user_version < 3)
        await db.execAsync(`
        ALTER TABLE sales ADD COLUMN customer_name TEXT;
        ALTER TABLE sales ADD COLUMN payment_method TEXT CHECK(payment_method IN ('cash', 'upi', 'card'));
        PRAGMA user_version = 3;
      `);
      await db.execAsync(`
        ALTER TABLE stock_movements ADD COLUMN before_quantity TEXT;
        ALTER TABLE stock_movements ADD COLUMN after_quantity TEXT;
        ALTER TABLE sale_items ADD COLUMN full_item_quantity TEXT;
        PRAGMA user_version = 4;
      `);
    });
  }
}

export async function saveProduct(
  db: ProductDatabase,
  draft: ProductDraft,
): Promise<string> {
  const product = prepareProduct(draft);
  const createdAt = new Date().toISOString();
  let productId = '';

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO categories (name, name_key) VALUES (?, ?) ON CONFLICT(name_key) DO NOTHING',
      [product.category, product.categoryKey],
    );
    const category = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM categories WHERE name_key = ?',
      [product.categoryKey],
    );
    if (!category) throw new Error('Could not save the category.');

    // The unique constraints are authoritative, including when inputs are hidden.
    if (
      product.sku &&
      (await db.getFirstAsync('SELECT id FROM products WHERE sku = ?', [
        product.sku,
      ]))
    ) {
      throw new ProductValidationError({
        sku: 'This SKU is already used by another product.',
      });
    }
    if (
      product.barcode &&
      (await db.getFirstAsync('SELECT id FROM products WHERE barcode = ?', [
        product.barcode,
      ]))
    ) {
      throw new ProductValidationError({
        barcode: 'This barcode is already used by another product.',
      });
    }
    const row = await db.getFirstAsync<{ id: string }>(
      `
      INSERT INTO products (
        name, category_id, brand, description, sku, barcode, primary_unit,
        purchase_price_minor, selling_price_minor, secondary_unit, secondary_quantity,
        secondary_selling_price_minor, tracking_mode, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
    `,
      [
        product.name,
        category.id,
        product.brand,
        product.description,
        product.sku,
        product.barcode,
        product.primaryUnit,
        product.purchasePriceMinor,
        product.sellingPriceMinor,
        product.secondaryUnit,
        product.secondaryQuantity,
        product.secondarySellingPriceMinor,
        product.trackingMode,
        createdAt,
      ],
    );
    if (!row) throw new Error('Could not save the product.');
    productId = row.id;
    await db.runAsync(
      'INSERT INTO opening_balances (product_id, unit_code, quantity) VALUES (?, ?, ?)',
      [productId, product.primaryUnit, product.primaryBalance],
    );
    if (product.secondaryUnit && product.secondaryBalance !== null) {
      // These two balances describe the same stock in different units, not extra stock.
      await db.runAsync(
        'INSERT INTO opening_balances (product_id, unit_code, quantity) VALUES (?, ?, ?)',
        [productId, product.secondaryUnit, product.secondaryBalance],
      );
    }
    await db.runAsync(
      'INSERT INTO stock_balances SELECT * FROM opening_balances WHERE product_id = ?',
      [productId],
    );
    if (product.openingStock !== '0') {
      await db.runAsync(
        "INSERT INTO stock_movements (product_id, kind, unit_code, quantity, created_at, before_quantity, after_quantity) VALUES (?, 'opening', ?, ?, ?, '0', ?)",
        [
          productId,
          product.primaryUnit,
          product.openingStock,
          createdAt,
          product.openingStock,
        ],
      );
    }
    for (const quantity of product.cutPieces) {
      // Never group pieces by length: identical lengths still have separate IDs.
      const piece = await db.getFirstAsync<{ id: string }>(
        'INSERT INTO cut_pieces (product_id, unit_code, quantity, remaining_quantity, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
        [productId, product.cutUnit, quantity, quantity, createdAt],
      );
      if (!piece) throw new Error('Could not save a cut piece.');
      await db.runAsync(
        "INSERT INTO stock_movements (product_id, kind, unit_code, quantity, cut_piece_id, created_at, before_quantity, after_quantity) VALUES (?, 'opening', ?, ?, ?, ?, '0', ?)",
        [productId, product.cutUnit, quantity, piece.id, createdAt, quantity],
      );
    }
  });
  return productId;
}

export type LocalProduct = {
  id: string;
  name: string;
  category: string;
  sku: string | null;
  stock: string;
  unit: string;
  sellingPriceMinor: string;
  cutPieceCount: number;
};

export function listProducts(db: ProductDatabase): Promise<LocalProduct[]> {
  return db.getAllAsync<LocalProduct>(`
    SELECT p.id, p.name, c.name AS category, p.sku, b.quantity AS stock,
      b.unit_code AS unit,
      COALESCE(p.secondary_selling_price_minor, p.selling_price_minor) AS sellingPriceMinor,
      (SELECT COUNT(*) FROM cut_pieces WHERE product_id = p.id AND remaining_quantity <> '0') AS cutPieceCount
    FROM products p JOIN categories c ON c.id = p.category_id
    JOIN stock_balances b ON b.product_id = p.id AND b.unit_code = COALESCE(p.secondary_unit, p.primary_unit)
    ORDER BY p.created_at DESC, p.id
  `);
}

export async function listCategories(db: ProductDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ name: string }>(
    'SELECT name FROM categories ORDER BY name COLLATE NOCASE',
  );
  return rows.map((row) => row.name);
}
