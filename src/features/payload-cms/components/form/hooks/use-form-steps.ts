import type {
  ConditionedBlock,
  DateSlotSelectionBlock,
  FormFieldBlock,
  FormSection,
  HofSelectionBlock,
  JobSelectionBlock,
} from '@/features/payload-cms/components/form/types';
import { getFormStorageKey } from '@/features/payload-cms/components/form/utils/get-form-storage-key';
import { getJobPeriodFieldName } from '@/features/payload-cms/components/form/utils/job-period';
import { MAX_CHILDREN, personAnswerName } from '@/features/visit-day/visit-day-choices';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FieldName, UseFormReturn } from 'react-hook-form';
import { useWatch } from 'react-hook-form';

export interface UseFormStepsReturn {
  currentStepIndex: number;
  setCurrentStepIndex: (index: number | ((previous: number) => number)) => void;
  currentActualStep: FormSection | undefined; // Add undefined possibility
  steps: FormSection[];
  isFirstStep: boolean;
  isLastStep: boolean;
  next: (event?: React.MouseEvent) => Promise<boolean>;
  prev: (event?: React.MouseEvent) => void;
}

/** Height of the sticky navigation covering the top of the viewport. */
const STICKY_NAV_OFFSET = 100;

/**
 * Brings the top of the form back into view after a step change, and only then.
 *
 * Moving the page while the helper can already see where the step starts is jarring, and a
 * cut-off bottom does not call for it either: the next step reads from the top. Measuring
 * before the new step renders is fine, since a step change only moves the bottom edge.
 */
const scrollFormTopIntoView = (formId?: string): void => {
  if (typeof formId !== 'string' || formId === '') return;
  const element = document.querySelector(`#${CSS.escape(formId)}`);
  if (element === null) return;

  const { top } = element.getBoundingClientRect();
  const isTopVisible = top >= STICKY_NAV_OFFSET && top < window.innerHeight;
  if (isTopVisible) return;

  window.scrollTo({ top: top + window.scrollY - STICKY_NAV_OFFSET, behavior: 'smooth' });
};

type SectionField =
  | FormFieldBlock
  | ConditionedBlock
  | JobSelectionBlock
  | HofSelectionBlock
  | DateSlotSelectionBlock;

/**
 * Names of the fields a block registers: a `dateSlotSelection` and a `jobSelection` own up
 * to two, the Besuchstag several.
 */
const getFieldNames = (
  field: FormFieldBlock | JobSelectionBlock | HofSelectionBlock | DateSlotSelectionBlock,
): string[] => {
  const names: string[] = [];
  if ('name' in field && typeof field.name === 'string' && field.name !== '') {
    names.push(field.name);
  }
  if (
    field.blockType === 'dateSlotSelection' &&
    typeof field.ressortName === 'string' &&
    field.ressortName !== ''
  ) {
    names.push(field.ressortName);
  }
  // a job with a minimum duration also asks for the helper's days
  if (field.blockType === 'jobSelection') names.push(getJobPeriodFieldName(field.name));
  // the Besuchstag field also asks whom they visit, the persons and children, lunch, what each
  // person eats and their travel pass and, without a Hof, the day
  if (field.blockType === 'visitDaySelection') {
    const isName = (name: string | null | undefined): name is string =>
      typeof name === 'string' && name !== '';
    for (const name of [
      field.visitorTypeField,
      field.childNameField,
      field.lunchField,
      field.childCountField,
    ]) {
      if (isName(name)) names.push(name);
    }
    if (typeof field.maxPersons === 'number') {
      names.push(field.personCountField);
      const mostPersons = field.maxPersons + (isName(field.childCountField) ? MAX_CHILDREN : 0);
      for (const name of [field.mealField, field.travelPassField]) {
        if (!isName(name)) continue;
        for (let person = 1; person <= mostPersons; person++) {
          names.push(personAnswerName(name, person));
        }
      }
    }
    names.push(field.dayField);
  }
  return names;
};

/** Every field name under a list of blocks, conditioned ones included. */
export const collectFieldNames = (fields: SectionField[]): string[] =>
  fields.flatMap((field) =>
    field.blockType === 'conditionedBlock' ? collectFieldNames(field.fields) : getFieldNames(field),
  );

/** Reads the current answer to a field. */
export type ValueOf = (name: string) => string | number | boolean | undefined;

const isAnswered = (valueOf: ValueOf, condition: { field: string; value: string }): boolean =>
  String(valueOf(condition.field) ?? '') === condition.value;

/** The names of the fields a section shows right now, conditioned blocks resolved. */
const getShownFieldNames = (fields: SectionField[], valueOf: ValueOf): string[] =>
  fields.flatMap((block) => {
    if (block.blockType !== 'conditionedBlock') return getFieldNames(block);
    return isAnswered(valueOf, block.displayCondition)
      ? getShownFieldNames(block.fields, valueOf)
      : [];
  });

/**
 * Whether a section only asks what is answered already: it holds a hidden field, and no
 * other field it would show right now. A link or an embedding feature presets those
 * answers, and a step left with nothing to answer is skipped. A section without any hidden
 * field, like a welcome text, always stays.
 */
const asksNothing = (
  fields: SectionField[],
  hiddenFields: ReadonlySet<string>,
  valueOf: ValueOf,
): boolean => {
  const names = getShownFieldNames(fields, valueOf);
  return (
    names.some((name) => hiddenFields.has(name)) && names.every((name) => hiddenFields.has(name))
  );
};

/**
 * Whether a section is a step right now: its display condition holds, and it still asks
 * something the helper sees.
 */
export const isStepShown = (
  section: FormSection,
  hiddenFields: ReadonlySet<string>,
  valueOf: ValueOf,
): boolean => {
  const condition = section.displayCondition;
  if (
    typeof condition?.field === 'string' &&
    condition.field !== '' &&
    !isAnswered(valueOf, { field: condition.field, value: condition.value ?? '' })
  ) {
    return false;
  }
  return !asksNothing(section.fields, hiddenFields, valueOf);
};

/** Every field a step's visibility depends on: section conditions and conditioned blocks. */
const collectTriggerNames = (sections: FormSection[]): string[] => {
  const names = new Set<string>();
  const visit = (fields: SectionField[]): void => {
    for (const field of fields) {
      if (field.blockType !== 'conditionedBlock') continue;
      names.add(field.displayCondition.field);
      visit(field.fields);
    }
  };
  for (const section of sections) {
    const field = section.displayCondition?.field;
    if (typeof field === 'string' && field !== '') names.add(field);
    visit(section.fields);
  }
  return [...names];
};

const noHiddenFields: ReadonlySet<string> = new Set();

export const useFormSteps = (
  sections: FormSection[],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  formMethods: UseFormReturn<any>,
  formId?: string,
  /** Off for an embedded form, which starts from its presets rather than a stored step. */
  persistStep = true,
  /** Answers given for the helper; a step that asks nothing else is skipped. */
  hiddenFields: ReadonlySet<string> = noHiddenFields,
): UseFormStepsReturn => {
  /*
   * A section can be gated on an answer from an earlier step, so the list of steps is
   * derived from the current form values rather than from the config alone. `useWatch`
   * rather than `watch` keeps the subscription scoped to the trigger fields.
   */
  const conditionFieldNames = useMemo(
    () =>
      sections.map((section) => {
        const field = section.displayCondition?.field;
        return typeof field === 'string' && field !== '' ? field : '';
      }),
    [sections],
  );
  const triggerNames = useMemo(() => collectTriggerNames(sections), [sections]);

  const triggerValues = useWatch({
    control: formMethods.control,
    name: triggerNames,
  }) as (string | number | boolean | undefined)[];

  /*
   * A value-based key rather than the filtered array itself: `useWatch` hands back a fresh
   * array every render, so memoizing on it would give `steps` a new identity each time and
   * re-run everything downstream — including the reset below.
   */
  const valueOf: ValueOf = (name) => triggerValues[triggerNames.indexOf(name)];
  const visibilityKey = sections
    .map((section) => (isStepShown(section, hiddenFields, valueOf) ? '1' : '0'))
    .join('');

  const steps = useMemo(
    () => sections.filter((_, index) => visibilityKey[index] === '1'),
    [sections, visibilityKey],
  );

  /*
   * Answers given on a branch the helper then left would otherwise stay in the form state
   * and be submitted: hiding a section only unmounts it, react-hook-form keeps the values.
   * `unregister` rather than `resetField`, because resetting restores the empty-string
   * default and the field would still travel with the payload — a slot registration would
   * carry phantom job answers into the submission and the export.
   *
   * A field another section is gated on is never dropped: unregistering it would flip that
   * section's visibility, which would recompute this list, which would flip it back. Nor is
   * a hidden answer: it was given for the helper, and its step was skipped, not left.
   *
   * Only a section that was shown and is now hidden counts as left. Back from the Cevi.DB
   * login, the first render has empty answers and every gated section looks hidden; the
   * stored answers are restored in the same mount, and dropping them then would lose the
   * branch the helper actually took while keeping the answer that led there.
   */
  const previousVisibilityKey = useRef<string | undefined>(undefined);
  const { unregister } = formMethods;
  useEffect(() => {
    const previous = previousVisibilityKey.current;
    previousVisibilityKey.current = visibilityKey;
    if (previous === undefined) return;

    const gateFields = new Set(conditionFieldNames.filter((name) => name !== ''));
    const leftFieldNames = sections
      .filter((_, index) => previous[index] === '1' && visibilityKey[index] !== '1')
      .flatMap((section) => collectFieldNames(section.fields))
      .filter((name) => !gateFields.has(name) && !hiddenFields.has(name));
    if (leftFieldNames.length > 0) unregister(leftFieldNames);
  }, [sections, visibilityKey, conditionFieldNames, unregister, hiddenFields]);

  /*
   * Initialize state from sessionStorage if available to avoid layout shift
   * and "setState during render" lint errors.
   */
  const [currentStepIndex, setCurrentStepIndex] = useState(() => {
    if (
      persistStep &&
      typeof globalThis !== 'undefined' &&
      typeof formId === 'string' &&
      formId !== ''
    ) {
      const savedStep = sessionStorage.getItem(getFormStorageKey(formId, 'step'));
      if (savedStep !== null) {
        return Number(savedStep);
      }
    }
    return 0;
  });

  /*
   * Switching the answer that gates a section shortens the list of steps, which can leave
   * the index past its end — most visibly when the restored session index pointed at a
   * step that is now skipped. Clamping on read rather than writing the state back keeps
   * this out of an effect: every consumer, including `next` and `prev`, works off the
   * clamped value, so the stored index never has to be corrected.
   */
  const clampedStepIndex =
    steps.length === 0 ? 0 : Math.min(Math.max(currentStepIndex, 0), steps.length - 1);

  // Save step to sessionStorage whenever it changes
  useEffect(() => {
    if (persistStep && typeof formId === 'string' && formId !== '') {
      sessionStorage.setItem(getFormStorageKey(formId, 'step'), String(clampedStepIndex));
    }
  }, [formId, clampedStepIndex, persistStep]);

  const currentActualStep = steps[clampedStepIndex];
  const isFirstStep = clampedStepIndex === 0;
  const isLastStep = clampedStepIndex === steps.length - 1;

  // Helper to get fields currently visible (handling conditionals)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getVisibleFields = (): FieldName<any>[] => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fieldNames: FieldName<any>[] = [];
    if (!currentActualStep || !('fields' in currentActualStep)) {
      return [];
    }

    // Explicitly define recursive function to avoid "processFields is undefined" issues if declared as const fn
    function processFields(
      fieldsToProcess: (
        | FormFieldBlock
        | ConditionedBlock
        | JobSelectionBlock
        | HofSelectionBlock
        | DateSlotSelectionBlock
      )[],
    ): void {
      for (const field of fieldsToProcess) {
        if (field.blockType === 'conditionedBlock') {
          const { field: conditionField, value: targetValue } = field.displayCondition;
          const watchValue = formMethods.watch(conditionField) as
            string | boolean | number | undefined;
          const condition = (watchValue ?? '').toString() === targetValue;

          if (condition) {
            processFields(field.fields);
          }
        } else {
          fieldNames.push(...getFieldNames(field));
        }
      }
    }

    processFields(currentActualStep.fields);
    return fieldNames;
  };

  const next = async (event?: React.MouseEvent): Promise<boolean> => {
    event?.preventDefault();

    // Trigger validation for visible fields
    const fields = getVisibleFields();

    const isValid = await formMethods.trigger(fields, { shouldFocus: true });

    if (isValid && !isLastStep) {
      setCurrentStepIndex(clampedStepIndex + 1);
      scrollFormTopIntoView(formId);
    }
    return isValid;
  };

  const previous = (event?: React.MouseEvent): void => {
    event?.preventDefault();
    if (!isFirstStep) {
      setCurrentStepIndex(clampedStepIndex - 1);
    }
    scrollFormTopIntoView(formId);
  };

  return {
    currentStepIndex: clampedStepIndex,
    setCurrentStepIndex,
    currentActualStep,
    steps,
    isFirstStep,
    isLastStep,
    next,
    prev: previous,
  };
};
