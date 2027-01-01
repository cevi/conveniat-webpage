'use client';

import { ceviDatabaseSessionTexts as texts } from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-texts';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { fetchJson } from '@/features/payload-cms/payload-cms/components/shared/fetch-json';
import {
  browserCookieProblemMessages,
  findBrowserCookieProblem,
} from '@/features/payload-cms/payload-cms/utils/cevidb-browser-cookie';
import type { CeviDatabaseSessionState } from '@/features/payload-cms/payload-cms/utils/cevidb-session-keepalive';
import type { Locale } from '@/types/types';
import { Banner, Button, Drawer, TextareaInput, toast, useModal } from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useState } from 'react';

const DRAWER = 'cevidb-session-cookie';

interface SessionActionsProperties {
  hasCookie: boolean;
  /** where the session is saved; its endpoints are below */
  url: string;
  /** the Cevi.DB somebody signs in to */
  host: string;
  locale: Locale;
}

const requestCheck = async (url: string): Promise<CeviDatabaseSessionState> => {
  const { state } = await fetchJson<{ state: CeviDatabaseSessionState }>(`${url}/check`, 'POST');
  return state;
};

/** A text whose parts between `**` are bold. */
const Emphasised: React.FC<{ text: string }> = ({ text }) =>
  text
    .split('**')
    .map((part, index) => (index % 2 === 1 ? <strong key={part}>{part}</strong> : part));

const Step: React.FC<{ number: number; children: React.ReactNode }> = ({ number, children }) => (
  <li className="flex gap-3">
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--theme-elevation-100) text-sm font-semibold"
    >
      {number}
    </span>
    <div className="min-w-0 flex-1 pt-0.5">{children}</div>
  </li>
);

const CookieForm: React.FC<
  Omit<SessionActionsProperties, 'hasCookie'> & { onDone: () => void }
> = ({ url, host, locale, onDone }) => {
  const router = useRouter();
  const [cookie, setCookie] = useState('');
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const save = async (): Promise<void> => {
    const problem = findBrowserCookieProblem(cookie);
    if (problem !== undefined) {
      setError(browserCookieProblemMessages[problem][locale]);
      return;
    }
    setIsBusy(true);
    setError(undefined);
    try {
      await fetchJson(url, 'POST', { browserCookie: cookie.trim() });
    } catch {
      setError(texts.failed[locale]);
      setIsBusy(false);
      return;
    }
    const state = await requestCheck(url).catch(() => 'unreachable' as const);
    setIsBusy(false);
    router.refresh();
    if (state === 'expired') {
      setError(texts.savedExpired[locale]);
      return;
    }
    if (state === 'alive') toast.success(texts.savedAlive[locale]);
    else toast.warning(texts.savedUnchecked[locale]);
    onDone();
  };

  return (
    <div className="max-w-2xl pb-16">
      <p className="mt-0 mb-6 text-(--theme-elevation-600)">{texts.neverShown[locale]}</p>
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        <Step number={1}>
          <Emphasised text={texts.stepSignIn[locale].replace('{host}', () => host)} />
        </Step>
        <Step number={2}>{texts.stepCopy[locale]}</Step>
        <Step number={3}>
          <TextareaInput
            path="cevidb-session-cookie"
            label={texts.stepPaste[locale]}
            placeholder="_session_id=…; remember_person_token=…"
            rows={3}
            value={cookie}
            onChange={(event) => setCookie(event.target.value)}
          />
        </Step>
        <Step number={4}>
          <Emphasised text={texts.stepClose[locale]} />
        </Step>
      </ol>
      {error !== undefined && (
        <div role="alert" className="mt-6">
          <Banner type="error">{error}</Banner>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          margin={false}
          disabled={isBusy || cookie.trim() === ''}
          onClick={() => void save()}
        >
          {texts[isBusy ? 'saving' : 'save'][locale]}
        </Button>
        <Button margin={false} buttonStyle="secondary" disabled={isBusy} onClick={onDone}>
          {texts.cancel[locale]}
        </Button>
      </div>
    </div>
  );
};

/** What can be done with the session: check it, delete its cookie, or store a new one. */
export const CeviDatabaseSessionActions: React.FC<SessionActionsProperties> = ({
  hasCookie,
  url,
  host,
  locale,
}) => {
  const router = useRouter();
  const { closeModal, openModal } = useModal();
  // a fresh form for every opening, so that no cookie stays in a closed drawer
  const [opening, setOpening] = useState(0);
  const [isChecking, setIsChecking] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const check = async (): Promise<void> => {
    setIsChecking(true);
    try {
      const state = await requestCheck(url);
      if (state === 'alive') toast.success(texts.isAlive[locale]);
      if (state === 'expired') toast.error(texts.isExpired[locale]);
      if (state === 'unreachable') toast.warning(texts.isUnreachable[locale]);
      router.refresh();
    } catch {
      toast.error(texts.failed[locale]);
    }
    setIsChecking(false);
  };

  const deleteCookie = async (): Promise<void> => {
    setIsDeleting(true);
    try {
      await fetchJson(`${url}/delete-cookie`, 'POST');
      toast.success(texts.deleted[locale]);
      router.refresh();
    } catch {
      toast.error(texts.failed[locale]);
    }
    setIsDeleting(false);
    setIsAsking(false);
  };

  const closeDrawer = (): void => {
    closeModal(DRAWER);
    setOpening((count) => count + 1);
  };

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {hasCookie && (
        <>
          <Button
            margin={false}
            buttonStyle="icon-label"
            className="p-0!"
            disabled={isChecking}
            onClick={() => void check()}
          >
            {texts[isChecking ? 'checking' : 'check'][locale]}
          </Button>
          <Button
            margin={false}
            buttonStyle="icon-label"
            className="p-0!"
            onClick={() => setIsAsking(true)}
          >
            {texts.delete[locale]}
          </Button>
        </>
      )}
      <Button
        margin={false}
        size="small"
        onClick={() => {
          setOpening((count) => count + 1);
          openModal(DRAWER);
        }}
      >
        {texts[hasCookie ? 'replace' : 'store'][locale]}
      </Button>
      <Drawer slug={DRAWER} title={texts[hasCookie ? 'replace' : 'store'][locale]}>
        <CookieForm key={opening} url={url} host={host} locale={locale} onDone={closeDrawer} />
      </Drawer>
      <ConfirmationModal
        isOpen={isAsking}
        onClose={() => setIsAsking(false)}
        onConfirm={deleteCookie}
        title={texts.askDelete[locale]}
        message={texts.deleteConsequence[locale]}
        isSubmitting={isDeleting}
        confirmLabel={texts.delete[locale]}
        submittingText={texts.deleting[locale]}
        confirmVariant="danger"
        locale={locale}
      />
    </div>
  );
};
