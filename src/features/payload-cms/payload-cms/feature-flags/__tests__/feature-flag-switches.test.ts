import {
  FEATURE_FLAG_GROUPS,
  FEATURE_FLAGS_WITHOUT_SWITCH,
} from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-switches';
import { featureFlagNames } from '@/lib/feature-flags';

it('gives every flag one switch, or names it as one without', () => {
  const switched = FEATURE_FLAG_GROUPS.flatMap(({ switches }) => switches.map(({ name }) => name));
  expect([...switched, ...FEATURE_FLAGS_WITHOUT_SWITCH].toSorted()).toEqual(
    featureFlagNames.toSorted(),
  );
});
