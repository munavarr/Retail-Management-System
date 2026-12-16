export type Unit = Readonly<{
  code: string;
  name: string;
  symbol: string;
  kind: 'countable' | 'measurable';
  dimension?: 'length' | 'mass' | 'volume' | 'area';
}>;

export const units: readonly Unit[] = [
  { code: 'piece', name: 'Piece', symbol: 'pcs', kind: 'countable' },
  { code: 'pair', name: 'Pair', symbol: 'pairs', kind: 'countable' },
  { code: 'pack', name: 'Pack', symbol: 'packs', kind: 'countable' },
  { code: 'box', name: 'Box', symbol: 'boxes', kind: 'countable' },
  { code: 'bag', name: 'Bag', symbol: 'bags', kind: 'countable' },
  { code: 'sack', name: 'Sack', symbol: 'sacks', kind: 'countable' },
  { code: 'bottle', name: 'Bottle', symbol: 'bottles', kind: 'countable' },
  { code: 'roll', name: 'Roll', symbol: 'rolls', kind: 'countable' },
  { code: 'sheet', name: 'Sheet', symbol: 'sheets', kind: 'countable' },
  {
    code: 'kg',
    name: 'Kilogram',
    symbol: 'kg',
    kind: 'measurable',
    dimension: 'mass',
  },
  {
    code: 'g',
    name: 'Gram',
    symbol: 'g',
    kind: 'measurable',
    dimension: 'mass',
  },
  {
    code: 'tonne',
    name: 'Tonne',
    symbol: 't',
    kind: 'measurable',
    dimension: 'mass',
  },
  {
    code: 'litre',
    name: 'Litre',
    symbol: 'L',
    kind: 'measurable',
    dimension: 'volume',
  },
  {
    code: 'ml',
    name: 'Millilitre',
    symbol: 'mL',
    kind: 'measurable',
    dimension: 'volume',
  },
  {
    code: 'metre',
    name: 'Metre',
    symbol: 'm',
    kind: 'measurable',
    dimension: 'length',
  },
  {
    code: 'cm',
    name: 'Centimetre',
    symbol: 'cm',
    kind: 'measurable',
    dimension: 'length',
  },
  {
    code: 'foot',
    name: 'Foot',
    symbol: 'ft',
    kind: 'measurable',
    dimension: 'length',
  },
  {
    code: 'sqm',
    name: 'Square metre',
    symbol: 'm²',
    kind: 'measurable',
    dimension: 'area',
  },
  {
    code: 'sqft',
    name: 'Square foot',
    symbol: 'ft²',
    kind: 'measurable',
    dimension: 'area',
  },
  {
    code: 'cbm',
    name: 'Cubic metre',
    symbol: 'm³',
    kind: 'measurable',
    dimension: 'volume',
  },
  {
    code: 'cft',
    name: 'Cubic foot',
    symbol: 'ft³',
    kind: 'measurable',
    dimension: 'volume',
  },
];

export function findUnit(code: string): Unit | undefined {
  return units.find((unit) => unit.code === code);
}

export const defaultCategories = [
  'Hardware',
  'Grocery',
  'Stationery',
  'Electrical',
  'Building materials',
] as const;

// Only the inputs are gated. Storage and uniqueness are always supported.
export const productFeatureFlags = {
  skuInput: false,
  barcodeInput: false,
};
