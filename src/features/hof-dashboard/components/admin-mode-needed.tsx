import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { Panel, PRIMARY_BUTTON_CLASS } from '@/features/hof-dashboard/components/dashboard-ui';
import { translate } from '@/features/hof-dashboard/texts';
import { startAdminModeText } from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import { useIsNativeApp } from '@/hooks/use-is-native-app';
import { useLogin } from '@/hooks/use-login';
import type { Locale } from '@/types/types';
import { ExternalLink } from 'lucide-react';
import type React from 'react';

/**
 * For somebody who reviews the Höfe and only lacks the admin login: starts it and returns to this
 * page. The native app has no admin login, so there it leads to the browser.
 */
export const AdminModeNeeded: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isNativeApp = useIsNativeApp();
  const { login, isConnecting } = useLogin();

  return (
    <Panel className="space-y-4 text-base text-green-800">
      <p>{translate('adminModeNeeded', locale)}</p>
      {isNativeApp ? (
        <>
          <p>{translate('adminModeInBrowser', locale)}</p>
          <a
            href={globalThis.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className={PRIMARY_BUTTON_CLASS}
          >
            <ExternalLink aria-hidden />
            {translate('openInBrowser', locale)}
          </a>
        </>
      ) : (
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={isConnecting}
          onClick={() => login(undefined, undefined, { adminMode: true })}
        >
          <LoginButtonContent isConnecting={isConnecting} locale={locale}>
            {startAdminModeText[locale]}
          </LoginButtonContent>
        </button>
      )}
    </Panel>
  );
};
