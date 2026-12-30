import { Button } from '@/components/ui/buttons/button';
import { Card } from '@/components/ui/card';
import { FactRow } from '@/components/ui/fact-row';
import { SectionLabel } from '@/components/ui/section-label';
import { environmentVariables } from '@/config/environment-variables';
import { getLoginReport } from '@/features/next-auth/login-audit/login-report';
import type { StaticTranslationString } from '@/types/types';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import { Clock, MapPin, MonitorSmartphone, Network } from 'lucide-react';
import type React from 'react';

const titleText: StaticTranslationString = {
  de: 'Neue Anmeldung',
  en: 'New login',
  fr: 'Nouvelle connexion',
};

const askText: StaticTranslationString = {
  de: 'Warst du das nicht? Dann beenden wir diese Anmeldung und informieren die Full Admins.',
  en: "Wasn't you? Then we end this login and let the full admins know.",
  fr: 'Ce n’était pas toi ? Nous terminons alors cette connexion et informons les admins complets.',
};

const reportButtonText: StaticTranslationString = {
  de: 'Das war ich nicht',
  en: "That wasn't me",
  fr: 'Ce n’était pas moi',
};

const fineText: StaticTranslationString = {
  de: 'Warst du es selbst, ist alles in Ordnung und du kannst diese Seite schliessen.',
  en: 'If it was you, everything is fine and you can close this page.',
  fr: 'Si c’était toi, tout va bien et tu peux fermer cette page.',
};

const reportedText: StaticTranslationString = {
  de: 'Danke. Diese Anmeldung ist beendet, und die Full Admins sind informiert.',
  en: 'Thank you. This login has ended, and the full admins have been told.',
  fr: 'Merci. Cette connexion est terminée et les admins complets sont informés.',
};

const failedText: StaticTranslationString = {
  de: 'Das hat nicht geklappt. Versuch es nochmals oder wende dich direkt an das App-Team.',
  en: "That didn't work. Try again, or contact the app team directly.",
  fr: 'Cela n’a pas fonctionné. Réessaie ou adresse-toi directement à l’équipe app.',
};

const unknownText: StaticTranslationString = {
  de: 'Dieser Link ist abgelaufen oder ungültig. Bist du unsicher, ob jemand anderes in deinem Konto ist, wende dich an das App-Team.',
  en: 'This link has expired or is not valid. If you are unsure whether somebody else is in your account, contact the app team.',
  fr: 'Ce lien a expiré ou n’est pas valable. Si tu n’es pas sûr que personne d’autre n’utilise ton compte, adresse-toi à l’équipe app.',
};

const nextStepsLabel: StaticTranslationString = {
  de: 'Was du jetzt tun solltest',
  en: 'What to do now',
  fr: 'Ce que tu devrais faire maintenant',
};

const nextSteps: StaticTranslationString[] = [
  {
    de: 'Ändere dein Passwort in der Cevi.DB und schalte dort die Zwei-Faktor-Anmeldung ein.',
    en: 'Change your password in Cevi.DB and turn on two-factor login there.',
    fr: 'Change ton mot de passe dans la Cevi.DB et active-y la connexion à deux facteurs.',
  },
  {
    de: 'Melde dich auf deinen eigenen Geräten ab und neu an.',
    en: 'Log out on your own devices and log in again.',
    fr: 'Déconnecte-toi sur tes propres appareils et reconnecte-toi.',
  },
  {
    de: 'Wende dich an das App-Team und erzähl, was du weisst, etwa wo du zuletzt angemeldet warst.',
    en: 'Contact the app team and tell them what you know, such as where you last logged in.',
    fr: 'Adresse-toi à l’équipe app et raconte ce que tu sais, par exemple où tu t’es connecté en dernier.',
  },
];

const ceviDatabaseLinkText: StaticTranslationString = {
  de: 'Zur Cevi.DB',
  en: 'Open Cevi.DB',
  fr: 'Ouvrir la Cevi.DB',
};

const addressText: StaticTranslationString = {
  de: 'IP-Adresse',
  en: 'IP address',
  fr: 'Adresse IP',
};

const attributionText: StaticTranslationString = {
  de: 'Ort nach der IP-Adresse, ungefähr. IP Geolocation by DB-IP.',
  en: 'Place from the IP address, roughly. IP Geolocation by DB-IP.',
  fr: 'Lieu d’après l’adresse IP, approximatif. IP Geolocation by DB-IP.',
};

const firstValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * Where the "Warst du das nicht?" link of a login notification leads: what the login was, a
 * button that reports it, and what to do next. Needs no session: whoever reads the notification
 * may not be logged in on this device, and the signed link says which login it is about.
 *
 * No `[locale]` segment names its language, so it is read from the cookie, as on `/login`.
 */
const LoginReportPage: React.FC<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}> = async ({ searchParams }) => {
  const parameters = await searchParams;
  const token = firstValue(parameters['t']);
  const status = firstValue(parameters['status']);
  const locale = await getLocaleFromCookies();
  // a link that cannot be checked now is shown like one that is wrong
  const report = await getLoginReport(token, locale).catch((): undefined => {});
  const isReported = report?.isReported === true || status === 'reported';

  // opaque, so the logo the onboarding layout draws behind every page stays hidden here
  return (
    <article className="flex h-full items-start justify-center overflow-y-auto bg-[#f8fafc] px-4">
      <div className="flex w-full max-w-md flex-col gap-6 py-10">
        <h1 className="font-heading text-heading text-[28px] font-extrabold">
          {titleText[locale]}
        </h1>

        {report === undefined ? (
          <p className="text-[15px] leading-normal text-green-700">{unknownText[locale]}</p>
        ) : (
          <>
            <Card>
              <FactRow icon={Clock} title={report.facts.time} />
              <FactRow icon={MapPin} title={report.facts.place} sub={attributionText[locale]} />
              {report.facts.address !== undefined && (
                <FactRow icon={Network} title={report.facts.address} sub={addressText[locale]} />
              )}
              <FactRow icon={MonitorSmartphone} title={report.facts.device} />
            </Card>

            {status === 'failed' && (
              <p role="alert" className="text-danger-text text-[15px] leading-normal">
                {failedText[locale]}
              </p>
            )}

            {isReported ? (
              <p role="status" className="text-[15px] leading-normal text-green-900">
                {reportedText[locale]}
              </p>
            ) : (
              <form method="post" action="/api/auth/login-report" className="flex flex-col gap-3">
                <p className="text-[15px] leading-normal text-green-900">{askText[locale]}</p>
                <input type="hidden" name="t" value={token} />
                <Button type="submit" variant="danger" size="touch">
                  {reportButtonText[locale]}
                </Button>
                <p className="text-[15px] leading-normal text-green-700">{fineText[locale]}</p>
              </form>
            )}

            {isReported && (
              <section className="flex flex-col gap-2">
                <SectionLabel>{nextStepsLabel[locale]}</SectionLabel>
                <Card as="section" className="px-4 py-3">
                  <ol className="flex list-decimal flex-col gap-2 pl-5 text-[15px] leading-normal text-green-900">
                    {nextSteps.map((step) => (
                      <li key={step.de}>{step[locale]}</li>
                    ))}
                  </ol>
                </Card>
                <Button asChild variant="outlined" size="touch">
                  <a href={environmentVariables.HITOBITO_FORWARD_URL} rel="noreferrer">
                    {ceviDatabaseLinkText[locale]}
                  </a>
                </Button>
              </section>
            )}
          </>
        )}
      </div>
    </article>
  );
};

export default LoginReportPage;
