import type { ChatMessage } from '@/features/chat/api/types';
import {
  formatMessageContent,
  formatPhoneToTel,
} from '@/features/chat/components/chat-view/message/utils/format-message-content';
import { formatMessageTimeOnlyRaw } from '@/features/chat/hooks/use-format-date';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT } from '@/lib/chat-shared';
import { MessageType } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import type React from 'react';

const raisedText: StaticTranslationString = {
  de: 'Alarm ausgelöst',
  en: 'Alert raised',
  fr: 'Alerte déclenchée',
};
const locationText: StaticTranslationString = {
  de: 'Standort übermittelt',
  en: 'Location sent',
  fr: 'Position transmise',
};
const noAnswerText: StaticTranslationString = {
  de: 'Noch keine Antwort',
  en: 'No answer yet',
  fr: 'Pas encore de réponse',
};
const automaticReplyText: StaticTranslationString = {
  de: 'Automatische Antwort:',
  en: 'Automatic reply:',
  fr: 'Réponse automatique :',
};

const LOG_TYPES: ReadonlySet<string> = new Set([
  MessageType.SYSTEM_MSG,
  MessageType.LOCATION_MSG,
  MessageType.ALERT_QUESTION,
  MessageType.ALERT_RESPONSE,
]);

/** Whether a message tells what happened rather than what somebody wrote. */
export const isLogMessage = (message: ChatMessage): boolean =>
  LOG_TYPES.has(message.type) && message.deletedAt === undefined;

/** The text in a message's payload, whose fields have no type; nothing for anything else. */
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

const contentOf = (message: ChatMessage, locale: Locale): React.ReactNode => {
  const payload = (
    typeof message.messagePayload === 'object' ? message.messagePayload : {}
  ) as Record<string, unknown>;

  if (message.type === MessageType.LOCATION_MSG) return locationText[locale];
  if (message.type === MessageType.ALERT_QUESTION) {
    const answer = textOf(payload['selectedOption']);
    return (
      <>
        {textOf(payload['question'])}{' '}
        {answer === '' ? (
          noAnswerText[locale]
        ) : (
          <strong className="font-semibold text-(--theme-elevation-800)">{answer}</strong>
        )}
      </>
    );
  }
  if (message.type === MessageType.ALERT_RESPONSE) {
    const phoneNumber = textOf(payload['phoneNumber']);
    return (
      <>
        {automaticReplyText[locale]} {textOf(payload['message'])}{' '}
        {phoneNumber !== '' && (
          <a href={formatPhoneToTel(phoneNumber)} className="whitespace-nowrap text-inherit">
            {phoneNumber}
          </a>
        )}
      </>
    );
  }
  if (payload['system_msg_type'] === SYSTEM_MSG_TYPE_EMERGENCY_ALERT) return raisedText[locale];
  return formatMessageContent(message.messagePayload, locale);
};

/** One line for what the app did in an alert, or asked and got answered, with its time. */
export const AlertLogLine: React.FC<{ message: ChatMessage; locale: Locale }> = ({
  message,
  locale,
}) => (
  <div
    id={`message-${message.id}`}
    className="flex gap-[8px] py-[3px] text-[13px] leading-[19px] text-(--theme-elevation-600)"
  >
    <span className="shrink-0 tabular-nums">
      {formatMessageTimeOnlyRaw(message.createdAt, locale)}
    </span>
    <span className="min-w-0 wrap-anywhere whitespace-pre-line">{contentOf(message, locale)}</span>
  </div>
);
