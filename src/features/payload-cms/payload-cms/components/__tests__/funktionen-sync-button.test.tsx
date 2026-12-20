/**
 * @jest-environment jsdom
 */
import { FunktionenSyncButton } from '@/features/payload-cms/payload-cms/components/funktionen-sync-button';
import type { FunktionenSyncState } from '@/features/payload-cms/payload-cms/components/funktionen-sync/use-funktionen-sync';
import { render, screen } from '@testing-library/react';
import type React from 'react';

let mockState: FunktionenSyncState;

jest.mock('@payloadcms/ui', () => ({
  Button: ({
    children,
    onClick,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
  }): React.ReactElement => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
  // rendered open, so the tests see what the drawer shows
  Drawer: ({ children }: { children: React.ReactNode }): React.ReactElement => <>{children}</>,
  useListQuery: (): unknown => ({ query: {}, refineListData: jest.fn() }),
  useModal: (): unknown => ({ openModal: jest.fn() }),
}));
jest.mock(
  '@/features/payload-cms/payload-cms/components/funktionen-sync/use-funktionen-sync',
  () => ({
    useFunktionenSync: (): unknown => ({
      state: mockState,
      isRunning: mockState.phase === 'discovering' || mockState.phase === 'reading',
      start: jest.fn(),
    }),
  }),
);

const IDLE: FunktionenSyncState = {
  phase: 'idle',
  discoveredGroups: 0,
  processedGroups: 0,
  totalGroups: 0,
  found: [],
  result: undefined,
  error: undefined,
};

describe('FunktionenSyncButton', () => {
  it('offers the sync', () => {
    mockState = IDLE;
    render(<FunktionenSyncButton locale="de" />);
    expect(screen.getByText('Aus Cevi.DB abgleichen')).toBeInTheDocument();
    expect(screen.getByText('Jetzt aus Cevi.DB abgleichen')).toBeInTheDocument();
  });

  it('shows on its button that a sync is running', () => {
    mockState = { ...IDLE, phase: 'discovering' };
    render(<FunktionenSyncButton locale="de" />);
    expect(screen.getAllByText('Gleiche mit der Cevi.DB ab...')).toHaveLength(2);
  });

  it('shows how far a running sync has got and the groups it found', () => {
    mockState = {
      ...IDLE,
      phase: 'reading',
      processedGroups: 3,
      totalGroups: 12,
      found: [{ groupId: '4087', groupName: 'Ressort Infrastruktur', leaders: 2 }],
    };
    render(<FunktionenSyncButton locale="de" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByText('3/12 Gruppen')).toBeInTheDocument();
    expect(screen.getByText('Ressort Infrastruktur')).toBeInTheDocument();
    expect(screen.getByText('2 Leitende')).toBeInTheDocument();
  });

  it('reports what a finished sync changed', () => {
    mockState = {
      ...IDLE,
      phase: 'done',
      processedGroups: 12,
      totalGroups: 12,
      result: { groups: 12, created: 2, updated: 1, removed: 0, usersWritten: 3 },
    };
    render(<FunktionenSyncButton locale="de" />);
    expect(
      screen.getByText('2 neu, 1 aktualisiert, 0 entfernt; 3 Personen nachgeführt.'),
    ).toBeInTheDocument();
  });
});
