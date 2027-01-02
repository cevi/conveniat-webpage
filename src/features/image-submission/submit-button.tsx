'use client';

import { Button } from '@/components/ui/buttons/button';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { APP_SCREEN_NAMES } from '@/lib/app-screen-names';
import type { StaticTranslationString } from '@/types/types';
import { i18nConfig, type Locale } from '@/types/types';
import { LoaderCircle } from 'lucide-react';
import type React from 'react';

interface SubmitButtonProperties {
  isDisabled: boolean;
  fileCount: number;
  isLoading?: boolean;
}

const uploadingText: StaticTranslationString = {
  en: 'Uploading …',
  de: 'Wird hochgeladen …',
  fr: 'Envoi …',
};

export const SubmitButton: React.FC<SubmitButtonProperties> = ({
  isDisabled,
  fileCount,
  isLoading = false,
}) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;

  return (
    <Button
      type="submit"
      variant="primary"
      size="touch"
      className="w-full"
      disabled={isDisabled || isLoading}
    >
      {isLoading ? (
        <>
          <LoaderCircle className="animate-spin" aria-hidden="true" />
          {uploadingText[locale]}
        </>
      ) : (
        `${APP_SCREEN_NAMES['upload-images'][locale]} (${fileCount})`
      )}
    </Button>
  );
};
