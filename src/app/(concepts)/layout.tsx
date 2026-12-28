import '@/app/globals.scss';
import { StylesheetRecovery } from '@/components/stylesheet-recovery';
import { TRPCProvider } from '@/trpc/client';
import { sharedFontClassName } from '@/utils/fonts';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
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
 */
const ConceptLayout: React.FC<LayoutProperties> = async ({ children }) => {
  const locale = await getLocaleFromCookies();
  return (
    <html suppressHydrationWarning className={sharedFontClassName} lang={locale}>
      <head>
        <StylesheetRecovery />
      </head>
      <body suppressHydrationWarning data-app="" className="ph-no-capture bg-white">
        <TRPCProvider>
          <SessionProvider>{children}</SessionProvider>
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
