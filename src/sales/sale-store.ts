import type { ProductDatabase } from '../products/product-store.ts';
import { multiplyDecimal } from '../products/decimal.ts';
import {
  prepareSale,
  paymentMethods,
  type SaleDetails,
  SaleValidationError,
  type SaleLine,
  type SaleProduct,
} from './sale.ts';

export async function listSaleProducts(
  db: ProductDatabase,
): Promise<SaleProduct[]> {
  const products = await db.getAllAsync<Omit<SaleProduct, 'pieces'>>(`
    SELECT p.id, p.name, c.name AS category, p.sku, p.barcode,
      p.primary_unit AS primaryUnit, p.selling_price_minor AS sellingPriceMinor,
      p.secondary_unit AS secondaryUnit, p.secondary_quantity AS secondaryQuantity,
      p.secondary_selling_price_minor AS secondarySellingPriceMinor,
      p.tracking_mode AS trackingMode, b.quantity AS primaryStock,
      s.quantity AS secondaryStock
    FROM products p JOIN categories c ON c.id = p.category_id
    JOIN stock_balances b ON b.product_id = p.id AND b.unit_code = p.primary_unit
    LEFT JOIN stock_balances s ON s.product_id = p.id AND s.unit_code = p.secondary_unit
    ORDER BY (SELECT COUNT(DISTINCT i.sale_id) FROM sale_items i
      JOIN sales completed ON completed.id = i.sale_id WHERE i.product_id = p.id) DESC,
      p.name COLLATE NOCASE, p.id
  `);
  const pieces = await db.getAllAsync<{
    id: string;
    productId: string;
    quantity: string;
  }>(`
    SELECT id, product_id AS productId, remaining_quantity AS quantity
    FROM cut_pieces WHERE remaining_quantity <> '0' ORDER BY created_at, rowid
  `);
  const byProduct = new Map<string, SaleProduct['pieces']>();
  for (const piece of pieces) {
    const group = byProduct.get(piece.productId) ?? [];
    group.push({ id: piece.id, quantity: piece.quantity });
    byProduct.set(piece.productId, group);
  }
  return products.map((product) => ({
    ...product,
    pieces: byProduct.get(product.id) ?? [],
  }));
}

export type LocalSale = {
  id: string;
  completedAt: string;
  customerName: string | null;
  paymentMethod: string | null;
  totalMinor: string;
  lineCount: number;
  products: string;
};

export function listSales(db: ProductDatabase): Promise<LocalSale[]> {
  return db.getAllAsync<LocalSale>(`
    SELECT s.id, s.completed_at AS completedAt, s.total_minor AS totalMinor, s.customer_name AS customerName, s.payment_method AS paymentMethod,
      (SELECT COUNT(*) FROM sale_items WHERE sale_id = s.id) AS lineCount,
      (SELECT GROUP_CONCAT(product_name, ', ') FROM
        (SELECT product_name FROM sale_items WHERE sale_id = s.id ORDER BY position)
      ) AS products
    FROM sales s ORDER BY s.completed_at DESC, s.rowid DESC
  `);
}

export async function saveSale(
  db: ProductDatabase,
  cart: readonly SaleLine[],
  details: SaleDetails,
): Promise<string> {
  if (!cart.length)
    throw new SaleValidationError('Add at least one item before saving.');
  if (
    !details ||
    !paymentMethods.some((method) => method.value === details.paymentMethod)
  )
    throw new SaleValidationError('Choose a payment method.');
  const customerName = details.customerName.trim();
  if (customerName.length > 160)
    throw new SaleValidationError(
      'Use at most 160 characters for the customer name.',
    );
  const paymentMethod = details.paymentMethod;
  const input = cart.map((line) => ({ ...line }));
  let saleId = '';

  await db.withTransactionAsync(async () => {
    // Read live inventory and revalidate all reservations inside the transaction.
    const sale = prepareSale(await listSaleProducts(db), input);
    const completedAt = new Date().toISOString();
    const row = await db.getFirstAsync<{ id: string }>(
      'INSERT INTO sales (completed_at, total_minor, customer_name, payment_method) VALUES (?, ?, ?, ?) RETURNING id',
      [completedAt, sale.totalMinor, customerName || null, paymentMethod],
    );
    if (!row) throw new Error('Could not save the sale.');
    saleId = row.id;
    for (const [position, line] of sale.lines.entries()) {
      const item = await db.getFirstAsync<{ id: string }>(
        `
        INSERT INTO sale_items (
          sale_id, product_id, position, product_name, sku, mode, source,
          cut_piece_id, quantity, unit_code, unit_price_minor, total_minor, full_item_quantity
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
      `,
        [
          saleId,
          line.productId,
          position,
          line.productName,
          line.sku,
          line.mode,
          line.source,
          line.pieceId,
          line.quantity,
          line.unit,
          line.unitPriceMinor,
          line.totalMinor,
          line.fullItemQuantity,
        ],
      );
      if (!item) throw new Error('Could not save a sale item.');
      if (line.opening) {
        await db.runAsync(
          `
          INSERT INTO stock_movements
            (product_id, kind, unit_code, quantity, sale_item_id, created_at, before_quantity, after_quantity)
          VALUES (?, 'cut', ?, ?, ?, ?, ?, ?)
        `,
          [
            line.productId,
            line.opening.unit,
            `-${line.opening.count}`,
            item.id,
            completedAt,
            line.opening.fullBefore,
            line.opening.fullAfter,
          ],
        );
        await db.runAsync(
          `
          INSERT INTO stock_movements
            (product_id, kind, unit_code, quantity, sale_item_id, created_at, before_quantity, after_quantity)
          VALUES (?, 'cut', ?, ?, ?, ?, ?, ?)
        `,
          [
            line.productId,
            line.unit,
            multiplyDecimal(line.opening.count, line.fullItemQuantity ?? '0'),
            item.id,
            completedAt,
            line.opening.looseBefore,
            line.opening.looseAfter,
          ],
        );
      }
      await db.runAsync(
        `
        INSERT INTO stock_movements
          (product_id, kind, unit_code, quantity, cut_piece_id, sale_item_id, created_at, before_quantity, after_quantity)
        VALUES (?, 'sale', ?, ?, ?, ?, ?, ?, ?)
      `,
        [
          line.productId,
          line.stockUnit,
          `-${line.stockDeduction}`,
          line.pieceId,
          item.id,
          completedAt,
          line.stockBefore,
          line.stockAfter,
        ],
      );

      if (line.remainder !== '0') {
        const piece = await db.getFirstAsync<{ id: string }>(
          `
          INSERT INTO cut_pieces (product_id, unit_code, quantity, remaining_quantity, created_at)
          VALUES (?, ?, ?, ?, ?) RETURNING id
        `,
          [
            line.productId,
            line.unit,
            line.remainder,
            line.remainder,
            completedAt,
          ],
        );
        if (!piece) throw new Error('Could not save the remaining cut piece.');
        await db.runAsync(
          `
          INSERT INTO stock_movements
            (product_id, kind, unit_code, quantity, cut_piece_id, sale_item_id, created_at, before_quantity, after_quantity)
          VALUES (?, 'cut', ?, ?, ?, ?, ?, '0', ?)
        `,
          [
            line.productId,
            line.unit,
            line.remainder,
            piece.id,
            item.id,
            completedAt,
            line.remainder,
          ],
        );
      }
    }

    const changed = new Set(input.map((line) => line.productId));
    for (const product of sale.remaining) {
      if (!changed.has(product.id)) continue;
      await db.runAsync(
        'UPDATE stock_balances SET quantity = ? WHERE product_id = ? AND unit_code = ?',
        [product.primaryStock, product.id, product.primaryUnit],
      );
      if (product.secondaryUnit && product.secondaryStock !== null) {
        await db.runAsync(
          'UPDATE stock_balances SET quantity = ? WHERE product_id = ? AND unit_code = ?',
          [product.secondaryStock, product.id, product.secondaryUnit],
        );
      }
      // Exhausted pieces keep their IDs for sale history and opening movements.
      for (const piece of product.pieces) {
        await db.runAsync(
          'UPDATE cut_pieces SET remaining_quantity = ? WHERE id = ? AND product_id = ?',
          [piece.quantity, piece.id, product.id],
        );
      }
    }
  });
  return saleId;
}
