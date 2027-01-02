import { LoginGate } from '@/components/login/login-gate';
import { CallScreen } from '@/features/chat/calls/components/call-screen';
import {
  ChatQrCodeButton,
  QrCodeIconSkeleton,
} from '@/features/chat/components/chat-overview-view/chat-qr-code-button';
import { ChatsOverviewClientComponent } from '@/features/chat/components/chat-overview-view/chats-overview-client-component';
import { ChatSplitView } from '@/features/chat/components/chat-split-view';
import { ContinueOnPhoneCard } from '@/features/chat/components/continue-on-phone-card';
import { SetOnlineStatus } from '@/features/chat/components/set-online-status';
import type { Locale } from '@/types/types';
import { DesignCodes } from '@/utils/design-codes';
import type React from 'react';
import type { ReactNode } from 'react';
import { Suspense } from 'react';

interface LayoutProperties {
  children: ReactNode;
  params: Promise<{
    locale: Locale;
    design: DesignCodes;
  }>;
}

/**
 * The chat list lives here rather than on the overview page, so a desktop keeps it beside the
 * open chat. It is rendered by a client component backed by the persisted (IndexedDB)
 * react-query cache, so the list shows the previously loaded chats right away, also offline.
 *
 * Everything that needs the session (the QR invite button) is streamed inside its own Suspense
 * boundary so it cannot turn the whole segment dynamic.
 */
const Layout: React.FC<LayoutProperties> = async ({ children, params }) => {
  const { design } = await params;
  const inAppDesign = design === DesignCodes.APP_DESIGN;

  const qrCodeButton = (
    <Suspense fallback={<QrCodeIconSkeleton />}>
      <ChatQrCodeButton />
    </Suspense>
  );

  return (
    <LoginGate page="chat">
      <SetOnlineStatus />
      <CallScreen />
      <ChatSplitView
        list={<ChatsOverviewClientComponent qrCodeButton={qrCodeButton} />}
        // in a browser on a desktop, the way to the app on the phone
        listFoot={inAppDesign ? undefined : <ContinueOnPhoneCard />}
        inAppDesign={inAppDesign}
      >
        {children}
      </ChatSplitView>
    </LoginGate>
  );
};

export default Layout;
