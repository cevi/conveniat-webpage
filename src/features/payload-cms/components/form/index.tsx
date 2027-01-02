'use client';

import { useRevalidateFieldsWithErrors } from '@/features/payload-cms/components/form/hooks/use-revalidate-fields-with-errors';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { usePostHog } from '@/providers/posthog-context';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useMemo } from 'react';
import {
  FormProvider,
  useForm,
  useWatch,
  type FieldErrors,
  type FieldValues,
} from 'react-hook-form';

// Custom Hooks & Components
import { buildEmptyFormState } from '@/features/payload-cms/components/form/build-initial-form-state';
import { FormControls } from '@/features/payload-cms/components/form/components/form-controls';
import {
  FormFieldRenderer,
  HiddenFieldsContext,
} from '@/features/payload-cms/components/form/components/form-field-renderer';
import { ProgressBar } from '@/features/payload-cms/components/form/components/progress-bar';
import { SubmissionMessage } from '@/features/payload-cms/components/form/components/submission-message';
import { useLinkPreset } from '@/features/payload-cms/components/form/hooks/use-answers-from-link';
import { FieldIdPrefixContext } from '@/features/payload-cms/components/form/hooks/use-field-id';
import {
  SaveFormDraftContext,
  useSaveFormDraft,
  useStoredFormDraft,
} from '@/features/payload-cms/components/form/hooks/use-form-draft';
import {
  isStepShown,
  useFormSteps,
} from '@/features/payload-cms/components/form/hooks/use-form-steps';
import { useFormSubmission } from '@/features/payload-cms/components/form/hooks/use-form-submission';
import { useReportTouched } from '@/features/payload-cms/components/form/hooks/use-report-touched';
import { JobSelectionProvider } from '@/features/payload-cms/components/form/job-selection';
import type {
  ConditionedBlock,
  FormBlockType,
  VisitDaySelectionBlock,
} from '@/features/payload-cms/components/form/types';
import { getEffectivePlacement } from '@/features/payload-cms/components/form/utils/field-placement';
import { scrollToFirstError } from '@/features/payload-cms/components/form/utils/scroll-in-form';
import {
  getFormBlockNames,
  getFormBlocks,
} from '@/features/payload-cms/payload-cms/plugins/form/form-block-names';
import { VisitDayPriceSummary } from '@/features/visit-day/components/visit-day-price-summary';
import { LayoutList } from 'lucide-react';
export type { FormBlockType } from '@/features/payload-cms/components/form/types';

const showAllJobsText: StaticTranslationString = {
  de: 'Alle Helfenden-Jobs anzeigen',
  en: 'Show all helper jobs',
  fr: 'Afficher tous les jobs de bénévole',
};

const formatFieldErrors = (errors: FieldErrors): string => {
  return Object.entries(errors)
    .map(([field, error]) => {
      const message = error?.message as string | undefined;
      return typeof message === 'string' && message.length > 0 ? `${field}: ${message}` : field;
    })
    .join(', ');
};

/**
 * A form placed on a page, or embedded by a feature that knows some answers already.
 *
 * `presetValues` fills answers in and hides their fields, e.g. the Hof on its own dashboard;
 * `initialValues` fills answers in to be changed, e.g. last time's order. `onSubmitted`
 * replaces the confirmation: the embedding feature shows what was sent itself. `onTouched`
 * reports the first thing typed, chosen or uploaded. `cancel`
 * sits beside the first step's button.
 */
export const FormBlock: React.FC<
  FormBlockType & {
    isPreviewMode?: boolean;
    withBorder?: boolean;
    presetValues?: Record<string, string>;
    initialValues?: Record<string, string>;
    onSubmitted?: () => void;
    onTouched?: () => void;
    cancel?: React.ReactNode;
  }
> = ({
  form: config,
  isPreviewMode,
  withBorder = true,
  presetValues,
  initialValues,
  onSubmitted,
  onTouched,
  cancel,
}) => {
  const currentLocale = useCurrentLocale(i18nConfig);
  const locale = (currentLocale ?? 'en') as Locale;
  const posthog = usePostHog();

  // 1. Initialize Form
  const initialFormState = useMemo(
    () => ({ ...buildEmptyFormState(config), ...initialValues, ...presetValues }),
    [config, initialValues, presetValues],
  );
  // An embedded form starts from its presets: what was left in another context is not this one's.
  const keepsDraft = presetValues === undefined && isPreviewMode !== true;
  const draft = useStoredFormDraft(config, keepsDraft);
  const formMethods = useForm<FieldValues>({
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { ...initialFormState, ...draft?.values },
  });
  useRevalidateFieldsWithErrors(formMethods);
  useReportTouched(formMethods, onTouched);

  // after the draft, so the answers a link gives win over those of an earlier visit
  const linkPreset = useLinkPreset(config, formMethods, presetValues === undefined);
  const presetFields = useMemo(() => new Set(Object.keys(presetValues ?? {})), [presetValues]);
  const hiddenFields = useMemo(
    () => new Set([...presetFields, ...Object.keys(linkPreset.answers)]),
    [presetFields, linkPreset.answers],
  );

  // 2. Initialize Hooks
  // Map config.sections (wrappers) to FormSection[]; Payload keeps the ID on the wrapper
  const formSections = useMemo(
    () => config.sections.map(({ id, formSection }) => ({ ...formSection, id })),
    [config.sections],
  );
  // a link that answers differently leads down another branch, which starts at its first step
  const isDraftOnLinkPath = Object.entries(linkPreset.answers).every(
    ([name, answer]) => String(draft?.values[name]) === String(answer),
  );
  const {
    currentStepIndex,
    setCurrentStepIndex,
    steps,
    isFirstStep,
    isLastStep,
    next,
    prev,
    currentActualStep,
  } = useFormSteps(
    formSections,
    formMethods,
    config.id,
    isDraftOnLinkPath ? draft?.sectionId : undefined,
    hiddenFields,
  );

  // A link narrowed the jobs; the helper may want to see every job and every question.
  const offersAllJobs =
    linkPreset.isActive &&
    currentActualStep !== undefined &&
    getFormBlockNames(currentActualStep.fields, 'jobSelection').length > 0;
  const showAllJobs = (): void => {
    // stay on this step, which moves once the skipped steps before it come back
    const allSteps = formSections.filter((section) =>
      isStepShown(
        section,
        presetFields,
        (name) => formMethods.getValues(name) as string | number | boolean | undefined,
      ),
    );
    const index = currentActualStep === undefined ? -1 : allSteps.indexOf(currentActualStep);
    linkPreset.showAll();
    if (index !== -1) setCurrentStepIndex(index);
  };

  const {
    submit,
    status,
    errorMessage,
    previewData,
    reset: resetSubmission,
  } = useFormSubmission({
    formId: config.id,
    config,
    isPreviewMode: isPreviewMode ?? false,
    locale,
    setError: formMethods.setError,
    // The steps actually shown, so a server-side field error scrolls to the right one
    // even when a section was skipped by its display condition.
    formSections: steps,
    setCurrentStepIndex,
    onSubmitted,
  });

  const saveDraft = useSaveFormDraft(
    config,
    formMethods,
    currentActualStep?.id,
    keepsDraft && status !== 'success',
  );

  const handleReset = (): void => {
    resetSubmission();
    formMethods.reset(initialFormState);
    setCurrentStepIndex(0);
  };

  // 3. Render
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const confirmationMessage = config.confirmationMessage;

  const isSplit = currentActualStep?.layout === 'split';

  // a billed Besuchstag registration shows what it costs beside every step, like a shop's order
  // summary
  const billedVisitDay = useMemo(
    () =>
      (
        formSections.flatMap((section) =>
          getFormBlocks(section.fields, 'visitDaySelection'),
        ) as unknown as VisitDaySelectionBlock[]
      ).find((field) => field.issuesBill === true),
    [formSections],
  );

  // Calculate if the main column has any content to display
  const mainPlacementFields = useMemo(() => {
    if (!currentActualStep) return [];
    return currentActualStep.fields.filter((f) => {
      if (f.blockType === 'conditionedBlock') {
        const hasMainSub = f.fields.some((sub) => getEffectivePlacement(sub) === 'main');
        return f.placement === 'main' || hasMainSub;
      }
      return getEffectivePlacement(f) === 'main';
    });
  }, [currentActualStep]);

  const conditionedMainBlocks = useMemo(() => {
    return mainPlacementFields.filter(
      (f): f is ConditionedBlock => f.blockType === 'conditionedBlock',
    );
  }, [mainPlacementFields]);

  const { control } = formMethods;

  // Watch the fields that trigger these blocks
  const triggerValues = useWatch({
    control,
    name: conditionedMainBlocks.map((b) => b.displayCondition.field),
  });

  const hasVisibleConditionedMainBlock = useMemo(() => {
    if (conditionedMainBlocks.length === 0) return false;
    return conditionedMainBlocks.some((block, index) => {
      const vals = triggerValues as (string | boolean | number | undefined)[];
      const val = vals[index];
      return val !== undefined && String(val) === block.displayCondition.value;
    });
  }, [conditionedMainBlocks, triggerValues]);

  const hasStaticMainContent = useMemo(() => {
    return mainPlacementFields.some((f) => f.blockType !== 'conditionedBlock');
  }, [mainPlacementFields]);

  const shouldRenderMain = isSplit && !!(hasStaticMainContent || hasVisibleConditionedMainBlock);

  // Layout-based styles
  const isDualCardLayout = isSplit && shouldRenderMain;

  // asked of the form itself: what was rendered last does not know of the errors yet
  const isInvalid = (name: string): boolean =>
    name !== '' && formMethods.getFieldState(name).invalid;

  const onInvalid = (errors: FieldErrors): void => {
    scrollToFirstError(config.id, isInvalid);
    posthog?.capture('form_validation_failed', {
      form_id: config.id,
      error_message: formatFieldErrors(errors),
      source: 'client_final_step',
    });
  };

  const handleNext = async (): Promise<void> => {
    const isValid = await next();
    if (!isValid) {
      scrollToFirstError(config.id, isInvalid);
      posthog?.capture('form_validation_failed', {
        form_id: config.id,
        error_message: formatFieldErrors(formMethods.formState.errors),
        source: 'client_step_transition',
        step: currentStepIndex,
      });
    }
  };

  const handleSubmit = (event: React.FormEvent): void => {
    event.preventDefault();
    if (isLastStep) {
      void formMethods.handleSubmit(submit, onInvalid)(event);
    } else {
      void handleNext();
    }
  };

  if (!config._localized_status.published) return <></>;

  return (
    <div className="@container w-full">
      <div
        className={cn(
          'relative w-full',
          isDualCardLayout ? 'max-w-2xl @[1600px]:max-w-full' : 'max-w-2xl',
          billedVisitDay !== undefined && !isDualCardLayout && '@[640px]:max-w-[64rem]',
          'min-h-[100px] bg-transparent p-0 shadow-none',
        )}
      >
        {/* ... existing error and preview logic ... */}
        {status === 'error' && (
          <div
            role="alert"
            className="mb-4 rounded border border-red-400 bg-red-100 p-4 text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {Boolean(previewData) && (
          <div className="mb-4 rounded border border-gray-400 bg-gray-100 p-4">
            Preview Data: <pre>{JSON.stringify(previewData, undefined, 2)}</pre>
          </div>
        )}

        {/* Success Message / Confirmation */}
        {status === 'success' && config.confirmationType === 'message' ? (
          <SubmissionMessage
            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
            content={confirmationMessage}
            onReset={handleReset}
            locale={locale}
          />
        ) : (
          <JobSelectionProvider initialRessorts={linkPreset.jobArea}>
            <FormProvider {...formMethods}>
              {/* embedded, a page may hold other forms with fields of the same name */}
              <FieldIdPrefixContext.Provider
                value={presetValues === undefined ? '' : `${config.id}-`}
              >
                <SaveFormDraftContext.Provider value={saveDraft}>
                  <HiddenFieldsContext.Provider value={hiddenFields}>
                    <form
                      id={config.id}
                      onSubmit={handleSubmit}
                      noValidate
                      className={cn(
                        billedVisitDay !== undefined &&
                          !isDualCardLayout &&
                          'grid grid-cols-1 items-start gap-6 @[640px]:grid-cols-[minmax(0,1fr)_14rem] @[1000px]:grid-cols-[minmax(0,42rem)_20rem]',
                      )}
                    >
                      <div
                        className={cn(
                          '',
                          isDualCardLayout
                            ? 'grid grid-cols-1 items-start gap-8 @[1600px]:grid-cols-[36rem_1fr] @[1600px]:gap-12'
                            : 'flex flex-col gap-6',
                        )}
                      >
                        <aside
                          className={cn(
                            'w-full',
                            (isDualCardLayout || withBorder) &&
                              'space-y-4 rounded-xl border border-gray-100 bg-white p-8 shadow-sm',
                          )}
                        >
                          {offersAllJobs && (
                            <button
                              type="button"
                              onClick={showAllJobs}
                              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-gray-300 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                            >
                              <LayoutList className="h-4 w-4" aria-hidden="true" />
                              {showAllJobsText[locale]}
                            </button>
                          )}
                          {steps.length > 1 && currentActualStep && (
                            <ProgressBar
                              locale={locale}
                              currentStepIndex={currentStepIndex}
                              definedSteps={steps}
                              currentActualStep={currentActualStep}
                            />
                          )}
                          {currentActualStep && (
                            <FormFieldRenderer
                              section={currentActualStep}
                              formId={config.id}
                              renderMode={isDualCardLayout ? 'sidebar' : 'all'}
                            />
                          )}
                          <FormControls
                            locale={locale}
                            isFirst={isFirstStep}
                            isLast={isLastStep}
                            isSubmitting={status === 'loading'}
                            // eslint-disable-next-line @typescript-eslint/no-misused-promises
                            onNext={handleNext}
                            onPrev={prev}
                            submitLabel={config.submitButtonLabel ?? ''}
                            formId={config.id}
                            cancel={cancel}
                          />
                        </aside>

                        {isDualCardLayout && (
                          <div
                            key="main-column"
                            className="animate-in fade-in fill-mode-backwards flex flex-col rounded-xl border border-gray-100 bg-white p-8 shadow-sm duration-300"
                          >
                            <div
                              className={
                                status === 'loading'
                                  ? 'pointer-events-none grow opacity-50'
                                  : 'grow'
                              }
                            >
                              <FormFieldRenderer
                                section={currentActualStep}
                                formId={config.id}
                                renderMode="main"
                              />
                            </div>
                            <div className="pt-8 @[1600px]:hidden">
                              <FormControls
                                locale={locale}
                                isFirst={isFirstStep}
                                isLast={isLastStep}
                                isSubmitting={status === 'loading'}
                                // eslint-disable-next-line @typescript-eslint/no-misused-promises
                                onNext={handleNext}
                                onPrev={prev}
                                submitLabel={config.submitButtonLabel ?? ''}
                                formId={config.id}
                                cancel={cancel}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                      {billedVisitDay !== undefined && !isDualCardLayout && (
                        <div className="@[640px]:sticky @[640px]:top-24">
                          <VisitDayPriceSummary field={billedVisitDay} />
                        </div>
                      )}
                    </form>
                  </HiddenFieldsContext.Provider>
                </SaveFormDraftContext.Provider>
              </FieldIdPrefixContext.Provider>
            </FormProvider>
          </JobSelectionProvider>
        )}
      </div>
    </div>
  );
};
