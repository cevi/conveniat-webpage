import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type {
  AnnouncementPushDelivery,
  AnnouncementPushStats,
} from '@/features/payload-cms/payload-cms/utils/announcement-push-stats';
import { getAnnouncementPushStats } from '@/features/payload-cms/payload-cms/utils/announcement-push-stats';
import type { Locale, StaticTranslationString } from '@/types/types';
import { FieldLabel, Pill } from '@payloadcms/ui';
import type { UIFieldServerProps } from 'payload';
import type React from 'react';

const title: StaticTranslationString = {
  en: 'Push notifications',
  de: 'Push-Benachrichtigungen',
  fr: 'Notifications push',
};
const notSentYet: StaticTranslationString = {
  en: 'Sent once the announcement is published.',
  de: 'Werden beim Veröffentlichen verschickt.',
  fr: "Envoyées lors de la publication de l'annonce.",
};
const noRecipients: StaticTranslationString = {
  en: 'Nobody this push was for has push notifications turned on.',
  de: 'Niemand, für den dieser Push war, hat Push-Benachrichtigungen aktiviert.',
  fr: "Aucun des destinataires n'a activé les notifications push.",
};
const sentTo = (count: number): StaticTranslationString => ({
  en: `Sent to ${String(count)} ${count === 1 ? 'person' : 'people'}`,
  de: `An ${String(count)} ${count === 1 ? 'Person' : 'Personen'} gesendet`,
  fr: `Envoyée à ${String(count)} ${count === 1 ? 'personne' : 'personnes'}`,
});
const explanation: StaticTranslationString = {
  en: 'Counted per person across all of their devices. Only people who allowed notifications get a push, and only a warning reaches those who turned announcements off; chat reads include everyone. The iPhone and Android apps confirm a push only while they are open.',
  de: 'Pro Person über alle ihre Geräte gezählt. Nur wer Benachrichtigungen erlaubt hat, erhält einen Push, und wer Ankündigungen ausgeschaltet hat, nur eine Warnung; im Chat gelesen zählt alle. Die Apps für iPhone und Android bestätigen einen Push nur, solange sie geöffnet sind.',
  fr: "Compté par personne sur tous ses appareils. Seules les personnes ayant autorisé les notifications reçoivent un push, et celles qui ont désactivé les annonces ne reçoivent que les avertissements ; les lectures dans le chat comptent tout le monde. Les applications iPhone et Android ne confirment un push que lorsqu'elles sont ouvertes.",
};
const inProgressLabel: StaticTranslationString = {
  en: 'Still being delivered. The numbers are as of when this page was opened.',
  de: 'Wird noch zugestellt. Die Zahlen zeigen den Stand beim Öffnen der Seite.',
  fr: "Encore en cours d'envoi. Les chiffres datent de l'ouverture de la page.",
};
const retryingLabel = (count: number): StaticTranslationString => ({
  en: `${String(count)} of them after a failed attempt, retried automatically`,
  de: `${String(count)} davon nach einem fehlgeschlagenen Versuch, wird automatisch wiederholt`,
  fr: `dont ${String(count)} après un essai échoué, renvoyé automatiquement`,
});
const completedIn = (duration: string): StaticTranslationString => ({
  en: `Every device handled within ${duration}.`,
  de: `Alle Geräte innert ${duration} bedient.`,
  fr: `Tous les appareils traités en ${duration}.`,
});
const readInChatLabel: StaticTranslationString = {
  en: 'Read in chat',
  de: 'Im Chat gelesen',
  fr: 'Lue dans le chat',
};

type PushMetric = 'accepted' | 'delivered' | 'clicked' | 'dismissed' | 'failed' | 'pending';

const metricLabels: Record<PushMetric, StaticTranslationString> = {
  accepted: {
    en: 'Accepted by the push service',
    de: 'Vom Push-Dienst angenommen',
    fr: 'Acceptée par le service push',
  },
  delivered: {
    en: 'Confirmed by the device',
    de: 'Vom Gerät bestätigt',
    fr: "Confirmée par l'appareil",
  },
  clicked: { en: 'Opened from push', de: 'Über Push geöffnet', fr: 'Ouverte via push' },
  dismissed: { en: 'Dismissed', de: 'Weggewischt', fr: 'Ignorée' },
  failed: { en: 'Failed', de: 'Fehlgeschlagen', fr: 'Échouée' },
  pending: { en: 'Waiting to be sent', de: 'Noch ausstehend', fr: "En attente d'envoi" },
};

/** Bar colours from Payload's theme, so the summary follows light and dark mode. */
const metricColors: Record<PushMetric, string> = {
  accepted: 'var(--theme-success-300)',
  delivered: 'var(--theme-success-500)',
  clicked: 'var(--theme-elevation-800)',
  dismissed: 'var(--theme-elevation-400)',
  failed: 'var(--theme-error-500)',
  pending: 'var(--theme-warning-500)',
};

/** A duration short enough to read at a glance: seconds, minutes or hours. */
const formatDuration = (seconds: number): string => {
  if (seconds < 90) return `${String(Math.max(1, Math.round(seconds)))} s`;
  if (seconds < 90 * 60) return `${String(Math.round(seconds / 60))} min`;
  return `${String(Math.round(seconds / 3600))} h`;
};

const MetricRow: React.FC<{
  label: string;
  count: number;
  total: number;
  color: string;
}> = ({ label, count, total, color }) => {
  const percentage = total === 0 ? 0 : Math.round((count / total) * 100);
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <span className="tabular-nums">
          {count}
          <span className="ml-2 inline-block w-10 text-right text-(--theme-elevation-500)">
            {percentage}%
          </span>
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-(--theme-elevation-100)">
        <div
          className="h-full rounded-full"
          style={{ width: `${String(percentage)}%`, background: color }}
        />
      </div>
    </li>
  );
};

const DeliveryProgress: React.FC<{
  stats: AnnouncementPushStats;
  delivery: AnnouncementPushDelivery | undefined;
  locale: Locale;
}> = ({ stats, delivery, locale }) => {
  if (stats.pending > 0) {
    return (
      <div className="mb-3 flex flex-col gap-1">
        <Pill pillStyle="warning" size="small" className="self-start">
          {metricLabels.pending[locale]}
        </Pill>
        <p className="m-0 text-sm text-(--theme-elevation-500)">{inProgressLabel[locale]}</p>
        {stats.retrying > 0 && (
          <p className="m-0 text-sm text-(--theme-elevation-500)">
            {retryingLabel(stats.retrying)[locale]}
          </p>
        )}
      </div>
    );
  }
  if (delivery?.completedAt === undefined) return <></>;
  const seconds = (delivery.completedAt.getTime() - delivery.queuedAt.getTime()) / 1000;
  return (
    <p className="m-0 mb-3 text-sm text-(--theme-elevation-500)">
      {completedIn(formatDuration(seconds))[locale]}
    </p>
  );
};

const Summary: React.FC<{
  stats: AnnouncementPushStats;
  delivery: AnnouncementPushDelivery | undefined;
  locale: Locale;
}> = ({ stats, delivery, locale }) => (
  <>
    <p className="m-0 mb-3">{sentTo(stats.recipients)[locale]}</p>
    <DeliveryProgress stats={stats} delivery={delivery} locale={locale} />
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {(['accepted', 'delivered', 'clicked', 'dismissed', 'failed', 'pending'] as const)
        .filter((metric) => metric !== 'pending' || stats.pending > 0)
        .map((metric) => (
          <MetricRow
            key={metric}
            label={metricLabels[metric][locale]}
            count={stats[metric]}
            total={stats.recipients}
            color={metricColors[metric]}
          />
        ))}
    </ul>
    <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-(--theme-elevation-100) pt-3">
      <span>{readInChatLabel[locale]}</span>
      <span className="tabular-nums">{stats.readInChat}</span>
    </div>
  </>
);

/**
 * Sidebar summary of how the push notifications of a published announcement fared:
 * delivery, taps and dismissals per person, next to how many people read it in the chat.
 */
export const AnnouncementPushSummaryField = async ({
  data,
  i18n,
}: UIFieldServerProps): Promise<React.ReactElement> => {
  const locale = getAdminLocale(i18n);
  const chatMessageUuid: unknown = (data as Record<string, unknown> | undefined)?.[
    'chatMessageUuid'
  ];
  const { stats, delivery } =
    typeof chatMessageUuid === 'string' && chatMessageUuid !== ''
      ? await getAnnouncementPushStats(chatMessageUuid)
      : { stats: undefined, delivery: undefined };

  let body: React.ReactNode;
  if (stats === undefined) {
    body = <p className="m-0 text-(--theme-elevation-500)">{notSentYet[locale]}</p>;
  } else if (stats.recipients === 0 && stats.readInChat === 0) {
    body = <p className="m-0 text-(--theme-elevation-500)">{noRecipients[locale]}</p>;
  } else {
    body = (
      <>
        <Summary stats={stats} delivery={delivery} locale={locale} />
        <p className="m-0 mt-3 text-sm text-(--theme-elevation-500)">{explanation[locale]}</p>
      </>
    );
  }

  return (
    <div className="field-type mb-8">
      <FieldLabel label={title[locale]} />
      {body}
    </div>
  );
};
