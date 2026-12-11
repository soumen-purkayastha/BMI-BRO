// BeyondBMI | Day 02 S03 C02 | FC-05. Exact screening ratio only.
import { evaluateEligibility } from './eligibility.mjs';
import { normalizeMeasurement, normalizeCompoundHeight } from './validation.mjs';

// Approved technical caps; not medical plausibility ranges.
const WEIGHT_N_LIMIT = 10n ** 43n;
const WEIGHT_D_LIMIT = 10n ** 42n;
const HEIGHT_N_LIMIT = 10n ** 66n;
const HEIGHT_D_LIMIT = 10n ** 34n;
const BMI_N_LIMIT = 10n ** 111n;
const BMI_D_LIMIT = 10n ** 174n;
const invalid = (code, field) => ({ status: 'INVALID_INPUT', code, field });

function decimalDenominator(d) {
  // Called only after the positive, finite BigInt bound check.
  while (d > 1n && d % 10n === 0n) d /= 10n;
  return d === 1n;
}
function checkRatio(n, d, unit, expectedUnit, nLimit, dLimit, field) {
  if (unit !== expectedUnit) return invalid('INVALID_UNIT', field);
  if (typeof n !== 'bigint' || typeof d !== 'bigint') return invalid('INVALID_RATIONAL_TYPE', field);
  if (n <= 0n || d <= 0n) return invalid('NON_POSITIVE', field);
  if (n >= nLimit || d > dLimit) return invalid('RATIONAL_TOO_LARGE', field);
  if (!decimalDenominator(d)) return invalid('INVALID_DECIMAL_DENOMINATOR', field);
  return null;
}
export function calculateBmiExact(
  ageBand, safety, reliability,
  weightNumerator, weightDenominator, weightUnit,
  heightNumerator, heightDenominator, heightUnit
) {
  const eligibility = evaluateEligibility(ageBand, safety, reliability);
  if (eligibility.status !== 'ELIGIBLE') return eligibility;
  const weightError = checkRatio(weightNumerator, weightDenominator, weightUnit,
    'kg', WEIGHT_N_LIMIT, WEIGHT_D_LIMIT, 'weight');
  if (weightError) return weightError;
  const heightError = checkRatio(heightNumerator, heightDenominator, heightUnit,
    'm', HEIGHT_N_LIMIT, HEIGHT_D_LIMIT, 'height');
  if (heightError) return heightError;
  // No Number conversion, reduction or rounding for the calculated ratio.
  const numerator = weightNumerator * heightDenominator * heightDenominator;
  const denominator = weightDenominator * heightNumerator * heightNumerator;
  if (numerator >= BMI_N_LIMIT || denominator >= BMI_D_LIMIT) {
    return invalid('RATIONAL_TOO_LARGE', 'bmi');
  }
  return { status: 'AVAILABLE', value: { numerator, denominator }, unit: 'kg/m²',
    olderAdultCaution: eligibility.olderAdultCaution };
}

// Raw entry point, not a browser controller. Re-evaluate eligibility first.
// The compound selector is exactly 'compound'; separate inches not accepted
// for a single-unit height. No implicit assumptions about omitted values.
export function evaluateBmiInput(ageBand, safety, reliability,
  weightRaw, weightUnit, heightRaw, heightUnit, inchesRaw) {
  const eligibility = evaluateEligibility(ageBand, safety, reliability);
  if (eligibility.status !== 'ELIGIBLE') return eligibility;
  const weight = normalizeMeasurement(weightRaw, 'weight', weightUnit);
  if (weight.status !== 'VALID') return invalid(weight.code, 'weight');
  const height = heightUnit === 'compound'
    ? normalizeCompoundHeight(heightRaw, inchesRaw)
    : normalizeMeasurement(heightRaw, 'height', heightUnit);
  if (height.status !== 'VALID') return invalid(height.code, height.field || 'height');
  if (heightUnit !== 'compound' && inchesRaw !== undefined) {
    return invalid('UNEXPECTED_COMPONENT', 'inches');
  }
  return calculateBmiExact(ageBand, safety, reliability,
    weight.value.numerator, weight.value.denominator, weight.unit,
    height.value.numerator, height.value.denominator, height.unit);
}
