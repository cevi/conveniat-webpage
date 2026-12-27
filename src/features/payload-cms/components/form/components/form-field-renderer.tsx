import { SubheadingH3 } from '@/components/ui/typography/subheading-h3';
import { fields as fieldComponents } from '@/features/payload-cms/components/form/fields';
import type {
  ConditionedBlock,
  DateSlotSelectionBlock,
  FormFieldBlock,
  FormSection,
  HofSelectionBlock,
  JobSelectionBlock,
} from '@/features/payload-cms/components/form/types';
import { getEffectivePlacement } from '@/features/payload-cms/components/form/utils/field-placement';
import { getJobPeriodFieldName } from '@/features/payload-cms/components/form/utils/job-period';
import type React from 'react';
import { createContext, useContext, useEffect } from 'react';
import { useFormContext, useFormState, useWatch } from 'react-hook-form';

/** Fields whose answer the embedding feature presets, so the form does not ask for them. */
export const HiddenFieldsContext = createContext<ReadonlySet<string>>(new Set());

interface FormFieldRendererProperties {
  section: FormSection;
  currentStepIndex: number;
  formId: string | undefined;
  renderMode?: 'all' | 'sidebar' | 'main';
}

const ConditionedField: React.FC<{
  block: ConditionedBlock;
  currentStepIndex: number;
  formId: string | undefined;
  renderMode: 'all' | 'sidebar' | 'main';
}> = ({ block, currentStepIndex, formId, renderMode }) => {
  const { control, resetField } = useFormContext();

  // Use useWatch for performance instead of watch() which re-renders the root
  const conditionedValue = useWatch({
    control,
    name: block.displayCondition.field,
  }) as string | number | boolean | undefined;

  const isVisible = String(conditionedValue ?? '') === block.displayCondition.value;

  // Side effect: Reset fields if hidden.
  useEffect(() => {
    if (!isVisible) {
      for (const f of block.fields) {
        if ('name' in f && typeof f.name === 'string' && f.name !== '') {
          resetField(f.name, { defaultValue: undefined });
        }
        // A dateSlotSelection owns a second field for the Ressort wish.
        if (
          f.blockType === 'dateSlotSelection' &&
          typeof f.ressortName === 'string' &&
          f.ressortName !== ''
        ) {
          resetField(f.ressortName, { defaultValue: undefined });
        }
        // A jobSelection owns a second field for the days of a job with a minimum duration.
        if (f.blockType === 'jobSelection') {
          resetField(getJobPeriodFieldName(f.name), { defaultValue: undefined });
        }
      }
    }
  }, [isVisible, block.fields, resetField]);

  if (!isVisible) return null;

  return (
    <>
      {block.fields.map((field, index) => (
        <SingleField
          key={
            ('id' in field && typeof field.id === 'string' && field.id !== ''
              ? field.id
              : undefined) ?? index
          }
          field={field}
          currentStepIndex={currentStepIndex}
          formId={formId}
          renderMode={renderMode}
        />
      ))}
    </>
  );
};

const SingleField: React.FC<{
  field: (FormFieldBlock | JobSelectionBlock | HofSelectionBlock | DateSlotSelectionBlock) & {
    required?: boolean;
  };
  currentStepIndex: number;
  formId: string | undefined;
  renderMode: 'all' | 'sidebar' | 'main';
}> = ({ field, currentStepIndex, formId, renderMode }) => {
  const Component = fieldComponents[field.blockType];
  const { register, control } = useFormContext();
  const hiddenFields = useContext(HiddenFieldsContext);

  const fieldName = 'name' in field && typeof field.name === 'string' ? field.name : undefined;

  const { errors } = useFormState({
    name: fieldName ?? '',
  });

  const fieldError = fieldName !== undefined && fieldName !== '' ? errors[fieldName] : undefined;

  if (!Component) {
    console.error(`Field type ${field.blockType} is not supported`);
    return null;
  }

  if (fieldName !== undefined && hiddenFields.has(fieldName)) {
    return null;
  }

  // Placement logic
  const effectivePlacement = getEffectivePlacement(field);

  if (renderMode !== 'all' && renderMode !== effectivePlacement) {
    return null;
  }

  return (
    <div data-field={fieldName} className="empty:hidden">
      <Component
        {...field}
        registerAction={register}
        control={control}
        error={fieldError}
        required={field.required}
        currentStepIndex={currentStepIndex}
        formId={formId}
        renderMode={renderMode}
      />
    </div>
  );
};

export const FormFieldRenderer: React.FC<FormFieldRendererProperties> = ({
  section,
  currentStepIndex,
  formId,
  renderMode = 'all',
}) => {
  return (
    <div className="space-y-4">
      {renderMode !== 'main' &&
        typeof section.sectionTitle === 'string' &&
        section.sectionTitle !== '' && (
          <SubheadingH3 className="mt-0">{section.sectionTitle}</SubheadingH3>
        )}

      {section.fields.map((field, index) => {
        if (field.blockType === 'conditionedBlock') {
          return (
            <ConditionedField
              key={
                (typeof field.id === 'string' && field.id !== '' ? field.id : undefined) ?? index
              }
              block={field}
              currentStepIndex={currentStepIndex}
              formId={formId}
              renderMode={renderMode}
            />
          );
        }
        return (
          <SingleField
            key={
              ('id' in field && typeof field.id === 'string' && field.id !== ''
                ? field.id
                : undefined) ?? index
            }
            field={field}
            currentStepIndex={currentStepIndex}
            formId={formId}
            renderMode={renderMode}
          />
        );
      })}
    </div>
  );
};
