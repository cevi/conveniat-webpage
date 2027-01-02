'use client';
import { Button } from '@/components/ui/buttons/button';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2, MessageSquare } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useState } from 'react';

import { useMutation } from '@tanstack/react-query';

const chatFailedText: StaticTranslationString = {
  de: 'Chat konnte nicht gestartet werden',
  fr: 'Impossible de démarrer la discussion',
  en: 'Could not start the chat',
};

interface ChatLinkButtonProperties {
  userId: string;
  label?: string;
  className?: string;
}

/**
 * A button that opens the private chat with a user, creating it if there is none yet,
 * with loading feedback.
 */
export const ChatLinkButton: React.FC<ChatLinkButtonProperties> = ({
  userId,
  label = 'Chat',
  className,
}) => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const router = useRouter();
  const isGuest = useAuthStatus() === 'unauthenticated';
  const [isNavigating, setIsNavigating] = useState(false);

  const createChat = useMutation(
    trpc.chat.createChat.mutationOptions({
      onSuccess: (chatId) => {
        setIsNavigating(true);
        router.push(`/app/chat/${chatId}`);
      },
    }),
  );

  const openChat = (): void => {
    // the chats ask for the login and say what it is for, see `LoginGate`
    if (isGuest) router.push('/app/chat');
    else createChat.mutate({ members: [{ userId }] });
  };

  const isBusy = createChat.isPending || isNavigating;

  return (
    <Button
      variant="outlined"
      size="touch"
      className={cn(
        'transition-all duration-200 active:scale-95',
        isBusy && 'opacity-80',
        className,
      )}
      onClick={openChat}
      disabled={isBusy}
    >
      {isBusy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <MessageSquare className="h-4 w-4" />
      )}
      {createChat.isError ? chatFailedText[locale] : label}
    </Button>
  );
};
