import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { createProductDraft } from '../src/products/product.ts';
import {
  initializeProductDatabase,
  listProducts,
  saveProduct,
} from '../src/products/product-store.ts';
import {
  availableSaleQuantity,
  saleEntryFields,
  canAddSaleProduct,
  resolveSaleEntry,
  searchCutPieces,
  filterSaleProducts,
  prepareSale,
  saleSources,
  SaleValidationError,
} from '../src/sales/sale.ts';
import {
  listSaleProducts,
  listSales,
  saveSale as persistSale,
} from '../src/sales/sale-store.ts';
import { database } from './helpers/database.mjs';

function saveSale(
  db,
  cart,
  details = { customerName: '', paymentMethod: 'cash' },
) {
  return persistSale(db, cart, details);
}

function draft(overrides = {}) {
  return {
    ...createProductDraft(),
    name: 'PVC pipe',
    category: 'Hardware',
    purchasePrice: '80',
    sellingPrice: '100',
    primaryUnit: 'piece',
    secondaryUnit: 'metre',
    secondaryQuantity: '10',
    secondarySellingPrice: '12',
    openingStock: '19',
    trackingMode: 'separate',
    cutPieces: ['4', '7'],
    ...overrides,
  };
}

async function setup(t, overrides) {
  const db = await database(t);
  const id = await saveProduct(db, draft(overrides));
  const product = (await listSaleProducts(db)).find((item) => item.id === id);
  return { db, product };
}

function line(product, overrides = {}) {
  return {
    id: 'line-1',
    productId: product.id,
    mode: 'quantity',
    source: 'piece',
    pieceId: product.pieces[0]?.id ?? null,
    quantity: '3',
    ...overrides,
  };
}
function full(product, overrides = {}) {
  return line(product, { source: 'full', pieceId: null, ...overrides });
}
function complete(product, overrides = {}) {
  return line(product, {
    mode: 'complete',
    source: 'stock',
    pieceId: null,
    quantity: '1',
    ...overrides,
  });
}
async function reload(db, product) {
  return (await listSaleProducts(db)).find((item) => item.id === product.id);
}
async function snapshot(db) {
  const data = {};
  for (const table of [
    'sales',
    'sale_items',
    'stock_balances',
    'cut_pieces',
    'stock_movements',
    'opening_balances',
  ]) {
    data[table] = await db.getAllAsync(`SELECT * FROM ${table} ORDER BY rowid`);
  }
  return data;
}

test('a single product sells by whole units and saves its price and stock deduction', async (t) => {
  const db = await database(t);
  const id = await saveProduct(db, {
    ...createProductDraft(),
    name: 'Washer',
    category: 'Hardware',
    purchasePrice: '10',
    sellingPrice: '15.50',
    openingStock: '5',
  });
  const product = (await listSaleProducts(db))[0];
  const cart = [complete(product, { quantity: '2' })];
  assert.equal(prepareSale([product], cart).totalMinor, '3100');
  await saveSale(db, cart);
  assert.equal((await reload(db, product)).primaryStock, '3');
  assert.equal((await listSales(db))[0].totalMinor, '3100');
  const item = await db.getFirstAsync(
    'SELECT * FROM sale_items WHERE product_id = ?',
    [id],
  );
  assert.equal(item.unit_code, 'piece');
  assert.equal(item.quantity, '2');
  assert.equal(item.unit_price_minor, '1550');
  assert.equal(item.total_minor, '3100');
  await assert.rejects(
    saveSale(db, [complete(product, { quantity: '4' })]),
    /Only 3 pcs/,
  );
});

test('sale search matches product names, SKUs and persisted barcodes, retaining leading zeroes', async (t) => {
  const { db, product } = await setup(t, {
    sku: 'PVC-10',
    barcode: '000123456789',
  });
  const otherId = await saveProduct(db, draft({ name: 'Steel tube' }));
  const products = await listSaleProducts(db);
  for (const query of [' pvc PIPE ', ' pvc-10 ', '000123456789', '123456']) {
    assert.deepEqual(
      filterSaleProducts(products, query).map((item) => item.id),
      [product.id],
    );
  }
  assert.equal(product.barcode, '000123456789');
  assert.deepEqual(
    filterSaleProducts(products, 'steel').map((item) => item.id),
    [otherId],
  );
  assert.deepEqual(filterSaleProducts(products, 'missing'), []);
  assert.equal(filterSaleProducts(products, '  ').length, 2);
});

test('editing and removing cart lines recalculate totals and release each reserved stock source', async (t) => {
  const { db, product } = await setup(t);
  const before = await snapshot(db);
  let cart = [
    complete(product, { id: 'complete', quantity: '2' }),
    line(product),
    full(product, { id: 'full' }),
  ];
  let preview = prepareSale([product], cart);
  assert.equal(preview.totalMinor, '27200');
  assert.equal(preview.remaining[0].primaryStock, '16');
  assert.equal(preview.remaining[0].pieces[0].quantity, '1');

  cart = cart.map((item) =>
    item.id === 'line-1' ? { ...item, quantity: '1' } : item,
  );
  preview = prepareSale([product], cart);
  assert.equal(preview.totalMinor, '24800');
  assert.equal(preview.remaining[0].pieces[0].quantity, '3');
  assert.equal(availableSaleQuantity(preview.remaining[0], 'quantity'), '170');

  cart = cart.filter((item) => item.id !== 'complete');
  preview = prepareSale([product], cart);
  assert.equal(preview.totalMinor, '4800');
  assert.equal(availableSaleQuantity(preview.remaining[0], 'complete'), '18');
  assert.equal(availableSaleQuantity(preview.remaining[0], 'quantity'), '190');

  cart = cart.filter((item) => item.id !== 'full');
  preview = prepareSale([product], cart);
  assert.equal(preview.totalMinor, '1200');
  assert.equal(availableSaleQuantity(preview.remaining[0], 'complete'), '19');
  assert.equal(availableSaleQuantity(preview.remaining[0], 'quantity'), '200');
  assert.deepEqual(await snapshot(db), before);

  cart = [];
  preview = prepareSale([product], cart);
  assert.equal(preview.totalMinor, '0');
  assert.equal(availableSaleQuantity(preview.remaining[0], 'quantity'), '201');
  assert.deepEqual(preview.remaining[0].pieces, product.pieces);
});

test('saved sale history retains the configured primary and secondary prices after later price changes', async (t) => {
  const { db, product } = await setup(t);
  const saleId = await saveSale(db, [
    complete(product),
    full(product, { id: 'cut' }),
  ]);
  await db.runAsync(
    'UPDATE products SET selling_price_minor = ?, secondary_selling_price_minor = ? WHERE id = ?',
    ['99900', '9999', product.id],
  );
  const items = await db.getAllAsync(
    'SELECT * FROM sale_items WHERE sale_id = ? ORDER BY position',
    [saleId],
  );
  assert.deepEqual(
    items.map((item) => item.unit_price_minor),
    ['10000', '1200'],
  );
  assert.deepEqual(
    items.map((item) => item.total_minor),
    ['10000', '3600'],
  );
  assert.equal((await listSales(db))[0].totalMinor, '13600');
  assert.equal((await reload(db, product)).sellingPriceMinor, '99900');
});

test('3 m from the 4 m piece leaves that same piece at 1 m and all 19 full pipes', async (t) => {
  const { db, product } = await setup(t);
  const saleId = await saveSale(db, [line(product)]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '19');
  assert.equal(saved.secondaryStock, '198');
  assert.deepEqual(saved.pieces, [
    { id: product.pieces[0].id, quantity: '1' },
    product.pieces[1],
  ]);
  assert.equal((await listProducts(db))[0].stock, '198');
  assert.equal((await listProducts(db))[0].cutPieceCount, 2);
  const item = await db.getFirstAsync(
    'SELECT * FROM sale_items WHERE sale_id = ?',
    [saleId],
  );
  assert.equal(item.cut_piece_id, product.pieces[0].id);
  assert.equal(item.quantity, '3');
  assert.equal(item.unit_code, 'metre');
  assert.equal(item.unit_price_minor, '1200');
  assert.equal(item.total_minor, '3600');
  const movement = await db.getFirstAsync(
    "SELECT * FROM stock_movements WHERE kind = 'sale'",
  );
  assert.equal(movement.quantity, '-3');
  assert.equal(movement.cut_piece_id, product.pieces[0].id);
  assert.equal(movement.sale_item_id, item.id);
  assert.deepEqual(
    (await listSales(db)).map((sale) => ({ ...sale })),
    [
      {
        id: saleId,
        completedAt: movement.created_at,
        customerName: null,
        paymentMethod: 'cash',
        totalMinor: '3600',
        lineCount: 1,
        products: 'PVC pipe',
      },
    ],
  );
});

test('3 m from a full pipe leaves 18 full pipes and a distinct new 7 m piece', async (t) => {
  const { db, product } = await setup(t);
  await saveSale(db, [full(product)]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '18');
  assert.equal(saved.secondaryStock, '198');
  assert.deepEqual(
    saved.pieces.filter((piece) =>
      product.pieces.some((old) => old.id === piece.id),
    ),
    product.pieces,
  );
  const created = saved.pieces.filter(
    (piece) => !product.pieces.some((old) => old.id === piece.id),
  );
  assert.equal(created.length, 1);
  assert.equal(created[0].quantity, '7');
  assert.notEqual(created[0].id, product.pieces[1].id);
  const movements = await db.getAllAsync(
    "SELECT * FROM stock_movements WHERE kind <> 'opening' ORDER BY rowid",
  );
  assert.deepEqual(
    movements.map((item) => [
      item.kind,
      item.unit_code,
      item.quantity,
      item.cut_piece_id,
    ]),
    [
      ['sale', 'piece', '-1', null],
      ['cut', 'metre', '7', created[0].id],
    ],
  );
  assert.equal(movements[0].sale_item_id, movements[1].sale_item_id);
});

test('one cart mixes complete stock, both quantity sources, and single products at their own prices', async (t) => {
  const { db, product } = await setup(t);
  const singleId = await saveProduct(db, {
    ...createProductDraft(),
    name: 'Washer',
    category: 'Hardware',
    purchasePrice: '1',
    sellingPrice: '1.25',
    openingStock: '5',
  });
  const products = await listSaleProducts(db);
  const single = products.find((item) => item.id === singleId);
  const cart = [
    complete(product, { quantity: '2' }),
    full(product, { id: 'line-2' }),
    line(product, { id: 'line-3' }),
    complete(single, { id: 'line-4', quantity: '2' }),
  ];
  const original = structuredClone(products);
  const planned = prepareSale(products, cart);
  assert.equal(planned.totalMinor, '27450');
  assert.deepEqual(products, original);
  assert.deepEqual(await listSales(db), []);
  const id = await saveSale(db, cart);
  assert.equal((await reload(db, product)).primaryStock, '16');
  assert.equal((await reload(db, product)).secondaryStock, '175');
  assert.equal((await reload(db, single)).primaryStock, '3');
  assert.deepEqual(
    (await reload(db, product)).pieces.map((piece) => piece.quantity),
    ['1', '7', '7'],
  );
  const items = await db.getAllAsync(
    'SELECT * FROM sale_items WHERE sale_id = ? ORDER BY position',
    [id],
  );
  assert.deepEqual(
    items.map((item) => item.unit_price_minor),
    ['10000', '1200', '1200', '125'],
  );
  assert.equal((await listSales(db))[0].lineCount, 4);
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check'), []);
});

test('piece availability is reserved and edits cannot exceed the selected piece', async (t) => {
  const { db, product } = await setup(t);
  const products = [product];
  const cart = [
    line(product),
    line(product, {
      id: 'other',
      pieceId: product.pieces[1].id,
      quantity: '1',
    }),
  ];
  assert.equal(
    prepareSale(products, cart).remaining[0].pieces[0].quantity,
    '1',
  );
  assert.throws(
    () =>
      prepareSale(products, [
        ...cart,
        line(product, { id: 'duplicate', quantity: '1' }),
      ]),
    /already added/,
  );
  assert.throws(
    () =>
      prepareSale(
        products,
        cart.map((item) =>
          item.id === 'line-1' ? { ...item, quantity: '5' } : item,
        ),
      ),
    /Only 4 m/,
  );
  const editingStock = prepareSale(
    products,
    cart.filter((item) => item.id !== 'line-1'),
  ).remaining[0];
  assert.equal(
    saleSources(editingStock, 'quantity').find(
      (source) => source.pieceId === product.pieces[0].id,
    ).available,
    '4',
  );
  assert.equal(
    prepareSale(products, [
      line(product),
      line(product, {
        id: 'second-piece',
        pieceId: product.pieces[1].id,
        quantity: '7',
      }),
    ]).remaining[0].pieces[1].quantity,
    '0',
  );
  const before = await snapshot(db);
  await assert.rejects(
    saveSale(db, [
      line(product),
      line(product, { id: 'too-much', quantity: '2' }),
    ]),
    /already added/,
  );
  assert.deepEqual(await snapshot(db), before);
});

test('full quantity lines and complete lines share the full-stock reservation in either order', async (t) => {
  const { product } = await setup(t);
  for (const cart of [
    [complete(product, { quantity: '19' }), full(product, { id: 'cut' })],
    [full(product, { id: 'cut' }), complete(product, { quantity: '19' })],
  ])
    assert.throws(() => prepareSale([product], cart), SaleValidationError);
  assert.throws(
    () => prepareSale([product], [full(product, { quantity: '11' })]),
    /Only 10 m/,
  );
  const cart = [
    full(product, { quantity: '1' }),
    complete(product, { id: 'remaining', quantity: '18' }),
  ];
  assert.equal(prepareSale([product], cart).remaining[0].primaryStock, '0');
  assert.throws(
    () =>
      prepareSale(
        [product],
        [full(product), full(product, { id: 'duplicate' })],
      ),
    /already added/,
  );
});

test('equal pieces stay separately selectable and sources must explicitly belong to the product', async (t) => {
  const { db, product } = await setup(t, { cutPieces: ['4', '4'] });
  const sources = saleSources(product, 'quantity');
  assert.equal(sources.length, 3);
  assert.equal(sources[0].source, 'full');
  assert.deepEqual(
    sources.slice(1).map((source) => source.available),
    ['4', '4'],
  );
  assert.notEqual(sources[1].pieceId, sources[2].pieceId);
  const otherId = await saveProduct(db, draft());
  const other = (await listSaleProducts(db)).find(
    (item) => item.id === otherId,
  );
  for (const invalid of [
    line(product, { source: null }),
    line(product, { source: 'stock', pieceId: null }),
    line(product, { pieceId: other.pieces[0].id }),
    full(product, { pieceId: product.pieces[0].id }),
  ]) {
    assert.throws(
      () => prepareSale([product, other], [invalid]),
      /Choose an available stock source/,
    );
  }
  await saveSale(db, [line(product, { pieceId: product.pieces[1].id })]);
  assert.deepEqual(
    (await reload(db, product)).pieces.map((piece) => piece.quantity),
    ['4', '1'],
  );
});

test('repeated sales reduce the same piece, retain its history at zero, and never make it selectable again', async (t) => {
  const { db, product } = await setup(t);
  await saveSale(db, [line(product, { quantity: '2' })]);
  await saveSale(db, [line(product, { quantity: '1' })]);
  await saveSale(db, [line(product, { quantity: '1' })]);
  const saved = await reload(db, product);
  assert.deepEqual(saved.pieces, [product.pieces[1]]);
  assert.equal(saved.primaryStock, '19');
  assert.equal(saved.secondaryStock, '197');
  assert.equal((await listProducts(db))[0].cutPieceCount, 1);
  const original = await db.getFirstAsync(
    'SELECT * FROM cut_pieces WHERE id = ?',
    [product.pieces[0].id],
  );
  assert.equal(original.quantity, '4');
  assert.equal(original.remaining_quantity, '0');
  assert.equal((await listSales(db)).length, 3);
  await assert.rejects(
    saveSale(db, [line(product, { quantity: '1' })]),
    /Choose an available stock source/,
  );
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check'), []);
});

test('a full-source sale of exactly one item creates no zero-length piece', async (t) => {
  const { db, product } = await setup(t);
  await saveSale(db, [full(product, { quantity: '10' })]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '18');
  assert.equal(saved.secondaryStock, '191');
  assert.deepEqual(saved.pieces, product.pieces);
});

test('save rechecks live stock when a previously valid cart has become stale', async (t) => {
  const { db, product } = await setup(t);
  const stale = prepareSale([product], [line(product)]).lines;
  await saveSale(db, [line(product, { quantity: '2' })]);
  const before = await snapshot(db);
  await assert.rejects(saveSale(db, stale), /Only 2 m/);
  assert.deepEqual(await snapshot(db), before);
  const staleFull = [complete(product, { quantity: '19' })];
  await saveSale(db, [full(product)]);
  await assert.rejects(saveSale(db, staleFull), /Only 18 pcs/);
});

test('a late stock failure rolls back the sale, items, new remainder, movements, and all balances', async (t) => {
  const { db, product } = await setup(t);
  const before = await snapshot(db);
  await db.execAsync(`
    CREATE TRIGGER fail_piece_update BEFORE UPDATE OF remaining_quantity ON cut_pieces
    WHEN NEW.remaining_quantity <> OLD.remaining_quantity
    BEGIN SELECT RAISE(ABORT, 'injected stock failure'); END;
  `);
  const cart = [full(product), line(product, { id: 'second' })];
  const originalCart = structuredClone(cart);
  await assert.rejects(saveSale(db, cart), /injected stock failure/);
  assert.deepEqual(cart, originalCart);
  assert.deepEqual(await snapshot(db), before);
  await db.execAsync('DROP TRIGGER fail_piece_update');
  await saveSale(db, cart);
  assert.equal((await listSales(db)).length, 1);
  assert.equal((await reload(db, product)).primaryStock, '18');
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check'), []);
});

test('combined stock enforces both unit conversions without inventing cut pieces', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'box',
    secondaryUnit: 'piece',
    secondaryQuantity: '10',
    openingStock: '2',
    trackingMode: 'combined',
    cutPieces: [],
  });
  const loose = line(product, {
    source: 'stock',
    pieceId: null,
    quantity: '1',
  });
  await saveSale(db, [loose]);
  const saved = await reload(db, product);
  assert.equal(saved.secondaryStock, '19');
  assert.equal(saved.primaryStock, '1');
  await assert.rejects(
    saveSale(db, [complete(product, { quantity: '2' })]),
    /Only 1 boxes/,
  );
  await saveSale(db, [
    complete(saved),
    { ...loose, id: 'loose', quantity: '9' },
  ]);
  assert.equal((await reload(db, product)).primaryStock, '0');
  assert.equal((await reload(db, product)).secondaryStock, '0');
  assert.deepEqual((await reload(db, product)).pieces, []);
});

test('measurable primary stock and individual pieces use separate availability without a secondary unit', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'metre',
    secondaryUnit: '',
    secondaryQuantity: '',
    secondarySellingPrice: '',
    openingStock: '5',
  });
  assert.equal(product.primaryStock, '16');
  assert.equal(
    saleSources(product, 'quantity').find((source) => source.source === 'stock')
      .available,
    '5',
  );
  const pool = line(product, {
    id: 'pool',
    source: 'stock',
    pieceId: null,
    quantity: '5',
  });
  assert.throws(
    () => prepareSale([product], [{ ...pool, quantity: '6' }]),
    /Only 5 m/,
  );
  await saveSale(db, [line(product), pool]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '8');
  assert.deepEqual(
    saved.pieces.map((piece) => piece.quantity),
    ['1', '7'],
  );
  assert.equal(
    saleSources(saved, 'quantity').find((source) => source.source === 'stock')
      .available,
    '0',
  );
});

test('decimal stock stays exact, line totals round to paise, and invalid quantities are rejected', async (t) => {
  const { db, product } = await setup(t, {
    secondaryQuantity: '0.3',
    secondarySellingPrice: '0.05',
    openingStock: '3',
    cutPieces: ['0.1', '0.1'],
  });
  const cart = [
    line(product, { quantity: '0,1' }),
    line(product, {
      id: 'second',
      pieceId: product.pieces[1].id,
      quantity: '0.1',
    }),
  ];
  assert.equal(prepareSale([product], cart).totalMinor, '2');
  await saveSale(db, cart);
  assert.equal((await reload(db, product)).secondaryStock, '0.9');
  assert.equal((await reload(db, product)).pieces.length, 0);
  for (const quantity of ['0', '-1', '', 'bad', '0.0000001']) {
    assert.throws(
      () => prepareSale([product], [line(product, { quantity })]),
      SaleValidationError,
    );
  }
  assert.throws(
    () => prepareSale([product], [complete(product, { quantity: '1.5' })]),
    /whole number/,
  );
  assert.throws(
    () => prepareSale([product], [line(product), line(product)]),
    SaleValidationError,
  );
  await assert.rejects(saveSale(db, []), /Add at least one item/);
});

const legacySchema = await readFile(
  new URL('./fixtures/products-v1.sql', import.meta.url),
  'utf8',
);
async function legacyDatabase(t) {
  const db = await database(t, false);
  await db.execAsync(legacySchema);
  await db.execAsync(`
    INSERT INTO categories VALUES ('category', 'Hardware', 'hardware');
    INSERT INTO products (id, name, category_id, primary_unit, purchase_price_minor, selling_price_minor,
      secondary_unit, secondary_quantity, secondary_selling_price_minor, tracking_mode, created_at)
    VALUES ('pipe', 'Old pipe', 'category', 'piece', '8000', '10000', 'metre', '10', '1200', 'separate', '2026-12-01');
    INSERT INTO opening_balances VALUES ('pipe', 'piece', '19'), ('pipe', 'metre', '201');
    INSERT INTO cut_pieces VALUES ('cut-4', 'pipe', 'metre', '4', '2026-12-01'), ('cut-7', 'pipe', 'metre', '7', '2026-12-01');
    INSERT INTO stock_movements VALUES ('open-full', 'pipe', 'opening', 'piece', '19', NULL, '2026-12-01'),
      ('open-4', 'pipe', 'opening', 'metre', '4', 'cut-4', '2026-12-01'), ('open-7', 'pipe', 'opening', 'metre', '7', 'cut-7', '2026-12-01');
  `);
  return db;
}

test('version 1 upgrades preserve opening data, individual IDs and movements, then allow a sale', async (t) => {
  const db = await legacyDatabase(t);
  await initializeProductDatabase(db);
  assert.equal((await db.getFirstAsync('PRAGMA user_version')).user_version, 4);
  const product = (await listSaleProducts(db))[0];
  assert.equal(product.primaryStock, '19');
  assert.deepEqual(product.pieces, [
    { id: 'cut-4', quantity: '4' },
    { id: 'cut-7', quantity: '7' },
  ]);
  const opening = await db.getAllAsync(
    'SELECT * FROM opening_balances ORDER BY unit_code',
  );
  await saveSale(db, [line(product)]);
  await initializeProductDatabase(db);
  assert.equal((await reload(db, product)).primaryStock, '19');
  assert.equal((await reload(db, product)).secondaryStock, '198');
  assert.deepEqual(
    await db.getAllAsync('SELECT * FROM opening_balances ORDER BY unit_code'),
    opening,
  );
  assert.deepEqual(
    (
      await db.getAllAsync(
        "SELECT id FROM stock_movements WHERE kind = 'opening' ORDER BY id",
      )
    ).map((item) => item.id),
    ['open-4', 'open-7', 'open-full'],
  );
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check'), []);
});

test('a failed migration rolls back schema changes and can be retried without losing stock', async (t) => {
  const db = await legacyDatabase(t);
  await db.execAsync('CREATE TABLE sales (id TEXT)');
  await assert.rejects(initializeProductDatabase(db), /already exists/);
  assert.equal((await db.getFirstAsync('PRAGMA user_version')).user_version, 1);
  assert.equal(
    await db.getFirstAsync(
      "SELECT name FROM sqlite_master WHERE name = 'stock_balances'",
    ),
    null,
  );
  assert.equal(
    (await db.getAllAsync('PRAGMA table_info(cut_pieces)')).some(
      (column) => column.name === 'remaining_quantity',
    ),
    false,
  );
  assert.equal(
    (await db.getAllAsync('SELECT * FROM stock_movements')).length,
    3,
  );
  await db.execAsync('DROP TABLE sales');
  await initializeProductDatabase(db);
  assert.equal((await listSaleProducts(db))[0].secondaryStock, '201');
});

test('ranking counts a product once per completed sale and breaks ties by name', async (t) => {
  const { db, product } = await setup(t);
  const alphaId = await saveProduct(
    db,
    draft({ name: 'Alpha', openingStock: '30' }),
  );
  const zeroId = await saveProduct(db, draft({ name: 'A never sold' }));
  let products = await listSaleProducts(db);
  const alpha = products.find((item) => item.id === alphaId);
  await saveSale(db, [
    complete(alpha, { id: 'a', quantity: '20' }),
    line(alpha, { id: 'b', quantity: '2' }),
  ]);
  await saveSale(db, [complete(product)]);
  assert.deepEqual(
    (await listSaleProducts(db)).map((item) => item.id),
    [alphaId, product.id, zeroId],
  );
  await saveSale(db, [complete(product)]);
  assert.deepEqual(
    (await listSaleProducts(db)).map((item) => item.id),
    [product.id, alphaId, zeroId],
  );
});

test('blank customer names are valid, payment is required, and sale details persist atomically', async (t) => {
  const { db, product } = await setup(t);
  const cart = [complete(product), line(product, { id: 'loose' })];
  const before = await snapshot(db);
  await assert.rejects(
    persistSale(db, cart, { customerName: '', paymentMethod: null }),
    /payment method/,
  );
  assert.deepEqual(await snapshot(db), before);
  const id = await saveSale(db, cart, {
    customerName: '   ',
    paymentMethod: 'upi',
  });
  const sale = await db.getFirstAsync('SELECT * FROM sales WHERE id = ?', [id]);
  assert.equal(sale.customer_name, null);
  assert.equal(sale.payment_method, 'upi');
  const named = await saveSale(db, [complete(product)], {
    customerName: '  Asha  ',
    paymentMethod: 'card',
  });
  assert.equal(
    (await db.getFirstAsync('SELECT * FROM sales WHERE id = ?', [named]))
      .customer_name,
    'Asha',
  );
});

test('version 2 sales migrate without changing existing inventory or sale history', async (t) => {
  const { db, product } = await setup(t);
  await saveSale(db, [complete(product)]);
  await db.execAsync(
    'ALTER TABLE sales DROP COLUMN customer_name; ALTER TABLE sales DROP COLUMN payment_method; ALTER TABLE stock_movements DROP COLUMN before_quantity; ALTER TABLE stock_movements DROP COLUMN after_quantity; ALTER TABLE sale_items DROP COLUMN full_item_quantity; PRAGMA user_version = 2;',
  );
  const stock = await reload(db, product);
  await initializeProductDatabase(db);
  assert.equal((await db.getFirstAsync('PRAGMA user_version')).user_version, 4);
  assert.deepEqual(await reload(db, product), stock);
  assert.equal((await listSales(db))[0].paymentMethod, null);
  assert.equal((await listSales(db))[0].totalMinor, '10000');
});

test('sales use the saved conversion and independent manual quantity price rather than deriving either', async (t) => {
  const { db, product } = await setup(t, {
    secondaryQuantity: '6.5',
    sellingPrice: '137.50',
    secondarySellingPrice: '23.45',
    cutPieces: ['1', '2'],
  });
  const saleId = await saveSale(db, [
    complete(product),
    full(product, { id: 'quantity', quantity: '2.25' }),
  ]);
  const items = await db.getAllAsync(
    'SELECT * FROM sale_items WHERE sale_id = ? ORDER BY position',
    [saleId],
  );
  assert.deepEqual(
    items.map((item) => item.unit_price_minor),
    ['13750', '2345'],
  );
  assert.deepEqual(
    items.map((item) => item.total_minor),
    ['13750', '5276'],
  );
  assert.equal((await listSales(db))[0].totalMinor, '19026');
  const stock = await reload(db, product);
  assert.equal(stock.primaryStock, '17');
  assert.deepEqual(
    stock.pieces.map((piece) => piece.quantity),
    ['1', '2', '4.25'],
  );
  assert.equal(stock.secondaryStock, '117.75');
});

test('Stock and Quantity entries use configured units and reject two positive amounts', async (t) => {
  const { db, product } = await setup(t);
  assert.deepEqual(resolveSaleEntry(product, { stock: '2', quantity: '' }), {
    mode: 'complete',
    quantity: '2',
  });
  assert.deepEqual(resolveSaleEntry(product, { stock: '', quantity: '2,25' }), {
    mode: 'quantity',
    quantity: '2.25',
  });
  assert.deepEqual(resolveSaleEntry(product, { stock: '0', quantity: '3' }), {
    mode: 'quantity',
    quantity: '3',
  });
  assert.throws(
    () => resolveSaleEntry(product, { stock: '1', quantity: '2' }),
    /not both/,
  );
  assert.throws(
    () => resolveSaleEntry(product, { stock: '1.5', quantity: '' }),
    /whole number/,
  );
  assert.throws(
    () => resolveSaleEntry(product, { stock: '', quantity: '' }),
    /greater than zero/,
  );
  const singleId = await saveProduct(db, {
    ...createProductDraft(),
    name: 'Single',
    category: 'Hardware',
    purchasePrice: '10',
    sellingPrice: '12',
    openingStock: '3',
  });
  const single = (await listSaleProducts(db)).find(
    (item) => item.id === singleId,
  );
  assert.deepEqual(resolveSaleEntry(single, { stock: '2', quantity: '' }), {
    mode: 'complete',
    quantity: '2',
  });
  assert.throws(
    () => resolveSaleEntry(single, { stock: '', quantity: '2' }),
    /configured/,
  );
  const looseId = await saveProduct(db, {
    ...createProductDraft(),
    name: 'Loose',
    category: 'Hardware',
    primaryUnit: 'kg',
    purchasePrice: '10',
    sellingPrice: '12.50',
    openingStock: '20',
  });
  const loose = (await listSaleProducts(db)).find(
    (item) => item.id === looseId,
  );
  assert.deepEqual(resolveSaleEntry(loose, { stock: '', quantity: '14.5' }), {
    mode: 'quantity',
    quantity: '14.5',
  });
  await saveSale(db, [
    {
      id: 'measured',
      productId: looseId,
      ...resolveSaleEntry(loose, { stock: '', quantity: '14.5' }),
      source: 'stock',
      pieceId: null,
    },
  ]);
  const item = await db.getFirstAsync(
    'SELECT * FROM sale_items WHERE product_id = ?',
    [looseId],
  );
  assert.equal(item.unit_code, 'kg');
  assert.equal(item.unit_price_minor, '1250');
  assert.equal(item.total_minor, '18125');
});

test('decimal piece search keeps equal pieces separate, excludes longer ones, and is independent of requested quantity', async (t) => {
  const { db, product } = await setup(t, {
    cutPieces: ['5.25', '3.5', '5.25', '4.75', '6', '2', '5.2', '5.24'],
  });
  const matches = searchCutPieces(product.pieces, '5,25');
  assert.deepEqual(
    matches.map((piece) => piece.id),
    [0, 2, 7, 6, 3, 1, 5].map((index) => product.pieces[index].id),
  );
  assert.equal(searchCutPieces(product.pieces, '').length, 8);
  assert.deepEqual(searchCutPieces(product.pieces, '1.9'), []);
  assert.throws(() => searchCutPieces(product.pieces, 'bad'), /number/);
  const chosen = matches[1];
  await saveSale(db, [line(product, { pieceId: chosen.id, quantity: '2' })]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '19');
  assert.equal(
    saved.pieces.find((piece) => piece.id === chosen.id).quantity,
    '3.25',
  );
  assert.equal(
    saved.pieces.find((piece) => piece.id === matches[0].id).quantity,
    '5.25',
  );
  assert.throws(
    () =>
      prepareSale(
        [product],
        [line(product, { pieceId: chosen.id, quantity: '5.26' })],
      ),
    /Only 5.25 m/,
  );
  const before = saved.pieces.map((piece) => ({ ...piece }));
  await saveSale(db, [full(product, { quantity: '2' })]);
  const afterFull = await reload(db, product);
  assert.equal(afterFull.primaryStock, '18');
  assert.deepEqual(afterFull.pieces.slice(0, 8), before);
  assert.equal(afterFull.pieces[8].quantity, '8');
});

test('14.5 kg opens two 10 kg bags, retains 5.5 kg loose, and records exact paise and stock history', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'bag',
    secondaryUnit: 'kg',
    secondaryQuantity: '10',
    secondarySellingPrice: '12.50',
    openingStock: '20',
    trackingMode: 'combined',
    cutPieces: [],
  });
  const request = line(product, {
    source: 'stock',
    pieceId: null,
    quantity: '14.5',
  });
  const saleId = await saveSale(db, [request]);
  let saved = await reload(db, product);
  assert.equal(saved.primaryStock, '18');
  assert.equal(saved.secondaryStock, '185.5');
  assert.equal((await listSales(db))[0].totalMinor, '18125');
  const item = await db.getFirstAsync(
    'SELECT * FROM sale_items WHERE sale_id = ?',
    [saleId],
  );
  assert.equal(item.quantity, '14.5');
  assert.equal(item.unit_code, 'kg');
  assert.equal(item.unit_price_minor, '1250');
  assert.equal(item.full_item_quantity, '10');
  const history = await db.getAllAsync(
    'SELECT * FROM stock_movements WHERE sale_item_id = ? ORDER BY rowid',
    [item.id],
  );
  assert.deepEqual(
    history.map((movement) => [
      movement.kind,
      movement.unit_code,
      movement.quantity,
      movement.before_quantity,
      movement.after_quantity,
    ]),
    [
      ['cut', 'bag', '-2', '20', '18'],
      ['cut', 'kg', '20', '0', '20'],
      ['sale', 'kg', '-14.5', '20', '5.5'],
    ],
  );
  await saveSale(db, [{ ...request, quantity: '4' }]);
  saved = await reload(db, product);
  assert.equal(saved.primaryStock, '18');
  assert.equal(saved.secondaryStock, '181.5');
  await saveSale(db, [{ ...request, quantity: '2' }]);
  saved = await reload(db, product);
  assert.equal(saved.primaryStock, '17');
  assert.equal(saved.secondaryStock, '179.5');
  assert.deepEqual(saved.pieces, []);
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check'), []);
});

test('mixed complete and pooled quantity lines reserve the same balance in both orders', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'bag',
    secondaryUnit: 'kg',
    secondarySellingPrice: '12.50',
    openingStock: '20',
    trackingMode: 'combined',
    cutPieces: [],
  });
  const quantity = line(product, {
    id: 'quantity',
    source: 'stock',
    pieceId: null,
    quantity: '14.5',
  });
  const stock = complete(product, { quantity: '2' });
  for (const cart of [
    [quantity, stock],
    [stock, quantity],
  ]) {
    const plan = prepareSale([product], cart);
    assert.equal(plan.remaining[0].primaryStock, '16');
    assert.equal(plan.remaining[0].secondaryStock, '165.5');
    assert.equal(plan.totalMinor, '38125');
  }
  for (const cart of [
    [{ ...stock, quantity: '19' }, quantity],
    [quantity, { ...stock, quantity: '19' }],
    [quantity, { ...quantity, id: 'extra', quantity: '186' }],
  ])
    assert.throws(() => prepareSale([product], cart), SaleValidationError);
  await saveSale(db, [quantity, stock]);
  assert.equal((await reload(db, product)).primaryStock, '16');
});

test('corrected loose stock is consumed before opening any complete items', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'bag',
    secondaryUnit: 'kg',
    openingStock: '2',
    trackingMode: 'combined',
    cutPieces: [],
  });
  // Simulate balances already corrected elsewhere, without changing opening data.
  await db.runAsync(
    'UPDATE stock_balances SET quantity = ? WHERE product_id = ? AND unit_code = ?',
    ['45', product.id, 'kg'],
  );
  await saveSale(db, [
    line(product, { source: 'stock', pieceId: null, quantity: '1' }),
  ]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '2');
  assert.equal(saved.secondaryStock, '44');
  const movements = await db.getAllAsync(
    "SELECT * FROM stock_movements WHERE kind <> 'opening'",
  );
  assert.equal(movements.length, 1);
  assert.equal(movements[0].before_quantity, '25');
  assert.equal(movements[0].after_quantity, '24');
});

test('piece history captures every before/after length and exact consumption retains the record', async (t) => {
  const { db, product } = await setup(t);
  const pieceId = product.pieces[0].id;
  await saveSale(db, [line(product)]);
  await saveSale(db, [line(product, { id: 'exact', quantity: '1' })]);
  const piece = await db.getFirstAsync(
    'SELECT * FROM cut_pieces WHERE id = ?',
    [pieceId],
  );
  assert.equal(piece.remaining_quantity, '0');
  assert.equal(piece.quantity, '4');
  assert.equal((await reload(db, product)).primaryStock, '19');
  assert.equal(
    (await reload(db, product)).pieces.some((item) => item.id === pieceId),
    false,
  );
  const history = await db.getAllAsync(
    "SELECT * FROM stock_movements WHERE kind = 'sale' AND cut_piece_id = ? ORDER BY rowid",
    [pieceId],
  );
  assert.deepEqual(
    history.map((item) => [
      item.before_quantity,
      item.after_quantity,
      item.quantity,
    ]),
    [
      ['4', '1', '-3'],
      ['1', '0', '-1'],
    ],
  );
  assert.equal(
    history.every((item) => item.sale_item_id !== null),
    true,
  );
  assert.deepEqual(searchCutPieces([{ id: pieceId, quantity: '0' }], '4'), []);
});

test('save uses current full-item size and corrected piece balances while preserving opening records', async (t) => {
  const { db, product } = await setup(t);
  const opening = await db.getAllAsync('SELECT * FROM opening_balances');
  await db.runAsync('UPDATE products SET secondary_quantity = ? WHERE id = ?', [
    '12',
    product.id,
  ]);
  await db.runAsync(
    'UPDATE cut_pieces SET remaining_quantity = ? WHERE id = ?',
    ['5', product.pieces[0].id],
  );
  await db.runAsync(
    'UPDATE stock_balances SET quantity = ? WHERE product_id = ? AND unit_code = ?',
    ['240', product.id, 'metre'],
  );
  await saveSale(db, [full(product)]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '18');
  assert.equal(
    saved.pieces.find((piece) => piece.id === product.pieces[0].id).quantity,
    '5',
  );
  assert.equal(saved.pieces[2].quantity, '9');
  const first = await db.getFirstAsync('SELECT * FROM sale_items');
  assert.equal(first.full_item_quantity, '12');
  await saveSale(db, [line(product, { quantity: '2' })]);
  assert.equal(
    (await reload(db, product)).pieces.find(
      (piece) => piece.id === product.pieces[0].id,
    ).quantity,
    '3',
  );
  assert.deepEqual(
    await db.getAllAsync('SELECT * FROM opening_balances'),
    opening,
  );
});

test('version 3 history migration preserves saved data and leaves unknown historical lengths unset', async (t) => {
  const { db, product } = await setup(t);
  const saleId = await saveSale(db, [line(product)]);
  await db.execAsync(
    'ALTER TABLE stock_movements DROP COLUMN before_quantity; ALTER TABLE stock_movements DROP COLUMN after_quantity; ALTER TABLE sale_items DROP COLUMN full_item_quantity; PRAGMA user_version = 3;',
  );
  const stock = await reload(db, product);
  const oldMovements = await db.getAllAsync(
    'SELECT id FROM stock_movements ORDER BY rowid',
  );
  await initializeProductDatabase(db);
  assert.equal((await db.getFirstAsync('PRAGMA user_version')).user_version, 4);
  assert.deepEqual(await reload(db, product), stock);
  assert.deepEqual(
    await db.getAllAsync('SELECT id FROM stock_movements ORDER BY rowid'),
    oldMovements,
  );
  assert.equal((await listSales(db))[0].id, saleId);
  assert.equal(
    (await db.getFirstAsync('SELECT * FROM sale_items')).unit_price_minor,
    '1200',
  );
  assert.equal(
    (await db.getFirstAsync('SELECT * FROM sale_items')).full_item_quantity,
    null,
  );
  assert.equal(
    (await db.getAllAsync('SELECT * FROM stock_movements')).every(
      (movement) =>
        movement.before_quantity === null && movement.after_quantity === null,
    ),
    true,
  );
  await saveSale(db, [line(product, { quantity: '1' })]);
  assert.equal(
    (await reload(db, product)).pieces.some(
      (piece) => piece.id === product.pieces[0].id,
    ),
    false,
  );
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check'), []);
});

test('a failed history migration rolls back the new columns and preserves version 3 inventory', async (t) => {
  const { db, product } = await setup(t);
  await saveSale(db, [line(product)]);
  await db.execAsync(
    'ALTER TABLE stock_movements DROP COLUMN before_quantity; ALTER TABLE sale_items DROP COLUMN full_item_quantity; PRAGMA user_version = 3;',
  );
  // An unexpected existing column forces failure after the first ALTER succeeds.
  const stock = await reload(db, product);
  const before = await snapshot(db);
  await assert.rejects(initializeProductDatabase(db), /duplicate column/);
  assert.equal((await db.getFirstAsync('PRAGMA user_version')).user_version, 3);
  assert.deepEqual(await snapshot(db), before);
  assert.equal(
    (await db.getAllAsync('PRAGMA table_info(stock_movements)')).some(
      (column) => column.name === 'before_quantity',
    ),
    false,
  );
  await db.execAsync('ALTER TABLE stock_movements DROP COLUMN after_quantity');
  await initializeProductDatabase(db);
  assert.deepEqual(await reload(db, product), stock);
});

test('a late pooled-stock failure rolls back openings, sale, payment, movements and balances', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'bag',
    secondaryUnit: 'kg',
    secondarySellingPrice: '12.50',
    openingStock: '20',
    trackingMode: 'combined',
    cutPieces: [],
  });
  const before = await snapshot(db);
  await db.execAsync(`CREATE TRIGGER fail_pool BEFORE UPDATE ON stock_balances
    WHEN NEW.unit_code = 'kg' BEGIN SELECT RAISE(ABORT, 'pool failure'); END;`);
  const cart = [
    line(product, { source: 'stock', pieceId: null, quantity: '14.5' }),
  ];
  const draft = structuredClone(cart);
  await assert.rejects(
    saveSale(db, cart, { customerName: 'Asha', paymentMethod: 'upi' }),
    /pool failure/,
  );
  assert.deepEqual(cart, draft);
  assert.deepEqual(await snapshot(db), before);
  await db.execAsync('DROP TRIGGER fail_pool');
  await saveSale(db, cart);
  await assert.rejects(
    saveSale(db, [
      line(product, { source: 'stock', pieceId: null, quantity: '190' }),
    ]),
    /Only 185.5 kg/,
  );
});

test('pooled openings round up item counts with exact fractional conversions', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'bag',
    secondaryUnit: 'kg',
    secondaryQuantity: '0.3',
    secondarySellingPrice: '0.05',
    openingStock: '3',
    trackingMode: 'combined',
    cutPieces: [],
  });
  await saveSale(db, [
    line(product, { source: 'stock', pieceId: null, quantity: '0.4' }),
  ]);
  const saved = await reload(db, product);
  assert.equal(saved.primaryStock, '1');
  assert.equal(saved.secondaryStock, '0.5');
  assert.equal((await listSales(db))[0].totalMinor, '2');
  const movement = await db.getFirstAsync(
    "SELECT * FROM stock_movements WHERE kind = 'sale'",
  );
  assert.equal(movement.before_quantity, '0.6');
  assert.equal(movement.after_quantity, '0.2');
});

test('duplicate selections are blocked while stock, quantity and different pieces remain available', async (t) => {
  const { db, product } = await setup(t);
  const cart = [
    complete(product),
    full(product, { id: 'full' }),
    line(product, { id: 'piece-a', quantity: '2' }),
    line(product, {
      id: 'piece-b',
      pieceId: product.pieces[1].id,
      quantity: '2',
    }),
  ];
  const plan = prepareSale([product], cart);
  assert.equal(plan.lines.length, 4);
  assert.equal(canAddSaleProduct(plan.remaining[0], cart), false);
  for (const item of cart) {
    assert.throws(
      () =>
        prepareSale(
          [product],
          [...cart, { ...item, id: 'duplicate', quantity: '1' }],
        ),
      /already added/,
    );
  }
  const before = await snapshot(db);
  await assert.rejects(
    saveSale(db, [...cart, { ...cart[2], id: 'duplicate' }]),
    /already added/,
  );
  assert.deepEqual(await snapshot(db), before);
  const edited = cart.map((item) =>
    item.id === 'piece-a' ? { ...item, quantity: '3' } : item,
  );
  assert.equal(prepareSale([product], edited).lines.length, 4);
  assert.throws(
    () =>
      prepareSale(
        [product],
        edited.map((item) =>
          item.id === 'piece-a'
            ? { ...item, pieceId: product.pieces[1].id }
            : item,
        ),
      ),
    /already added/,
  );
  const removed = edited.filter((item) => item.id !== 'piece-a');
  assert.equal(
    canAddSaleProduct(prepareSale([product], removed).remaining[0], removed),
    true,
  );
  await saveSale(db, edited);
  assert.equal((await listSales(db))[0].lineCount, 4);
});

test('quantity-only products expose only quantity entry and become addable again after removal', async (t) => {
  const { db, product } = await setup(t, {
    primaryUnit: 'kg',
    secondaryUnit: '',
    secondaryQuantity: '',
    secondarySellingPrice: '',
    trackingMode: 'combined',
    cutPieces: [],
    openingStock: '20',
    sellingPrice: '12.50',
  });
  assert.deepEqual(saleEntryFields(product), { stock: false, quantity: true });
  const entry = resolveSaleEntry(product, { stock: '', quantity: '1.5' });
  const cart = [
    {
      id: 'loose',
      productId: product.id,
      ...entry,
      source: 'stock',
      pieceId: null,
    },
  ];
  const plan = prepareSale([product], cart);
  assert.equal(plan.totalMinor, '1875');
  assert.equal(plan.lines[0].unit, 'kg');
  assert.equal(plan.remaining[0].primaryStock, '18.5');
  assert.equal(canAddSaleProduct(plan.remaining[0], cart), false);
  assert.equal(canAddSaleProduct(product, []), true);
  assert.deepEqual(saleEntryFields(product, plan.remaining[0]), {
    stock: false,
    quantity: true,
  });
  await saveSale(db, cart);
  assert.equal((await reload(db, product)).primaryStock, '18.5');
});

test('products with only loose stock available use quantity entry and single products retain count entry', async (t) => {
  const { db, product } = await setup(t, { openingStock: '0' });
  assert.deepEqual(saleEntryFields(product), { stock: false, quantity: true });
  assert.equal(canAddSaleProduct(product, []), true);
  const plan = prepareSale([product], [line(product)]);
  assert.deepEqual(saleEntryFields(product, plan.remaining[0]), {
    stock: false,
    quantity: true,
  });
  const stocked = { ...product, primaryStock: '1', secondaryStock: '21' };
  assert.deepEqual(saleEntryFields(stocked), { stock: true, quantity: true });
  const singleId = await saveProduct(db, {
    ...createProductDraft(),
    name: 'Single',
    category: 'Hardware',
    purchasePrice: '10',
    sellingPrice: '12',
    openingStock: '3',
  });
  const single = (await listSaleProducts(db)).find(
    (item) => item.id === singleId,
  );
  assert.deepEqual(saleEntryFields(single), { stock: true, quantity: false });
  const singleCart = [complete(single)];
  assert.equal(
    canAddSaleProduct(
      prepareSale([single], singleCart).remaining[0],
      singleCart,
    ),
    false,
  );
});
