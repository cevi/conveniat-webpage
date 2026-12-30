'use client';

import { PhoneNumberField } from '@/components/ui/phone-number-field';
import { useFieldId } from '@/features/payload-cms/components/form/hooks/use-field-id';
import { Required } from '@/features/payload-cms/components/form/required';
import {
  fieldIsRequiredText,
  invalidPhoneNumberText,
} from '@/features/payload-cms/components/form/static-form-texts';
import type { PhoneBlock } from '@/features/payload-cms/components/form/types';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type { PhoneNumberParts } from '@/utils/international-phone-number';
import {
  DEFAULT_DIAL_CODE,
  splitInternationalPhoneNumber,
  toInternationalPhoneNumber,
} from '@/utils/international-phone-number';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useState } from 'react';
import type { Control, FieldError, FieldValues } from 'react-hook-form';
import { useController } from 'react-hook-form';

/** The one number the form stores; an incomplete one stays as typed, for the validation. */
const toAnswer = ({ dialCode, national }: PhoneNumberParts): string =>
  national.trim() === ''
    ? ''
    : (toInternationalPhoneNumber(national, dialCode) ?? `+${dialCode} ${national}`);

const toParts = (answer: string): PhoneNumberParts =>
  splitInternationalPhoneNumber(answer) ?? { dialCode: DEFAULT_DIAL_CODE, national: answer };

/**
 * Asks for a phone number from any country, with +41 chosen at first. The answer is one number in
 * its international form, like `+41791234567`.
 */
export const Phone: React.FC<{ control: Control; error?: FieldError } & PhoneBlock> = ({
  name,
  control,
  label = '',
  required = false,
  error,
}) => {
  const fieldId = useFieldId(name);
  const errorId = `${fieldId}-error`;
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { field } = useController<FieldValues>({
    control,
    name,
    rules: {
      required: required ? fieldIsRequiredText[locale] : false,
      validate: (value: unknown) =>
        typeof value !== 'string' ||
        value === '' ||
        toInternationalPhoneNumber(value) !== undefined ||
        invalidPhoneNumberText[locale],
    },
  });
  const answer = typeof field.value === 'string' ? field.value : '';

  // What was typed, spaces included, for as long as it is what the form holds: an answer restored
  // or reset from outside replaces it.
  const [typed, setTyped] = useState<PhoneNumberParts>();
  const value = typed !== undefined && toAnswer(typed) === answer ? typed : toParts(answer);
  const hasError = error !== undefined;

  return (
    <div className="mb-4">
      <label className="font-body mb-1 block text-sm font-medium text-gray-500" htmlFor={fieldId}>
        {label}
        {required && <Required />}
      </label>
      <PhoneNumberField
        id={fieldId}
        locale={locale}
        label={label}
        value={value}
        onChange={(changed) => {
          setTyped(changed);
          field.onChange(toAnswer(changed));
        }}
        isInvalid={hasError}
        errorId={hasError ? errorId : undefined}
        // as tall and as large as the fields around it, which scale with the root font
        className={cn(
          'min-h-[max(44px,2.5rem)] [&_button]:text-base [&_input]:text-base',
          'overflow-hidden rounded-md border-transparent bg-green-100 shadow-sm focus-within:bg-white',
          { 'border-red-500 bg-red-50': hasError },
        )}
      />
      {hasError && (
        <p id={errorId} className="mt-1 text-xs text-red-600">
          {error.message}
        </p>
      )}
    </div>
  );
};
