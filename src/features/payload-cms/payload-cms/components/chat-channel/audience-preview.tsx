'use client';

import { useAudienceCount } from '@/features/payload-cms/payload-cms/components/chat-channel/use-audience-count';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { StaticTranslationString } from '@/types/types';
import { Banner, useFormFields, useTranslation } from '@payloadcms/ui';
import type React from 'react';

const GROUP_ID_PATH = /^targetCeviGroups\.\d+\.groupId$/;

const reachesLabel = (count: number): StaticTranslationString => ({
  de: `Diese Auswahl erreicht ${String(count)} ${count === 1 ? 'Person' : 'Personen'}, die sich schon in der App angemeldet ${count === 1 ? 'hat' : 'haben'}.`,
  en: `This selection reaches ${String(count)} ${count === 1 ? 'person who has' : 'people who have'} already logged in to the app.`,
  fr: `Cette sélection atteint ${String(count)} ${count === 1 ? 'personne déjà connectée' : 'personnes déjà connectées'} à l’app.`,
});
const laterLabel: StaticTranslationString = {
  de: 'Wer dazugehört und sich erst später anmeldet, kommt bei der Anmeldung automatisch dazu.',
  en: 'Anyone who belongs to it and logs in later is added when they log in.',
  fr: 'Les personnes concernées qui se connectent plus tard sont ajoutées à leur connexion.',
};
const countingLabel: StaticTranslationString = {
  de: 'Zähle Personen …',
  en: 'Counting people …',
  fr: 'Décompte des personnes …',
};
const failedLabel: StaticTranslationString = {
  de: 'Die Anzahl Personen konnte nicht ermittelt werden.',
  en: 'Could not count the people of this selection.',
  fr: 'Impossible de compter les personnes de cette sélection.',
};
const avpLabel: StaticTranslationString = {
  de: 'Erreicht die Leitung jedes Hofs (AVP).',
  en: 'Reaches the leader of every Hof (AVP).',
  fr: 'Atteint la direction de chaque Hof (AVP).',
};

/** Shows below the audience fields how many people the current selection reaches. */
export const AudiencePreview: React.FC = () => {
  const { i18n } = useTranslation();
  const locale = getAdminLocale(i18n);
  const audience = useFormFields(([fields]) =>
    JSON.stringify({
      targetType: fields['targetType']?.value,
      targetRoles: fields['targetRoles']?.value,
      targetCeviGroups: Object.entries(fields)
        .filter(([path]) => GROUP_ID_PATH.test(path))
        .map(([, field]) => ({ groupId: field.value })),
    }),
  );
  const isAvps = (JSON.parse(audience) as { targetType?: unknown }).targetType === 'avps';
  const state = useAudienceCount(audience);

  let text: string;
  if (state.status === 'loading') text = countingLabel[locale];
  else if (state.status === 'failed') text = failedLabel[locale];
  else text = `${reachesLabel(state.count)[locale]} ${laterLabel[locale]}`;

  return (
    <div className="field-type mb-8">
      {isAvps && <p className="m-0 mb-2 text-(--theme-elevation-500)">{avpLabel[locale]}</p>}
      <Banner type={state.status === 'failed' ? 'error' : 'info'} className="m-0">
        {text}
      </Banner>
    </div>
  );
};
