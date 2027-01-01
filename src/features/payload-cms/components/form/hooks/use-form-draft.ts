import { collectFieldNames } from '@/features/payload-cms/components/form/hooks/use-form-steps';
import type { ExtendedFormType } from '@/features/payload-cms/components/form/types';
import { readFormDraft, saveFormDraft, type FormDraft } from '@/lib/form-draft-storage';
import { createContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

/** How long typing has to pause before it is saved. */
const SAVE_DELAY_MS = 500;

/** Saves the answers at once, for a field that is about to leave the page. */
export const SaveFormDraftContext = createContext<() => void>(() => {});

/**
 * Only the answers of the form as it is now: an editor can remove a field after the draft was
 * saved. The flags of a running upload are no answers and stay out as well; a stored one would
 * block the form for good.
 */
const pickAnswers = (
  config: ExtendedFormType,
  values: Record<string, unknown>,
): Record<string, unknown> => {
  const names = new Set(
    config.sections.flatMap((section) => collectFieldNames(section.formSection.fields)),
  );
  return Object.fromEntries(
    Object.entries(values).filter(([name, value]) => names.has(name) && value !== undefined),
  );
};

/**
 * The draft the form starts from, read once. It belongs into the form's default values: the
 * steps then follow from its answers on the first render, and a page that Next.js hides and
 * shows again, which runs every effect anew, never puts it over newer answers.
 */
export const useStoredFormDraft = (
  config: ExtendedFormType,
  enabled: boolean,
): FormDraft | undefined => {
  const [draft] = useState(() => {
    const stored = enabled ? readFormDraft(config.id) : undefined;
    return stored && { ...stored, values: pickAnswers(config, stored.values) };
  });
  return draft;
};

/**
 * Saves the answers together with the open section: on every step, once typing pauses, and
 * when the page is hidden or left, which is the last a phone tells us before it drops a tab.
 *
 * @param enabled - off for a form that keeps no draft, and once its answers are sent
 * @returns saves at once
 */
export const useSaveFormDraft = (
  config: ExtendedFormType,
  formMethods: UseFormReturn<FieldValues>,
  sectionId: string | undefined,
  enabled: boolean,
): (() => void) => {
  const save = (): void => {
    if (!enabled) return;
    saveFormDraft(config.id, {
      sectionId,
      values: pickAnswers(config, formMethods.getValues()),
    });
  };
  const onSave = useEffectEvent(save);

  const savedSectionId = useRef(sectionId);
  useEffect(() => {
    if (savedSectionId.current === sectionId) return;
    savedSectionId.current = sectionId;
    onSave();
  }, [sectionId]);

  const { subscribe } = formMethods;
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const saveOpenChanges = (): void => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      onSave();
    };
    const unsubscribe = subscribe({
      formState: { values: true },
      callback: () => {
        clearTimeout(timer);
        timer = setTimeout(saveOpenChanges, SAVE_DELAY_MS);
      },
    });
    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') saveOpenChanges();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    globalThis.addEventListener('pagehide', saveOpenChanges);
    return (): void => {
      saveOpenChanges();
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      globalThis.removeEventListener('pagehide', saveOpenChanges);
    };
  }, [enabled, subscribe]);

  return save;
};
