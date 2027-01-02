'use client';

import { useDataAgeText } from '@/hooks/use-data-age-text';
import { useOnlineStatus } from '@/hooks/use-online-status';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { WifiOff } from 'lucide-react';
import type React from 'react';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

// short enough for one line on a 320px phone
const offlineText: StaticTranslationString = {
  de: 'Du bist offline',
  en: 'You are offline',
  fr: 'Vous êtes hors ligne',
};

const OfflineNoteContext = createContext<string | undefined>(undefined);
const SetOfflineNoteContext = createContext<(note: string | undefined) => void>(() => {});

/** Holds what the current page adds to the app's offline banner. */
export const OfflineNoteProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [note, setNote] = useState<string>();
  return (
    <SetOfflineNoteContext.Provider value={setNote}>
      <OfflineNoteContext.Provider value={note}>{children}</OfflineNoteContext.Provider>
    </SetOfflineNoteContext.Provider>
  );
};

/** Adds a short note to the offline banner while the page is shown, like how old its data is. */
export const SetOfflineNote: React.FC<{ note: string | undefined }> = ({ note }) => {
  const setNote = useContext(SetOfflineNoteContext);
  useEffect(() => {
    setNote(note);
    return (): void => setNote(undefined);
  }, [note, setNote]);
  return <></>;
};

interface DataAgeProperties {
  /** the `dataUpdatedAt` of each answer the page shows, 0 for one that is not there */
  fetchedAt: readonly number[];
  locale: Locale;
}

const DataAgeNote: React.FC<DataAgeProperties> = ({ fetchedAt, locale }) => (
  <SetOfflineNote note={useDataAgeText(locale, fetchedAt)} />
);

/**
 * Says in the offline banner how old the data of the page is, see {@link useDataAgeText}. A component
 * of its own, so the clock renders this again and not the page. Without data it does not read the
 * clock: a page rendered during the build must not, and has none.
 */
export const SetOfflineDataAge: React.FC<DataAgeProperties> = ({ fetchedAt, locale }) =>
  fetchedAt.some((time) => time > 0) ? (
    <DataAgeNote fetchedAt={fetchedAt} locale={locale} />
  ) : (
    <></>
  );

/**
 * Sets the banner's height as `--offline-banner-height` on its parent while it is shown. The
 * banner sticks under the header and so lies over whatever is fixed there, like the map with its
 * search; that reads the variable to start below the banner instead.
 */
const usePublishedBannerHeight = (banner: HTMLDivElement | undefined): void => {
  useEffect(() => {
    const parent = banner?.parentElement;
    if (banner === undefined || parent === null || parent === undefined) return;
    const observer = new ResizeObserver(() => {
      parent.style.setProperty('--offline-banner-height', `${banner.offsetHeight}px`);
    });
    observer.observe(banner);
    return (): void => {
      observer.disconnect();
      parent.style.removeProperty('--offline-banner-height');
    };
  }, [banner]);
};

/**
 * Says that the device has no connection, as long as it has none.
 *
 * The app keeps working offline from its caches, so without this a user cannot tell a quiet
 * chat or a tap that leads nowhere from a missing connection.
 *
 * The locale comes in as a prop: reading it from the pathname would make the banner a dynamic
 * hole in the prerendered app shell, and the shell the service worker serves offline never
 * fills that hole.
 */
export const OfflineBanner: React.FC<{
  locale: Locale;
  className?: string;
  /** for a page that covers the app's banner with its own; without it, see `SetOfflineNote` */
  note?: string | undefined;
}> = ({ locale, className, note }) => {
  const isOnline = useOnlineStatus();
  const pageNote = useContext(OfflineNoteContext);
  const shownNote = note ?? pageNote;
  const [banner, setBanner] = useState<HTMLDivElement>();
  // stable, or React would detach and attach the ref, and set the state, on every render
  const bannerReference = useCallback((element: HTMLDivElement | null): void => {
    setBanner(element ?? undefined);
  }, []);
  usePublishedBannerHeight(banner);

  if (isOnline) return <></>;

  return (
    <div
      ref={bannerReference}
      role="status"
      className={cn(
        'font-body border-line bg-quiet flex w-full items-center gap-2.5 border-b px-5 py-2.5 text-sm text-green-700',
        className,
      )}
    >
      <WifiOff className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
      {/* the note moves to a line of its own where the two do not fit side by side */}
      <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
        <span>{offlineText[locale]}</span>
        {shownNote !== undefined && <span className="tabular-nums">{shownNote}</span>}
      </span>
    </div>
  );
};
