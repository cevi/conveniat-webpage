'use client';

import { useHideChatContext } from '@/features/chat/context/hide-chat-context';
import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { canHideChat } from '@/lib/chat-action-permissions';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type { PanInfo } from 'framer-motion';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Eye, EyeOff } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

/** How much of the row's width a swipe has to cover to count. */
const SWIPE_THRESHOLD = 0.35;

type SwipeMode = 'hide' | 'unhide';

const actions: Record<SwipeMode, { icon: LucideIcon; label: StaticTranslationString }> = {
  hide: { icon: EyeOff, label: { de: 'Ausblenden', en: 'Hide', fr: 'Masquer' } },
  unhide: { icon: Eye, label: { de: 'Einblenden', en: 'Unhide', fr: 'Réafficher' } },
};

/**
 * A chat's row that a swipe to the left hides, or among the hidden chats puts back. It asks
 * nothing first, as both can be undone, and stays neutral: nothing is destroyed. A chat that
 * cannot be hidden, like an open Notfall, does not slide at all.
 */
export const SwipeToHideChat: React.FC<{
  chat: ChatWithMessagePreview;
  mode?: SwipeMode;
  children: React.ReactNode;
}> = ({ chat, mode = 'hide', children }) => {
  const { hideChat, unhideChat } = useHideChatContext();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const draggingX = useMotionValue(0);
  const containerReference = useRef<HTMLDivElement>(null);
  const [isPastThreshold, setIsPastThreshold] = useState(false);

  const canSwipe =
    mode === 'unhide' ||
    canHideChat({ chatType: chat.chatType, status: chat.status, isArchived: chat.isArchived });
  const { icon: Icon, label } = actions[mode];

  // the label shows as the row makes room for it
  const labelOpacity = useTransform(draggingX, [-30, 0], [1, 0]);

  // By how far the finger went, for the colour and for the action alike: past 200px the row itself
  // lags behind it, so on a wide row the two would disagree.
  const isPast = (x: number): boolean =>
    x < 0 && -x >= (containerReference.current?.offsetWidth ?? 0) * SWIPE_THRESHOLD;

  const handleDragEnd = (_: unknown, info: PanInfo): void => {
    setIsPastThreshold(false);
    animate(draggingX, 0, { type: 'spring', stiffness: 500, damping: 35 });
    if (!isPast(info.offset.x)) return;
    if (mode === 'hide') hideChat(chat.id);
    else unhideChat(chat.id);
  };

  return (
    <div
      ref={containerReference}
      className="relative overflow-hidden"
      style={{ touchAction: 'pan-y' }}
    >
      {canSwipe && (
        <div
          // the same action is in the row's menu, which a keyboard and a screen reader reach
          aria-hidden="true"
          className={cn(
            'absolute inset-y-0 right-0 flex w-full items-center justify-end pr-5 transition-colors duration-200',
            isPastThreshold ? 'bg-chip text-green-900' : 'bg-quiet text-green-700',
          )}
        >
          <motion.span
            style={{ opacity: labelOpacity }}
            className="flex items-center gap-2 text-[13px] font-semibold"
          >
            <Icon className="h-5 w-5 shrink-0" />
            {label[locale]}
          </motion.span>
        </div>
      )}

      <motion.div
        drag={canSwipe ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: -200, right: 0 }}
        dragElastic={{ left: 0.35, right: 0 }}
        onDrag={(_, info) => setIsPastThreshold(isPast(info.offset.x))}
        onDragEnd={handleDragEnd}
        style={{ x: draggingX, touchAction: 'pan-y' }}
        className={cn(
          'relative z-10 select-none',
          canSwipe && 'cursor-grab active:cursor-grabbing',
        )}
      >
        {children}
      </motion.div>
    </div>
  );
};
