import { multiplyDecimal, parseDecimal, priceToMinor } from './decimal.ts';

export type PriceSource = 'markup' | 'sellingPrice';

// Round calculated prices to paise and calculated percentages to two places.
// Keep the edited source intact so rounded derived values never feed back into it.
function roundedDivide(numerator: bigint, denominator: bigint): bigint {
  const sign = numerator < 0n ? -1n : 1n;
  const absolute = numerator * sign;
  return sign * ((absolute + denominator / 2n) / denominator);
}

export function calculateLineTotal(
  quantity: string,
  unitPriceMinor: string,
): string {
  const [whole = '0', fraction = ''] = multiplyDecimal(
    quantity,
    unitPriceMinor,
  ).split('.');
  return roundedDivide(
    BigInt(whole + fraction),
    10n ** BigInt(fraction.length),
  ).toString();
}

function twoPlaces(value: bigint): string {
  const digits = (value < 0n ? -value : value).toString().padStart(3, '0');
  return `${value < 0n ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

function minor(input: string): bigint | null {
  try {
    return BigInt(priceToMinor(input));
  } catch {
    return null;
  }
}

function markupBasisPoints(input: string): bigint {
  const value = input.trim();
  const negative = value.startsWith('-');
  const amount = BigInt(priceToMinor(negative ? value.slice(1) : value));
  const signed = negative ? -amount : amount;
  if (signed < -10000n) throw new Error('Markup cannot be less than -100%.');
  return signed;
}

export function calculatePricing(
  purchasePrice: string,
  source: PriceSource,
  input: string,
) {
  const purchase = minor(purchasePrice);
  let sellingPrice = source === 'sellingPrice' ? input : '';
  let markup = source === 'markup' ? input : '';
  let markupError: string | undefined;
  if (source === 'markup' && input.trim()) {
    try {
      const rate = markupBasisPoints(input);
      if (purchase !== null)
        sellingPrice = twoPlaces(
          roundedDivide(purchase * (10000n + rate), 10000n),
        );
    } catch (error) {
      markupError =
        error instanceof Error ? error.message : 'Check the markup percentage.';
    }
  }
  const selling = minor(sellingPrice);
  if (
    source === 'sellingPrice' &&
    purchase !== null &&
    purchase > 0n &&
    selling !== null
  ) {
    markup = twoPlaces(roundedDivide((selling - purchase) * 10000n, purchase));
  }
  return {
    sellingPrice,
    markup,
    markupError,
    zeroPurchase: purchase === 0n,
    profit:
      purchase !== null && selling !== null
        ? twoPlaces(selling - purchase)
        : null,
  };
}

function secondaryPrice(
  sellingPrice: string,
  quantity: string,
  countable: boolean,
): string {
  const selling = minor(sellingPrice);
  if (selling === null) return '';
  try {
    const parsed = parseDecimal(quantity, countable ? 0 : 6);
    const [whole = '0', fraction = ''] = parsed.split('.');
    const coefficient = BigInt(whole + fraction);
    if (coefficient === 0n) return '';
    return twoPlaces(
      roundedDivide(selling * 10n ** BigInt(fraction.length), coefficient),
    );
  } catch {
    return '';
  }
}

export function resolveSecondaryPrice(
  override: string,
  sellingPrice: string,
  quantity: string,
  countable: boolean,
): string {
  return override.trim()
    ? override
    : secondaryPrice(sellingPrice, quantity, countable);
}
