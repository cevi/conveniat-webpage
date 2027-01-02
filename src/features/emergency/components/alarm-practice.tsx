'use client';

import { SetOfflineDataAge } from '@/components/offline-banner';
import { Button } from '@/components/ui/buttons/button';
import { Card } from '@/components/ui/card';
import { listRowClassName } from '@/components/ui/list-row';
import { SectionLabel } from '@/components/ui/section-label';
import { BUILT_IN_EMERGENCY_PHONE_NUMBER } from '@/config/emergency-phone-number';
import {
  CallCircle,
  EMERGENCY_ROW_CLASS,
  EmergencyRowBody,
} from '@/features/emergency/components/emergency-row';
import { ConfirmationSlider } from '@/features/emergency/components/slide-to-confirm';
import {
  callText,
  emergencyCallText,
  operationsCentreText,
} from '@/features/emergency/emergency-texts';
import { locatePhone } from '@/features/emergency/utils/locate-phone';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useGoBack } from '@/hooks/use-go-back';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { useQuery } from '@tanstack/react-query';
import type { LucideIcon } from 'lucide-react';
import {
  Check,
  Info,
  LoaderCircle,
  MapPin,
  MapPinOff,
  Phone,
  UserRound,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const texts = {
  introTitle: { de: 'So geht der Alarm', en: 'How the alarm works', fr: 'Comment alerter' },
  slide: {
    de: 'Schiebe den Knopf ganz nach rechts, wie im Notfall.',
    en: 'Slide the button all the way to the right, as in an emergency.',
    fr: 'Fais glisser le bouton tout à droite, comme en cas d’urgence.',
  },
  // short, so it stays on one line next to the handle on a narrow phone
  slider: { de: 'Alarm üben', en: 'Practise', fr: 'S’exercer' },
  isPractice: { de: 'Das ist eine Übung.', en: 'This is a practice.', fr: 'C’est un exercice.' },
  nothingHappens: {
    de: 'Es geht kein Alarm raus und das Handy ruft niemanden an.',
    en: 'No alert goes out and the phone does not call anyone.',
    fr: 'Aucune alerte ne part et le téléphone n’appelle personne.',
  },
  asksForLocation: {
    de: 'Danach prüft die App, ob sie deinen Standort findet. Dein Handy fragt dich dazu vielleicht um Erlaubnis.',
    en: 'After that, the app checks whether it can find your location. Your phone may ask you for permission.',
    fr: 'Ensuite, l’app vérifie si elle trouve ta position. Ton téléphone te demandera peut-être l’autorisation.',
  },
  done: { de: 'Übung geschafft', en: 'Practice completed', fr: 'Exercice réussi' },
  nothingSent: {
    de: 'Es wurde nichts gesendet.',
    en: 'Nothing was sent.',
    fr: 'Rien n’a été envoyé.',
  },
  alarmGoesOut: {
    de: 'Im Notfall bekommt die Einsatzzentrale jetzt deinen Alarm.',
    en: 'In an emergency, the operations centre now receives your alert.',
    fr: 'En cas d’urgence, la centrale d’intervention reçoit maintenant ton alerte.',
  },
  phoneCalls: {
    de: 'Dein Handy wählt ihre Nummer.',
    en: 'Your phone dials their number.',
    fr: 'Ton téléphone compose son numéro.',
  },
  chatOpens: {
    de: 'Im Chat könnt ihr euch schreiben.',
    en: 'You can write to each other in the chat.',
    fr: 'Vous pouvez vous écrire dans le chat.',
  },
  callInstead: {
    de: 'Ohne Anmeldung oder ohne Netz geht im Notfall kein Alarm raus. Dann zeigt dir die App einen Knopf zum Anrufen.',
    en: 'Without being signed in or without a network, no alert goes out in an emergency. The app then shows you a button to call.',
    fr: 'Sans connexion à ton compte ou sans réseau, aucune alerte ne part en cas d’urgence. L’app t’affiche alors un bouton pour appeler.',
  },
  ready: {
    de: 'Bereit für den Notfall?',
    en: 'Ready for an emergency?',
    fr: 'Prêt pour une urgence ?',
  },
  signedIn: { de: 'Angemeldet', en: 'Signed in', fr: 'Connecté' },
  signedInHint: {
    de: 'Im Notfall sieht man deinen Namen',
    en: 'Your name is shown in an emergency',
    fr: 'En cas d’urgence, on voit ton nom',
  },
  signedOut: { de: 'Nicht angemeldet', en: 'Not signed in', fr: 'Non connecté' },
  signedOutHint: {
    de: 'Melde dich an, damit du alarmieren kannst',
    en: 'Sign in so that you can raise the alarm',
    fr: 'Connecte-toi pour pouvoir alerter',
  },
  checkingSignIn: {
    de: 'Anmeldung wird geprüft …',
    en: 'Checking whether you are signed in…',
    fr: 'Vérification de la connexion…',
  },
  online: { de: 'Internet', en: 'Internet', fr: 'Internet' },
  offline: { de: 'Kein Internet', en: 'No internet', fr: 'Pas d’internet' },
  offlineHint: {
    de: 'Ohne Netz rufst du direkt an',
    en: 'Without a network you call directly',
    fr: 'Sans réseau, tu appelles directement',
  },
  searching: {
    de: 'Standort wird gesucht …',
    en: 'Looking for your location…',
    fr: 'Recherche de ta position…',
  },
  searchingHint: {
    de: 'Er bleibt auf deinem Handy',
    en: 'It stays on your phone',
    fr: 'Elle reste sur ton téléphone',
  },
  found: { de: 'Standort gefunden', en: 'Location found', fr: 'Position trouvée' },
  blocked: { de: 'Standort blockiert', en: 'Location blocked', fr: 'Position bloquée' },
  notFound: {
    de: 'Standort nicht gefunden',
    en: 'Location not found',
    fr: 'Position introuvable',
  },
  worksWithout: {
    de: 'Der Alarm funktioniert auch ohne Standort',
    en: 'The alarm also works without it',
    fr: 'L’alerte fonctionne aussi sans position',
  },
  howToAllow: {
    de: 'Du kannst den Standort in den Einstellungen deines Handys für die App oder den Browser erlauben.',
    en: 'You can allow the location for the app or the browser in the settings of your phone.',
    fr: 'Tu peux autoriser la position pour l’app ou le navigateur dans les réglages de ton téléphone.',
  },
  finish: { de: 'Fertig', en: 'Done', fr: 'Terminé' },
  realEmergency: { de: 'Echter Notfall?', en: 'Real emergency?', fr: 'Vraie urgence ?' },
} satisfies Record<string, StaticTranslationString>;

/** How exact a position is, e.g. "Auf 12 m genau". */
const accuracyText = (meters: number, locale: Locale): string => {
  const distance =
    meters < 1000 ? `${Math.max(1, Math.round(meters))} m` : `${Math.round(meters / 1000)} km`;
  return {
    de: `Auf ${distance} genau`,
    en: `Accurate to ${distance}`,
    fr: `Précise à ${distance}`,
  }[locale];
};

type LocationCheck =
  { state: 'searching' | 'blocked' | 'notFound' } | { state: 'found'; accuracy: number };

const checkLocation = async (): Promise<LocationCheck> => {
  try {
    const { coords } = await locatePhone();
    return { state: 'found', accuracy: coords.accuracy };
  } catch (error) {
    // 1 is PERMISSION_DENIED
    const isDenied = (error as Partial<GeolocationPositionError> | undefined)?.code === 1;
    return { state: isDenied ? 'blocked' : 'notFound' };
  }
};

const MARKS = {
  ok: <Check className="text-conveniat-green h-5 w-5 shrink-0" aria-hidden="true" />,
  missing: <Info className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />,
  checking: (
    <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-green-500" aria-hidden="true" />
  ),
};

const CheckRow: React.FC<{
  icon: LucideIcon;
  mark: keyof typeof MARKS;
  title: string;
  sub: string;
}> = ({ icon, mark, title, sub }) => (
  <li className={cn(EMERGENCY_ROW_CLASS, 'min-h-[62px] gap-3 px-3.5 py-2.5')}>
    <EmergencyRowBody icon={icon} tone="neutral" title={title} sub={sub} />
    {MARKS[mark]}
  </li>
);

const LocationRow: React.FC<{ check: LocationCheck; locale: Locale }> = ({ check, locale }) => {
  switch (check.state) {
    case 'searching': {
      return (
        <CheckRow
          icon={MapPin}
          mark="checking"
          title={texts.searching[locale]}
          sub={texts.searchingHint[locale]}
        />
      );
    }
    case 'found': {
      return (
        <CheckRow
          icon={MapPin}
          mark="ok"
          title={texts.found[locale]}
          sub={accuracyText(check.accuracy, locale)}
        />
      );
    }
    default: {
      return (
        <CheckRow
          icon={MapPinOff}
          mark="missing"
          title={texts[check.state][locale]}
          sub={texts.worksWithout[locale]}
        />
      );
    }
  }
};

/**
 * Practises the alarm: the same slide as on the emergency page, but nothing is sent and nobody is
 * called. Afterwards it shows whether the phone is ready for a real one. This is also where the
 * phone asks for the location without an emergency going on. The position stays on the phone.
 */
export const AlarmPractice: React.FC<{ locale: Locale }> = ({ locale }) => {
  const trpc = useTRPC();
  const isOnline = useOnlineStatus();
  const status = useAuthStatus();
  const goBack = useGoBack('/app/emergency');
  /** undefined until the person has slid */
  const [locationCheck, setLocationCheck] = useState<LocationCheck>();

  const { data: alertSettings, dataUpdatedAt } = useQuery(
    trpc.emergency.getAlertSettings.queryOptions(undefined, {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60, // 1 minute
    }),
  );
  const operationsCentreNumber =
    alertSettings?.emergencyPhoneNumber ?? BUILT_IN_EMERGENCY_PHONE_NUMBER;
  const phoneNumber = operationsCentreNumber ?? '112';
  const phoneName = (
    operationsCentreNumber === undefined ? emergencyCallText : operationsCentreText
  )[locale];

  // eslint-disable-next-line @typescript-eslint/require-await -- the slider takes a promise
  const finishSlide = async (): Promise<void> => {
    setLocationCheck({ state: 'searching' });
    void checkLocation().then(setLocationCheck);
  };

  const wouldAlarm = isOnline && status !== 'unauthenticated';
  const whatWouldHappen = wouldAlarm
    ? [
        texts.alarmGoesOut[locale],
        // without the settings the phone calls nobody by itself
        ...(alertSettings?.emergencyPhoneNumber === undefined ||
        alertSettings.callAfterAlert === false
          ? []
          : [texts.phoneCalls[locale]]),
        ...(alertSettings?.openChatAfterAlert === false ? [] : [texts.chatOpens[locale]]),
      ].join(' ')
    : texts.callInstead[locale];

  const signInRow = {
    loading: { mark: 'checking', title: texts.checkingSignIn, sub: texts.signedInHint },
    authenticated: { mark: 'ok', title: texts.signedIn, sub: texts.signedInHint },
    unauthenticated: { mark: 'missing', title: texts.signedOut, sub: texts.signedOutHint },
  } as const;
  const signIn = signInRow[status];

  return (
    <>
      <SetOfflineDataAge fetchedAt={[dataUpdatedAt]} locale={locale} />
      {locationCheck === undefined ? (
        <div className="space-y-4 text-[15px] leading-[22px] text-green-900">
          <div className="space-y-2">
            <h2 className="font-heading text-heading text-2xl font-extrabold">
              {texts.introTitle[locale]}
            </h2>
            <p>{texts.slide[locale]}</p>
          </div>
          <p className="bg-quiet rounded-[14px] px-3.5 py-3">
            <strong className="font-semibold">{texts.isPractice[locale]}</strong>{' '}
            {texts.nothingHappens[locale]}
          </p>
          <p>{texts.asksForLocation[locale]}</p>
        </div>
      ) : (
        <div className="text-[15px] leading-[22px] text-green-900">
          <div role="status">
            <h2 className="font-heading text-heading flex items-center gap-2 text-2xl font-extrabold">
              <Check className="h-6 w-6 shrink-0" aria-hidden="true" />
              {texts.done[locale]}
            </h2>
            <p className="bg-quiet mt-4 rounded-[14px] px-3.5 py-3">
              <strong className="font-semibold">{texts.nothingSent[locale]}</strong>{' '}
              {whatWouldHappen}
            </p>
          </div>
          <SectionLabel className="mt-6 mb-2">{texts.ready[locale]}</SectionLabel>
          <Card as="ul">
            <CheckRow
              icon={UserRound}
              mark={signIn.mark}
              title={signIn.title[locale]}
              sub={signIn.sub[locale]}
            />
            <CheckRow
              icon={isOnline ? Wifi : WifiOff}
              mark={isOnline ? 'ok' : 'missing'}
              title={(isOnline ? texts.online : texts.offline)[locale]}
              sub={texts.offlineHint[locale]}
            />
            <LocationRow check={locationCheck} locale={locale} />
          </Card>
          {locationCheck.state === 'blocked' && (
            <p className="mt-3 text-sm text-green-700">{texts.howToAllow[locale]}</p>
          )}
        </div>
      )}

      <div className="bg-page fixed bottom-(--app-tab-bar-height) left-0 z-20 w-full select-none xl:left-(--app-content-left) xl:w-[calc(100%-var(--app-content-left))]">
        {locationCheck === undefined ? (
          <ConfirmationSlider
            onConfirm={finishSlide}
            text={texts.slider[locale]}
            pendingText={texts.slider[locale]}
            confirmedText={texts.done[locale]}
            isPractice
          />
        ) : (
          <div className="mx-auto max-w-md p-4">
            <Button variant="primary" size="touch" className="w-full" onClick={goBack}>
              {texts.finish[locale]}
            </Button>
          </div>
        )}
        <div className="mx-auto max-w-md px-4 pb-4">
          <Card className="border-danger-line">
            <a
              href={phoneNumberToTelHref(phoneNumber)}
              aria-label={`${texts.realEmergency[locale]} ${phoneName}, ${phoneNumber}: ${callText[locale]}`}
              className={cn(listRowClassName('danger'), 'min-h-[62px] px-3.5')}
            >
              <EmergencyRowBody
                icon={Phone}
                tone="danger"
                title={texts.realEmergency[locale]}
                sub={`${phoneName} ${phoneNumber}`}
              />
              <CallCircle tone="danger" />
            </a>
          </Card>
        </div>
      </div>
    </>
  );
};
