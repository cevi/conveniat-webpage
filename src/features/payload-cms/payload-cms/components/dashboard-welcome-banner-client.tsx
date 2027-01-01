'use client';

import build from '@/build';
import { FrontendModeLinks } from '@/features/payload-cms/payload-cms/components/frontend-mode-links';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { resetServerData } from '@/features/payload-cms/payload-cms/initialization/deleting/reset-api';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Popup, PopupList } from '@payloadcms/ui';
import { EllipsisIcon } from 'lucide-react';
import type React from 'react';
import { useCallback, useState } from 'react';

const welcomeMessageTitle: StaticTranslationString = {
  de: 'conveniat27 CMS',
  en: 'conveniat27 CMS',
  fr: 'CMS du conveniat27',
};

const welcomeMessage: StaticTranslationString = {
  de: 'Webseite, App und Backoffice an einem Ort verwalten.',
  en: 'Manage the website, the app and the back office in one place.',
  fr: "Gérer le site web, l'app et le backoffice en un seul endroit.",
};

const flushCacheTitle: StaticTranslationString = {
  de: 'Cache leeren',
  en: 'Flush Cache',
  fr: 'Vider le cache',
};

const flushCacheMessage: StaticTranslationString = {
  de: 'Bist du sicher, dass du den Cache leeren möchtest?',
  en: 'Are you sure you want to flush the cache?',
  fr: 'Êtes-vous sûr de vouloir vider le cache?',
};

const flushCacheSuccessMessage: StaticTranslationString = {
  de: 'Cache erfolgreich geleert!',
  en: 'Cache flushed successfully!',
  fr: 'Cache vidé avec succès!',
};

const flushingText: StaticTranslationString = {
  de: 'Leeren...',
  en: 'Flushing...',
  fr: 'Vidage...',
};

const resetInstanceTitle: StaticTranslationString = {
  de: 'Instanz zurücksetzen',
  en: 'Reset Instance',
  fr: "Réinitialiser l'instance",
};

const resetInstanceMessage: StaticTranslationString = {
  de: 'Bist du sicher, dass du diese Instanz zurücksetzen möchtest? Dies wird alle Daten löschen.',
  en: 'Are you sure you want to reset this instance? This will delete all data.',
  fr: 'Êtes-vous sûr de vouloir réinitialiser cette instance? Cela supprimera toutes les données.',
};

const resettingText: StaticTranslationString = {
  de: 'Zurücksetzen...',
  en: 'Resetting...',
  fr: 'Réinitialisation...',
};

const moreActionsLabel: StaticTranslationString = {
  de: 'Weitere Aktionen',
  en: 'More actions',
  fr: "Plus d'actions",
};

const successTitle: StaticTranslationString = {
  de: 'Erfolg',
  en: 'Success',
  fr: 'Succès',
};

const closeButtonLabel: StaticTranslationString = {
  de: 'Schließen',
  en: 'Close',
  fr: 'Fermer',
};

const confirmButtonLabel: StaticTranslationString = {
  de: 'Bestätigen',
  en: 'Confirm',
  fr: 'Confirmer',
};

const errorTitle: StaticTranslationString = {
  de: 'Fehler',
  en: 'Error',
  fr: 'Erreur',
};

const resetInstanceErrorMessage: StaticTranslationString = {
  de: 'Instanz konnte nicht zurückgesetzt werden.',
  en: 'Failed to reset instance.',
  fr: "L'instance n'a pas pu être réinitialisée.",
};

const flushCacheErrorMessage: StaticTranslationString = {
  de: 'Cache konnte nicht geleert werden.',
  en: 'Failed to flush cache.',
  fr: "Le cache n'a pas pu être vidé.",
};

type ModalType = 'flush-cache' | 'reset-instance';
type ModalState = 'confirm' | 'success' | 'error';

const resetHandler = async (): Promise<void> => {
  try {
    await resetServerData();
  } catch (error) {
    console.error(error);
    // The reset invalidates the session or throws a redirect, which can be perceived as an error.
    // We force a redirect to the logout page to ensure a clean state and avoid showing a false positive error.
    globalThis.location.href = '/admin/logout';
  }
};

interface DashboardWelcomeBannerClientProperties {
  locale: Locale;
  /** Whether the flush cache and reset buttons are rendered. Decided on the server by role. */
  showActions: boolean;
  /** Whether the reset button is rendered. Only a development instance may reset. */
  canResetInstance: boolean;
}

export const DashboardWelcomeBannerClient: React.FC<DashboardWelcomeBannerClientProperties> = ({
  locale,
  showActions,
  canResetInstance,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<ModalType>('flush-cache');
  const [modalState, setModalState] = useState<ModalState>('confirm');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const flushCacheHandler = async (): Promise<void> => {
    try {
      const response = await fetch('/api/flush-cache', { method: 'POST' });
      if (response.ok) {
        setModalState('success');
      } else {
        setModalState('error');
      }
    } catch (error) {
      console.error(error);
      setModalState('error');
    }
  };

  const openModal = (type: ModalType): void => {
    setModalType(type);
    setModalState('confirm');
    setIsModalOpen(true);
  };

  const handleConfirm = useCallback(async (): Promise<void> => {
    if (modalState === 'success' || modalState === 'error') {
      setIsModalOpen(false);
      return;
    }

    setIsSubmitting(true);
    try {
      await (modalType === 'reset-instance' ? resetHandler() : flushCacheHandler());
    } finally {
      // If we are resetting, we want to keep the loading state until the page redirects
      if (modalType !== 'reset-instance') {
        setIsSubmitting(false);
      }
    }
  }, [modalState, modalType]);

  const getModalProperties = (): {
    title: string;
    message: string;
    confirmLabel: string;
    hideCancel: boolean;
    confirmVariant: 'primary' | 'danger';
  } => {
    if (modalState === 'success') {
      return {
        title: successTitle[locale],
        message: flushCacheSuccessMessage[locale],
        confirmLabel: closeButtonLabel[locale],
        hideCancel: true,
        confirmVariant: 'primary' as const,
      };
    }

    if (modalState === 'error') {
      return {
        title: errorTitle[locale],
        message:
          modalType === 'reset-instance'
            ? resetInstanceErrorMessage[locale]
            : flushCacheErrorMessage[locale],
        confirmLabel: closeButtonLabel[locale],
        hideCancel: true,
        confirmVariant: 'danger' as const,
      };
    }

    return {
      title: modalType === 'reset-instance' ? resetInstanceTitle[locale] : flushCacheTitle[locale],
      message:
        modalType === 'reset-instance' ? resetInstanceMessage[locale] : flushCacheMessage[locale],
      confirmLabel: confirmButtonLabel[locale],
      hideCancel: false,
      confirmVariant: modalType === 'reset-instance' ? ('danger' as const) : ('primary' as const),
    };
  };

  const modalProperties = getModalProperties();

  return (
    <div className="relative">
      <ConfirmationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirm}
        isSubmitting={isSubmitting}
        locale={locale}
        submittingText={
          modalType === 'reset-instance' ? resettingText[locale] : flushingText[locale]
        }
        {...modalProperties}
      />

      <div className="flex flex-wrap items-start justify-between gap-4 pt-8 pb-2">
        <div>
          <h1 className="mb-1 text-3xl font-bold">
            {welcomeMessageTitle[locale]}
            <span className="ml-3 text-sm font-normal text-(--theme-elevation-600)">
              v{build.version}
            </span>
          </h1>
          <p className="m-0 text-(--theme-elevation-600)">{welcomeMessage[locale]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <FrontendModeLinks locale={locale} />
          {showActions && (
            // away from the links of every day: one slows the site down, the other deletes it
            <Popup
              button={
                <span className="flex h-[24px] items-center rounded-(--style-radius-s) bg-(--theme-elevation-150) px-2 hover:bg-(--theme-elevation-100)">
                  <EllipsisIcon
                    role="img"
                    className="size-4"
                    aria-label={moreActionsLabel[locale]}
                  />
                </span>
              }
              horizontalAlign="right"
              size="fit-content"
              render={({ close }) => (
                <PopupList.ButtonGroup>
                  <PopupList.Button
                    onClick={() => {
                      close();
                      openModal('flush-cache');
                    }}
                  >
                    {flushCacheTitle[locale]}
                  </PopupList.Button>
                  {canResetInstance && (
                    <PopupList.Button
                      className="text-(--theme-error-600)"
                      onClick={() => {
                        close();
                        openModal('reset-instance');
                      }}
                    >
                      {resetInstanceTitle[locale]}
                    </PopupList.Button>
                  )}
                </PopupList.ButtonGroup>
              )}
            />
          )}
        </div>
      </div>
    </div>
  );
};
