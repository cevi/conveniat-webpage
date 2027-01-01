'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { environmentVariables } from '@/config/environment-variables';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { resolveLocation } from '@/features/schedule/utils/location-utils';
import { fetchCeviQrCodeSvg } from '@/lib/cevi-qr-code';
import type { Locale, StaticTranslationString } from '@/types/types';
import { formatScheduleDay } from '@/utils/format-schedule-date-time';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Share2, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

const labels = {
  share: { de: 'Teilen', en: 'Share', fr: 'Partager' },
  qrCode: {
    de: 'QR-Code zu «{title}»',
    en: 'QR code for “{title}”',
    fr: 'Code QR pour «\u00A0{title}\u00A0»',
  },
  qrLoading: {
    de: 'Der QR-Code lädt.',
    en: 'The QR code is loading.',
    fr: 'Le code QR se charge.',
  },
  qrFailed: {
    de: 'QR-Code nicht geladen',
    en: 'QR code not loaded',
    fr: 'Code QR non chargé',
  },
  qrOffline: {
    de: 'Der QR-Code konnte nicht geladen werden. Den Link kannst du trotzdem kopieren.',
    en: 'The QR code could not be loaded. You can still copy the link.',
    fr: 'Le code QR n’a pas pu être chargé. Tu peux quand même copier le lien.',
  },
  qrFailedHint: {
    de: 'Den Link kannst du trotzdem kopieren.',
    en: 'You can still copy the link.',
    fr: 'Tu peux quand même copier le lien.',
  },
  send: { de: 'Link senden', en: 'Send link', fr: 'Envoyer le lien' },
  sendFailed: { de: 'Nicht gesendet', en: 'Not sent', fr: 'Non envoyé' },
  copy: { de: 'Link kopieren', en: 'Copy link', fr: 'Copier le lien' },
  copied: { de: 'Link kopiert', en: 'Link copied', fr: 'Lien copié' },
  copyFailed: { de: 'Nicht kopiert', en: 'Not copied', fr: 'Non copié' },
} satisfies Record<string, StaticTranslationString>;

/** How long the code may take before the sheet says that it could not be loaded. */
const QR_CODE_TIMEOUT_MS = 10_000;

/** How long a button says what became of the tap before it offers its action again. */
const FEEDBACK_MS = 2500;

type Feedback = 'copied' | 'copyFailed' | 'sendFailed';

/** What became of the last tap, for a moment; a new tap starts the moment again. */
const useFeedback = (): [Feedback | undefined, (feedback: Feedback) => void] => {
  const [shown, setShown] = useState<{ feedback: Feedback }>();
  useEffect(() => {
    if (shown === undefined) return;
    const timer = setTimeout(() => setShown(undefined), FEEDBACK_MS);
    return (): void => clearTimeout(timer);
  }, [shown]);
  return [shown?.feedback, (feedback): void => setShown({ feedback })];
};

const BlockQrCode: React.FC<{ url: string; title: string; locale: Locale }> = ({
  url,
  title,
  locale,
}) => {
  const qrCode = useQuery({
    queryKey: ['ceviQrCodeSvg', url],
    meta: { persist: false },
    queryFn: () => fetchCeviQrCodeSvg(url, AbortSignal.timeout(QR_CODE_TIMEOUT_MS)),
    staleTime: Infinity,
    // somebody is holding the phone out, so a failure is said at once, with a button to retry
    retry: false,
  });

  return (
    // as large without the code as with it, so the buttons below stay where they are
    <div className="border-line flex min-h-[250px] w-[250px] items-center justify-center rounded-[14px] border bg-white">
      {qrCode.data !== undefined && (
        // an SVG loaded as an image runs neither scripts nor event handlers, whatever the
        // QR service answered, so it needs no sanitising
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrCode.data)}`}
          alt={labels.qrCode[locale].replace('{title}', () => title)}
          className="h-[220px] w-[220px]"
        />
      )}
      {qrCode.isLoading && qrCode.fetchStatus === 'fetching' && (
        <div role="status" className="bg-quiet h-[202px] w-[202px] animate-pulse rounded-lg">
          <span className="sr-only">{labels.qrLoading[locale]}</span>
        </div>
      )}
      {!qrCode.isFetching && (
        <QueryUnavailable
          query={qrCode}
          offlineDescription={labels.qrOffline[locale]}
          errorTitle={labels.qrFailed[locale]}
          errorDescription={labels.qrFailedHint[locale]}
          locale={locale}
          className="[&>div]:px-3 [&>div]:py-3"
        />
      )}
    </div>
  );
};

/** Hands the link to the phone's share window, where there is one, or to the clipboard. */
const ShareActions: React.FC<{ url: string; title: string; locale: Locale }> = ({
  url,
  title,
  locale,
}) => {
  const [feedback, showFeedback] = useFeedback();
  // the WebView of the Android app and most desktop browsers have no share window
  const canSend = typeof navigator.share === 'function';

  const send = async (): Promise<void> => {
    try {
      await navigator.share({ url, title: `conveniat27 - ${title}`, text: title });
    } catch (error) {
      // closing the share window rejects as well, and so does a second tap while it is open
      const name = error instanceof Error ? error.name : undefined;
      if (name !== 'AbortError' && name !== 'InvalidStateError') showFeedback('sendFailed');
    }
  };

  const copy = async (): Promise<void> => {
    try {
      // missing outside a secure context, and it may refuse the write
      await navigator.clipboard.writeText(url);
      showFeedback('copied');
    } catch {
      showFeedback('copyFailed');
    }
  };

  const isCopyFailed = feedback === 'copyFailed';
  const isSendFailed = feedback === 'sendFailed';
  let CopyIcon = Copy;
  let copyLabel = labels.copy;
  if (feedback === 'copied') {
    CopyIcon = Check;
    copyLabel = labels.copied;
  } else if (isCopyFailed) {
    CopyIcon = X;
    copyLabel = labels.copyFailed;
  }
  const SendIcon = isSendFailed ? X : Share2;
  const copyVariant = canSend ? 'outlined' : 'primary';

  return (
    // one below the other where the two labels do not fit beside each other
    <div className="mt-5 flex w-full flex-wrap gap-2.5">
      {canSend && (
        <Button
          variant={isSendFailed ? 'danger' : 'primary'}
          size="touch"
          className="flex-1 px-3"
          onClick={() => void send()}
        >
          <SendIcon aria-hidden="true" />
          {labels[isSendFailed ? 'sendFailed' : 'send'][locale]}
        </Button>
      )}
      <Button
        variant={isCopyFailed ? 'danger' : copyVariant}
        size="touch"
        className="flex-1 px-3"
        onClick={() => void copy()}
      >
        <CopyIcon aria-hidden="true" />
        {copyLabel[locale]}
      </Button>
      {/* there from the start, as a screen reader only announces what changes in it */}
      <span role="status" className="sr-only">
        {feedback !== undefined && labels[feedback][locale]}
      </span>
    </div>
  );
};

/**
 * The share button of a programme block and its sheet: a QR code somebody else scans from the
 * screen to open the same block, and the link to send or to copy.
 */
export const BlockShareButton: React.FC<{
  entry: Pick<CampScheduleEntry, 'id' | 'title' | 'timeslot' | 'location'>;
  locale: Locale;
  className?: string;
}> = ({ entry, locale, className }) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonReference = useRef<HTMLButtonElement>(null);
  const { id, title, timeslot, location } = entry;

  // the configured host, as the link leaves this device
  const url = `${environmentVariables.NEXT_PUBLIC_APP_HOST_URL}/app/schedule?id=${id}`;
  const details = [
    formatScheduleDay(locale, timeslot.date),
    timeslot.time.split(' - ')[0],
    resolveLocation(location)?.title,
  ].filter((part) => part !== undefined && part !== '');

  return (
    <>
      <button
        ref={buttonReference}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-label={labels.share[locale]}
        className={className}
      >
        <Share2 className="h-5 w-5" aria-hidden="true" />
      </button>
      <BottomSheet
        open={isOpen}
        onOpenChange={setIsOpen}
        title={labels.share[locale]}
        anchor={buttonReference}
      >
        <div className="flex flex-col items-center pt-1 text-center">
          <BlockQrCode url={url} title={title} locale={locale} />
          <p className="font-heading text-heading mt-3.5 max-w-full text-lg leading-snug font-extrabold text-balance wrap-anywhere">
            {title}
          </p>
          <p className="mt-0.5 max-w-full text-[15px] text-balance wrap-anywhere text-green-700 tabular-nums">
            {details.join(' · ')}
          </p>
          <ShareActions url={url} title={title} locale={locale} />
        </div>
      </BottomSheet>
    </>
  );
};
