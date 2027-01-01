import type { AuditAction } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { toSwitchState } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-switches';
import { featureFlagNames, toFeatureFlagValues, type FeatureFlagName } from '@/lib/feature-flags';

/** The entity of an entry about a feature flag, whose `targetId` is the name of the flag. */
export const FEATURE_FLAGS_ENTITY = 'globals/app-feature-flags';

/**
 * The flags a save switched, in the words of the page: of a flag that hides something, `on` means
 * that it is shown. A flag nobody saved yet has its default, so the first change counts as well.
 */
export const switchedFlags = (
  saved: Record<string, unknown>,
  previous: Record<string, unknown>,
): { name: FeatureFlagName; action: AuditAction }[] => {
  const before = toFeatureFlagValues(previous);
  const after = toFeatureFlagValues(saved);
  return featureFlagNames
    .filter((name) => before[name] !== after[name])
    .map((name) => ({
      name,
      action: toSwitchState(name, after[name]) ? 'switched-on' : 'switched-off',
    }));
};
