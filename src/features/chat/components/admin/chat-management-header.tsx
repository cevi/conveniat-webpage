import { AddMemberDrawer } from '@/features/chat/components/admin/add-member-drawer';
import {
  iconButtonClasses,
  outlineButtonClasses,
} from '@/features/chat/components/admin/admin-chat-styles';
import { CallReporterButton } from '@/features/chat/components/admin/alert-reporter-card';
import { alertKindOf, alertNameOf } from '@/features/chat/components/admin/alert-texts';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { ChatStatus } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Pill } from '@payloadcms/ui';
import { ArrowLeft, Check, MapPinOff, Maximize2, Minimize2 } from 'lucide-react';
import type React from 'react';

const backText: StaticTranslationString = {
  de: 'Zurück zur Liste',
  en: 'Back to the list',
  fr: 'Retour à la liste',
};
const enlargeText: StaticTranslationString = {
  de: 'Chat vergrössern',
  en: 'Enlarge the chat',
  fr: 'Agrandir le chat',
};
const shrinkText: StaticTranslationString = {
  de: 'Chat verkleinern',
  en: 'Shrink the chat',
  fr: 'Réduire le chat',
};
const otherNewsText: StaticTranslationString = {
  de: 'andere mit neuen Meldungen',
  en: 'others with new messages',
  fr: 'autres avec de nouveaux messages',
};
const closeText: StaticTranslationString = { de: 'Abschliessen', en: 'Complete', fr: 'Clore' };
const reopenText: StaticTranslationString = {
  de: 'Notfallmeldung wiederöffnen',
  en: 'Reopen Emergency Alert',
  fr: "Rouvrir l'alerte d'urgence",
};
const readOnlyText: StaticTranslationString = {
  de: 'Nur lesen',
  en: 'Read only',
  fr: 'Lecture seule',
};
const raisedAtText: StaticTranslationString = {
  de: 'Gemeldet: {time}',
  en: 'Reported: {time}',
  fr: 'Signalée : {time}',
};
const caseText: StaticTranslationString = { de: 'Fall', en: 'Case', fr: 'Cas' };
const noLocationText: StaticTranslationString = {
  de: 'Ohne Standort gemeldet',
  en: 'Reported without a location',
  fr: 'Signalée sans position',
};

/** The time, with the day in front unless it is today. */
const formatRaisedAt = (raisedAt: Date, locale: Locale): string => {
  const isToday = raisedAt.toDateString() === new Date().toDateString();
  return raisedAt.toLocaleString(locale, {
    ...(!isToday && { day: '2-digit', month: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  });
};

interface ChatManagementHeaderProperties {
  className?: string;
  selectedChat: ChatWithMessagePreview;
  /** How many other alerts have something new, for a phone, where the chat covers the list. */
  otherNewsCount: number;
  locale: Locale;
  /** Whether the user may answer and close alerts; otherwise a badge says that they only read. */
  canHandle: boolean;
  /** Whether the chat has the room of the map as well. */
  isMaximized: boolean;
  onToggleMaximize: () => void;
  onBack: () => void;
  onCloseChat: () => void;
  onReopenChat: () => void;
}

/** What is known of the open alert, and what to do with it as a whole. */
export const ChatManagementHeader: React.FC<ChatManagementHeaderProperties> = ({
  className,
  selectedChat,
  otherNewsCount,
  locale,
  canHandle,
  isMaximized,
  onToggleMaximize,
  onBack,
  onCloseChat,
  onReopenChat,
}) => {
  const { alert, caseNumber, description } = selectedChat;
  // archiving leaves the status open, but nobody writes in the chat until it is reopened
  const isClosed = selectedChat.status === ChatStatus.CLOSED || selectedChat.isArchived === true;
  const facts = [
    alert &&
      raisedAtText[locale].replace('{time}', formatRaisedAt(new Date(alert.raisedAt), locale)),
    caseNumber !== undefined && `${caseText[locale]} ${caseNumber}`,
  ].filter(Boolean);
  const backLabel =
    otherNewsCount > 0
      ? `${backText[locale]}, ${otherNewsCount} ${otherNewsText[locale]}`
      : backText[locale];

  const SizeIcon = isMaximized ? Minimize2 : Maximize2;
  const sizeLabel = (isMaximized ? shrinkText : enlargeText)[locale];

  return (
    <div
      className={cn(
        'border-0 border-b border-solid border-(--theme-elevation-150) px-[20px] pt-[18px] pb-[16px] text-[14px] leading-[20px] @max-[960px]:px-[14px] @max-[960px]:pt-[6px] @max-[960px]:pb-[12px]',
        className,
      )}
    >
      <div className="flex items-center">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className={cn(iconButtonClasses, 'relative mr-[4px] -ml-[12px] @min-[960px]:hidden')}
        >
          <ArrowLeft className="size-[20px]" aria-hidden />
          {otherNewsCount > 0 && (
            <span className="bg-danger absolute top-[2px] right-[-2px] min-w-[18px] rounded-full px-[4px] text-center text-[11px] leading-[18px] font-semibold text-white">
              {otherNewsCount}
            </span>
          )}
        </button>
        <h2 className="m-0 min-w-0 text-[18px] leading-[26px] font-semibold wrap-anywhere">
          {alertNameOf(selectedChat)}
        </h2>
        {!canHandle && (
          <span className="ml-[10px] shrink-0">
            <Pill pillStyle="light-gray" size="small">
              {readOnlyText[locale]}
            </Pill>
          </span>
        )}
        <div className="-my-[6px] ml-auto flex shrink-0 gap-[4px]">
          <CallReporterButton chatId={selectedChat.id} locale={locale} />
          <button
            type="button"
            onClick={onToggleMaximize}
            aria-label={sizeLabel}
            title={sizeLabel}
            className={cn(iconButtonClasses, '-mr-[10px]', {
              // without a map above the chat, a phone has no more room to give
              '@max-[960px]:hidden': alert?.location === undefined,
            })}
          >
            <SizeIcon className="size-[18px]" aria-hidden />
          </button>
        </div>
      </div>
      <div className="mt-[4px] flex flex-wrap gap-x-[6px] @min-[960px]:block">
        {alert && (
          <strong className="block font-semibold">{alertKindOf(selectedChat, locale)}</strong>
        )}
        {typeof description === 'string' && description !== '' && <span>{description}</span>}
      </div>
      <div className="text-(--theme-elevation-600) tabular-nums">{facts.join(', ')}</div>
      {alert && alert.location === undefined && (
        <div className="mt-[4px] flex items-center gap-[6px] font-medium">
          <MapPinOff className="size-[16px]" aria-hidden />
          {noLocationText[locale]}
        </div>
      )}
      {canHandle && (
        <div className="mt-[12px] flex flex-wrap gap-[8px] @max-[960px]:*:flex-1">
          {isClosed ? (
            <button type="button" onClick={onReopenChat} className={outlineButtonClasses}>
              {reopenText[locale]}
            </button>
          ) : (
            <>
              <AddMemberDrawer chatId={selectedChat.id} locale={locale} />
              <button type="button" onClick={onCloseChat} className={outlineButtonClasses}>
                <Check className="size-[16px]" aria-hidden />
                {closeText[locale]}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
