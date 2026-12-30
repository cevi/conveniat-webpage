import { environmentVariables } from '@/config/environment-variables';
import {
  getJoinedAsAdminMessagePayload,
  getJoinGroupMessagePayload,
  getLeftGroupMessagePayload,
} from '@/features/chat/api/utils/system-message-helpers';
import { localizedEntryOf } from '@/features/chat/components/chat-view/message/utils/localized-payload';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT } from '@/lib/chat-shared';
import type { Locale, StaticTranslationString } from '@/types/types';
import { isStaticTranslationString } from '@/utils/type-guards';
import type { JsonArray, JsonObject } from '@prisma/client/runtime/client';
import Link from 'next/link';
import type React from 'react';

const alertMessageText: StaticTranslationString = {
  de: '🚨 Notfallwarnung von',
  en: '🚨 Emergency Alert from',
  fr: "🚨 Alerte d'urgence de",
};

const swissIntlPattern = String.raw`(?:(?:\+41|0041)[\s\-\./]*(?:\(0\)[\s\-\./]*)?(?:\d[\s\-\./]*){8}\d)`;
const swissDomPattern = String.raw`(?:0[1-9](?:[\s\-\./]*\d){8})`;
const swissPhonePattern = `(?<![\\d\\+\\w])(?:${swissIntlPattern}|${swissDomPattern})(?![\\d\\w])`;

// Links are cut out of a line before any formatting is looked for, so an underscore in
// `utm_source=chat` or a tilde in a path never turns part of a URL into italics.
const splitLinkRegex = /(\[[^\]]+\]\((?:https?:\/\/|tel:)[^\s)]+\)|https?:\/\/[^\s)]+)/g;

// `_` only opens and closes at a word boundary, hugging its text, so `plan_v2_final.pdf`
// and `__init__` stay as they are
const italicBody = String.raw`(?![\s_]).*?(?<![\s_])`;
const italicPattern = String.raw`(?<![\p{L}\p{N}_])_${italicBody}_(?![\p{L}\p{N}_])`;

const splitFormattingAndPhoneRegex = new RegExp(
  `(\\*.*?\\*|${italicPattern}|~.*?~|${swissPhonePattern})`,
  'gu',
);

const boldRegex = /^\*(.+)\*$/;
const italicRegex = new RegExp(String.raw`^_(${italicBody})_$`, 'u');
const strikethroughRegex = /^~(.+)~$/;
const markdownLinkRegex = /^\[(.+?)\]\(((?:https?:\/\/|tel:)[^\s)]+)\)$/;
const urlRegex = /^(https?:\/\/[^\s)]+)$/;
const phoneRegex = new RegExp(`^${swissPhonePattern}$`);

export const formatPhoneToTel = (match: string): string => {
  let cleaned = match.trim();
  if (cleaned.startsWith('0041')) {
    cleaned = `+41${cleaned.slice(4)}`;
  }
  if (cleaned.startsWith('+41')) {
    cleaned = cleaned.replace(/^\+41\s*(?:\(0\)|0)\s*/, '+41 ');
    const digits = cleaned.replaceAll(/[^\d+]/g, '');
    return `tel:${digits}`;
  }
  const digits = cleaned.replaceAll(/\D/g, '');
  return `tel:${digits}`;
};

export const formatMessageContent = (
  text: string | number | boolean | JsonObject | JsonArray,
  locale: Locale,
): React.ReactNode[] => {
  if (isStaticTranslationString(text)) {
    const localizedValue = localizedEntryOf(text, locale);
    if (typeof localizedValue === 'object' && localizedValue !== null) {
      const innerText =
        (localizedValue as Record<string, unknown>)['text'] ??
        (localizedValue as Record<string, unknown>)['body'] ??
        '';
      if (typeof innerText === 'string') {
        return formatMessageContent(innerText, locale);
      }
    }
    if (typeof localizedValue === 'string') {
      return formatMessageContent(localizedValue, locale);
    }
    return [''];
  }
  // If the payload is a JSON object, handle special message types.
  if (
    typeof text === 'object' &&
    !Array.isArray(text) &&
    text['system_msg_type'] === SYSTEM_MSG_TYPE_EMERGENCY_ALERT
  ) {
    const { userName, userNickname, caseNumber } = text;
    const userNameString = typeof userName === 'string' ? userName : '';
    const userNicknameString = typeof userNickname === 'string' ? userNickname : '';
    const caseNumberString = typeof caseNumber === 'string' ? caseNumber : '';

    return [
      <div
        key="emergency-alert"
        className="my-1 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[0.95rem] font-semibold text-red-700 shadow-sm"
      >
        {alertMessageText[locale]} {userNameString === '' ? userNicknameString : userNameString}
        {caseNumberString !== '' && (
          <span className="ml-2 font-mono text-xs opacity-90">({caseNumberString})</span>
        )}
      </div>,
    ];
  }

  // Handle Alert Response (Help is on the way)
  if (
    typeof text === 'object' &&
    !Array.isArray(text) &&
    'message' in text &&
    'phoneNumber' in text
  ) {
    const messageString = typeof text['message'] === 'string' ? text['message'] : '';
    return [messageString];
  }

  // Handle Alert Question
  if (typeof text === 'object' && !Array.isArray(text) && 'question' in text && 'options' in text) {
    const questionString = typeof text['question'] === 'string' ? text['question'] : '';
    return [questionString];
  }

  if (typeof text === 'number' || typeof text === 'boolean') {
    return [text.toString()];
  }

  // Handle nested text property (e.g. from messages with citations)
  if (
    typeof text === 'object' &&
    !Array.isArray(text) &&
    'text' in text &&
    typeof text['text'] === 'string'
  ) {
    return formatMessageContent(text['text'], locale);
  }

  if (typeof text !== 'string') {
    if (typeof text === 'object' && Object.keys(text).length === 0) {
      return [''];
    }
    return [JSON.stringify(text, undefined, 2)];
  }

  const joinedMatch = text.match(/^(.+) joined the group$/);
  if (joinedMatch?.[1]) {
    const name = joinedMatch[1];
    return [getJoinGroupMessagePayload(name)[locale]];
  }

  const leftMatch = text.match(/^(.+) left the group$/);
  if (leftMatch?.[1]) {
    const name = leftMatch[1];
    return [getLeftGroupMessagePayload(name)[locale]];
  }

  const joinedAdminMatch = text.match(/^(.+) joined as admin$/);
  if (joinedAdminMatch?.[1]) {
    const name = joinedAdminMatch[1];
    return [getJoinedAsAdminMessagePayload(name)[locale]];
  }

  const lines = text.split('\n');

  return lines.flatMap((line, lineIndex) => {
    const parts = line
      .split(splitLinkRegex)
      // split keeps the captured links at the odd indices
      .flatMap((segment, segmentIndex) =>
        segmentIndex % 2 === 1 ? [segment] : segment.split(splitFormattingAndPhoneRegex),
      )
      .filter(Boolean);
    const formattedParts = parts.map((part, partIndex) => {
      let match;
      match = part.match(boldRegex);
      if (match?.[1] !== undefined)
        return <strong key={`${lineIndex}-${partIndex}-bold`}>{match[1]}</strong>;
      match = part.match(italicRegex);
      if (match?.[1] !== undefined)
        return <em key={`${lineIndex}-${partIndex}-italic`}>{match[1]}</em>;
      match = part.match(strikethroughRegex);
      if (match?.[1] !== undefined)
        return <s key={`${lineIndex}-${partIndex}-strikethrough`}>{match[1]}</s>;
      match = part.match(markdownLinkRegex);
      if (match?.[1] !== undefined && match[2] !== undefined) {
        const linkText = match[1];
        const url = match[2];
        const isInternalLink = url.startsWith(environmentVariables.NEXT_PUBLIC_APP_HOST_URL);

        let linkProperties: { href: string; target?: string; rel?: string };

        if (isInternalLink) {
          let path = url.replace(environmentVariables.NEXT_PUBLIC_APP_HOST_URL, '');
          if (path.startsWith('/') === false) {
            path = `/${path}`;
          }
          linkProperties = {
            href: path,
          };
        } else if (url.startsWith('tel:')) {
          linkProperties = { href: url };
        } else {
          linkProperties = {
            href: url,
            target: '_blank',
            rel: 'noopener noreferrer',
          };
        }

        return (
          <Link key={`${lineIndex}-${partIndex}-link`} className="underline" {...linkProperties}>
            {linkText}
          </Link>
        );
      }
      match = part.match(urlRegex);
      if (match?.[1] !== undefined) {
        const url = match[1];
        const isInternalLink = url.startsWith(environmentVariables.NEXT_PUBLIC_APP_HOST_URL);

        let linkProperties: { href: string; target?: string; rel?: string };

        if (isInternalLink) {
          let path = url.replace(environmentVariables.NEXT_PUBLIC_APP_HOST_URL, '');
          if (path.startsWith('/') === false) {
            path = `/${path}`;
          }
          linkProperties = {
            href: path,
          };
        } else {
          linkProperties = {
            href: url,
            target: '_blank',
            rel: 'noopener noreferrer',
          };
        }

        return (
          <Link key={`${lineIndex}-${partIndex}-link`} className="underline" {...linkProperties}>
            {url}
          </Link>
        );
      }
      match = part.match(phoneRegex);
      if (match?.[0] !== undefined) {
        const phoneText = part;
        const phoneHref = formatPhoneToTel(phoneText);
        return (
          <Link key={`${lineIndex}-${partIndex}-phone`} className="underline" href={phoneHref}>
            {phoneText}
          </Link>
        );
      }
      return part;
    });

    if (lineIndex < lines.length - 1) {
      return [...formattedParts, <br key={`br-${lineIndex}`} />];
    }
    return formattedParts;
  });
};
