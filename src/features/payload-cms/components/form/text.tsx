import { useFieldId } from '@/features/payload-cms/components/form/hooks/use-field-id';
import { cn } from '@/utils/tailwindcss-override';
import type { TextField } from '@payloadcms/plugin-form-builder/types';
import type {
  FieldError,
  FieldErrorsImpl,
  FieldValues,
  Merge,
  UseFormRegister,
} from 'react-hook-form';

import { Required } from '@/features/payload-cms/components/form/required';
import {
  fieldIsNotValidText,
  fieldIsRequiredText,
} from '@/features/payload-cms/components/form/static-form-texts';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type React from 'react';

export const Text: React.FC<
  {
    error?: FieldError | Merge<FieldError, FieldErrorsImpl<FieldValues>>;
    registerAction: UseFormRegister<string & FieldValues>;
    placeholder?: string;
    // optional regex used as the input validation
    inputValidation?: string;
    // optional custom error message for regex validation
    inputValidationErrorMessage?: string;
  } & TextField
> = ({
  name,
  label,
  registerAction,
  required: requiredFromProperties,
  error,
  placeholder,
  inputValidation,
  inputValidationErrorMessage,
}) => {
  const fieldId = useFieldId(name);
  // set default values
  requiredFromProperties ??= false;
  const hasError = error !== undefined;
  const locale = useCurrentLocale(i18nConfig) as Locale;

  const validationRules: {
    required?: string | boolean;
    pattern?: {
      value: RegExp;
      message: string;
    };
  } = {
    required: requiredFromProperties ? fieldIsRequiredText[locale] : false,
  };

  if (inputValidation !== undefined && inputValidation !== '') {
    try {
      const regex = new RegExp(inputValidation);
      validationRules.pattern = {
        value: regex,
        message: inputValidationErrorMessage ?? fieldIsNotValidText[locale],
      };
    } catch (error_) {
      console.error('Invalid regex provided to Text component:', inputValidation, error_);
    }
  }

  return (
    <div className="mb-4">
      <label className="font-body mb-1 block text-sm font-medium text-gray-500" htmlFor={fieldId}>
        {label}
        {requiredFromProperties && <Required />}
      </label>
      <input
        id={fieldId}
        className={cn(
          'font-body h-10 w-full rounded-md border-0 bg-green-100 px-4 py-2 text-base text-gray-600 shadow-sm ring-1 ring-inset',
          hasError ? 'bg-red-50 ring-red-500' : 'ring-transparent',
          'focus:ring-conveniat-green transition-all duration-200 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:outline-none focus:ring-inset',
        )}
        type="text"
        placeholder={placeholder}
        {...registerAction(name, validationRules)}
      />
      {hasError && (
        <p className="mt-1 text-xs text-red-600">{(error as { message?: string }).message}</p>
      )}
    </div>
  );
};
