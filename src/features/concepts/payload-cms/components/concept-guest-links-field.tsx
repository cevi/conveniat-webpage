'use client';

import { GuestLinkForm } from '@/features/concepts/payload-cms/components/guest-link-form';
import { requestGuestLinks } from '@/features/concepts/payload-cms/components/guest-link-request';
import { guestLinkTexts as texts } from '@/features/concepts/payload-cms/concept-admin-texts';
import type { GuestLinkSummary } from '@/features/concepts/payload-cms/concept-guest-link-endpoints';
import { formatConceptTime, formatShortDate } from '@/features/concepts/texts';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { formatErrorText } from '@/utils/user-error-message';
import {
  Banner,
  Button,
  Drawer,
  Pill,
  toast,
  useDocumentInfo,
  useModal,
  useTranslation,
} from '@payloadcms/ui';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';

const DRAWER_SLUG = 'concept-guest-link';
const CELL = 'px-5 py-3 text-left align-top';

type LinkState = 'active' | 'expired' | 'revoked';

const stateOf = (link: GuestLinkSummary): LinkState => {
  if (link.revokedAt !== undefined) return 'revoked';
  return new Date(link.expiresAt) <= new Date() ? 'expired' : 'active';
};

interface GuestLinks {
  links: GuestLinkSummary[] | undefined;
  error: string | undefined;
  reload: () => void;
}

/** The links of a page, loaded when the document opens and again after every change. */
const useGuestLinks = (pageId: string | undefined, locale: Locale): GuestLinks => {
  const [links, setLinks] = useState<GuestLinkSummary[]>();
  const [error, setError] = useState<string>();
  const load = useCallback(async (): Promise<void> => {
    if (pageId === undefined) return;
    const answer = await requestGuestLinks<{ links: GuestLinkSummary[] }>(`page/${pageId}`, locale);
    if ('error' in answer) setError(answer.error);
    else {
      setLinks(answer.data.links);
      setError(undefined);
    }
  }, [pageId, locale]);
  useEffect(() => {
    // the list comes from the server, and the state is set once it answered
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  return { links, error, reload: () => void load() };
};

const GuestLinkTable: React.FC<{
  links: GuestLinkSummary[];
  locale: Locale;
  onRevoke: (link: GuestLinkSummary) => void;
}> = ({ links, locale, onRevoke }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[640px] border-collapse">
      <thead>
        <tr className="border-0 border-b border-solid border-(--theme-elevation-100) text-(--theme-elevation-600)">
          {(['label', 'expires', 'lastUsed', 'answers', 'state'] as const).map((key) => (
            <th key={key} className={cn(CELL, 'font-normal')}>
              {texts[key][locale]}
            </th>
          ))}
          <th className={CELL} />
        </tr>
      </thead>
      <tbody>
        {links.map((link) => {
          const state = stateOf(link);
          return (
            <tr
              key={link.id}
              className="border-0 border-b border-solid border-(--theme-elevation-100) last:border-b-0"
            >
              <td className={CELL}>{link.label}</td>
              <td className={CELL}>{formatShortDate(link.expiresAt, locale)}</td>
              <td className={CELL}>
                {link.lastUsedAt === undefined ? (
                  <span className="text-(--theme-elevation-500)">–</span>
                ) : (
                  formatConceptTime(link.lastUsedAt, locale)
                )}
              </td>
              <td className={CELL}>{texts[link.showAnswers ? 'seesAll' : 'seesOwn'][locale]}</td>
              <td className={CELL}>
                <Pill size="small" pillStyle={state === 'active' ? 'success' : 'light-gray'}>
                  {texts[state][locale]}
                </Pill>
              </td>
              <td className={cn(CELL, 'text-right')}>
                {state === 'active' && (
                  <Button
                    margin={false}
                    size="small"
                    buttonStyle="pill"
                    onClick={() => onRevoke(link)}
                  >
                    {texts.revoke[locale]}
                  </Button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

/** Lists the guest links of a concept page, makes new ones and revokes them. */
const ConceptGuestLinksField: React.FC = () => {
  const { id } = useDocumentInfo();
  const { i18n } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);
  const { closeModal, openModal } = useModal();
  const pageId = id === undefined ? undefined : String(id);
  const { links, error, reload } = useGuestLinks(pageId, locale);
  // a fresh form for every opening
  const [opening, setOpening] = useState(0);
  const [revoking, setRevoking] = useState<GuestLinkSummary>();
  const [isBusy, setIsBusy] = useState(false);

  const revoke = async (link: GuestLinkSummary): Promise<void> => {
    setIsBusy(true);
    const answer = await requestGuestLinks(`revoke/${link.id}`, locale, {});
    setIsBusy(false);
    setRevoking(undefined);
    if ('error' in answer) toast.error(answer.error);
    else toast.success(texts.wasRevoked[locale]);
    reload();
  };

  return (
    <section className="mt-6 overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3">
        <h3 className="m-0 text-base font-semibold">{texts.title[locale]}</h3>
        {pageId !== undefined && (
          <Button
            margin={false}
            size="small"
            onClick={() => {
              setOpening((count) => count + 1);
              openModal(DRAWER_SLUG);
            }}
          >
            {texts.add[locale]}
          </Button>
        )}
      </div>
      <p className="m-0 max-w-3xl px-5 pt-4 text-(--theme-elevation-600)">
        {texts[pageId === undefined ? 'saveFirst' : 'intro'][locale]}
      </p>
      {error !== undefined && (
        <div className="px-5 pt-4">
          <Banner type="error">{error}</Banner>
        </div>
      )}
      {links !== undefined && links.length > 0 ? (
        <GuestLinkTable links={links} locale={locale} onRevoke={setRevoking} />
      ) : (
        <p className="m-0 px-5 pt-2 pb-4">{links !== undefined && texts.empty[locale]}</p>
      )}
      {pageId !== undefined && (
        <Drawer slug={DRAWER_SLUG} title={texts.add[locale]}>
          <GuestLinkForm
            key={opening}
            pageId={pageId}
            locale={locale}
            onCreated={reload}
            onDone={() => closeModal(DRAWER_SLUG)}
          />
        </Drawer>
      )}
      <ConfirmationModal
        isOpen={revoking !== undefined}
        onClose={() => setRevoking(undefined)}
        onConfirm={() => (revoking === undefined ? undefined : revoke(revoking))}
        isSubmitting={isBusy}
        locale={locale}
        title={formatErrorText(texts.revokeTitle[locale], { label: revoking?.label ?? '' })}
        message={texts.revokeMessage[locale]}
        confirmLabel={texts.revoke[locale]}
        submittingText={texts.revoking[locale]}
        confirmVariant="danger"
      />
    </section>
  );
};

export default ConceptGuestLinksField;
