import { SubpageHeader } from '@/components/header/subpage-header';
import { pushSettingsTitle } from '@/features/settings/push-device-texts';
import { PushNotificationSettings } from '@/features/settings/push-notification-settings';
import type { Locale, StaticTranslationString } from '@/types/types';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

const backToSettingsText: StaticTranslationString = {
  de: 'Zurück zu den Einstellungen',
  en: 'Back to the settings',
  fr: 'Retour aux paramètres',
};

/**
 * The push settings, a step inside Einstellungen: push on this device, and which pushes the user
 * gets. Nothing here reads the session on the server, so the page is the same for everybody and
 * can be kept for offline.
 */
const PushSettingsPage: React.FC<{ params: Promise<{ locale: Locale }> }> = async ({ params }) => {
  const { locale } = await params;

  return (
    // over the white band of the website design, whose logo is hidden together with its header
    <div className="bg-page relative -mt-(--app-logo-overhang)">
      <SubpageHeader
        title={pushSettingsTitle[locale]}
        locale={locale}
        fallbackHref="/app/settings"
      />
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pt-5 pb-12">
        {/* the bar above is for phones; the app header of a desktop has no way back */}
        <div className="hidden items-center gap-1 xl:flex">
          <Link
            href="/app/settings"
            aria-label={backToSettingsText[locale]}
            className="focus-visible:focus-surface hover:bg-quiet -ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-green-900"
          >
            <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
          </Link>
          <h1 className="font-heading text-heading text-[28px] leading-tight font-extrabold">
            {pushSettingsTitle[locale]}
          </h1>
        </div>
        <PushNotificationSettings locale={locale} />
      </div>
    </div>
  );
};

export default PushSettingsPage;
