import { QuartierBadge } from '@/components/quartier/quartier-badge';
import type { ChatMessage } from '@/features/chat/api/types';
import { AppLinkContent } from '@/features/chat/components/chat-view/message/app-link-content';
import { ChatImage } from '@/features/chat/components/chat-view/message/chat-image';
import { ImageMessage } from '@/features/chat/components/chat-view/message/image-message';
import {
  extractAppLinks,
  localizedMessageTextOf,
} from '@/features/chat/components/chat-view/message/utils/app-links';
import type { MessageAudience } from '@/features/chat/components/chat-view/message/utils/extract-message-audience';
import { extractMessageAudience } from '@/features/chat/components/chat-view/message/utils/extract-message-audience';
import { extractMessageImages } from '@/features/chat/components/chat-view/message/utils/extract-message-images';
import {
  extractMessageForumPost,
  extractMessageTargets,
} from '@/features/chat/components/chat-view/message/utils/extract-message-targets';
import { formatMessageContent } from '@/features/chat/components/chat-view/message/utils/format-message-content';
import {
  editedLabelText,
  isMessageEdited,
} from '@/features/chat/components/chat-view/message/utils/message-editing';
import { formatMessageTimeOnlyRaw } from '@/features/chat/hooks/use-format-date';
import { MessageEventType, MessageType } from '@/lib/prisma/enums';
import type { Locale, StaticTranslationString } from '@/types/types';
import { shortQuartierName } from '@/utils/quartier-names';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

/*
 * How a message looks, apart from what can be done with it: these pieces take the message and
 * read nothing else of the chat, so a bubble can be drawn without a chat to load, as the live
 * preview of an announcement does. `MessageComponent` adds the queries, the gestures and the actions.
 */

/** Rounder outside a run of bubbles, tighter where two bubbles of one sender meet. */
export const bubbleCornerClassName = (
  isCurrentUser: boolean,
  isFirstInGroup: boolean,
  isLastInGroup: boolean,
): string => {
  if (isCurrentUser) {
    return cn(!isFirstInGroup && 'rounded-tr-[6px]', !isLastInGroup && 'rounded-br-[6px]');
  }
  return cn(!isFirstInGroup && 'rounded-tl-[6px]', !isLastInGroup && 'rounded-bl-[6px]');
};

/**
 * Brand green for the user's own messages, white for everyone else's, and soft green for what
 * a forum topic's Kernteam wrote, so their answer stands out among the comments.
 */
export const bubbleColorClassName = (isCurrentUser: boolean, byTopicAdmin = false): string => {
  if (isCurrentUser) return 'bg-conveniat-green text-white';
  return byTopicAdmin
    ? 'border-tint-line bg-tint border text-green-900'
    : 'border-line border bg-white text-green-900';
};

interface MessageRowProperties {
  isCurrentUser: boolean;
  /** A group chat sets the avatar column; every other chat indents the bubble instead. */
  isGroup: boolean;
  /** The sender's avatar, beside the column, in a group chat. */
  avatar?: React.ReactNode;
  id?: string;
  className?: string;
  onPointerEnter?: React.PointerEventHandler<HTMLDivElement>;
  onPointerLeave?: React.PointerEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

/** One message's line in the chat: on the user's side or the other, with the avatar beside it. */
export const MessageRow: React.FC<MessageRowProperties> = ({
  isCurrentUser,
  isGroup,
  avatar,
  id,
  className,
  onPointerEnter,
  onPointerLeave,
  children,
}) => (
  <div
    id={id}
    className={cn(
      'relative flex w-full items-end gap-2 transition-colors duration-200',
      isCurrentUser ? 'justify-end' : 'justify-start',
      className,
    )}
    onPointerEnter={onPointerEnter}
    onPointerLeave={onPointerLeave}
  >
    {avatar}
    <div
      className={cn(
        'relative flex max-w-[85%] flex-col',
        isCurrentUser ? 'items-end pr-2' : 'items-start',
        !isCurrentUser && !isGroup && 'pl-2',
      )}
    >
      {children}
    </div>
  </div>
);

const forLabel: StaticTranslationString = { en: 'For', de: 'Für', fr: 'Pour' };

/** Whom an announcement is for, when its push went to a part of the channel only. */
const AudienceLine: React.FC<{ audience: MessageAudience; locale: Locale }> = ({
  audience,
  locale,
}) => (
  <div className="mb-1.5 flex flex-wrap items-center gap-1 text-xs font-bold text-green-900">
    <span className="mr-0.5">{forLabel[locale]}</span>
    {audience.quartiere.map((quartier) => (
      <QuartierBadge key={shortQuartierName(quartier)} quartier={quartier} withRufname />
    ))}
    {audience.names.map((name) => (
      <span key={name} className="bg-chip rounded-md px-1.5 py-1">
        {name}
      </span>
    ))}
  </div>
);

interface MessageBubbleContentProperties {
  message: ChatMessage;
  isCurrentUser: boolean;
  locale: Locale;
  /** The message this one answers, above its content. */
  quote?: React.ReactNode;
  /** Keeps room at the end for the time, which the bubble lays over its last line. */
  reserveMeta: boolean;
}

/**
 * What a bubble holds: the quote, then the image of an image message, or images and text. A text
 * that links to a place, a programme block or a shift shows it as a card below, and so does what
 * an announcement points to.
 */
export const MessageBubbleContent: React.FC<MessageBubbleContentProperties> = ({
  message,
  isCurrentUser,
  locale,
  quote,
  reserveMeta,
}) => {
  if (message.type === MessageType.IMAGE_MSG) {
    return (
      <>
        {quote}
        <div className={cn(reserveMeta && 'pb-4')}>
          <ImageMessage message={message} />
        </div>
      </>
    );
  }

  const attachedImages = extractMessageImages(message.messagePayload, locale);
  const isEdited = isMessageEdited(message);
  let metaWidthClassName = isCurrentUser ? 'w-[66px]' : 'w-[40px]';
  // "Bearbeitet" goes in front of the time
  if (isEdited) metaWidthClassName = isCurrentUser ? 'w-[130px]' : 'w-[104px]';

  const renderText = (
    content: ChatMessage['messagePayload'],
    hasCards = false,
  ): React.JSX.Element => (
    <div className="text-[15px] leading-[21px]">
      {formatMessageContent(content, locale)}
      {/* keeps the end of the last line free for the time, which sits on it, or moves to a
          line of its own when the text runs to the edge; below a card it has its own line */}
      {reserveMeta && !hasCards && (
        <span aria-hidden="true" className={cn('inline-block h-px', metaWidthClassName)} />
      )}
    </div>
  );

  const text = localizedMessageTextOf(message.messagePayload, locale) ?? '';
  const targets = extractMessageTargets(message.messagePayload, locale);
  const forumPostId = extractMessageForumPost(message.messagePayload, locale);
  const audience = extractMessageAudience(message.messagePayload, locale);

  return (
    <>
      {quote}
      {audience !== undefined && <AudienceLine audience={audience} locale={locale} />}
      {attachedImages.length > 0 && (
        <div className="mb-2 flex flex-col gap-2">
          {attachedImages.map((image) => (
            <ChatImage key={image.url} url={image.url} alt={image.alt} caption={image.caption} />
          ))}
        </div>
      )}
      {targets.length === 0 && forumPostId === undefined && extractAppLinks(text).length === 0 ? (
        renderText(message.messagePayload)
      ) : (
        <AppLinkContent
          text={text}
          locale={locale}
          targets={targets}
          forumPostId={forumPostId}
          sentAt={new Date(message.createdAt)}
          renderText={renderText}
          // reaches into the bubble's padding, so that the bubble frames the card with a thin edge
          cardsClassName={cn(
            '-mx-2.5 w-[300px] max-w-[calc(100%+1.25rem)] first:-mt-1',
            reserveMeta ? 'mb-4' : '-mb-1',
          )}
        />
      )}
    </>
  );
};

interface MessageBubbleProperties {
  message: ChatMessage;
  isCurrentUser: boolean;
  locale: Locale;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  /** Shows the time, and the status of an own message, in the bubble. */
  showMeta: boolean;
  quote?: React.ReactNode;
  /** How far an own message got, after its time. */
  status?: React.ReactNode;
  /** What hangs beside the bubble, like the time on demand and the actions under a mouse. */
  aside?: React.ReactNode;
  /** Looks pressed while a finger holds it. */
  isPressed?: boolean;
  ref?: React.Ref<HTMLDivElement>;
  tabIndex?: number;
}

/** A message as a bubble: its content, its time and status, its colour and its corners. */
export const MessageBubble: React.FC<MessageBubbleProperties> = ({
  message,
  isCurrentUser,
  locale,
  isFirstInGroup = true,
  isLastInGroup = true,
  showMeta,
  quote,
  status,
  aside,
  isPressed = false,
  ref,
  tabIndex,
}) => (
  <div
    ref={ref}
    tabIndex={tabIndex}
    className={cn(
      'relative rounded-[16px] px-3.5 py-2 transition-transform duration-150',
      // `anywhere`, not `break-word`: only it lowers the min-content width, so a long URL
      // wraps inside the bubble instead of stretching it past the screen edge
      'max-w-full min-w-[64px] wrap-anywhere',
      bubbleColorClassName(isCurrentUser, message.byTopicAdmin === true),
      bubbleCornerClassName(isCurrentUser, isFirstInGroup, isLastInGroup),
      // pending shows as a quieter bubble and a clock, never a spinner
      message.status === MessageEventType.CREATED && message.sendFailed !== true && 'opacity-80',
      message.sendFailed === true && 'ring-danger ring-2',
      isPressed && 'scale-[0.98]',
    )}
  >
    <MessageBubbleContent
      message={message}
      isCurrentUser={isCurrentUser}
      locale={locale}
      quote={quote}
      reserveMeta={showMeta}
    />
    {/* Timestamp and status: in the bubble for the last of a block, beside it on demand for the
        others, so revealing it never changes the height of the list */}
    {showMeta && (
      <div
        className={cn(
          'absolute right-3 bottom-[7px] flex items-center gap-1 text-[11px] leading-none',
          // 4.5:1 on both bubbles: white over the green, the secondary text on white
          isCurrentUser ? 'text-white/85' : 'text-green-700',
        )}
      >
        {isMessageEdited(message) && <span>{editedLabelText[locale]}</span>}
        {/* the browser's clock, which the server rendering a preview does not share */}
        <span className="tabular-nums" suppressHydrationWarning>
          {formatMessageTimeOnlyRaw(message.createdAt, locale)}
        </span>
        {status}
      </div>
    )}
    {aside}
  </div>
);
