'use client';

import type { AppFeaturesVariant } from '@/components/menu/app-feature-menu-item';
import { AppFeatureMenuItem } from '@/components/menu/app-feature-menu-item';
import { useAlertAccess } from '@/hooks/use-alert-access';
import type { Locale, StaticTranslationString } from '@/types/types';
import { RadioTower } from 'lucide-react';
import type React from 'react';

const einsatzzentraleTranslation: StaticTranslationString = {
  en: 'Einsatzzentrale',
  de: 'Einsatzzentrale',
  fr: 'Einsatzzentrale',
};

/**
 * The menu's way to the emergency alerts, for the Einsatzzentrale, the LVZ and security; nobody
 * else sees it. The menu is rendered on the server without the session, so the item asks
 * itself, see `useAlertAccess`.
 */
export const EinsatzzentraleMenuItem: React.FC<{
  variant: AppFeaturesVariant;
  locale: Locale;
}> = ({ variant, locale }) => {
  const access = useAlertAccess();
  if (access !== 'read' && access !== 'handle') return <></>;

  return (
    <AppFeatureMenuItem
      variant={variant}
      href="/app/einsatzzentrale"
      Icon={RadioTower}
      text={einsatzzentraleTranslation[locale]}
    />
  );
};
