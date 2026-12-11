// BeyondBMI | Day 02 S04 C01 | FC-06. Pure CDC adult ratio rules.
// classifyBmi/formatBmi are mathematical helpers, not eligibility decisions.
// Personalized callers must use the current eligible result; the raw wrapper
// below re-evaluates eligibility and measurements on every call.
import { evaluateBmiInput } from './calculations.mjs';

const N_LIMIT = 10n ** 111n;
const D_LIMIT = 10n ** 174n;
const PROFILE = 'CDC_ADULT_20_PLUS';
const UNIT = 'kg/m²';
const CATEGORIES = Object.freeze(['UNDERWEIGHT', 'HEALTHY_WEIGHT', 'OVERWEIGHT',
  'OBESITY_1', 'OBESITY_2', 'OBESITY_3']);
// Thresholds in tenths, not floating-point values.
const THRESHOLDS = Object.freeze([185n, 250n, 300n, 350n, 400n]);
const invalid = code => ({ status: 'INVALID_INPUT', code, field: 'bmi' });
function checkRatio(n, d) {
  if (typeof n !== 'bigint' || typeof d !== 'bigint') return invalid('INVALID_RATIONAL_TYPE');
  if (n <= 0n || d <= 0n) return invalid('NON_POSITIVE');
  if (n >= N_LIMIT || d >= D_LIMIT) return invalid('RATIONAL_TOO_LARGE');
  return null;
}
function categoryIndex(n, d) {
  let i = 0;
  while (i < THRESHOLDS.length && 10n * n >= THRESHOLDS[i] * d) i++;
  return i;
}
function tenthsText(t) { return `${t / 10n}.${t % 10n}`; }
export function classifyBmi(numerator, denominator) {
  const error = checkRatio(numerator, denominator);
  if (error) return error;
  return { status: 'VALID', profile: PROFILE, category: CATEGORIES[categoryIndex(numerator, denominator)] };
}
export function formatBmi(numerator, denominator) {
  const error = checkRatio(numerator, denominator);
  if (error) return error;
  const exactIndex = categoryIndex(numerator, denominator);
  // Exact half-up, including ties. No floating-point conversion.
  const rounded = (20n * numerator + denominator) / (2n * denominator);
  const roundedIndex = categoryIndex(rounded, 10n);
  const common = { status: 'VALID', profile: PROFILE, category: CATEGORIES[exactIndex], unit: UNIT };
  if (rounded === 0n) {
    return { ...common, displayKind: 'POSITIVE_BELOW_PRECISION', display: '<0.1' };
  }
  if (roundedIndex !== exactIndex) {
    // Half-up can only cross the immediately higher boundary here.
    return { ...common, displayKind: 'BELOW_THRESHOLD', display: tenthsText(rounded),
      boundary: tenthsText(THRESHOLDS[exactIndex]) };
  }
  return { ...common, displayKind: 'ROUNDED', display: tenthsText(rounded) };
}
// Pure personalized entry point. Unavailable states pass through without
// category, formatting or ratio. UI must still clear stale values and render
// BELOW_THRESHOLD / POSITIVE_BELOW_PRECISION explicitly in both languages.
export function evaluateClassifiedBmiInput(ageBand, safety, reliability,
  weightRaw, weightUnit, heightRaw, heightUnit, inchesRaw) {
  const result = evaluateBmiInput(ageBand, safety, reliability,
    weightRaw, weightUnit, heightRaw, heightUnit, inchesRaw);
  if (result.status !== 'AVAILABLE') return result;
  const formatted = formatBmi(result.value.numerator, result.value.denominator);
  if (formatted.status !== 'VALID') return formatted;
  const { status: _status, ...classification } = formatted;
  return { ...result, classification };
}
