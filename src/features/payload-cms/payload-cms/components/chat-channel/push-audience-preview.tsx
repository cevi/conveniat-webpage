'use client';

import { useAudienceCount } from '@/features/payload-cms/payload-cms/components/chat-channel/use-audience-count';
import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Banner, useFormFields, useTranslation } from '@payloadcms/ui';
import type React from 'react';

const GROUP_ID_PATH = /^pushCeviGroups\.\d+\.groupId$/;

const reachesLabel = (count: number): StaticTranslationString => ({
  de: `Der Push ist für ${String(count)} ${count === 1 ? 'Person' : 'Personen'} im Kanal. Alle anderen im Kanal lesen die Ankündigung ohne Push.`,
  en: `The push is for ${String(count)} ${count === 1 ? 'person' : 'people'} in the channel. Everyone else in the channel reads the announcement without a push.`,
  fr: `La notification est destinée à ${String(count)} ${count === 1 ? 'personne' : 'personnes'} du canal. Les autres membres du canal lisent l'annonce sans notification.`,
});
const nobodyLabel: StaticTranslationString = {
  de: 'Diese Auswahl erreicht im Moment niemanden im Kanal.',
  en: 'This selection reaches nobody in the channel at the moment.',
  fr: "Pour l'instant, cette sélection n'atteint personne dans le canal.",
};
const noChannelLabel: StaticTranslationString = {
  de: 'Wähle einen Zielkanal, dann steht hier, wie viele Personen der Push erreicht.',
  en: 'Pick a target channel to see how many people the push reaches.',
  fr: 'Choisis un canal cible pour voir combien de personnes la notification atteint.',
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

const hasEntries = (value: unknown): boolean => Array.isArray(value) && value.length > 0;

const PushCount: React.FC<{ audience: string; locale: Locale }> = ({ audience, locale }) => {
  const state = useAudienceCount(audience);
  if (state.status === 'loading') return <Banner className="m-0">{countingLabel[locale]}</Banner>;
  if (state.status === 'failed') {
    return (
      <Banner type="error" className="m-0">
        {failedLabel[locale]}
      </Banner>
    );
  }
  return state.count === 0 ? (
    <Banner type="error" className="m-0">
      {nobodyLabel[locale]}
    </Banner>
  ) : (
    <Banner type="info" className="m-0">
      {reachesLabel(state.count)[locale]}
    </Banner>
  );
};

/**
 * Shows below the push selection of an announcement how many people it reaches, once something is
 * picked. Nothing after the announcement is in the chat: its push is out, and the sidebar says how
 * it fared.
 */
export const PushAudiencePreview: React.FC = () => {
  const { i18n } = useTranslation();
  const locale = getAdminLocale(i18n);
  const channel = useFormFields(([fields]) => fields['channel']?.value);
  const isSent = useFormFields(([fields]) => Boolean(fields['chatMessageUuid']?.value));
  const hasSelection = useFormFields(
    ([fields]) =>
      hasEntries(fields['pushQuartiere']?.value) ||
      hasEntries(fields['pushHoefe']?.value) ||
      Object.entries(fields).some(
        ([path, field]) => GROUP_ID_PATH.test(path) && typeof field.value === 'number',
      ),
  );
  const audience = useFormFields(([fields]) =>
    JSON.stringify({
      channel: fields['channel']?.value,
      author: fields['author']?.value,
      pushQuartiere: fields['pushQuartiere']?.value,
      pushHoefe: fields['pushHoefe']?.value,
      pushCeviGroups: Object.entries(fields)
        .filter(([path]) => GROUP_ID_PATH.test(path))
        .map(([, field]) => ({ groupId: field.value })),
    }),
  );
  if (isSent || !hasSelection) return <></>;

  return (
    <div className="field-type mb-8">
      {typeof channel === 'string' && channel !== '' ? (
        <PushCount audience={audience} locale={locale} />
      ) : (
        <Banner className="m-0">{noChannelLabel[locale]}</Banner>
      )}
    </div>
  );
};
