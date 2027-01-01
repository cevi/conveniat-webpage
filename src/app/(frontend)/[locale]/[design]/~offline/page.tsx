import { ReloadWhenOnline } from '@/app/(frontend)/[locale]/[design]/~offline/reload-when-online';
import { EmptyState } from '@/components/ui/empty-state';
import { SavedEmergencyCallRow } from '@/features/emergency/components/emergency-call-row';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { DesignCodes } from '@/utils/design-codes';
import { WifiOff } from 'lucide-react';
import type React from 'react';

const offlineTitle: StaticTranslationString = {
  de: 'Du bist offline',
  en: "You're offline",
  fr: 'Vous êtes hors ligne',
};

const offlineMessage: StaticTranslationString = {
  de: 'Diese Seite ist offline noch nicht verfügbar.',
  en: 'This page is not available offline yet.',
  fr: "Cette page n'est pas encore disponible hors ligne.",
};

interface OfflinePageProperties {
  params: Promise<{
    locale: Locale;
    design: DesignCodes;
  }>;
}

export default async function OfflinePage({
  params,
}: OfflinePageProperties): Promise<React.ReactNode> {
  const { locale } = await params;

  return (
    <>
      <title>{offlineTitle[locale]}</title>
      <ReloadWhenOnline />
      <main className="flex min-h-[50vh] items-center justify-center p-4">
        <div className="w-full max-w-md">
          <EmptyState
            icon={WifiOff}
            title={offlineTitle[locale]}
            description={offlineMessage[locale]}
          />
          <SavedEmergencyCallRow locale={locale} />
        </div>
      </main>
    </>
  );
}

export const generateStaticParams = (): { locale: Locale; design: DesignCodes }[] => {
  const designs: DesignCodes[] = [DesignCodes.APP_DESIGN, DesignCodes.WEB_DESIGN];
  const locales = i18nConfig.locales as Locale[];

  return designs.flatMap((design) => locales.map((locale) => ({ locale, design })));
};
