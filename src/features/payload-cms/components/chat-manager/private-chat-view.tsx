'use client';

import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Banner, Button } from '@payloadcms/ui';
import type React from 'react';

const leave: StaticTranslationString = {
  de: 'Chat verlassen',
  en: 'Leave chat',
  fr: 'Quitter le chat',
};
const reading: StaticTranslationString = {
  de: 'Du liest einen privaten Chat. Zugriff protokolliert um',
  en: 'You are reading a private chat. Access recorded at',
  fr: 'Tu lis un chat privé. Accès inscrit au journal à',
};
const readOnly: StaticTranslationString = {
  de: 'Nur lesen. Hier kannst du nichts schreiben.',
  en: 'Read only. You cannot write here.',
  fr: 'Lecture seule. Tu ne peux rien écrire ici.',
};
const empty: StaticTranslationString = {
  de: 'Dieser Chat hat keine Nachrichten.',
  en: 'This chat has no messages.',
  fr: 'Ce chat ne contient aucun message.',
};
const image: StaticTranslationString = { de: 'Bild', en: 'Image', fr: 'Image' };

/** A private chat of the list, as far as the question before opening it names it. */
export interface OpenableChat {
  id: string;
  name: string;
  members: { uuid: string; name: string }[];
}

/** A message, as `openPrivateChat` answers with it. */
interface OpenedMessage {
  id: string;
  createdAt: Date;
  sender: { id: string; name: string } | undefined;
  text: string | StaticTranslationString;
  imageUrls: string[];
}

export interface OpenedPrivateChat extends OpenableChat {
  recordedAt: Date;
  messages: OpenedMessage[];
}

const timeOf = (date: Date, locale: Locale, dateStyle?: 'short'): string =>
  date.toLocaleString(locale === 'en' ? 'en-GB' : `${locale}-CH`, {
    timeZone: 'Europe/Zurich',
    timeStyle: 'short',
    ...(dateStyle === undefined ? {} : { dateStyle }),
  });

const Message: React.FC<{ message: OpenedMessage; isRight: boolean; locale: Locale }> = ({
  message: { createdAt, sender, text, imageUrls },
  isRight,
  locale,
}) => {
  const time = timeOf(createdAt, locale, 'short');
  const words = typeof text === 'string' ? text : text[locale];
  return (
    <li
      className={cn('max-w-[75%] rounded-(--style-radius-m) bg-(--theme-elevation-50) px-4 py-2', {
        'self-end': isRight,
        'self-center bg-transparent text-center': sender === undefined,
      })}
    >
      {imageUrls.map((url) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed link into the bucket */}
          <img src={url} alt={image[locale]} className="max-h-64 max-w-full" />
        </a>
      ))}
      {imageUrls.length === 0 && <div className="break-words whitespace-pre-wrap">{words}</div>}
      <div className="text-sm text-(--theme-elevation-600)">
        {sender === undefined ? time : `${sender.name}, ${time}`}
      </div>
    </li>
  );
};

/** A private chat a full admin opened, to read and nothing else. */
export const PrivateChatView: React.FC<{
  chat: OpenedPrivateChat;
  locale: Locale;
  onLeave: () => void;
}> = ({ chat, locale, onLeave }) => (
  <div className="p-6 lg:p-10">
    <section className="overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3">
        <h2 className="m-0 text-base font-semibold">
          {chat.name === '' ? chat.members.map((member) => member.name).join(', ') : chat.name}
        </h2>
        <Button buttonStyle="secondary" size="small" margin={false} onClick={onLeave}>
          {leave[locale]}
        </Button>
      </div>
      <div className="flex flex-col gap-4 p-5">
        <Banner type="warning" className="m-0">
          {reading[locale]} {timeOf(chat.recordedAt, locale)}.
        </Banner>
        {chat.messages.length === 0 ? (
          <p className="m-0 text-(--theme-elevation-600)">{empty[locale]}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col items-start gap-3 p-0">
            {chat.messages.map((message) => (
              <Message
                key={message.id}
                message={message}
                // the two sides of a conversation, as the app shows it to one of the two
                isRight={chat.members.length === 2 && message.sender?.id === chat.members[1]?.uuid}
                locale={locale}
              />
            ))}
          </ul>
        )}
      </div>
      <p className="m-0 border-0 border-t border-solid border-(--theme-elevation-150) px-5 py-3 text-sm text-(--theme-elevation-600)">
        {readOnly[locale]}
      </p>
    </section>
  </div>
);
