import { useEffect } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

/** The flag a file upload keeps in the form while it runs; picking a file changes nothing else. */
const UPLOADING_PREFIX = '_isUploading_';

/**
 * Reports once something was typed, chosen or uploaded, for a page that asks before it is
 * lost. What the form fills in itself, like a name from the session, is nobody's work.
 */
export const useReportTouched = (
  formMethods: UseFormReturn<FieldValues>,
  onTouched: (() => void) | undefined,
): void => {
  useEffect(() => {
    if (onTouched === undefined) return;
    const subscription = formMethods.watch((values, { name, type }) => {
      const uploads = name?.startsWith(UPLOADING_PREFIX) === true && values[name] === true;
      if (type === 'change' || uploads) onTouched();
    });
    return (): void => subscription.unsubscribe();
  }, [formMethods, onTouched]);
};
