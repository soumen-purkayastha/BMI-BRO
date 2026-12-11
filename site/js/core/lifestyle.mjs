// BeyondBMI | Day 03 S03 C02 | HAB-01. General education, not prescription.
// SRC-04: WHO (2020), https://www.who.int/publications/i/item/9789240015128
// No BMI, eligibility, storage, network or session dependencies.
const groups = ['ADULT_18_64', 'ADULT_65_PLUS'];
const common = ['ACTIVITY_OVERVIEW', 'ACTIVITY_INTENSITY', 'ACTIVITY_START_SMALL',
  'ACTIVITY_SEDENTARY', 'ACTIVITY_SAFETY', 'ACTIVITY_EDUCATION_ONLY'];
const habits = [
  ['WALK_OR_WHEEL', 'HABIT_WALK_WHEEL'],
  ['MOVE_BREAK', 'HABIT_MOVE_BREAK'],
  ['EVERYDAY_MOVEMENT', 'HABIT_EVERYDAY_MOVEMENT'],
  ['STRENGTH_ACTIVITY', 'HABIT_STRENGTH']
];
const invalid = code => ({ status: 'INVALID_INPUT', code });

export function getActivityEducation(group) {
  if (group === undefined) group = 'ALL_ADULTS';
  if (group !== 'ALL_ADULTS' && !groups.includes(group)) return invalid('ACTIVITY_GROUP_INVALID');
  const requested = group === 'ALL_ADULTS' ? groups : [group];
  return {
    status: 'AVAILABLE', sourceId: 'SRC-04', commonKeys: [...common],
    sections: requested.map(g => ({
      group: g,
      titleKey: g === 'ADULT_18_64' ? 'ACTIVITY_ADULT_TITLE' : 'ACTIVITY_OLDER_TITLE',
      contentKeys: g === 'ADULT_18_64' ? ['ACTIVITY_AEROBIC', 'ACTIVITY_STRENGTH']
        : ['ACTIVITY_AEROBIC', 'ACTIVITY_STRENGTH', 'ACTIVITY_OLDER_BALANCE']
    }))
  };
}

export function getHabitOptions() {
  return {
    status: 'AVAILABLE', contextKeys: ['HABIT_OPTIONAL', 'ACTIVITY_SAFETY'],
    options: habits.map(([id, labelKey]) => ({ id, labelKey }))
  };
}

export function resolveHabitSelection(selection) {
  if (selection === undefined) return { status: 'VALID', selectedIds: [] };
  // Inspect own indexed data properties rather than invoking getters or iterators.
  // Ordinary malformed inputs fail closed. Arbitrary hostile JS proxies are not a sandbox.
  let values;
  try {
    if (!Array.isArray(selection)) return invalid('HABIT_SELECTION_INVALID');
    const length = Object.getOwnPropertyDescriptor(selection, 'length');
    if (!length || !Object.hasOwn(length, 'value') || !Number.isSafeInteger(length.value) || length.value < 0) {
      return invalid('HABIT_SELECTION_INVALID');
    }
    if (length.value > habits.length) return invalid('HABIT_SELECTION_TOO_LONG');
    values = [];
    for (let i = 0; i < length.value; i++) {
      const descriptor = Object.getOwnPropertyDescriptor(selection, String(i));
      if (!descriptor || !Object.hasOwn(descriptor, 'value')) return invalid('HABIT_SELECTION_INVALID');
      values.push(descriptor.value);
    }
  } catch {
    return invalid('HABIT_SELECTION_INVALID');
  }
  const chosen = new Set();
  for (const id of values) {
    if (typeof id !== 'string' || !habits.some(option => option[0] === id)) return invalid('HABIT_ID_INVALID');
    if (chosen.has(id)) return invalid('HABIT_DUPLICATE');
    chosen.add(id);
  }
  return { status: 'VALID', selectedIds: habits.filter(([id]) => chosen.has(id)).map(([id]) => id) };
}
