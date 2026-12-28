'use client';

import type { AuditAction } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { AUDIT_ACTIONS } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import type { AuditLogFilters } from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import {
  actionLabels,
  auditLogTexts as texts,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-texts';
import type { Locale } from '@/types/types';
import { Button, DatePicker, FieldLabel, ReactSelect, TextInput } from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import { stringify } from 'qs-esm';
import type React from 'react';
import { useState } from 'react';

const pad = (value: number): string => String(value).padStart(2, '0');

/** The day the picker shows, in its own time zone, as the address holds it. */
const toDay = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const DayFilter: React.FC<{
  id: string;
  label: string;
  value: string | undefined;
  onChange: (day: string | undefined) => void;
}> = ({ id, label, value, onChange }) => (
  <div>
    <FieldLabel htmlFor={id} label={label} />
    <DatePicker
      pickerAppearance="dayOnly"
      displayFormat="dd.MM.yyyy"
      {...(value === undefined ? {} : { value: new Date(`${value}T12:00:00`) })}
      // the picker's cross clears the date
      onChange={(date: Date | null) => onChange(date === null ? undefined : toDay(date))}
      overrides={{ id }}
    />
  </div>
);

/** The filters are the address, so a filtered view can be shared. */
export const AuditLogFilterForm: React.FC<{
  filters: AuditLogFilters;
  route: string;
  locale: Locale;
}> = ({ filters, route, locale }) => {
  const router = useRouter();
  const [draft, setDraft] = useState(filters);
  const change = (part: {
    [Name in keyof AuditLogFilters]: AuditLogFilters[Name] | undefined;
  }): void => setDraft((current) => ({ ...current, ...part }) as AuditLogFilters);
  const actions = AUDIT_ACTIONS.map((action) => ({
    value: action,
    label: actionLabels[action][locale],
  }));
  const selected = actions.find(({ value }) => value === draft.action);

  return (
    <form
      className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        router.push(`${route}?${stringify(draft)}`);
      }}
    >
      <TextInput
        path="audit-log-person"
        label={texts.person[locale]}
        value={draft.person ?? ''}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          change({ person: event.target.value })
        }
      />
      <div>
        <FieldLabel htmlFor="audit-log-action" label={texts.what[locale]} />
        <ReactSelect
          inputId="audit-log-action"
          isClearable
          options={actions}
          placeholder={texts.all[locale]}
          {...(selected === undefined ? {} : { value: selected })}
          onChange={(option) => {
            const picked = Array.isArray(option) ? option[0] : option;
            change({ action: (picked?.value ?? undefined) as AuditAction | undefined });
          }}
        />
      </div>
      <TextInput
        path="audit-log-target"
        label={texts.targetId[locale]}
        value={draft.target ?? ''}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          change({ target: event.target.value })
        }
      />
      <DayFilter
        id="audit-log-from"
        label={texts.from[locale]}
        value={draft.from}
        onChange={(from) => change({ from })}
      />
      <DayFilter
        id="audit-log-until"
        label={texts.until[locale]}
        value={draft.until}
        onChange={(until) => change({ until })}
      />
      <Button type="submit" size="medium" margin={false}>
        {texts.filter[locale]}
      </Button>
    </form>
  );
};
