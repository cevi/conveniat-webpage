import {
  isFullAdmin,
  shouldHideInAdminPanelIfNotAdmin,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { featureFlagTexts } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-page-texts';
import { flushPageCacheOnChangeGlobal } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { featureFlagNames, featureFlags, type FeatureFlagName } from '@/lib/feature-flags';
import { rememberSavedFeatureFlags } from '@/lib/read-feature-flags';
import type { CheckboxField, GlobalAfterChangeHook, GlobalConfig } from 'payload';

/** The page has switches of its own and no form, so the fields need no label. */
const flagField = (name: FeatureFlagName): CheckboxField => ({
  name,
  type: 'checkbox',
  defaultValue: featureFlags[name].default,
});

/** This replica applies a save at once; the others pick it up at their next reload. */
const applySavedFlags: GlobalAfterChangeHook = ({ doc }): void => {
  rememberSavedFeatureFlags(doc as Record<string, unknown>);
};

export const AppFeatureFlags: GlobalConfig = {
  slug: 'app-feature-flags',
  label: featureFlagTexts.title,
  admin: {
    group: AdminPanelDashboardGroups.AppOperations.label,
    hidden: shouldHideInAdminPanelIfNotAdmin,
    components: {
      views: {
        edit: {
          root: {
            Component:
              '@/features/payload-cms/payload-cms/feature-flags/feature-flags-view#default',
          },
        },
      },
    },
  },
  access: {
    read: () => true,
    update: isFullAdmin,
  },
  hooks: {
    afterChange: [applySavedFlags, flushPageCacheOnChangeGlobal],
  },
  fields: featureFlagNames.map((name) => flagField(name)),
};
