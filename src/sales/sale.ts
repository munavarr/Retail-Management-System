import { findUnit } from '../products/catalog.ts';
import {
  addDecimal,
  compareDecimal,
  divideDecimalFloor,
  multiplyDecimal,
  parseDecimal,
  subtractDecimal,
} from '../products/decimal.ts';
import { calculateLineTotal } from '../products/pricing.ts';
import type { TrackingMode } from '../products/product.ts';

export type SaleProduct = {
  id: string;
  name: string;
  category: string;
  sku: string | null;
  barcode: string | null;
  primaryUnit: string;
  sellingPriceMinor: string;
  secondaryUnit: string | null;
  secondaryQuantity: string | null;
  secondarySellingPriceMinor: string | null;
  trackingMode: TrackingMode;
  primaryStock: string;
  secondaryStock: string | null;
  pieces: { id: string; quantity: string }[];
};

export type SaleMode = 'complete' | 'quantity';
export type SaleSource = 'stock' | 'full' | 'piece';
export type SaleLine = {
  id: string;
  productId: string;
  mode: SaleMode;
  source: SaleSource;
  pieceId: string | null;
  quantity: string;
};

export type PreparedSaleLine = SaleLine & {
  productName: string;
  sku: string | null;
  unit: string;
  unitPriceMinor: string;
  totalMinor: string;
  stockUnit: string;
  stockDeduction: string;
  remainder: string;
  fullItemQuantity: string | null;
  stockBefore: string;
  stockAfter: string;
  opening: {
    unit: string;
    count: string;
    fullBefore: string;
    fullAfter: string;
    looseBefore: string;
    looseAfter: string;
  } | null;
};

export class SaleValidationError extends Error {
  readonly lineId?: string;

  constructor(message: string, lineId?: string) {
    super(message);
    this.name = 'SaleValidationError';
    this.lineId = lineId;
  }
}

export function filterSaleProducts(
  products: readonly SaleProduct[],
  query: string,
): SaleProduct[] {
  const search = query.trim().toLowerCase();
  return products.filter(
    (product) =>
      !search ||
      [product.name, product.sku, product.barcode].some((value) =>
        value?.toLowerCase().includes(search),
      ),
  );
}

export function saleModes(product: SaleProduct): SaleMode[] {
  if (product.secondaryUnit) return ['complete', 'quantity'];
  return findUnit(product.primaryUnit)?.kind === 'countable'
    ? ['complete']
    : ['quantity'];
}

export function saleEntryFields(product: SaleProduct, available = product) {
  const modes = saleModes(product);
  return {
    stock:
      modes.includes('complete') &&
      (!modes.includes('quantity') ||
        compareDecimal(available.primaryStock, '0') > 0),
    quantity: modes.includes('quantity'),
  };
}

export function saleSelectionKey(
  line: Pick<SaleLine, 'productId' | 'mode' | 'source' | 'pieceId'>,
): string {
  return JSON.stringify([line.productId, line.mode, line.source, line.pieceId]);
}

export function canAddSaleProduct(
  product: SaleProduct,
  cart: readonly SaleLine[],
): boolean {
  const used = new Set(cart.map(saleSelectionKey));
  return saleModes(product).some((mode) =>
    saleSources(product, mode).some(
      (source) =>
        compareDecimal(source.available, '0') > 0 &&
        !used.has(
          saleSelectionKey({
            productId: product.id,
            mode,
            source: source.source,
            pieceId: source.pieceId,
          }),
        ),
    ),
  );
}

export function saleUnit(product: SaleProduct, mode: SaleMode): string {
  return mode === 'quantity'
    ? (product.secondaryUnit ?? product.primaryUnit)
    : product.primaryUnit;
}

export function salePrice(product: SaleProduct, mode: SaleMode): string {
  return mode === 'quantity'
    ? (product.secondarySellingPriceMinor ?? product.sellingPriceMinor)
    : product.sellingPriceMinor;
}

// The picker has two inputs, but a finalized line always has one sale type.
export function resolveSaleEntry(
  product: SaleProduct,
  input: { stock: string; quantity: string },
): { mode: SaleMode; quantity: string } {
  const stock = parseDecimal(
    input.stock.trim() || '0',
    findUnit(product.primaryUnit)?.kind === 'countable' ? 0 : 6,
  );
  const quantity = parseDecimal(
    input.quantity.trim() || '0',
    findUnit(saleUnit(product, 'quantity'))?.kind === 'countable' ? 0 : 6,
  );
  if (stock !== '0' && quantity !== '0')
    throw new SaleValidationError('Enter Stock or Quantity, not both.');
  if (stock === '0' && quantity === '0')
    throw new SaleValidationError('Enter an amount greater than zero.');
  const mode = stock !== '0' ? 'complete' : 'quantity';
  if (!saleModes(product).includes(mode))
    throw new SaleValidationError(
      'Use the selling unit configured for this product.',
    );
  const amount = mode === 'complete' ? stock : quantity;
  return { mode, quantity: amount };
}

export function searchCutPieces<T extends { id: string; quantity: string }>(
  pieces: readonly T[],
  search: string,
): T[] {
  const limit = search.trim() ? parseDecimal(search, 6) : null;
  return pieces
    .filter(
      (piece) =>
        piece.quantity !== '0' &&
        (limit === null || compareDecimal(piece.quantity, limit) <= 0),
    )
    .sort((a, b) =>
      limit === null ? 0 : compareDecimal(b.quantity, a.quantity),
    );
}

// Source availability is computed after reserving the other cart lines.
// A full-source line opens one item; its remainder becomes selectable after save.
export function saleSources(product: SaleProduct, mode: SaleMode) {
  const sources: {
    source: SaleSource;
    pieceId: string | null;
    available: string;
  }[] = [];
  if (mode === 'complete') {
    return [
      {
        source: 'stock' as const,
        pieceId: null,
        available: product.primaryStock,
      },
    ];
  }
  if (product.trackingMode === 'separate') {
    if (product.secondaryUnit && product.secondaryQuantity) {
      sources.push({
        source: 'full',
        pieceId: null,
        available:
          compareDecimal(product.primaryStock, '1') >= 0
            ? product.secondaryQuantity
            : '0',
      });
    } else {
      sources.push({
        source: 'stock',
        pieceId: null,
        available: subtractDecimal(
          product.primaryStock,
          product.pieces.reduce(
            (sum, piece) => addDecimal(sum, piece.quantity),
            '0',
          ),
        ),
      });
    }
    sources.push(
      ...product.pieces.map((piece) => ({
        source: 'piece' as const,
        pieceId: piece.id,
        available: piece.quantity,
      })),
    );
  } else {
    sources.push({
      source: 'stock',
      pieceId: null,
      available: product.secondaryStock ?? product.primaryStock,
    });
  }
  return sources;
}

// Remainders from full items are not selectable until this sale is saved.
export function availableSaleQuantity(
  product: SaleProduct,
  mode: SaleMode,
): string {
  return saleSources(product, mode).reduce(
    (total, source) =>
      addDecimal(
        total,
        source.source === 'full'
          ? multiplyDecimal(
              divideDecimalFloor(product.primaryStock, '1', 0),
              source.available,
            )
          : source.available,
      ),
    '0',
  );
}

// This same pure calculation drives cart edits, source choices, and save-time
// validation. It never consumes the caller's inventory or combines cut pieces.
export function prepareSale(
  products: readonly SaleProduct[],
  cart: readonly SaleLine[],
) {
  const remaining = products.map((product) => ({
    ...product,
    pieces: product.pieces.map((piece) => ({ ...piece })),
  }));
  const byId = new Map(remaining.map((product) => [product.id, product]));
  const ids = new Set<string>();
  const selections = new Set<string>();
  const lines: PreparedSaleLine[] = [];
  let total = 0n;

  for (const line of cart) {
    const product = byId.get(line.productId);
    function invalid(message: string): never {
      throw new SaleValidationError(
        `${product?.name ?? 'Product'}: ${message}`,
        line.id,
      );
    }
    if (!product) invalid('This product is no longer available.');
    if (!line.id || ids.has(line.id))
      invalid('Each cart line needs a unique ID.');
    ids.add(line.id);
    if (!saleModes(product).includes(line.mode))
      invalid('Choose a valid sale type.');
    const unit = saleUnit(product, line.mode);
    let quantity: string;
    try {
      quantity = parseDecimal(
        line.quantity,
        findUnit(unit)?.kind === 'countable' ? 0 : 6,
      );
    } catch (error) {
      invalid(error instanceof Error ? error.message : 'Check the quantity.');
    }
    if (quantity === '0') invalid('Enter a quantity greater than zero.');
    const source = saleSources(product, line.mode).find(
      (item) => item.source === line.source && item.pieceId === line.pieceId,
    );
    if (!source) invalid('Choose an available stock source.');
    const selection = saleSelectionKey(line);
    if (selections.has(selection))
      invalid(
        'This sale type and source is already added. Edit the existing sale item to change its amount.',
      );
    selections.add(selection);
    if (compareDecimal(quantity, source.available) > 0)
      invalid(
        `Only ${source.available} ${findUnit(unit)?.symbol ?? unit} is available from this source after other cart items.`,
      );

    let stockUnit = unit;
    let stockDeduction = quantity;
    let remainder = '0';
    let stockBefore = source.available;
    let stockAfter = subtractDecimal(stockBefore, quantity);
    let opening: PreparedSaleLine['opening'] = null;
    if (line.source === 'piece') {
      const piece = product.pieces.find((item) => item.id === line.pieceId);
      if (!piece) invalid('Choose an existing cut piece.');
      piece.quantity = subtractDecimal(piece.quantity, quantity);
    }
    if (
      product.secondaryUnit &&
      product.secondaryQuantity &&
      product.secondaryStock !== null
    ) {
      const secondaryUsed =
        line.mode === 'complete'
          ? multiplyDecimal(quantity, product.secondaryQuantity)
          : quantity;
      if (compareDecimal(secondaryUsed, product.secondaryStock) > 0)
        invalid('There is not enough remaining stock.');
      product.secondaryStock = subtractDecimal(
        product.secondaryStock,
        secondaryUsed,
      );
      if (line.mode === 'complete') {
        product.primaryStock = subtractDecimal(product.primaryStock, quantity);
      } else if (product.trackingMode === 'combined') {
        // Preserve the actual complete balance. Existing loose stock is used
        // first, even when corrections have left more than one item's worth.
        const looseBefore = subtractDecimal(
          addDecimal(product.secondaryStock, secondaryUsed),
          multiplyDecimal(product.primaryStock, product.secondaryQuantity),
        );
        stockBefore = looseBefore;
        if (compareDecimal(quantity, looseBefore) > 0) {
          const needed = subtractDecimal(quantity, looseBefore);
          let count = divideDecimalFloor(needed, product.secondaryQuantity, 0);
          if (
            compareDecimal(
              multiplyDecimal(count, product.secondaryQuantity),
              needed,
            ) < 0
          )
            count = addDecimal(count, '1');
          const fullBefore = product.primaryStock;
          product.primaryStock = subtractDecimal(fullBefore, count);
          stockBefore = addDecimal(
            looseBefore,
            multiplyDecimal(count, product.secondaryQuantity),
          );
          opening = {
            unit: product.primaryUnit,
            count,
            fullBefore,
            fullAfter: product.primaryStock,
            looseBefore,
            looseAfter: stockBefore,
          };
        }
        stockAfter = subtractDecimal(stockBefore, quantity);
      } else if (line.source === 'full') {
        stockBefore = product.primaryStock;
        product.primaryStock = subtractDecimal(product.primaryStock, '1');
        stockAfter = product.primaryStock;
        stockUnit = product.primaryUnit;
        stockDeduction = '1';
        remainder = subtractDecimal(product.secondaryQuantity, quantity);
      }
    } else {
      product.primaryStock = subtractDecimal(product.primaryStock, quantity);
    }
    const unitPriceMinor = salePrice(product, line.mode);
    const totalMinor = calculateLineTotal(quantity, unitPriceMinor);
    total += BigInt(totalMinor);
    lines.push({
      ...line,
      quantity,
      productName: product.name,
      sku: product.sku,
      unit,
      unitPriceMinor,
      totalMinor,
      stockUnit,
      stockDeduction,
      remainder,
      fullItemQuantity: product.secondaryQuantity,
      stockBefore,
      stockAfter,
      opening,
    });
  }
  return { lines, totalMinor: total.toString(), remaining };
}

export const paymentMethods = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
] as const;
export type PaymentMethod = (typeof paymentMethods)[number]['value'];
export type SaleDetails = {
  customerName: string;
  paymentMethod: PaymentMethod;
};
