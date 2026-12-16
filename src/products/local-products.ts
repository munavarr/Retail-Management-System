import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { SaleLine, SaleDetails } from '../sales/sale.ts';
import { listSaleProducts, listSales, saveSale } from '../sales/sale-store.ts';

import type { ProductDraft } from './product.ts';
import {
  initializeProductDatabase,
  listCategories,
  listProducts,
  saveProduct,
} from './product-store.ts';

let database: Promise<SQLiteDatabase> | undefined;
let pending: Promise<unknown> = Promise.resolve();

async function openProducts(): Promise<SQLiteDatabase> {
  const db = await openDatabaseAsync('retail-products.db', {
    useNewConnection: true,
  });
  try {
    await initializeProductDatabase(db);
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

// No reads or writes can join another operation's non-exclusive transaction.
// A rejected operation releases the queue; opening failures can be retried.
function accessProducts<T>(
  operation: (db: SQLiteDatabase) => Promise<T>,
): Promise<T> {
  const result = pending.then(async () => {
    database ??= openProducts().catch((error: unknown) => {
      database = undefined;
      throw error;
    });
    return operation(await database);
  });
  pending = result.catch(() => undefined);
  return result;
}

export function saveLocalProduct(draft: ProductDraft) {
  return accessProducts((db) => saveProduct(db, draft));
}

export function listLocalProducts() {
  return accessProducts(listProducts);
}

export function listLocalCategories() {
  return accessProducts(listCategories);
}

export function listLocalSaleProducts() {
  return accessProducts(listSaleProducts);
}

export function listLocalSales() {
  return accessProducts(listSales);
}

export function saveLocalSale(cart: readonly SaleLine[], details: SaleDetails) {
  return accessProducts((db) => saveSale(db, cart, details));
}
