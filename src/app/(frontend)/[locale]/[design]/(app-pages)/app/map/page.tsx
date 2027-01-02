import { SetHeaderActions } from '@/components/header/header-actions';
import { CampMapComponent } from '@/features/map/components/camp-map-component';
import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { Locale, StaticTranslationString } from '@/types/types';
import { ForceDynamicOnBuild } from '@/utils/is-pre-rendering';
import type { Metadata } from 'next';
import type React from 'react';

const description: StaticTranslationString = {
  en: 'Interactive map of the Cevi camp',
  de: 'Interaktive Karte des Cevi-Lagers',
  fr: 'Carte interactive du camp Cevi',
};

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{
    locale: Locale;
    slugs: string[] | undefined;
  }>;
}): Promise<Metadata> => {
  const { locale } = await params;

  return {
    title: APP_SCREEN_NAMES.map[locale],
    description: `${description[locale]} conveniat27`,
  };
};

const MapPage: React.FC = () => (
  <>
    {/* the title on the left, the way Programm has it; the map brings its own search */}
    <SetHeaderActions />
    {/* the initial pose comes from the environment of the running deployment, not of the build */}
    <ForceDynamicOnBuild>
      <CampMapComponent />
    </ForceDynamicOnBuild>
  </>
);

export default MapPage;
