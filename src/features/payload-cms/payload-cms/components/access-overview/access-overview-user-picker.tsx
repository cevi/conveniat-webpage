'use client';

import { useUserSearch } from '@/features/payload-cms/payload-cms/components/shared/use-user-search';
import { ACCESS_OVERVIEW_USER_PARAMETER } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { toNameWithEmail } from '@/features/payload-cms/payload-cms/utils/user-display-name';
import type { ReactSelectOption } from '@payloadcms/ui';
import { ReactSelect } from '@payloadcms/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { stringify } from 'qs-esm';
import type React from 'react';

const MAX_RESULTS = 20;

interface FoundUser {
  id: string;
  fullName?: string;
  nickname?: string | null;
  email?: string;
}

const toQuery = (term: string): string =>
  stringify({
    depth: 0,
    limit: MAX_RESULTS,
    select: { fullName: true, nickname: true, email: true },
    sort: 'fullName',
    where: {
      or: ['fullName', 'nickname', 'email'].map((field) => ({ [field]: { like: term } })),
    },
  });

/**
 * Picks a person for an admin view, the access overview by default. The choice lives in the
 * address under `parameter`, so the page with a person selected can be shared and reloaded.
 * Clearing it drops the parameter and leaves the others, which a view with two pickers needs.
 */
export const AccessOverviewUserPicker: React.FC<{
  apiRoute: string;
  selected: { id: string; label: string } | undefined;
  placeholder: string;
  noResults: string;
  searchFailed: string;
  parameter?: string;
  inputId?: string;
}> = ({
  apiRoute,
  selected,
  placeholder,
  noResults,
  searchFailed,
  parameter = ACCESS_OVERVIEW_USER_PARAMETER,
  inputId = 'access-overview-user',
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParameters = useSearchParams();
  const { found, isLoading, search } = useUserSearch<FoundUser>(apiRoute, toQuery, searchFailed);

  const handleChange = (option: ReactSelectOption | ReactSelectOption[] | null): void => {
    const picked = Array.isArray(option) ? option[0] : (option ?? undefined);
    const next = new URLSearchParams(searchParameters);
    if (picked === undefined || typeof picked.value !== 'string') next.delete(parameter);
    else next.set(parameter, picked.value);
    router.push(next.size === 0 ? pathname : `${pathname}?${next.toString()}`);
  };

  return (
    <ReactSelect
      inputId={inputId}
      isClearable
      isLoading={isLoading}
      isSearchable
      // the server already matched the term; filtering again would drop matches on the email
      filterOption={() => true}
      noOptionsMessage={() => noResults}
      onChange={handleChange}
      onInputChange={search}
      options={found.map((user) => ({ value: user.id, label: toNameWithEmail(user) }))}
      placeholder={placeholder}
      {...(selected === undefined ? {} : { value: { value: selected.id, label: selected.label } })}
    />
  );
};
