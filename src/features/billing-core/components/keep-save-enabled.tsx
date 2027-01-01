'use client';

import { useForm, useFormModified, useFormProcessing, useFormSubmitted } from '@payloadcms/ui';
import type React from 'react';
import { useEffect } from 'react';

/**
 * Keeps the save button usable after a save that failed. Payload marks the form as unchanged once
 * the server answered, also with an error, and keeps it changed for drafts alone.
 */
const useModifiedAfterFailedSave = (): void => {
  const { setModified } = useForm();
  const isModified = useFormModified();
  const isProcessing = useFormProcessing();
  // true after a failed save, false again after a successful one
  const isSubmitted = useFormSubmitted();

  useEffect(() => {
    if (isSubmitted && !isProcessing && !isModified) setModified(true);
  }, [isSubmitted, isProcessing, isModified, setModified]);
};

/** Renders nothing: it lets finance save a payment again whose bills could not be updated. */
const KeepSaveEnabled: React.FC = () => {
  useModifiedAfterFailedSave();
  return <></>;
};

export default KeepSaveEnabled;
