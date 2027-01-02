import { useFieldId } from '@/features/payload-cms/components/form/hooks/use-field-id';
import { cn } from '@/utils/tailwindcss-override';
import type { TextField } from '@payloadcms/plugin-form-builder/types';
import type React from 'react';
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
import type { JSX } from 'react';

type NumberInputProperties = {
  error?: FieldError | Merge<FieldError, FieldErrorsImpl<FieldValues>>;
  placeholder?: string;
  registerAction: UseFormRegister<string & FieldValues>;
} & TextField;

const isPreviewMode = (): boolean =>
  typeof globalThis !== 'undefined' && globalThis.location.href.includes('preview=true');

const renderPreviewError = (message: string): JSX.Element | null =>
  isPreviewMode() ? <p className="text-sm text-red-800">{message}</p> : <></>;

export const Number: React.FC<NumberInputProperties> = ({
  name,
  label,
  registerAction,
  required: requiredFromProperties = false,
  error,
  placeholder,
}) => {
  const fieldId = useFieldId(name);
  const locale = useCurrentLocale(i18nConfig);
  const hasError = error !== undefined;

  if (typeof label !== 'string') return renderPreviewError('Label must be a string!');
  if (typeof name !== 'string') return renderPreviewError('Name must be a string!');

  const inputClassNames = cn(
    'font-body h-10 w-full rounded-md border-0 bg-green-100 px-4 py-2 text-base text-gray-600 shadow-sm ring-1 ring-inset',
    hasError ? 'bg-red-50 ring-red-500' : 'ring-transparent',
    'focus:ring-conveniat-green transition-all duration-200 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:outline-none focus:ring-inset',
  );

  const registerOptions = {
    required: requiredFromProperties ? fieldIsRequiredText[locale as Locale] : false,
  };

  return (
    <div className="mb-4">
      <label className="font-body mb-1 block text-sm font-medium text-gray-500" htmlFor={fieldId}>
        {label}
        {requiredFromProperties && <Required />}
      </label>
      <input
        id={fieldId}
        type="number"
        className={inputClassNames}
        placeholder={placeholder}
        {...registerAction(name, registerOptions)}
      />
      {hasError && <p className="mt-1 text-xs text-red-600">{(error as FieldError).message}</p>}
    </div>
  );
};
