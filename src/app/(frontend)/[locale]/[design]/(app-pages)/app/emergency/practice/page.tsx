import { SubpageHeader } from '@/components/header/subpage-header';
import { AlarmPractice } from '@/features/emergency/components/alarm-practice';
import { practiceTitle } from '@/features/emergency/emergency-texts';
import type { Locale, StaticTranslationString } from '@/types/types';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';

const backToEmergencyText: StaticTranslationString = {
  de: 'Zurück zur Notfallseite',
  en: 'Back to the emergency page',
  fr: 'Retour à la page d’urgence',
};

/**
 * Practises the alarm, a step inside Notfall. A page of its own and not a state of the emergency
 * page: the Notfall tab always leads to the slider that raises the alarm. The page is the same for
 * everybody and is kept for offline.
 */
const AlarmPracticePage: React.FC<{ params: Promise<{ locale: Locale }> }> = async ({ params }) => {
  const { locale } = await params;

  return (
    // over the white band of the website design, whose logo is hidden together with its header
    <div className="bg-page relative -mt-(--app-logo-overhang)">
      <SubpageHeader title={practiceTitle[locale]} locale={locale} fallbackHref="/app/emergency" />
      <div className="mx-auto w-full max-w-2xl px-4 pt-5 pb-56">
        {/* the bar above is for phones; the app header of a desktop has no way back */}
        <div className="mb-4 hidden xl:block">
          <Link
            href="/app/emergency"
            aria-label={backToEmergencyText[locale]}
            className="focus-visible:focus-surface hover:bg-quiet -ml-3 flex h-11 w-11 items-center justify-center rounded-full text-green-900"
          >
            <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
          </Link>
        </div>
        <AlarmPractice locale={locale} />
      </div>
    </div>
  );
};

export default AlarmPracticePage;
