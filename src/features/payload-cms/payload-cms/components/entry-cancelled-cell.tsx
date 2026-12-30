'use client';

import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type { StaticTranslationString } from '@/types/types';
import { Pill, useTranslation } from '@payloadcms/ui';
import type { DefaultCellComponentProps } from 'payload';
import type React from 'react';

const cancelledText: StaticTranslationString = { de: 'Abgesagt', en: 'Cancelled', fr: 'Annulé' };

/** List column that marks the cancelled blocks and Schichteinsätze. */
export const EntryCancelledCell: React.FC<DefaultCellComponentProps> = ({ cellData }) => {
  const { i18n } = useTranslation();
  if (typeof cellData !== 'string' || cellData === '') return <>–</>;
  return (
    <Pill pillStyle="error" size="small">
      {cancelledText[resolveAdminLocale(i18n.language)]}
    </Pill>
  );
};
