import type { RealtimeConnectionStatus } from '@/features/chat/utils/realtime-connection';
import type { StaticTranslationString } from '@/types/types';

export const realtimeStatusLabels: Record<RealtimeConnectionStatus, StaticTranslationString> = {
  live: { de: 'Live', en: 'Live', fr: 'Live' },
  connecting: { de: 'Verbinde…', en: 'Connecting…', fr: 'Connexion…' },
  offline: { de: 'Nicht live', en: 'Not live', fr: 'Hors ligne' },
};

export const realtimeStatusDescriptions: Record<RealtimeConnectionStatus, StaticTranslationString> =
  {
    live: {
      de: 'Live-Synchronisierung aktiv – neue Meldungen erscheinen automatisch.',
      en: 'Live sync active – new alerts appear automatically.',
      fr: 'Synchronisation en direct active – les nouvelles alertes apparaissent automatiquement.',
    },
    connecting: {
      de: 'Verbindung wird aufgebaut – Änderungen können kurz fehlen.',
      en: 'Connecting – updates may be missing for a moment.',
      fr: 'Connexion en cours – des mises à jour peuvent manquer un instant.',
    },
    offline: {
      de: 'Keine Live-Verbindung! Neue Meldungen erscheinen NICHT automatisch. Zum erneuten Verbinden klicken.',
      en: 'No live connection! New alerts will NOT appear automatically. Click to reconnect.',
      fr: 'Pas de connexion en direct ! Les nouvelles alertes n’apparaîtront PAS automatiquement. Cliquez pour reconnecter.',
    },
  };
