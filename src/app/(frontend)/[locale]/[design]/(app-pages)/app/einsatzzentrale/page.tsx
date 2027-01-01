import { AlertConsole } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/einsatzzentrale/components/alert-console';
import { SetHeaderActions } from '@/components/header/header-actions';
import { initialMapPoseObergoms } from '@/features/map/components/camp-map-component';
import type { Locale, StaticTranslationString } from '@/types/types';
import { ForceDynamicOnBuild } from '@/utils/is-pre-rendering';
import type { Metadata } from 'next';
import type React from 'react';

const tabTitle: StaticTranslationString = {
  en: 'Einsatzzentrale',
  de: 'Einsatzzentrale',
  fr: 'Einsatzzentrale',
};

const description: StaticTranslationString = {
  en: 'The emergency alerts of the camp, for the Einsatzzentrale, the LVZ and security',
  de: 'Die Notfallalarme des Lagers, für die Einsatzzentrale, das LVZ und die Sicherheit',
  fr: 'Les alertes d’urgence du camp, pour l’Einsatzzentrale, le LVZ et la sécurité',
};

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  return { title: tabTitle[locale], description: `${description[locale]} conveniat27` };
};

/**
 * The emergency alerts for the teams that handle them. Who may see them is decided in the browser,
 * from the persisted answer of `admin.getAlertAccess`, so the page works offline; every alert
 * comes through tRPC, which checks the roles again.
 */
const EinsatzzentralePage: React.FC = () => (
  <>
    {/* the title on the left, the way the Karte has it */}
    <SetHeaderActions />
    {/* the map starts where the Karte does, from the running deployment's environment */}
    <ForceDynamicOnBuild>
      <AlertConsole initialMapPose={initialMapPoseObergoms} />
    </ForceDynamicOnBuild>
  </>
);

export default EinsatzzentralePage;
