'use client';
import { Button } from '@/components/ui/buttons/button';
import { Switch } from '@/components/ui/switch';
import { SettingsRow } from '@/features/settings/components/settings-row';
import { useOfflineDownload } from '@/hooks/use-offline-download';
import { syncAllOfflineData } from '@/lib/chat-sync';
import type { Locale, StaticTranslationString } from '@/types/types';
import { motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import type React from 'react';

import { useTRPC } from '@/trpc/client';
import { useQueryClient } from '@tanstack/react-query';

const offlineSettingsTitle: StaticTranslationString = {
  en: 'Offline Mode',
  de: 'Offline-Modus',
  fr: 'Mode hors ligne',
};

const updateButton: StaticTranslationString = {
  en: 'Update',
  de: 'Aktualisieren',
  fr: 'Mettre à jour',
};

const downloadedText: StaticTranslationString = {
  en: 'Downloaded',
  de: 'Heruntergeladen',
  fr: 'Téléchargé',
};

const notDownloadedText: StaticTranslationString = {
  en: 'Not downloaded',
  de: 'Nicht heruntergeladen',
  fr: 'Non téléchargé',
};

const downloadFailedText: StaticTranslationString = {
  en: 'Download failed. Check your connection and try again.',
  de: 'Download fehlgeschlagen. Prüfe deine Verbindung und versuche es nochmals.',
  fr: 'Échec du téléchargement. Vérifie ta connexion et réessaie.',
};

const updateFailedText: StaticTranslationString = {
  en: 'Update failed. Your earlier download is still there.',
  de: 'Aktualisierung fehlgeschlagen. Dein früherer Download ist noch da.',
  fr: 'Échec de la mise à jour. Ton téléchargement précédent est toujours là.',
};

const retryButton: StaticTranslationString = {
  en: 'Try again',
  de: 'Nochmals versuchen',
  fr: 'Réessayer',
};

const downloadingText: StaticTranslationString = {
  en: 'Downloading...',
  de: 'Lädt...',
  fr: 'Téléchargement...',
};

const offlineUnavailableText: StaticTranslationString = {
  en: 'Not supported',
  de: 'Nicht unterstützt',
  fr: 'Non supporté',
};

interface OfflineContentSettingsProperties {
  locale: Locale;
}

export const OfflineContentSettings: React.FC<OfflineContentSettingsProperties> = ({ locale }) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { status, progress, hasEarlierDownload, startDownload, deleteContent } = useOfflineDownload(
    {
      checkCacheOnMount: true,
      dataSyncFn: () => syncAllOfflineData({ trpc, queryClient }),
    },
  );

  const displayStatus = status === 'success' ? 'has-content' : status;
  const hasContent =
    displayStatus === 'has-content' || (displayStatus === 'error' && hasEarlierDownload);
  const errorTexts: Partial<Record<typeof status, StaticTranslationString>> = {
    'sw-error': offlineUnavailableText,
    error: hasEarlierDownload ? updateFailedText : downloadFailedText,
  };
  const reloadLabel = (displayStatus === 'error' ? retryButton : updateButton)[locale];

  return (
    <SettingsRow
      title={offlineSettingsTitle[locale]}
      subtitle={hasContent ? downloadedText[locale] : notDownloadedText[locale]}
      error={errorTexts[status]?.[locale]}
      action={
        <>
          {(hasContent || displayStatus === 'error') && (
            <Button
              variant="quiet"
              size="touchIcon"
              onClick={() => {
                startDownload();
              }}
              title={reloadLabel}
              aria-label={reloadLabel}
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          )}
          <Switch
            aria-label={offlineSettingsTitle[locale]}
            checked={hasContent || displayStatus === 'downloading'}
            onCheckedChange={(checked) => {
              if (checked) {
                startDownload();
              } else {
                void deleteContent();
              }
            }}
            disabled={displayStatus === 'downloading' || displayStatus === 'sw-error'}
            loading={displayStatus === 'downloading'}
          />
        </>
      }
    >
      {displayStatus === 'downloading' && (
        <div className="space-y-1">
          <div className="flex justify-between text-[13px] font-medium text-green-700 tabular-nums">
            <span>{downloadingText[locale]}</span>
            <span>
              {progress.total > 0
                ? Math.min(100, Math.round((progress.current / progress.total) * 100))
                : 0}
              %
            </span>
          </div>
          <div className="bg-quiet h-1.5 w-full overflow-hidden rounded-full">
            <motion.div
              className="bg-conveniat-green h-full"
              initial={{ width: 0 }}
              animate={{
                width: `${progress.total > 0 ? Math.min(100, (progress.current / progress.total) * 100) : 0}%`,
              }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
            />
          </div>
        </div>
      )}
    </SettingsRow>
  );
};
