'use client';

import { requestAccessGrants } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-request';
import { accessGrantTexts } from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { Button, ConfirmationModal, toast, useModal } from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import type React from 'react';

/** A right given in the admin panel, in words. */
export interface ListedGrant {
  id: string;
  label: string;
  /** Who gave it, and when. */
  origin: string;
}

const GrantRow: React.FC<{
  grant: ListedGrant;
  groupName: string;
  apiRoute: string;
  locale: Locale;
}> = ({ grant, groupName, apiRoute, locale }) => {
  const router = useRouter();
  const { openModal } = useModal();
  const slug = `access-grant-remove-${grant.id}`;

  const remove = async (): Promise<void> => {
    const answer = await requestAccessGrants(
      `${apiRoute}/access-grants/remove/${grant.id}`,
      locale,
      { method: 'POST' },
    );
    if ('error' in answer) toast.error(answer.error);
    else toast.success(accessGrantTexts.removed[locale]);
    router.refresh();
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-0 border-b border-solid border-(--theme-elevation-150) py-2">
      <span>
        {grant.label}
        <span className="block text-xs text-(--theme-elevation-600)">{grant.origin}</span>
      </span>
      <Button
        margin={false}
        size="small"
        buttonStyle="secondary"
        aria-label={`${accessGrantTexts.remove[locale]}: ${grant.label}`}
        onClick={() => openModal(slug)}
      >
        {accessGrantTexts.remove[locale]}
      </Button>
      <ConfirmationModal
        modalSlug={slug}
        heading={accessGrantTexts.removeTitle[locale]}
        body={`${groupName}: ${grant.label}`}
        confirmLabel={accessGrantTexts.remove[locale]}
        onConfirm={remove}
      />
    </li>
  );
};

/** The rights a group was given in the admin panel, each with the way to take it away. */
export const AccessGrantList: React.FC<{
  grants: ListedGrant[];
  groupName: string;
  apiRoute: string;
  locale: Locale;
}> = ({ grants, groupName, apiRoute, locale }) =>
  grants.length === 0 ? (
    <p className="m-0 text-sm text-(--theme-elevation-600)">{accessGrantTexts.none[locale]}</p>
  ) : (
    <ul className="m-0 list-none p-0 text-sm">
      {grants.map((grant) => (
        <GrantRow
          key={grant.id}
          grant={grant}
          groupName={groupName}
          apiRoute={apiRoute}
          locale={locale}
        />
      ))}
    </ul>
  );
