'use client';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { IconTile } from '@/components/ui/icon-tile';
import { ListRow } from '@/components/ui/list-row';
import {
  AddToAlertButton,
  useAddToAlert,
} from '@/features/chat/components/alert-console/add-to-alert';
import type { useAlertReporter } from '@/features/chat/hooks/use-alert-reporter';
import type { Locale, StaticTranslationString } from '@/types/types';
import { formatUserFullName } from '@/utils/format-user-name';
import { Check, ChevronRight, Tent, UserRound } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

const texts = {
  hof: { de: 'Hof', en: 'Hof', fr: 'Hof' },
  avps: { de: 'AVP: {names}', en: 'AVP: {names}', fr: 'AVP : {names}' },
  noAvp: {
    de: 'Keine AVP in der App bekannt',
    en: 'No AVP known in the app',
    fr: 'Aucune AVP connue dans l’app',
  },
  avpsOf: { de: 'AVP von {hof}', en: 'AVP of {hof}', fr: 'AVP de {hof}' },
  consequence: {
    de: 'Wer dazukommt, liest den ganzen Chat, auch alles Bisherige. {name} sieht, wer dazukommt.',
    en: 'Whoever joins reads the whole chat, including everything so far. {name} sees who joins.',
    fr: 'Qui rejoint le chat le lit en entier, y compris tout ce qui précède. {name} voit qui le rejoint.',
  },
  inChat: { de: 'Im Chat', en: 'In the chat', fr: 'Dans le chat' },
} satisfies Record<string, StaticTranslationString>;

type AlertHof = NonNullable<ReturnType<typeof useAlertReporter>>['hoefe'][number];
type AlertHofAvp = AlertHof['avps'][number];

const nameOfAvp = (avp: AlertHofAvp): string => formatUserFullName(avp.fullName, avp.nickname);

interface AlertHofProperties {
  chatId: string;
  hof: AlertHof;
  /** who raised the alert */
  reporterName: string;
  locale: Locale;
}

const AvpList: React.FC<AlertHofProperties> = ({ chatId, hof, reporterName, locale }) => {
  const addToAlert = useAddToAlert(chatId, locale, (userId) => {
    const avp = hof.avps.find((candidate) => candidate.userId === userId);
    return avp === undefined ? '' : nameOfAvp(avp);
  });
  return (
    <div className="ph-no-capture">
      <p className="mb-3 text-[15px] text-green-700">
        {texts.consequence[locale].replace('{name}', () => reporterName)}
      </p>
      <ul className="divide-line border-line -mx-5 divide-y border-y">
        {hof.avps.map((avp) => {
          const nickname = formatUserFullName('', avp.nickname);
          return (
            <li key={avp.userId} className="flex min-h-14 items-center gap-3 px-5 py-1.5">
              <IconTile icon={UserRound} />
              <span className="min-w-0 flex-1 wrap-anywhere">
                <span className="block text-[15px] text-green-900">{avp.fullName}</span>
                {nickname !== '' && (
                  <span className="block text-[13px] text-green-700">{nickname}</span>
                )}
              </span>
              {avp.isInChat ? (
                <span className="flex shrink-0 items-center gap-1 text-[13px] text-green-700">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {texts.inChat[locale]}
                </span>
              ) : (
                <AddToAlertButton
                  userId={avp.userId}
                  name={nameOfAvp(avp)}
                  addToAlert={addToAlert}
                  locale={locale}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/**
 * A Hof of whoever raised an alert and who its AVPs are. Somebody who may add people opens the
 * AVPs from it, and reads there what an AVP gets to see before adding one: an alert can be about
 * the AVP themselves.
 */
export const AlertHofRow: React.FC<AlertHofProperties & { canAdd: boolean }> = ({
  canAdd,
  ...properties
}) => {
  const { hof, locale } = properties;
  const rowReference = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const names = hof.avps.map((avp) => nameOfAvp(avp)).join(', ');
  const content = (
    <>
      <IconTile icon={Tent} />
      <span className="min-w-0 flex-1 wrap-anywhere">
        <span className="sr-only">{texts.hof[locale]}: </span>
        <span className="block text-[15px] text-green-900">{hof.label}</span>
        <span className="block text-[13px] text-green-700">
          {names === '' ? texts.noAvp[locale] : texts.avps[locale].replace('{names}', () => names)}
        </span>
      </span>
    </>
  );
  if (!canAdd || names === '') {
    return <div className="flex items-center gap-3 py-1.5">{content}</div>;
  }

  return (
    <div ref={rowReference}>
      <ListRow
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="-mx-4 min-h-[50px] w-[calc(100%+2rem)] py-1.5"
      >
        {content}
        <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
      </ListRow>
      <BottomSheet
        open={isOpen}
        onOpenChange={setIsOpen}
        title={texts.avpsOf[locale].replace('{hof}', () => hof.name)}
        anchor={rowReference}
      >
        <AvpList {...properties} />
      </BottomSheet>
    </div>
  );
};
