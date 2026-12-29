'use client';

import { AppFooterController } from '@/components/footer/hide-footer-context';
import { formFieldClassName } from '@/components/ui/field';
import { ChatHeaderSkeleton } from '@/features/chat/components/chat-view/chat-header';
import { cn } from '@/utils/tailwindcss-override';
import { Send } from 'lucide-react';
import type React from 'react';

const Pulse: React.FC<{ className: string }> = ({ className }) => (
  <div className={cn('bg-quiet animate-pulse', className)} />
);

/** A run of incoming bubbles: the sender line, the bubbles, the avatar beside the last one. */
const IncomingRun: React.FC<{ widths: string[] }> = ({ widths }) => (
  <div className="flex items-end gap-2 pl-2">
    <Pulse className="h-8 w-8 shrink-0 rounded-full" />
    <div className="flex flex-col gap-0.5">
      <Pulse className="mb-1 ml-1.5 h-3 w-36 rounded" />
      {widths.map((width) => (
        <Pulse key={width} className={cn('h-12 rounded-[16px]', width)} />
      ))}
    </div>
  </div>
);

/**
 * The messages while they load: the day, then runs of bubbles on both sides, at the bottom
 * where the newest messages will be.
 */
export const MessagesSkeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div
    aria-hidden="true"
    className={cn('flex flex-col justify-end gap-3 overflow-hidden px-2 py-4', className)}
  >
    <div className="flex justify-center py-1">
      <Pulse className="h-7 w-16 rounded-full" />
    </div>
    <IncomingRun widths={['w-60', 'w-48']} />
    <div className="flex flex-col items-end gap-0.5 pr-2">
      <Pulse className="h-12 w-56 rounded-[16px]" />
    </div>
    <IncomingRun widths={['w-64']} />
    <div className="flex flex-col items-end gap-0.5 pr-2">
      <Pulse className="h-12 w-44 rounded-[16px]" />
      <Pulse className="h-12 w-60 rounded-[16px]" />
    </div>
  </div>
);

/** The replies of a thread while they load: their divider, then two bubbles. */
export const RepliesSkeleton: React.FC = () => (
  <div aria-hidden="true">
    <div className="px-2 pt-3">
      <Pulse className="h-3 w-24 rounded" />
    </div>
    <div className="flex flex-col gap-3 py-4">
      {['w-56', 'w-44'].map((width) => (
        <div key={width} className="flex items-end gap-2 pl-2">
          <Pulse className="h-8 w-8 rounded-full" />
          <Pulse className={cn('h-14 rounded-[16px]', width)} />
        </div>
      ))}
    </div>
  </div>
);

/**
 * A thread while it loads: the avatar, name and time of its message, two lines of text, then
 * the replies.
 */
export const ThreadSkeleton: React.FC = () => (
  <div aria-hidden="true">
    <div className="border-line border-b bg-white px-4 pt-4 pb-3">
      <div className="flex items-center gap-3">
        <Pulse className="h-10 w-10 rounded-full" />
        <div className="flex flex-col gap-1.5">
          <Pulse className="h-4 w-28 rounded" />
          <Pulse className="h-3 w-20 rounded" />
        </div>
      </div>
      <Pulse className="mt-4 h-5 w-4/5 rounded" />
      <Pulse className="mt-2 h-5 w-1/2 rounded" />
      <Pulse className="mt-4 mb-2 h-4 w-32 rounded" />
    </div>
    <div className="px-2 py-1">
      <RepliesSkeleton />
    </div>
  </div>
);

/** The composer while its chat loads. The frame is real and does not pulse. */
export const ComposerSkeleton: React.FC = () => (
  <div aria-hidden="true" className="flex items-end gap-2">
    <div className={cn(formFieldClassName, 'flex-1 px-[14px]')}>
      <Pulse className="h-4 w-40 rounded" />
    </div>
    <div className="bg-quiet flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px] text-green-500">
      <Send className="h-5 w-5" />
    </div>
  </div>
);

/**
 * A conversation while it loads, in its layout: the header, the day, runs of bubbles on both
 * sides, and the composer. Inside a chat's route the header is the real one, which names the
 * chat from the chat list before its details are there.
 */
export const ChatSkeleton: React.FC<{ header?: React.ReactNode }> = ({
  header = <ChatHeaderSkeleton />,
}) => (
  <div className="bg-page fixed top-(--app-top-inset) z-[110] flex h-[calc(100dvh-var(--app-top-inset))] w-screen flex-col xl:absolute xl:inset-0 xl:z-0 xl:h-auto xl:w-auto">
    <AppFooterController hideAppFooter />
    {header}
    <MessagesSkeleton className="flex-1" />
    <div className="border-line border-t bg-white px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <ComposerSkeleton />
    </div>
  </div>
);
