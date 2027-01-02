'use client';

import { useFieldId } from '@/features/payload-cms/components/form/hooks/use-field-id';
import { cn } from '@/utils/tailwindcss-override';
import type {
  FieldError,
  FieldErrorsImpl,
  FieldValues,
  Merge,
  UseFormRegister,
} from 'react-hook-form';

import { Required } from '@/features/payload-cms/components/form/required';
import { fieldIsRequiredText } from '@/features/payload-cms/components/form/static-form-texts';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type { DateField } from '@payloadcms/plugin-form-builder/types';
import type React from 'react';

export const Date: React.FC<
  {
    error?: FieldError | Merge<FieldError, FieldErrorsImpl<FieldValues>>;
    registerAction: UseFormRegister<string & FieldValues>;
    placeholder?: string;
  } & DateField
> = ({ name, label, registerAction, required: requiredFromProperties, error, placeholder }) => {
  const fieldId = useFieldId(name);
  // set default values
  requiredFromProperties ??= false;
  const hasError = error !== undefined;

  const locale = useCurrentLocale(i18nConfig);

  return (
    <div className="mb-4">
      <label className="font-body mb-1 block text-sm font-medium text-gray-500" htmlFor={fieldId}>
        {label}
        {requiredFromProperties && <Required />}
      </label>
      <input
        className={cn(
          'font-body h-10 w-full rounded-md border-0 bg-green-100 px-4 py-2 text-base text-gray-600 shadow-sm ring-1 ring-inset',
          hasError ? 'bg-red-50 ring-red-500' : 'ring-transparent',
          'focus:ring-conveniat-green transition-all duration-200 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:outline-none focus:ring-inset',
        )}
        id={fieldId}
        type="date"
        placeholder={placeholder}
        {...registerAction(name, {
          required: requiredFromProperties ? fieldIsRequiredText[locale as Locale] : false,
        })}
      />
      {hasError && <p className="mt-1 text-xs text-red-600">{(error as FieldError).message}</p>}
    </div>
  );
};
