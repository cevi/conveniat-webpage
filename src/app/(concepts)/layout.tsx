import '@/app/globals.scss';
import { RememberLogin } from '@/components/login/remember-login';
import { StylesheetRecovery } from '@/components/stylesheet-recovery';
import { TRPCProvider } from '@/trpc/client';
import { sharedFontClassName } from '@/utils/fonts';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import { cn } from '@/utils/tailwindcss-override';
import { SessionProvider } from 'next-auth/react';
import type React from 'react';
import type { ReactNode } from 'react';
import { Suspense } from 'react';

interface LayoutProperties {
  children: ReactNode;
}

/**
 * The root layout of the concept pages. They hold internal texts and the names of whoever
 * answered, so this layout leaves out what the others have: no analytics, which would record
 * them, and no service worker, which would keep them. `data-app` gives them the app's focus ring.
 * Whatever is scrolled to stops above the toolbar at the foot, and on a narrow screen below the bar
 * with the contents.
 */
const ConceptLayout: React.FC<LayoutProperties> = async ({ children }) => {
  const locale = await getLocaleFromCookies();
  return (
    <html
      suppressHydrationWarning
      className={cn(sharedFontClassName, 'scroll-pb-[96px] max-xl:scroll-pt-[48px]')}
      lang={locale}
    >
      <head>
        <StylesheetRecovery />
      </head>
      <body suppressHydrationWarning data-app="" className="ph-no-capture bg-white">
        <TRPCProvider>
          <SessionProvider>
            <RememberLogin />
            {children}
          </SessionProvider>
        </TRPCProvider>
      </body>
    </html>
  );
};

const ConceptRootLayout: React.FC<LayoutProperties> = ({ children }) => (
  <Suspense>
    <ConceptLayout>{children}</ConceptLayout>
  </Suspense>
);

export default ConceptRootLayout;

export { generateMetadata } from '@/utils/generate-metadata';
