'use client';

import type { Locale, StaticTranslationString } from '@/types/types';
import { Popup } from '@payloadcms/ui';
import { InfoIcon } from 'lucide-react';
import type React from 'react';

const explanation: StaticTranslationString = {
  de: 'Erklärung',
  en: 'Explanation',
  fr: 'Explication',
};

/** An explanation behind an info icon, for what helps once and is in the way every other time. */
export const InfoHint: React.FC<{ children: React.ReactNode; locale: Locale }> = ({
  children,
  locale,
}) => (
  <Popup
    size="fit-content"
    className="inline-flex"
    buttonClassName="border-0 bg-transparent! p-0"
    noBackground
    button={
      <InfoIcon
        role="img"
        aria-label={explanation[locale]}
        className="size-4 text-(--theme-elevation-500) hover:text-(--theme-elevation-800)"
      />
    }
  >
    <p className="m-0 max-w-72 text-sm">{children}</p>
  </Popup>
);
