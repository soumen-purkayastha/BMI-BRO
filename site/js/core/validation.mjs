// BeyondBMI | Day 02 S03 C02 | FC-01 through expanded FC-03.
// Numeric validity is not clinical eligibility or measurement reliability.
// Pure, dependency-free ES module; no logging, storage or external calls.

const invalid = (code) => ({ status: 'INVALID', code });
const missing = () => ({ status: 'MISSING', code: 'REQUIRED_VALUE' });

// FC-01: normalize only the accepted numeric grammar.
export function normalizeNumericText(raw) {
  if (raw === undefined) return missing();
  if (typeof raw !== 'string') return invalid('INVALID_TYPE');
  if (raw.length > 64) return invalid('RAW_TOO_LONG');

  const trimmed = raw.trim();
  if (trimmed.length === 0) return missing();

  const text = trimmed.replace(/[\u09E6-\u09EF]/g,
    (digit) => String(digit.charCodeAt(0) - 0x09E6));
  if (text.length > 32) return invalid('NORMALIZED_TOO_LONG');
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(text)) {
    return invalid('INVALID_FORMAT');
  }
  return { status: 'VALID', text };
}

// Defensive approximation guard, never used for scientific classification.
// With the current length caps, overflow/underflow cannot normally occur.
function hasValidApproximation(numerator, denominator) {
  if (numerator < 0n || denominator <= 0n) return false;
  const approximation = Number(numerator) / Number(denominator);
  return Number.isFinite(approximation) &&
    (numerator === 0n ? approximation === 0 : approximation > 0);
}

// FC-02: preserve exact decimal scale; do not reduce fractions.
export function parseDecimal(raw, mode) {
  if (mode !== 'positive' && mode !== 'nonnegative') {
    return invalid('INVALID_MODE');
  }
  const normalized = normalizeNumericText(raw);
  if (normalized.status !== 'VALID') return normalized;

  const [integer, fraction = ''] = normalized.text.split('.');
  const numerator = BigInt(integer + fraction);
  const denominator = 10n ** BigInt(fraction.length);

  if (mode === 'positive' && numerator === 0n) {
    return invalid('NON_POSITIVE');
  }
  if (!hasValidApproximation(numerator, denominator)) {
    return invalid('INVALID_NUMBER');
  }
  return { status: 'VALID', value: { numerator, denominator } };
}

// Explicit comparisons prevent prototype-key lookup and object coercion.
function factor(quantity, unit) {
  if (quantity === 'weight') {
    switch (unit) {
      case 'kg': return [1n, 1n, 'kg'];
      case 'g': return [1n, 1000n, 'kg'];
      case 'lb': return [45359237n, 100000000n, 'kg'];
      case 'oz': return [28349523125n, 1000000000000n, 'kg'];
      case 'st': return [635029318n, 100000000n, 'kg'];
      default: return null;
    }
  }
  switch (unit) {
    case 'm': return [1n, 1n, 'm'];
    case 'cm': return [1n, 100n, 'm'];
    case 'mm': return [1n, 1000n, 'm'];
    case 'ft': return [3048n, 10000n, 'm'];
    case 'in': return [254n, 10000n, 'm'];
    default: return null;
  }
}

function normalizeQuantity(raw, quantity, unit, mode) {
  if (quantity !== 'weight' && quantity !== 'height') {
    return invalid('INVALID_QUANTITY');
  }
  const parsed = parseDecimal(raw, mode);
  if (parsed.status !== 'VALID') return parsed;
  const conversion = factor(quantity, unit);
  if (conversion === null) return invalid('INVALID_UNIT');
  const [n, d, canonicalUnit] = conversion;
  const numerator = parsed.value.numerator * n;
  const denominator = parsed.value.denominator * d;
  if (!hasValidApproximation(numerator, denominator)) return invalid('INVALID_NUMBER');
  return { status: 'VALID', value: { numerator, denominator }, unit: canonicalUnit };
}

// FC-03: positive central measurements; preserve kg/m/cm scale.
export function normalizeMeasurement(raw, quantity, unit) {
  return normalizeQuantity(raw, quantity, unit, 'positive');
}

// Separate optional half-width parser, not a sensitivity calculation.
export function normalizeVariation(raw, quantity, unit) {
  return normalizeQuantity(raw, quantity, unit, 'nonnegative');
}

// Whole feet (no decimal syntax), then explicit inches in [0, 12).
// Component errors carry a stable field; neither component defaults to zero.
export function normalizeCompoundHeight(feetRaw, inchesRaw) {
  const feet = parseDecimal(feetRaw, 'nonnegative');
  if (feet.status !== 'VALID') return { ...feet, field: 'feet' };
  if (feet.value.denominator !== 1n) return { ...invalid('FRACTIONAL_FEET'), field: 'feet' };
  const inches = parseDecimal(inchesRaw, 'nonnegative');
  if (inches.status !== 'VALID') return { ...inches, field: 'inches' };
  const { numerator: i, denominator: d } = inches.value;
  if (i >= 12n * d) return { ...invalid('INCHES_OUT_OF_RANGE'), field: 'inches' };
  const numerator = feet.value.numerator * 3048n * d + i * 254n;
  const denominator = 10000n * d;
  if (numerator === 0n) return invalid('NON_POSITIVE');
  if (!hasValidApproximation(numerator, denominator)) return invalid('INVALID_NUMBER');
  return { status: 'VALID', value: { numerator, denominator }, unit: 'm' };
}
