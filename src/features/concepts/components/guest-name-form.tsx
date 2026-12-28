'use client';

import { Button } from '@/components/ui/buttons/button';
import { textInputClassName } from '@/components/ui/field';
import { useConcept } from '@/features/concepts/components/concept-context';
import {
  labelClassName,
  mutedClassName,
  textButtonClassName,
} from '@/features/concepts/components/concept-styles';
import { MAX_GUEST_NAME_LENGTH } from '@/features/concepts/constants';
import type { GuestName } from '@/features/concepts/hooks/use-guest-name';
import { conceptText } from '@/features/concepts/texts';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useId, useState } from 'react';

const FIELDS = [
  { key: 'firstName', autoComplete: 'given-name', isRequired: true },
  { key: 'lastName', autoComplete: 'family-name', isRequired: true },
  { key: 'ceviName', autoComplete: 'nickname', isRequired: false },
] as const;

/** Asks a guest who they are, before their first entry and when they want to change it. */
export const GuestNameForm: React.FC<{
  name: GuestName | undefined;
  /** the id of the first field, where opening the draft puts the focus */
  firstFieldId: string;
  onSave: (name: GuestName) => void;
  onCancel: () => void;
}> = ({ name, firstFieldId, onSave, onCancel }) => {
  const { locale } = useConcept().page;
  const id = useId();
  const [draft, setDraft] = useState<GuestName>(
    name ?? { firstName: '', lastName: '', ceviName: '' },
  );
  const fieldId = (key: keyof GuestName): string =>
    key === 'firstName' ? firstFieldId : `${id}-${key}`;
  const isComplete = draft.firstName.trim() !== '' && draft.lastName.trim() !== '';

  return (
    <form
      className="mt-[10px] flex flex-col gap-[10px]"
      onSubmit={(event) => {
        event.preventDefault();
        if (isComplete) onSave(draft);
      }}
    >
      <p className={labelClassName}>{conceptText('guestTitle', locale)}</p>
      <p className={mutedClassName}>{conceptText('guestHint', locale)}</p>
      {FIELDS.map(({ key, autoComplete, isRequired }) => (
        <div key={key}>
          <label htmlFor={fieldId(key)} className="mb-[4px] block text-[13.5px] font-semibold">
            {conceptText(key, locale)}
            {isRequired && (
              <span aria-hidden="true" className="text-danger">
                {' '}
                *
              </span>
            )}
          </label>
          <input
            id={fieldId(key)}
            className={textInputClassName}
            value={draft[key]}
            required={isRequired}
            maxLength={MAX_GUEST_NAME_LENGTH}
            autoComplete={autoComplete}
            onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
          />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-x-[14px]">
        <Button
          type="submit"
          variant="primary"
          size="touch"
          className="h-[44px] sm:h-[38px]"
          disabled={!isComplete}
        >
          {conceptText('next', locale)}
        </Button>
        <button
          type="button"
          className={cn(textButtonClassName, 'text-[#53655b]')}
          onClick={onCancel}
        >
          {conceptText('cancel', locale)}
        </button>
      </div>
    </form>
  );
};
