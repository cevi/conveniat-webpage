import type { UserImageContentType } from '@/features/payload-cms/constants/user-image-upload';
import { uploadErrorTexts } from '@/features/payload-cms/upload-error-texts';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useTRPC } from '@/trpc/client';
import { i18nConfig, type Locale } from '@/types/types';
import { errorReasonOf, isTransportError, userErrorMessage } from '@/utils/user-error-message';
import { TRPCClientError } from '@trpc/client';
import { useCallback, useRef, useState } from 'react';

import { useMutation } from '@tanstack/react-query';

export interface UserUploadResult {
  error: boolean;
  message: string;
  /** Marks a failure that says nothing about the image, like the rate limit. */
  isRetryable: boolean;
}

/** The terms the user agreed to on the page: the language they read them in and their version. */
export interface AgreedTerms {
  locale: Locale;
  version: string;
}

interface UseUserUploadResult {
  uploadImage: (file: File, description: string, terms: AgreedTerms) => Promise<UserUploadResult>;
  isUploading: boolean;
}

/**
 * A refusal and a lost connection are translated; any other failure keeps the message the
 * upload page matches on.
 */
const uploadFailureMessage = (error: unknown, locale: Locale): string => {
  if (errorReasonOf(error) !== undefined || isTransportError(error)) {
    return userErrorMessage(error, locale, uploadErrorTexts);
  }
  return error instanceof Error ? error.message : 'Unknown upload error';
};

/** With the 15 seconds each call waits on the server, the user hears about it after a minute. */
const MAX_BUSY_RETRIES = 3;

/** Refused for now, before the server touched the upload: it can still be completed later. */
const isRefusedForNow = (error: unknown): boolean =>
  error instanceof TRPCClientError &&
  (error.data as { code?: string } | undefined)?.code === 'TOO_MANY_REQUESTS';

/** Says nothing about the image itself, so it applies to the images behind it as well. */
const isRetryableError = (error: unknown): boolean =>
  errorReasonOf(error)?.reason === 'termsChanged' || isRefusedForNow(error);

/**
 * Uploads images straight to the bucket, several at a time, and has the server take them in one
 * after the other, so that one person's batch holds one place in the server's queue.
 */
export const useUserUpload = (): UseUserUploadResult => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const [activeUploads, setActiveUploads] = useState(0);
  const isUploading = activeUploads > 0;
  const getPresignedUrlMutation = useMutation(trpc.upload.createUploadUrl.mutationOptions());
  const completeUploadMutation = useMutation(
    trpc.upload.completeUserUpload.mutationOptions({
      retry: (failures, error) =>
        errorReasonOf(error)?.reason === 'tooBusy' && failures < MAX_BUSY_RETRIES,
      // the server has let each of these calls wait already
      retryDelay: 0,
    }),
  );

  /** The files that are in the bucket already, so trying again only has to complete them. */
  const uploadedKeys = useRef(new WeakMap<File, string>());
  /** Settles once the images before are taken in; rejects when the server refused the batch. */
  const imagesBefore = useRef<Promise<unknown>>(Promise.resolve());
  const pendingImages = useRef(0);

  const uploadImage = useCallback(
    async (file: File, description: string, terms: AgreedTerms): Promise<UserUploadResult> => {
      const uploadToBucket = async (): Promise<string> => {
        const { url, key } = await getPresignedUrlMutation.mutateAsync({
          // the server knows the allowed types; an unknown one is turned away there
          contentType: file.type as UserImageContentType,
          contentLength: file.size,
        });

        const uploadResponse = await fetch(url, {
          method: 'PUT',
          body: file,
          headers: {
            'Content-Type': file.type,
          },
        });

        if (!uploadResponse.ok) {
          console.error('S3 Upload Failed', uploadResponse);
          throw new Error('Upload to storage failed');
        }
        return key;
      };

      try {
        setActiveUploads((previous) => previous + 1);
        pendingImages.current++;

        const key = uploadedKeys.current.get(file) ?? (await uploadToBucket());
        uploadedKeys.current.set(file, key);

        // Complete upload on server (induce Payload ingestion)
        const completion = imagesBefore.current.then(() =>
          completeUploadMutation.mutateAsync({
            key,
            description,
            originalFilename: file.name,
            terms,
          }),
        );
        imagesBefore.current = completion.catch((error: unknown) => {
          if (isRetryableError(error)) throw error;
        });
        // the last image has none behind it that would handle the rejection
        imagesBefore.current.catch(() => {});
        await completion;
        uploadedKeys.current.delete(file);

        return {
          error: false,
          message: 'Ok',
          isRetryable: false,
        };
      } catch (error) {
        // the server deletes what it looked at, accepted or not
        if (!isRefusedForNow(error)) uploadedKeys.current.delete(file);
        return {
          error: true,
          message: uploadFailureMessage(error, locale),
          isRetryable: isRetryableError(error),
        };
      } finally {
        setActiveUploads((previous) => previous - 1);
        pendingImages.current--;
        // the next batch starts afresh
        if (pendingImages.current === 0) imagesBefore.current = Promise.resolve();
      }
    },
    [getPresignedUrlMutation, completeUploadMutation, locale],
  );

  return {
    uploadImage,
    isUploading,
  };
};
