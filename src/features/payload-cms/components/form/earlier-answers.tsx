'use client';

import type {
  EarlierAnswersBlock,
  EarlierSubmission,
} from '@/features/payload-cms/components/form/types';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type React from 'react';
import { createContext, useContext } from 'react';

const nothingFoundText: StaticTranslationString = {
  de: 'Für euren Hof haben wir keine frühere Antwort gefunden.',
  en: 'We found no earlier answer for your Hof.',
  fr: 'Nous n’avons trouvé aucune réponse précédente pour votre Hof.',
};

/**
 * The earlier submissions each block shows, by the block's id. Only an embedding feature that
 * knows whose answers may be shown provides them.
 */
export const EarlierAnswersContext = createContext<
  Readonly<Record<string, EarlierSubmission[]>> | undefined
>(undefined);

/** What was answered in another form, read-only. Shows nothing where nobody provides it. */
export const EarlierAnswers: React.FC<EarlierAnswersBlock> = ({ id, label }) => {
  const locale = (useCurrentLocale(i18nConfig) ?? 'de') as Locale;
  const submissions = useContext(EarlierAnswersContext)?.[id ?? ''];
  if (submissions === undefined) return <></>;

  return (
    <section className="bg-quiet mb-4 space-y-3 rounded-[14px] p-4">
      <h4 className="font-body text-sm font-semibold text-green-900">{label}</h4>
      {submissions.length === 0 && (
        <p className="font-body text-sm text-green-800">{nothingFoundText[locale]}</p>
      )}
      {submissions.map((submission) => (
        <div key={submission.id} className="border-tint-line border-t pt-3">
          {submission.title !== undefined && (
            <p className="font-body mb-1 text-sm font-semibold text-green-900">
              {submission.title}
            </p>
          )}
          <dl className="space-y-1">
            {submission.answers.map((answer) => (
              <div key={answer.field} className="flex justify-between gap-4 text-sm">
                <dt className="font-body min-w-0 text-green-800">{answer.label}</dt>
                <dd className="font-body min-w-0 text-right font-semibold wrap-break-word whitespace-pre-line text-green-900">
                  {answer.text}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
};
