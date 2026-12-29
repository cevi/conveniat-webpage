'use client';

import { protocolTexts as texts } from '@/features/payload-cms/payload-cms/components/protocol/protocol-texts';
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

const SelectFilter: React.FC<{
  id: string;
  label: string;
  options: { value: string; label: string }[];
  value: string | undefined;
  placeholder: string;
  onChange: (value: string | undefined) => void;
}> = ({ id, label, options, value, placeholder, onChange }) => {
  const selected = options.find((option) => option.value === value);
  return (
    <div>
      <FieldLabel htmlFor={id} label={label} />
      <ReactSelect
        inputId={id}
        isClearable
        options={options}
        placeholder={placeholder}
        {...(selected === undefined ? {} : { value: selected })}
        onChange={(option) => {
          const picked = Array.isArray(option) ? option[0] : option;
          onChange(picked?.value as string | undefined);
        }}
      />
    </div>
  );
};

/** One filter, by its name in the address. */
export type ProtocolFilterField = { name: string; label: string } & (
  { type: 'text' | 'day' } | { type: 'select'; options: { value: string; label: string }[] }
);

/** The filters are the address, so a filtered view can be shared. The row has room for five. */
export const ProtocolFilterForm: React.FC<{
  fields: ProtocolFilterField[];
  filters: Record<string, string>;
  route: string;
  locale: Locale;
}> = ({ fields, filters, route, locale }) => {
  const router = useRouter();
  const [draft, setDraft] = useState<Record<string, string | undefined>>(filters);

  return (
    <form
      className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        router.push(`${route}?${stringify(draft)}`);
      }}
    >
      {fields.map((field) => {
        const { name, label } = field;
        const id = `protocol-${name}`;
        const change = (value: string | undefined): void =>
          setDraft((current) => ({ ...current, [name]: value }));
        switch (field.type) {
          case 'text': {
            return (
              <TextInput
                key={name}
                path={id}
                label={label}
                value={draft[name] ?? ''}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  change(event.target.value)
                }
              />
            );
          }
          case 'day': {
            return (
              <DayFilter key={name} id={id} label={label} value={draft[name]} onChange={change} />
            );
          }
          case 'select': {
            return (
              <SelectFilter
                key={name}
                id={id}
                label={label}
                options={field.options}
                value={draft[name]}
                placeholder={texts.all[locale]}
                onChange={change}
              />
            );
          }
        }
      })}
      <Button type="submit" size="medium" margin={false}>
        {texts.filter[locale]}
      </Button>
    </form>
  );
};
