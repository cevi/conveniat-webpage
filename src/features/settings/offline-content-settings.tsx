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

const unfinishedText: StaticTranslationString = {
  en: 'Not finished yet. It continues by itself when you are online.',
  de: 'Noch nicht fertig. Lädt mit Netz von selbst weiter.',
  fr: 'Pas encore terminé. Continue automatiquement avec du réseau.',
};

const continueButton: StaticTranslationString = {
  en: 'Continue now',
  de: 'Jetzt weiterladen',
  fr: 'Continuer maintenant',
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

const downloadFailedText: StaticTranslationString = {
  en: 'The download did not finish. Try again with a good connection.',
  de: 'Der Download wurde nicht fertig. Versuche es mit gutem Netz nochmals.',
  fr: 'Le téléchargement ne s’est pas terminé. Réessaie avec une bonne connexion.',
};

const updateFailedText: StaticTranslationString = {
  en: 'Not updated. What you downloaded before is still there.',
  de: 'Nicht aktualisiert. Was du schon heruntergeladen hast, bleibt da.',
  fr: 'Pas mis à jour. Ce que tu as déjà téléchargé reste là.',
};

interface OfflineContentSettingsProperties {
  locale: Locale;
}

export const OfflineContentSettings: React.FC<OfflineContentSettingsProperties> = ({ locale }) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { status, hasContent, isUnfinished, progress, startDownload, deleteContent } =
    useOfflineDownload({
      checkCacheOnMount: true,
      dataSyncFn: () => syncAllOfflineData({ trpc, queryClient }),
    });

  let errorMessage: string | undefined;
  if (status === 'sw-error') errorMessage = offlineUnavailableText[locale];
  else if (status === 'error') {
    errorMessage = (hasContent ? updateFailedText : downloadFailedText)[locale];
  }

  const isDownloading = status === 'downloading';
  const isOn = hasContent || isUnfinished;
  let stateText = notDownloadedText[locale];
  if (!isDownloading && isOn) stateText = (isUnfinished ? unfinishedText : downloadedText)[locale];
  const reloadLabel = (isUnfinished ? continueButton : updateButton)[locale];

  return (
    <SettingsRow
      title={offlineSettingsTitle[locale]}
      subtitle={stateText}
      error={errorMessage}
      action={
        <>
          {isOn && !isDownloading && (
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
            checked={isOn || isDownloading}
            onCheckedChange={(checked) => {
              if (checked) {
                startDownload();
              } else {
                void deleteContent();
              }
            }}
            disabled={isDownloading || status === 'sw-error'}
            loading={isDownloading}
          />
        </>
      }
    >
      {isDownloading && (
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
