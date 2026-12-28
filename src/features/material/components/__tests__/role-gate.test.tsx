/** @jest-environment jsdom */
import { RoleGate } from '@/features/material/components/role-gate';
import { waitFor } from '@testing-library/react';
import { Activity, Suspense } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

let isRoleKnown = false;
jest.mock('@/features/material/hooks/use-material-role', () => ({
  useRoleRoute: (): { allowed: boolean; me: { data: object | undefined } } => ({
    allowed: isRoleKnown,
    me: { data: isRoleKnown ? { isMaterialTeam: true } : undefined },
  }),
}));
jest.mock('@/features/material/hooks/use-material', () => ({
  useMaterialLocale: (): string => 'de',
}));
jest.mock('@/features/material/components/material-query-placeholder', () => ({
  MaterialQueryPlaceholder: (): string => 'error',
}));
jest.mock('@/features/material/components/material-ui', () => ({
  LoadingState: (): React.ReactNode => <p>loading</p>,
}));

describe('RoleGate', () => {
  it('shows the list when the cached role is there before the page is hydrated', async () => {
    const page = (
      <Suspense>
        <RoleGate role="team" elsewhere="/app/material">
          <Activity mode="visible">
            <div>the list</div>
          </Activity>
        </RoleGate>
      </Suspense>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(page);
    expect(container.textContent).toBe('loading');

    isRoleKnown = true;
    hydrateRoot(container, page, { onRecoverableError: () => {} });

    await waitFor(() => expect(container.textContent).toBe('the list'));
  });
});
