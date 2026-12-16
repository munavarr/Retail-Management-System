// Decimal strings cross the UI/SQLite boundary without passing through Number.
// BigInt coefficients keep addition and unit conversions exact on Hermes.
function parts(value: string) {
  const [whole = '0', fraction = ''] = value.split('.');
  return { coefficient: BigInt(whole + fraction), scale: fraction.length };
}

function decimal(coefficient: bigint, scale: number): string {
  const digits = coefficient.toString().padStart(scale + 1, '0');
  if (scale === 0) return digits;
  const fraction = digits.slice(-scale).replace(/0+$/, '');
  return digits.slice(0, -scale) + (fraction ? `.${fraction}` : '');
}

export function parseDecimal(input: string, fractionDigits: number): string {
  const value = input.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) {
    throw new Error('Enter a non-negative number without grouping separators.');
  }
  const [whole = '', fraction = ''] = value.split('.');
  if (whole.length > 12)
    throw new Error('Use at most 12 digits before the decimal.');
  if (fraction.length > fractionDigits) {
    throw new Error(
      fractionDigits === 0
        ? 'Use a whole number for this unit.'
        : `Use at most ${fractionDigits} decimal places.`,
    );
  }
  return decimal(BigInt((whole || '0') + fraction), fraction.length);
}

export function addDecimal(left: string, right: string): string {
  const a = parts(left);
  const b = parts(right);
  const scale = Math.max(a.scale, b.scale);
  return decimal(
    a.coefficient * 10n ** BigInt(scale - a.scale) +
      b.coefficient * 10n ** BigInt(scale - b.scale),
    scale,
  );
}

export function multiplyDecimal(left: string, right: string): string {
  const a = parts(left);
  const b = parts(right);
  return decimal(a.coefficient * b.coefficient, a.scale + b.scale);
}

export function compareDecimal(left: string, right: string): number {
  const a = parts(left);
  const b = parts(right);
  const scale = Math.max(a.scale, b.scale);
  const difference =
    a.coefficient * 10n ** BigInt(scale - a.scale) -
    b.coefficient * 10n ** BigInt(scale - b.scale);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

export function subtractDecimal(left: string, right: string): string {
  if (compareDecimal(left, right) < 0)
    throw new Error('Quantity exceeds available stock.');
  const a = parts(left);
  const b = parts(right);
  const scale = Math.max(a.scale, b.scale);
  return decimal(
    a.coefficient * 10n ** BigInt(scale - a.scale) -
      b.coefficient * 10n ** BigInt(scale - b.scale),
    scale,
  );
}

// Combined stock can be sold in either unit. Only expose complete primary
// quantities that the remaining secondary balance can actually supply.
export function divideDecimalFloor(
  left: string,
  right: string,
  fractionDigits: number,
): string {
  const a = parts(left);
  const b = parts(right);
  return decimal(
    (a.coefficient * 10n ** BigInt(b.scale + fractionDigits)) /
      (b.coefficient * 10n ** BigInt(a.scale)),
    fractionDigits,
  );
}

export function priceToMinor(input: string): string {
  const value = parts(parseDecimal(input, 2));
  return (value.coefficient * 10n ** BigInt(2 - value.scale)).toString();
}

export function formatPrice(minor: string): string {
  const digits = minor.padStart(3, '0');
  return `₹${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
