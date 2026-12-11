// BeyondBMI | Day 02 S03 C02 | FC-04. Pure, no diagnosis details.
export function evaluateEligibility(ageBand, safety, reliability) {
  if (ageBand === 'UNDER_20') return { status: 'INELIGIBLE', code: 'AGE_EXCLUDED' };
  if (safety === 'EXCLUSION_APPLIES') return { status: 'INELIGIBLE', code: 'SAFETY_EXCLUDED' };
  if (ageBand !== 'AGE_20_64' && ageBand !== 'AGE_65_PLUS') {
    return { status: 'UNCONFIRMED', code: 'AGE_UNCONFIRMED' };
  }
  if (safety !== 'NONE_APPLY') return { status: 'UNCONFIRMED', code: 'SAFETY_UNCONFIRMED' };
  if (reliability !== 'CONFIRMED') return { status: 'UNCONFIRMED', code: 'RELIABILITY_UNCONFIRMED' };
  return { status: 'ELIGIBLE', olderAdultCaution: ageBand === 'AGE_65_PLUS' };
}
