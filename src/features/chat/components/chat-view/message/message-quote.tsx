/* eslint-disable @next/next/no-img-element */
'use client';

import { AppLinkNames } from '@/features/chat/components/chat-view/message/app-link-content';
import { MessagePreviewIcon } from '@/features/chat/components/ui/message-preview-icon';
import { useChatImageUrl } from '@/features/chat/hooks/use-chat-image-url';
import type { QuotedMessageDescription } from '@/features/chat/utils/quoted-snippet';
import { useImageLoad } from '@/hooks/use-image-load';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

interface MessageQuoteProperties {
  /** Whose message it is, or whom the next message answers. */
  title?: string | undefined;
  quoted: QuotedMessageDescription;
  locale: Locale;
  /** On the brand green of an own bubble, where the quote is white. */
  isOnBrand?: boolean;
  /** The quoted message was deleted, and the text says so. */
  isDeleted?: boolean;
  /** One line that also tells when a linked block or shift takes place, above the composer. */
  isCompact?: boolean;
}

/**
 * The message a reply answers: a bar, whose message it is and a line of what it says, without a
 * box of its own. A link into the app reads as the name of its target, an image shows small.
 */
export const MessageQuote: React.FC<MessageQuoteProperties> = ({
  title,
  quoted: { text, icon, imageUrl },
  locale,
  isOnBrand = false,
  isDeleted = false,
  isCompact = false,
}) => {
  const { displayUrl } = useChatImageUrl(imageUrl);
  const image = useImageLoad(displayUrl);
  const lineClassName = isCompact ? 'block truncate' : 'line-clamp-2';

  return (
    <span className="flex min-w-0 flex-1 gap-2.5 text-left text-[13px] leading-[18px]">
      <span
        aria-hidden="true"
        className={cn(
          'w-[3px] shrink-0 rounded-full',
          isOnBrand ? 'bg-white/75' : 'bg-conveniat-green',
        )}
      />
      <span className="min-w-0 flex-1">
        {title !== undefined && (
          <span
            className={cn(
              'block truncate font-semibold',
              isOnBrand ? 'text-white' : 'text-green-900',
            )}
          >
            {title}
          </span>
        )}
        <span
          className={cn(
            lineClassName,
            isOnBrand ? 'text-white/90' : 'text-green-700',
            isDeleted && 'italic',
          )}
        >
          <MessagePreviewIcon icon={icon} />
          <AppLinkNames text={text} locale={locale}>
            {(namedText, target) => (
              <>
                {target !== undefined && (
                  <target.icon
                    className="mr-1 inline h-[14px] w-[14px] align-[-2px]"
                    aria-hidden="true"
                  />
                )}
                {namedText}
                {isCompact && target?.slot !== undefined && ` · ${target.slot}`}
              </>
            )}
          </AppLinkNames>
        </span>
      </span>
      {imageUrl !== undefined && imageUrl !== '' && (
        <span
          className={cn(
            'h-[36px] w-[36px] shrink-0 overflow-hidden rounded-[6px]',
            isOnBrand ? 'bg-white/15' : 'bg-quiet',
          )}
        >
          {displayUrl !== undefined && image.status !== 'failed' && (
            // the line beside it already says that it is an image
            <img
              src={displayUrl}
              alt=""
              loading="lazy"
              className="size-full object-cover"
              onLoad={image.handleLoad}
              onError={image.handleError}
            />
          )}
        </span>
      )}
    </span>
  );
};
