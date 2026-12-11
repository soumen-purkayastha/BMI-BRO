// BeyondBMI | Day 02 S04 C02 | restricted FC-07 / MATH-01 / WCE-01.
// Raw-only personalized entry point. All values are synthetic in tests.
// No DOM, network, storage, default tolerance, clinical risk or health score.
import { evaluateClassifiedBmiInput } from './rules.mjs';
import { normalizeMeasurement, normalizeCompoundHeight, normalizeVariation } from './validation.mjs';

// Same approved CDC adult profile as FC-06, in exact tenths.
const thresholds = Object.freeze([185n, 250n, 300n, 350n, 400n]);
const categories = Object.freeze(['UNDERWEIGHT', 'HEALTHY_WEIGHT', 'OVERWEIGHT',
  'OBESITY_1', 'OBESITY_2', 'OBESITY_3']);
const unavailable = (status, code, field) => ({ status, code, field });

// Raw grammar and conversion factors imply w < 10^33 kg, h < 10^32 m;
// normalized decimal denominators <= 10^42 (mass), <= 10^34 (height).
// Adding/subtracting uses the larger power-of-ten denominator, not a product.
// Endpoint numerators < 10^76 (mass), < 10^67 (height). Consequently
// interval BMI numerator < 10^144, denominator < 10^176. These are separate
// technical bounds from central FC-06, not physiological limits. All inputs
// originate in bounded raw parsers, never arbitrary external BigInts.
const W_N = 10n ** 76n, W_D = 10n ** 42n;
const H_N = 10n ** 67n, H_D = 10n ** 34n;
const N = 10n ** 144n, D = 10n ** 176n;
function combine(a, b, subtract) {
  const denominator = a.denominator > b.denominator ? a.denominator : b.denominator;
  const x = a.numerator * (denominator / a.denominator);
  const y = b.numerator * (denominator / b.denominator);
  return { numerator: subtract ? x - y : x + y, denominator };
}
function bounded(r, n, d) {
  return r.numerator > 0n && r.numerator < n && r.denominator > 0n && r.denominator <= d;
}
function ratio(w, h) {
  return { numerator: w.numerator * h.denominator ** 2n,
    denominator: w.denominator * h.numerator ** 2n };
}
function below(r, t) { return 10n * r.numerator < t * r.denominator; }
function index(r) { return thresholds.filter(t => !below(r,t)).length; }
function hundredths(n) { return `${n / 100n}.${String(n % 100n).padStart(2,'0')}`; }
function tenths(n) { return `${n / 10n}.${n % 10n}`; }

function interval(w,h,dw,dh) {
  const wl = combine(w,dw,true), wu = combine(w,dw,false);
  const hl = combine(h,dh,true), hu = combine(h,dh,false);
  if (wl.numerator <= 0n) return unavailable('INVALID_INPUT','NON_POSITIVE_LOWER_ENDPOINT','weightVariation');
  if (hl.numerator <= 0n) return unavailable('INVALID_INPUT','NON_POSITIVE_LOWER_ENDPOINT','heightVariation');
  if (![wl,wu].every(r=>bounded(r,W_N,W_D)) || ![hl,hu].every(r=>bounded(r,H_N,H_D))) {
    return unavailable('INVALID_INPUT','INTERVAL_TOO_LARGE','sensitivity');
  }
  const lower = ratio(wl,hu), upper = ratio(wu,hl);
  if (![lower,upper].every(r=>bounded(r,N,D-1n)) || lower.numerator * upper.denominator > upper.numerator * lower.denominator) {
    return unavailable('INVALID_INPUT','INVALID_INTERVAL','sensitivity');
  }
  const floor = 100n * lower.numerator / lower.denominator;
  const ceil = (100n * upper.numerator + upper.denominator - 1n) / upper.denominator;
  const crossed = thresholds.filter(t=>below(lower,t) && !below(upper,t));
  // Exact side clarification when outward rounding alone appears to touch t.
  const displayClarifications = [];
  for (const t of thresholds) {
    if (floor === t*10n && 10n*lower.numerator > t*lower.denominator) {
      displayClarifications.push({ boundary:tenths(t), key:'LOWER_EXACT_ABOVE_THRESHOLD' });
    }
    if (ceil === t*10n && below(upper,t)) {
      displayClarifications.push({ boundary:tenths(t), key:'UPPER_EXACT_BELOW_THRESHOLD' });
    }
  }
  return { status:'AVAILABLE', lower, upper, unit:'kg/m²',
    lowerDisplay:floor===0n ? '<0.01' : hundredths(floor),
    lowerDisplayKind:floor===0n ? 'POSITIVE_BELOW_PRECISION' : 'OUTWARD_FLOOR',
    upperDisplay:hundredths(ceil), upperDisplayKind:'OUTWARD_CEIL',
    categories:categories.slice(index(lower),index(upper)+1),
    crossedThresholds:crossed.map(tenths), displayClarifications,
    messageKeys:['CONDITIONAL_MEASUREMENT_VARIATION','ENCLOSING_DISPLAY_BOUNDS',
      'NOT_CONFIDENCE_OR_HEALTH_RISK',crossed.length?'MULTIPLE_CATEGORIES_POSSIBLE':'ONE_CATEGORY_WITHIN_ASSUMPTIONS'] };
}

// Both optional half-widths have explicit single units; compound central
// height is allowed, compound variation is not. Both missing => NOT_REQUESTED;
// malformed supplied width takes precedence over a missing other width.
// No optional result or interpretation on central abstention. Independent
// calls always derive fresh central and optional results from current inputs.
export function buildInterpretation(ageBand,safety,reliability,
  weightRaw,weightUnit,heightRaw,heightUnit,inchesRaw,
  weightVariationRaw,weightVariationUnit,heightVariationRaw,heightVariationUnit) {
  const central = evaluateClassifiedBmiInput(ageBand,safety,reliability,
    weightRaw,weightUnit,heightRaw,heightUnit,inchesRaw);
  if (central.status !== 'AVAILABLE') return central;
  const messageKeys = ['CDC_ADULT_SCREENING_ONLY','NOT_DIAGNOSIS_OR_DIRECT_BODY_FAT',
    'BMI_BODY_COMPOSITION_LIMITATION','OTHER_HEALTH_INFORMATION_MATTERS'];
  if (central.olderAdultCaution) messageKeys.push('OLDER_ADULT_CAUTION');
  if (central.classification.displayKind !== 'ROUNDED') messageKeys.push(central.classification.displayKind);
  const dw = normalizeVariation(weightVariationRaw,'weight',weightVariationUnit);
  const dh = normalizeVariation(heightVariationRaw,'height',heightVariationUnit);
  let sensitivity;
  if (dw.status === 'INVALID') sensitivity = unavailable('INVALID_INPUT',dw.code,'weightVariation');
  else if (dh.status === 'INVALID') sensitivity = unavailable('INVALID_INPUT',dh.code,'heightVariation');
  else if (dw.status === 'MISSING' && dh.status === 'MISSING') sensitivity = { status:'NOT_REQUESTED' };
  else if (dw.status === 'MISSING') sensitivity = unavailable('MISSING',dw.code,'weightVariation');
  else if (dh.status === 'MISSING') sensitivity = unavailable('MISSING',dh.code,'heightVariation');
  else {
    const w = normalizeMeasurement(weightRaw,'weight',weightUnit);
    const h = heightUnit === 'compound' ? normalizeCompoundHeight(heightRaw,inchesRaw) : normalizeMeasurement(heightRaw,'height',heightUnit);
    sensitivity = interval(w.value,h.value,dw.value,dh.value);
  }
  return { ...central, messageKeys, sensitivity };
}
