'use client';

import { usePublishingStatus } from '@/features/payload-cms/payload-cms/hooks/use-publishing-status';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { StaticTranslationString } from '@/types/types';
import { Banner, useLocale, useTranslation } from '@payloadcms/ui';
import type React from 'react';

const hint: StaticTranslationString = {
  de: 'Der deutsche Text wurde geändert, seit diese Sprache zuletzt veröffentlicht wurde. Passe den Text an oder lass ihn neu übersetzen. Stimmt er noch, veröffentliche ihn einfach noch einmal.',
  en: 'The German text has changed since this language was last published. Adjust the text or have it translated again. If it still fits, just publish it once more.',
  fr: 'Le texte allemand a changé depuis la dernière publication de cette langue. Adapte le texte ou fais-le retraduire. S’il est encore juste, publie-le simplement à nouveau.',
};

/** Above the fields of a translation whose German text has changed since it was published. */
const OutdatedTranslationHint: React.FC = () => {
  const { publishingStatus } = usePublishingStatus();
  const { code } = useLocale();
  const { i18n } = useTranslation();
  if (publishingStatus?.[code]?.outdated !== true) return <></>;
  return <Banner type="info">{hint[getAdminLocale(i18n)]}</Banner>;
};

export default OutdatedTranslationHint;
