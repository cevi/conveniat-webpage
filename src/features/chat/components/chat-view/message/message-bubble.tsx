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
import { Languages } from 'lucide-react';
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

/**
 * The box around a message. `anywhere`, not `break-word`: only it lowers the min-content width, so
 * a long URL wraps inside the bubble instead of stretching it past the screen edge.
 */
export const messageBoxClassName = 'min-w-[64px] wrap-anywhere';

/**
 * The width of a card and of the bubble above it, the same for every message, so their edges line
 * up on both sides, also from one message to the next. A narrow phone has less than 300px.
 */
const cardWidthClassName = 'w-[min(300px,78vw)] max-w-full sm:w-[360px]';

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

const translatedText: StaticTranslationString = {
  de: 'Automatisch übersetzt',
  en: 'Translated automatically',
  fr: 'Traduit automatiquement',
};

interface MessageBodyProperties {
  message: ChatMessage;
  /** What the message says in the reader's language, by a machine; shown below its own words. */
  translation?: string | undefined;
  isCurrentUser: boolean;
  locale: Locale;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  /** Shows the time, and the status of an own message. */
  showMeta?: boolean;
  /** Draws the message this one answers, above its content: in the bubble, or on the page. */
  renderQuote?: ((isOnBrand: boolean) => React.ReactNode) | undefined;
  /** How far an own message got, after its time: on the brand green of the bubble, or below a card. */
  renderStatus?: ((isOnBrand: boolean) => React.ReactNode) | undefined;
}

/**
 * What a message says: a bubble with the quote, the images and the text, its time laid over the
 * end. A message that links to a place, a programme block or a shift, or an announcement that
 * points to something, shows it as a card of its own below the bubble, both of the same width,
 * and has its time below the card. A reply that is only such a card has its quote on the page
 * above it, so no bubble stands there with nothing of its own to say.
 */
export const MessageBody: React.FC<MessageBodyProperties> = ({
  message,
  isCurrentUser,
  locale,
  isFirstInGroup = true,
  isLastInGroup = true,
  showMeta = false,
  renderQuote,
  renderStatus,
  translation,
}) => {
  const isEdited = isMessageEdited(message);
  const failedClassName = message.sendFailed === true && 'ring-danger ring-2';

  const renderMeta = (isBelowCard: boolean): React.ReactNode =>
    showMeta && (
      <div
        className={cn(
          'flex items-center gap-1 text-[11px] leading-none',
          // the padding leaves room for the reactions, which reach over the foot of a message
          isBelowCard ? 'justify-end px-1.5 pt-1.5 pb-2' : 'absolute right-3 bottom-[7px]',
          // 4.5:1 on both bubbles: white over the green, the secondary text on white
          isCurrentUser && !isBelowCard ? 'text-white/85' : 'text-green-700',
        )}
      >
        {isEdited && <span>{editedLabelText[locale]}</span>}
        {/* the browser's clock, which the server rendering a preview does not share */}
        <span className="tabular-nums" suppressHydrationWarning>
          {formatMessageTimeOnlyRaw(message.createdAt, locale)}
        </span>
        {renderStatus?.(isCurrentUser && !isBelowCard)}
      </div>
    );

  const renderBubble = (content: React.ReactNode, hasCard = false): React.JSX.Element => (
    <div
      className={cn(
        'relative rounded-[16px] px-3.5 py-2',
        bubbleColorClassName(isCurrentUser, message.byTopicAdmin === true),
        bubbleCornerClassName(isCurrentUser, isFirstInGroup, isLastInGroup && !hasCard),
        failedClassName,
        hasCard && cardWidthClassName,
      )}
    >
      {content}
      {!hasCard && renderMeta(false)}
    </div>
  );

  if (message.type === MessageType.IMAGE_MSG) {
    return renderBubble(
      <>
        {renderQuote?.(isCurrentUser)}
        <div className={cn(showMeta && 'pb-4')}>
          <ImageMessage message={message} />
        </div>
      </>,
    );
  }

  const attachedImages = extractMessageImages(message.messagePayload, locale);
  const audience = extractMessageAudience(message.messagePayload, locale);
  let metaWidthClassName = isCurrentUser ? 'w-[66px]' : 'w-[40px]';
  // "Bearbeitet" goes in front of the time
  if (isEdited) metaWidthClassName = isCurrentUser ? 'w-[130px]' : 'w-[104px]';

  const renderContent = (
    content: ChatMessage['messagePayload'],
    hasCard = false,
  ): React.JSX.Element => (
    <>
      {renderQuote?.(isCurrentUser)}
      {audience !== undefined && <AudienceLine audience={audience} locale={locale} />}
      {attachedImages.length > 0 && (
        <div className="mb-2 flex flex-col gap-2 last:mb-0">
          {attachedImages.map((image) => (
            <ChatImage
              key={image.url}
              url={image.url}
              alt={image.alt}
              caption={image.caption}
              details={image.details}
            />
          ))}
        </div>
      )}
      {content !== '' && (
        <div className="text-[15px] leading-[21px]">
          {formatMessageContent(content, locale)}
          {translation !== undefined && (
            <span className="border-line mt-2 block border-t pt-1.5">
              <span className="flex items-center gap-1 text-[12px] text-green-700">
                <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {translatedText[locale]}
              </span>
            </span>
          )}
          {translation !== undefined && formatMessageContent(translation, locale)}
          {/* keeps the end of the last line free for the time, which sits on it, or moves to a
            line of its own when the text runs to the edge */}
          {showMeta && !hasCard && (
            <span aria-hidden="true" className={cn('inline-block h-px', metaWidthClassName)} />
          )}
        </div>
      )}
    </>
  );

  const text = localizedMessageTextOf(message.messagePayload, locale) ?? '';
  const targets = extractMessageTargets(message.messagePayload, locale);
  const forumPostId = extractMessageForumPost(message.messagePayload, locale);
  if (targets.length === 0 && forumPostId === undefined && extractAppLinks(text).length === 0) {
    return renderBubble(renderContent(message.messagePayload));
  }

  const hasMoreThanText = audience !== undefined || attachedImages.length > 0;
  return (
    <AppLinkContent
      text={text}
      locale={locale}
      targets={targets}
      forumPostId={forumPostId}
      sentAt={new Date(message.createdAt)}
    >
      {(remainingText, renderCards) => {
        if (renderCards === undefined) return renderBubble(renderContent(remainingText));
        const hasBubble = remainingText !== '' || hasMoreThanText;
        return (
          <>
            {hasBubble && renderBubble(renderContent(remainingText, true), true)}
            {!hasBubble && renderQuote !== undefined && (
              <div className={cn(cardWidthClassName, 'pt-1.5')}>{renderQuote(false)}</div>
            )}
            <div className={cn(cardWidthClassName, hasBubble && 'mt-0.5')}>
              {renderCards(
                cn(
                  'rounded-[16px]',
                  bubbleCornerClassName(isCurrentUser, isFirstInGroup && !hasBubble, isLastInGroup),
                  failedClassName,
                ),
              )}
            </div>
            {renderMeta(true)}
          </>
        );
      }}
    </AppLinkContent>
  );
};

interface MessageBubbleProperties extends MessageBodyProperties {
  /** What hangs beside the message, like the time on demand and the actions under a mouse. */
  aside?: React.ReactNode;
  /** Looks pressed while a finger holds it. */
  isPressed?: boolean;
  ref?: React.Ref<HTMLDivElement>;
  tabIndex?: number;
  'aria-describedby'?: string;
}

/** A message in the chat: its bubble and cards, what hangs beside them and how a press looks. */
export const MessageBubble: React.FC<MessageBubbleProperties> = ({
  aside,
  isPressed = false,
  ref,
  tabIndex,
  'aria-describedby': describedBy,
  ...body
}) => (
  <div
    ref={ref}
    tabIndex={tabIndex}
    aria-describedby={describedBy}
    className={cn(
      messageBoxClassName,
      'relative max-w-full transition-transform duration-150',
      // pending shows as a quieter bubble and a clock, never a spinner
      body.message.status === MessageEventType.CREATED &&
        body.message.sendFailed !== true &&
        'opacity-80',
      isPressed && 'scale-[0.98]',
    )}
  >
    <MessageBody {...body} />
    {aside}
  </div>
);
