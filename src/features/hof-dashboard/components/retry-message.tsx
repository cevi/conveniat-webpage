import { Panel, SECONDARY_BUTTON_CLASS } from '@/features/hof-dashboard/components/dashboard-ui';
import { translate } from '@/features/hof-dashboard/texts';
import type { Locale } from '@/types/types';
import type React from 'react';

/** In place of what could not be loaded, with another try. */
export const RetryMessage: React.FC<{ locale: Locale; onRetry: () => void }> = ({
  locale,
  onRetry,
}) => (
  <Panel className="space-y-4 text-base text-green-800">
    <p>{translate(globalThis.navigator.onLine ? 'loadError' : 'offline', locale)}</p>
    <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onRetry}>
      {translate('retry', locale)}
    </button>
  </Panel>
);
