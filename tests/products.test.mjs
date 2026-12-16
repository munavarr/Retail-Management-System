import assert from 'node:assert/strict';
import test from 'node:test';

import { productFeatureFlags } from '../src/products/catalog.ts';
import {
  addDecimal,
  formatPrice,
  multiplyDecimal,
  parseDecimal,
} from '../src/products/decimal.ts';
import {
  createProductDraft,
  prepareProduct,
  ProductValidationError,
  suggestTracking,
} from '../src/products/product.ts';
import {
  initializeProductDatabase,
  listCategories,
  listProducts,
  saveProduct,
} from '../src/products/product-store.ts';
import {
  calculatePricing,
  resolveSecondaryPrice,
} from '../src/products/pricing.ts';
import { database } from './helpers/database.mjs';

function draft(overrides = {}) {
  return {
    ...createProductDraft(),
    name: 'Test product',
    category: 'Custom category',
    purchasePrice: '10.25',
    sellingPrice: '15.50',
    ...overrides,
  };
}

function pipe(overrides = {}) {
  return draft({
    name: 'PVC pipe',
    primaryUnit: 'piece',
    secondaryUnit: 'metre',
    secondaryQuantity: '6',
    secondarySellingPrice: '4.75',
    trackingMode: 'separate',
    ...overrides,
  });
}

test('a new local inventory contains no seeded products or opening movements', async (t) => {
  const db = await database(t);
  assert.deepEqual(await listProducts(db), []);
  assert.deepEqual(await listCategories(db), []);
  assert.equal(
    (await db.getAllAsync('SELECT * FROM opening_balances')).length,
    0,
  );
  assert.equal(
    (await db.getAllAsync('SELECT * FROM stock_movements')).length,
    0,
  );
});

test('a product saves with zero stock, null identifiers and no artificial movements', async (t) => {
  const db = await database(t);
  const id = await saveProduct(db, draft());
  assert.match(id, /^[a-f0-9]{32}$/);
  const product = await db.getFirstAsync(
    'SELECT * FROM products WHERE id = ?',
    [id],
  );
  assert.equal(product.sku, null);
  assert.equal(product.barcode, null);
  assert.equal(product.brand, null);
  assert.equal(product.description, null);
  assert.equal(product.purchase_price_minor, '1025');
  assert.equal(product.selling_price_minor, '1550');
  assert.equal((await listProducts(db))[0].stock, '0');
  assert.equal(
    (await db.getAllAsync('SELECT * FROM opening_balances')).length,
    1,
  );
  assert.equal(
    (await db.getAllAsync('SELECT * FROM stock_movements')).length,
    0,
  );
  assert.equal((await db.getAllAsync('SELECT * FROM cut_pieces')).length, 0);
  assert.deepEqual(await listCategories(db), ['Custom category']);
  assert.deepEqual(productFeatureFlags, {
    skuInput: false,
    barcodeInput: false,
  });
});

test('decimal opening stock and paise prices persist exactly for measurable units', async (t) => {
  const db = await database(t);
  await saveProduct(
    db,
    draft({
      name: 'Sand',
      primaryUnit: 'cbm',
      openingStock: '12.375',
      purchasePrice: '0.10',
      sellingPrice: '0.20',
      brand: ' Local ',
      description: ' Fine sand ',
    }),
  );
  const product = await db.getFirstAsync('SELECT * FROM products');
  assert.equal(product.purchase_price_minor, '10');
  assert.equal(product.selling_price_minor, '20');
  assert.equal(product.brand, 'Local');
  assert.equal(product.description, 'Fine sand');
  assert.equal((await listProducts(db))[0].stock, '12.375');
  const movement = await db.getFirstAsync('SELECT * FROM stock_movements');
  assert.equal(movement.quantity, '12.375');
  assert.equal(movement.unit_code, 'cbm');
});

test('two equal-length cut pieces have distinct records, IDs and opening movements', async (t) => {
  const db = await database(t);
  const id = await saveProduct(
    db,
    pipe({ openingStock: '2', cutPieces: ['1.25', '1.25'] }),
  );
  const pieces = await db.getAllAsync(
    'SELECT * FROM cut_pieces WHERE product_id = ?',
    [id],
  );
  assert.equal(pieces.length, 2);
  assert.notEqual(pieces[0].id, pieces[1].id);
  assert.deepEqual(
    pieces.map((piece) => piece.quantity),
    ['1.25', '1.25'],
  );
  const balances = await db.getAllAsync(
    'SELECT * FROM opening_balances WHERE product_id = ?',
    [id],
  );
  assert.equal(
    balances.find((balance) => balance.unit_code === 'piece').quantity,
    '2',
  );
  assert.equal(
    balances.find((balance) => balance.unit_code === 'metre').quantity,
    '14.5',
  );
  const movements = await db.getAllAsync(
    'SELECT * FROM stock_movements WHERE product_id = ?',
    [id],
  );
  assert.equal(movements.length, 3);
  for (const piece of pieces) {
    const movement = movements.find((item) => item.cut_piece_id === piece.id);
    assert.equal(movement.quantity, '1.25');
    assert.equal(movement.unit_code, 'metre');
  }
  const product = (await listProducts(db))[0];
  assert.equal(product.cutPieceCount, 2);
  assert.equal(product.stock, '14.5');
  assert.equal(product.sellingPriceMinor, '475');
  assert.equal(
    (await db.getFirstAsync('SELECT selling_price_minor FROM products'))
      .selling_price_minor,
    '1550',
  );
});

test('cut-only stock and decimal unit conversions never use floating-point arithmetic', async (t) => {
  const db = await database(t);
  await saveProduct(db, pipe({ cutPieces: ['0.1', '0.2'] }));
  assert.equal((await listProducts(db))[0].stock, '0.3');
  assert.equal(
    (await db.getAllAsync('SELECT * FROM stock_movements')).length,
    2,
  );
  assert.equal(addDecimal('0.1', '0.2'), '0.3');
  assert.equal(multiplyDecimal('0.123456', '0.123456'), '0.015241383936');
  await saveProduct(
    db,
    draft({
      name: 'Measured product',
      primaryUnit: 'kg',
      secondaryUnit: 'g',
      secondaryQuantity: '0.123456',
      secondarySellingPrice: '0',
      openingStock: '0.123456',
    }),
  );
  assert.equal(
    (await listProducts(db)).find(
      (product) => product.name === 'Measured product',
    ).stock,
    '0.015241383936',
  );
  assert.equal(formatPrice('99999999999999'), '₹999999999999.99');
  assert.equal(parseDecimal('0,125', 6), '0.125');
});

test('required fields, unit granularity, prices and cut-piece constraints are validated', () => {
  const invalid = [
    { name: ' ' },
    { category: ' ' },
    { primaryUnit: 'unknown' },
    { openingStock: '1.5' },
    { openingStock: '-1' },
    { openingStock: '1e3' },
    { purchasePrice: '' },
    { sellingPrice: '1.001' },
    { sellingPrice: 'NaN' },
    { primaryUnit: 'kg', openingStock: '0.0000001' },
    {
      primaryUnit: 'kg',
      secondaryUnit: 'piece',
      secondaryQuantity: '1',
      secondarySellingPrice: '1',
      openingStock: '0.5',
    },
    {
      secondaryUnit: 'box',
      secondaryQuantity: '1.5',
      secondarySellingPrice: '1',
    },
    {
      secondaryUnit: 'piece',
      secondaryQuantity: '1',
      secondarySellingPrice: '1',
    },
    {
      secondaryUnit: 'metre',
      secondaryQuantity: '0',
      secondarySellingPrice: '1',
    },
    {
      secondaryUnit: 'metre',
      secondaryQuantity: '6',
      secondarySellingPrice: '',
    },
    { trackingMode: 'combined', cutPieces: ['1'] },
  ];
  for (const values of invalid)
    assert.throws(() => prepareProduct(draft(values)), ProductValidationError);
  assert.throws(
    () => prepareProduct(pipe({ cutPieces: ['0'] })),
    ProductValidationError,
  );
  assert.throws(
    () => prepareProduct(pipe({ cutPieces: ['6'] })),
    ProductValidationError,
  );
  assert.throws(
    () => prepareProduct(pipe({ cutPieces: ['-1'] })),
    ProductValidationError,
  );
  assert.equal(
    prepareProduct(
      draft({ openingStock: '', purchasePrice: '0', sellingPrice: '0' }),
    ).openingStock,
    '0',
  );
  assert.equal(
    prepareProduct(
      draft({
        primaryUnit: 'kg',
        secondaryUnit: 'piece',
        secondaryQuantity: '2',
        secondarySellingPrice: '1',
        openingStock: '0.5',
      }),
    ).secondaryBalance,
    '1',
  );
});

test('tracking suggestions can be overridden in either direction', () => {
  assert.equal(suggestTracking('cbm', ''), 'combined');
  assert.equal(suggestTracking('piece', 'metre'), 'separate');
  assert.equal(suggestTracking('metre', ''), 'separate');
  assert.equal(
    prepareProduct(pipe({ trackingMode: 'combined' })).trackingMode,
    'combined',
  );
  const sand = prepareProduct(
    draft({ primaryUnit: 'cbm', trackingMode: 'separate', cutPieces: ['0.5'] }),
  );
  assert.equal(sand.trackingMode, 'separate');
  assert.equal(sand.primaryBalance, '0.5');
});

test('optional SKU/barcode stay unique internally and categories are reused', async (t) => {
  const db = await database(t);
  const first = await saveProduct(
    db,
    draft({ sku: ' part-01 ', barcode: '001234' }),
  );
  const second = await saveProduct(
    db,
    draft({ category: ' custom CATEGORY ' }),
  );
  const third = await saveProduct(db, draft());
  assert.notEqual(first, second);
  assert.notEqual(second, third);
  assert.equal((await listCategories(db)).length, 1);
  const product = await db.getFirstAsync(
    'SELECT * FROM products WHERE id = ?',
    [first],
  );
  assert.equal(product.sku, 'PART-01');
  assert.equal(product.barcode, '001234');
  await assert.rejects(
    saveProduct(
      db,
      draft({ category: 'Rolled back category', sku: 'part-01' }),
    ),
    (error) => error instanceof ProductValidationError && !!error.fields.sku,
  );
  await assert.rejects(
    saveProduct(db, draft({ barcode: '001234' })),
    (error) =>
      error instanceof ProductValidationError && !!error.fields.barcode,
  );
  await assert.rejects(
    db.runAsync('UPDATE products SET sku = ? WHERE id = ?', [
      'part-01',
      second,
    ]),
    /UNIQUE/,
  );
  await assert.rejects(
    db.runAsync('UPDATE products SET barcode = ? WHERE id = ?', [
      '001234',
      second,
    ]),
    /UNIQUE/,
  );
  assert.deepEqual(await listCategories(db), ['Custom category']);
  assert.equal((await listProducts(db)).length, 3);
});

test('a failure on the second cut movement rolls back the entire product save', async (t) => {
  const db = await database(t);
  await db.execAsync(`
    CREATE TRIGGER fail_second_piece BEFORE INSERT ON stock_movements
    WHEN NEW.cut_piece_id IS NOT NULL AND (SELECT COUNT(*) FROM stock_movements) = 2
    BEGIN SELECT RAISE(ABORT, 'injected movement failure'); END;
  `);
  const input = pipe({ openingStock: '1', cutPieces: ['1.5', '1.5'] });
  await assert.rejects(saveProduct(db, input), /injected movement failure/);
  for (const table of [
    'products',
    'categories',
    'opening_balances',
    'stock_balances',
    'cut_pieces',
    'stock_movements',
  ]) {
    assert.equal(
      (await db.getAllAsync(`SELECT * FROM ${table}`)).length,
      0,
      `${table} should roll back`,
    );
  }
  await db.execAsync('DROP TRIGGER fail_second_piece');
  await saveProduct(db, input);
  assert.equal((await listProducts(db)).length, 1);
  assert.equal((await db.getAllAsync('PRAGMA foreign_key_check')).length, 0);
  await assert.rejects(
    db.runAsync('INSERT INTO opening_balances VALUES (?, ?, ?)', [
      'missing-product',
      'piece',
      '0',
    ]),
    /FOREIGN KEY/,
  );
});

test('schema initialization preserves existing data and rejects newer schemas', async (t) => {
  const db = await database(t);
  await saveProduct(db, draft());
  await initializeProductDatabase(db);
  assert.equal((await listProducts(db)).length, 1);
  await db.execAsync('PRAGMA user_version = 5');
  await assert.rejects(
    initializeProductDatabase(db),
    /Unsupported product database version/,
  );
});

test('100 purchase with 10% markup gives 110 selling and 10 profit; direct 110 gives 10% markup', () => {
  const byMarkup = calculatePricing('100', 'markup', '10');
  assert.equal(byMarkup.sellingPrice, '110.00');
  assert.equal(byMarkup.profit, '10.00');
  assert.equal(byMarkup.markup, '10');
  const bySelling = calculatePricing('100', 'sellingPrice', '110');
  assert.equal(bySelling.markup, '10.00');
  assert.equal(bySelling.profit, '10.00');
  assert.equal(
    prepareProduct(
      draft({ purchasePrice: '100', sellingPrice: byMarkup.sellingPrice }),
    ).sellingPriceMinor,
    '11000',
  );
});

test('purchase changes follow the last edited source without feeding back rounded values', () => {
  assert.equal(calculatePricing('200', 'markup', '10').sellingPrice, '220.00');
  const direct = calculatePricing('200', 'sellingPrice', '110');
  assert.equal(direct.sellingPrice, '110');
  assert.equal(direct.markup, '-45.00');
  assert.equal(direct.profit, '-90.00');
  assert.equal(calculatePricing('0.01', 'markup', '50').sellingPrice, '0.02');
  assert.equal(calculatePricing('1.00', 'markup', '50').sellingPrice, '1.50');
  assert.equal(calculatePricing('100', 'markup', '-10').sellingPrice, '90.00');
  assert.equal(calculatePricing('100', 'markup', '-10').profit, '-10.00');
  assert.equal(calculatePricing('100', 'markup', '-100').sellingPrice, '0.00');
});

test('secondary default divides primary selling price; an override survives changes until cleared', () => {
  assert.equal(resolveSecondaryPrice('', '110', '10', false), '11.00');
  assert.equal(resolveSecondaryPrice('12.34', '110', '10', false), '12.34');
  assert.equal(resolveSecondaryPrice('12.34', '220', '20', false), '12.34');
  assert.equal(resolveSecondaryPrice('', '220', '20', false), '11.00');
  assert.equal(resolveSecondaryPrice('', '110', '20', false), '5.50');
  assert.equal(resolveSecondaryPrice('0', '110', '10', false), '0');
  assert.equal(resolveSecondaryPrice('', '100', '3', true), '33.33');
  assert.equal(resolveSecondaryPrice('', '0.01', '2', true), '0.01');
  assert.equal(resolveSecondaryPrice('', '110', '0.125', false), '880.00');
  const product = prepareProduct(
    draft({
      primaryUnit: 'bag',
      purchasePrice: '100',
      sellingPrice: '110',
      secondaryUnit: 'kg',
      secondaryQuantity: '10',
      secondarySellingPrice: resolveSecondaryPrice('', '110', '10', false),
    }),
  );
  assert.equal(product.secondarySellingPriceMinor, '1100');
});

test('empty, zero and invalid prices never produce NaN/Infinity or divide by zero', () => {
  assert.equal(calculatePricing('', 'markup', '10').sellingPrice, '');
  assert.equal(calculatePricing('100', 'markup', '').sellingPrice, '');
  assert.equal(calculatePricing('100', 'sellingPrice', '').markup, '');
  assert.equal(calculatePricing('0', 'sellingPrice', '110').markup, '');
  assert.equal(calculatePricing('0', 'sellingPrice', '110').zeroPurchase, true);
  assert.equal(calculatePricing('100', 'sellingPrice', '').zeroPurchase, false);
  assert.equal(calculatePricing('0', 'sellingPrice', '110').profit, '110.00');
  assert.equal(calculatePricing('0', 'markup', '10').sellingPrice, '0.00');
  assert.equal(calculatePricing('', 'sellingPrice', '110').sellingPrice, '110');
  assert.equal(calculatePricing('', 'sellingPrice', '110').profit, null);
  for (const rate of ['abc', '1.234', '-100.01']) {
    const result = calculatePricing('100', 'markup', rate);
    assert.ok(result.markupError);
    assert.equal(result.sellingPrice, '');
    assert.equal(result.profit, null);
  }
  for (const quantity of ['', '0', '-1', 'bad'])
    assert.equal(resolveSecondaryPrice('', '110', quantity, false), '');
  assert.equal(resolveSecondaryPrice('', '110', '0.5', true), '');
});

test('manual prices retain the existing two-place validation and exact large-price arithmetic', () => {
  const manual = calculatePricing('100', 'sellingPrice', '110.001');
  assert.equal(manual.sellingPrice, '110.001');
  assert.equal(manual.markup, '');
  assert.throws(
    () => prepareProduct(draft({ sellingPrice: manual.sellingPrice })),
    ProductValidationError,
  );
  assert.throws(
    () =>
      prepareProduct(
        pipe({
          secondarySellingPrice: resolveSecondaryPrice(
            '11.001',
            '110',
            '10',
            false,
          ),
        }),
      ),
    ProductValidationError,
  );
  const large = calculatePricing('999999999999.99', 'markup', '-10');
  assert.equal(large.sellingPrice, '899999999999.99');
  assert.equal(large.profit, '-100000000000.00');
});
