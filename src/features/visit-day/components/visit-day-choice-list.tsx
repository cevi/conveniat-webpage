'use client';

import { Required } from '@/features/payload-cms/components/form/required';
import { fieldIsRequiredText } from '@/features/payload-cms/components/form/static-form-texts';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Check } from 'lucide-react';
import type React from 'react';
import type { Control, Validate } from 'react-hook-form';
import { Controller } from 'react-hook-form';

/** One answer of a {@link VisitDayChoiceList}. */
export interface VisitDayChoice {
  value: string;
  label: string;
  /** a line under the label, such as the free places */
  sub?: React.ReactNode;
  /** no longer to be had, e.g. without enough free places; a chosen one stays visible */
  disabled?: boolean;
  /**
   * The answers that say why, shown under the choice once it is taken: the choice itself is
   * only a step towards one of them, and the list counts as answered once a reason is.
   */
  reasons?: VisitDayChoice[];
}

const reasonRequiredText: StaticTranslationString = {
  de: 'Bitte wähle einen Grund.',
  en: 'Please choose a reason.',
  fr: 'Choisis une raison.',
};

/** Whether the value is this choice or, for a choice with reasons, one of them. */
const isChosenValue = (choice: VisitDayChoice, value: unknown): boolean =>
  value === choice.value || (choice.reasons ?? []).some((reason) => reason.value === value);

/** One row, its tick, label and line under it; a button of its own. */
const ChoiceRow: React.FC<{
  choice: VisitDayChoice;
  isChosen: boolean;
  isReason?: boolean;
  onChoose: () => void;
}> = ({ choice, isChosen, isReason = false, onChoose }) => (
  <button
    type="button"
    aria-pressed={isChosen}
    disabled={choice.disabled === true && !isChosen}
    onClick={onChoose}
    className={cn(
      'focus-visible:focus-row relative block min-h-11 w-full cursor-pointer px-4 py-3 text-left text-[15px] disabled:cursor-not-allowed disabled:opacity-60',
      isReason && 'pl-11',
      isChosen && 'bg-tint',
    )}
  >
    <span className="text-heading flex items-center gap-2 font-medium">
      <span
        aria-hidden
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
          isChosen ? 'border-conveniat-green bg-conveniat-green text-white' : 'border-green-500',
        )}
      >
        {isChosen && <Check className="size-3" strokeWidth={3} />}
      </span>
      {choice.label}
    </span>
    {choice.sub !== undefined && <span className="mt-1 block pl-7 text-sm">{choice.sub}</span>}
  </button>
);

/**
 * A required single choice of the Besuchstag field: rows in one card, the chosen one tinted.
 * Unlike the form's radio buttons, a row can be disabled, so a choice without enough free
 * places shows but cannot be taken, and a choice can ask for a reason beneath it.
 */
export const VisitDayChoiceList: React.FC<{
  control: Control;
  name: string;
  legend: string;
  choices: VisitDayChoice[];
  /** the answer before anybody chose, e.g. the one a choice that cannot be changed takes */
  defaultValue?: string;
  /** checks the chosen value once more, e.g. against places that ran out after choosing it */
  validate?: Validate<unknown, unknown>;
  /** called with the new value after it is stored */
  onChosen?: (value: string) => void;
}> = ({ control, name, legend, choices, defaultValue = '', validate, onChosen }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  return (
    <Controller
      control={control}
      name={name}
      defaultValue={defaultValue}
      rules={{
        required: fieldIsRequiredText[locale],
        validate: (value, values) => {
          if (choices.some((choice) => choice.reasons !== undefined && value === choice.value)) {
            return reasonRequiredText[locale];
          }
          return validate === undefined ? true : validate(value, values);
        },
      }}
      render={({ field: { onChange, value }, fieldState }) => {
        const choose = (chosen: string): void => {
          onChange(chosen);
          onChosen?.(chosen);
        };
        return (
          <fieldset className="m-0 mb-4 border-0 p-0">
            <legend className="font-body mb-1 block text-sm font-medium text-gray-500">
              {legend}
              <Required />
            </legend>
            <div
              className={cn(
                'divide-line overflow-hidden rounded-[14px] border bg-white',
                fieldState.error === undefined ? 'border-line divide-y' : 'border-danger divide-y',
              )}
            >
              {choices.map((choice) => {
                const isChosen = isChosenValue(choice, value);
                return (
                  <div key={choice.value}>
                    <ChoiceRow
                      choice={choice}
                      isChosen={isChosen}
                      // taking a choice with reasons again would drop the reason chosen
                      onChoose={() => {
                        if (!isChosen || choice.reasons === undefined) choose(choice.value);
                      }}
                    />
                    {isChosen &&
                      choice.reasons?.map((reason) => (
                        <ChoiceRow
                          key={reason.value}
                          choice={reason}
                          isChosen={value === reason.value}
                          isReason
                          onChoose={() => choose(reason.value)}
                        />
                      ))}
                  </div>
                );
              })}
            </div>
            {fieldState.error !== undefined && (
              <p className="mt-1 text-xs text-red-600">{fieldState.error.message}</p>
            )}
          </fieldset>
        );
      }}
    />
  );
};
