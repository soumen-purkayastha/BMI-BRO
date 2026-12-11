// BeyondBMI Day 03 S04 | FC-08. Orchestration only, not eligibility evidence.
// Unknown fields fail closed; ordinary accessors are never invoked.
export function resolvePersonalizedState(context) {
  const get = key => {
    const d = Object.getOwnPropertyDescriptor(context, key);
    return d && Object.hasOwn(d, 'value') ? d.value : undefined;
  };
  try {
    if (context === null || typeof context !== 'object' || ![Object.prototype,null].includes(Object.getPrototypeOf(context))) return { status: 'HELD' };
    if (get('featureStatus') !== 'APPROVED') return { status: 'HELD' };
    const eligibility = get('eligibilityState');
    if (eligibility === 'INELIGIBLE') return { status: 'INELIGIBLE' };
    if (eligibility !== 'ELIGIBLE') return { status: 'UNCONFIRMED' };
    return { status: get('inputStatus') === 'VALID' ? 'AVAILABLE' : 'INVALID_INPUT' };
  } catch { return { status: 'HELD' }; }
}
