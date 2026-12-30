'use client';

import { connectingText } from '@/components/ui/buttons/login-button-content';
import { IconTile } from '@/components/ui/icon-tile';
import { forumMapText } from '@/features/map/components/forum/forum-map-texts';
import type { ForumAccess } from '@/features/map/hooks/use-forum-access';
import { OPEN_REPORTS_LIMIT } from '@/features/map/hooks/use-open-reports';
import { useLogin } from '@/hooks/use-login';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { problemReportText } from '@/lib/problem-report-texts';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ChevronRight, Loader2, LogIn, MessageCircleQuestion, WifiOff } from 'lucide-react';
import Link from 'next/link';
import type React from 'react';
import { useEffect, useRef } from 'react';

const loginHint: StaticTranslationString = {
  de: 'Melde dich dafür mit der Cevi.DB an.',
  en: 'Log in with the Cevi.DB to do this.',
  fr: 'Connecte-toi pour cela avec la Cevi.DB.',
};

const rowClassName =
  'focus-visible:focus-surface border-line mt-3 flex min-h-[60px] w-full cursor-pointer items-center gap-3 rounded-[14px] border bg-white px-3 py-2 text-left transition-colors hover:border-green-300 disabled:cursor-not-allowed disabled:opacity-60';

/** The big row: what it does, a line on what it is for, and a chevron. */
const RowContent: React.FC<{
  icon: React.ComponentProps<typeof IconTile>['icon'];
  title: string;
  description: string;
  spins?: boolean;
}> = ({ icon, title, description, spins = false }) => (
  <>
    <IconTile icon={icon} className={cn(spins && '[&_svg]:animate-spin')} />
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] leading-5 font-semibold text-green-900">{title}</span>
      <span className="block text-[13px] leading-[18px] text-balance text-green-700">
        {description}
      </span>
    </span>
    <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
  </>
);

const openReportsText = (count: number, locale: Locale): string => {
  if (count === 0) return forumMapText.reportHint[locale];
  if (count === 1) return forumMapText.oneReportOpen[locale];
  return forumMapText.reportsOpen[locale].replace(
    '{{count}}',
    count < OPEN_REPORTS_LIMIT ? String(count) : `${String(OPEN_REPORTS_LIMIT)}+`,
  );
};

/**
 * "Problem melden" on the details of a place, visible without pulling the sheet up. It opens the
 * usual problems of the place, or the form at `formHref` for a place without any. A guest logs in
 * first: a report they sent got a 401, which signs the client out and sends it back to
 * `/entrypoint`, out of the map they were using.
 */
export const ReportEntry: React.FC<{
  access: Exclude<ForumAccess, 'off'>;
  openReportCount: number;
  formHref: string;
  /** opens the usual problems; missing for a place without any */
  onChooseProblem: (() => void) | undefined;
  /** the user just came back from the usual problems, whose button is gone */
  takesFocus: boolean;
  locale: Locale;
}> = ({ access, openReportCount, formHref, onChooseProblem, takesFocus, locale }) => {
  const isOnline = useOnlineStatus();
  const { login, isConnecting } = useLogin();
  const title = problemReportText.title[locale];
  const chooseButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takesFocus) chooseButton.current?.focus({ preventScroll: true });
  }, [takesFocus]);

  if (!isOnline) {
    return (
      <button type="button" disabled className={rowClassName}>
        <RowContent icon={WifiOff} title={title} description={problemReportText.offline[locale]} />
      </button>
    );
  }

  if (access === 'guest') {
    return (
      <button
        type="button"
        onClick={() => login('/entrypoint')}
        disabled={isConnecting}
        className={rowClassName}
      >
        <RowContent
          icon={isConnecting ? Loader2 : LogIn}
          spins={isConnecting}
          title={isConnecting ? connectingText[locale] : title}
          description={loginHint[locale]}
        />
      </button>
    );
  }

  const content = (
    <RowContent
      icon={MessageCircleQuestion}
      title={title}
      description={openReportsText(openReportCount, locale)}
    />
  );
  // while the session loads, the row stands where it will be used a moment later
  return onChooseProblem !== undefined || access === 'loading' ? (
    <button
      ref={chooseButton}
      type="button"
      onClick={onChooseProblem}
      disabled={access === 'loading'}
      className={rowClassName}
    >
      {content}
    </button>
  ) : (
    <Link href={formHref} className={rowClassName}>
      {content}
    </Link>
  );
};
