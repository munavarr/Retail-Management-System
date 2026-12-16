import { findUnit } from './catalog.ts';
import {
  addDecimal,
  compareDecimal,
  multiplyDecimal,
  parseDecimal,
  priceToMinor,
} from './decimal.ts';

export type TrackingMode = 'combined' | 'separate';

export type ProductDraft = {
  name: string;
  category: string;
  brand: string;
  description: string;
  sku: string;
  barcode: string;
  primaryUnit: string;
  purchasePrice: string;
  sellingPrice: string;
  secondaryUnit: string;
  secondaryQuantity: string;
  secondarySellingPrice: string;
  openingStock: string;
  trackingMode: TrackingMode;
  cutPieces: readonly string[];
};

export type ProductField = keyof ProductDraft | `cutPiece.${number}`;
export type ProductErrors = Partial<Record<ProductField, string>>;

export class ProductValidationError extends Error {
  readonly fields: ProductErrors;

  constructor(fields: ProductErrors) {
    super(Object.values(fields)[0] ?? 'Check the product details.');
    this.name = 'ProductValidationError';
    this.fields = fields;
  }
}

export function suggestTracking(
  primaryUnit: string,
  secondaryUnit: string,
): TrackingMode {
  const unit = findUnit(secondaryUnit || primaryUnit);
  return unit?.dimension === 'length' ? 'separate' : 'combined';
}

export function createProductDraft(): ProductDraft {
  return {
    name: '',
    category: '',
    brand: '',
    description: '',
    sku: '',
    barcode: '',
    primaryUnit: 'piece',
    purchasePrice: '',
    sellingPrice: '',
    secondaryUnit: '',
    secondaryQuantity: '',
    secondarySellingPrice: '',
    openingStock: '0',
    trackingMode: 'combined',
    cutPieces: [],
  };
}

// Validate again at the persistence boundary, including fields hidden by flags.
export function prepareProduct(draft: ProductDraft) {
  const errors: ProductErrors = {};
  function read<T>(field: ProductField, action: () => T, fallback: T): T {
    try {
      return action();
    } catch (error) {
      errors[field] =
        error instanceof Error ? error.message : 'Check this value.';
      return fallback;
    }
  }
  function text(
    field: keyof ProductDraft,
    value: string,
    limit: number,
    required = false,
  ) {
    const result = value.trim();
    if (required && !result) errors[field] = 'This field is required.';
    else if (result.length > limit)
      errors[field] = `Use at most ${limit} characters.`;
    return result;
  }

  const name = text('name', draft.name, 160, true);
  const category = text('category', draft.category.normalize('NFKC'), 80, true);
  const brand = text('brand', draft.brand, 120) || null;
  const description = text('description', draft.description, 2000) || null;
  const sku = text('sku', draft.sku, 64).toUpperCase() || null;
  const barcode = text('barcode', draft.barcode, 128) || null;
  const primary = findUnit(draft.primaryUnit);
  const secondary = draft.secondaryUnit ? findUnit(draft.secondaryUnit) : null;
  if (!primary) errors.primaryUnit = 'Choose a unit from the catalog.';
  if (draft.secondaryUnit && !secondary)
    errors.secondaryUnit = 'Choose a unit from the catalog.';
  if (primary && secondary?.code === primary.code)
    errors.secondaryUnit = 'Choose a different secondary unit.';
  if (draft.trackingMode !== 'combined' && draft.trackingMode !== 'separate')
    errors.trackingMode = 'Choose how to track stock.';

  const purchasePriceMinor = read(
    'purchasePrice',
    () => priceToMinor(draft.purchasePrice),
    '0',
  );
  const sellingPriceMinor = read(
    'sellingPrice',
    () => priceToMinor(draft.sellingPrice),
    '0',
  );
  const openingStock = read(
    'openingStock',
    () =>
      parseDecimal(
        draft.openingStock.trim() || '0',
        primary?.kind === 'countable' ? 0 : 6,
      ),
    '0',
  );
  const secondaryQuantity = secondary
    ? read(
        'secondaryQuantity',
        () => {
          const quantity = parseDecimal(
            draft.secondaryQuantity,
            secondary.kind === 'countable' ? 0 : 6,
          );
          if (quantity === '0')
            throw new Error(
              'Quantity per complete item must be greater than zero.',
            );
          return quantity;
        },
        '0',
      )
    : null;
  const secondarySellingPriceMinor = secondary
    ? read(
        'secondarySellingPrice',
        () => priceToMinor(draft.secondarySellingPrice),
        '0',
      )
    : null;
  const cutUnit = secondary ?? primary;
  if (
    draft.cutPieces.length &&
    (draft.trackingMode !== 'separate' || cutUnit?.kind !== 'measurable')
  ) {
    errors.cutPieces =
      'Cut pieces require separate-piece tracking and a measurable unit.';
  }
  const cutPieces = draft.cutPieces.map((value, index) =>
    read(
      `cutPiece.${index}`,
      () => {
        const quantity = parseDecimal(value, 6);
        if (quantity === '0')
          throw new Error('Enter a piece quantity greater than zero.');
        if (
          secondaryQuantity &&
          secondaryQuantity !== '0' &&
          compareDecimal(quantity, secondaryQuantity) >= 0
        ) {
          throw new Error(
            'A cut piece must be smaller than one complete item.',
          );
        }
        return quantity;
      },
      '0',
    ),
  );

  const cutTotal = cutPieces.reduce(addDecimal, '0');
  const secondaryBalance = secondaryQuantity
    ? addDecimal(multiplyDecimal(openingStock, secondaryQuantity), cutTotal)
    : null;
  if (secondary?.kind === 'countable' && secondaryBalance?.includes('.')) {
    errors.openingStock =
      'Opening stock must convert to a whole number of secondary units.';
  }
  if (Object.keys(errors).length) throw new ProductValidationError(errors);
  return {
    name,
    category,
    categoryKey: category.toLowerCase(),
    brand,
    description,
    sku,
    barcode,
    primaryUnit: draft.primaryUnit,
    purchasePriceMinor,
    sellingPriceMinor,
    secondaryUnit: secondary?.code ?? null,
    secondaryQuantity,
    secondarySellingPriceMinor,
    trackingMode: draft.trackingMode,
    openingStock,
    cutPieces,
    cutUnit: cutUnit?.code ?? draft.primaryUnit,
    primaryBalance: secondary
      ? openingStock
      : addDecimal(openingStock, cutTotal),
    secondaryBalance,
  };
}
