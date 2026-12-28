/**
 * @jest-environment jsdom
 */

import { TagSheet } from '@/features/wristbands/components/tag-sheet';
import { navigateWithinApp } from '@/hooks/use-app-webview-navigate';
import { fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';
import { Activity } from 'react';

const back = jest.fn();
const replace = jest.fn();
const push = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: (): unknown => ({ back, replace, push }) }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

beforeEach(() => {
  back.mockClear();
  replace.mockClear();
  push.mockClear();
  globalThis.history.replaceState({}, '', '/tag/0462415A7E2490');
});

const closeSheet = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Schliessen' }));
};

const tap = (path: string): void => {
  navigateWithinApp(`${globalThis.location.origin}${path}`, push);
};

describe('the sheet a tapped band opens', () => {
  it('shows the band over the open page and closes back to it', () => {
    render(
      <TagSheet closeTo="back">
        <p>Fuchs</p>
      </TagSheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Armband' })).toHaveTextContent('Fuchs');
    closeSheet();
    expect(back).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
  });

  it('closes a band loaded cold to Home', () => {
    render(
      <TagSheet closeTo="home">
        <p>Fuchs</p>
      </TagSheet>,
    );
    closeSheet();
    expect(replace).toHaveBeenCalledWith('/app/dashboard');
    expect(back).not.toHaveBeenCalled();
  });

  it('opens again for the same band tapped after it was closed', () => {
    const sheet = (mode: 'visible' | 'hidden'): React.ReactElement => (
      <Activity mode={mode}>
        <TagSheet closeTo="back">
          <p>Fuchs</p>
        </TagSheet>
      </Activity>
    );
    const { rerender } = render(sheet('visible'));
    closeSheet();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Next.js hides the route that was left and shows the same one for the next tap
    rerender(sheet('hidden'));
    rerender(sheet('visible'));

    expect(screen.getByRole('dialog', { name: 'Armband' })).toHaveTextContent('Fuchs');
  });

  it('stays as it is when its band is tapped again, and gives way to another band', () => {
    render(
      <TagSheet closeTo="back">
        <p>Fuchs</p>
      </TagSheet>,
    );
    tap('/tag/0462415A7E2490');
    expect(replace).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    tap('/tag/042159C2211991');
    expect(replace).toHaveBeenCalledWith('/tag/042159C2211991');
  });

  it('opens its band over Home when it is tapped while the closed sheet is still leaving', () => {
    render(
      <TagSheet closeTo="home">
        <p>Fuchs</p>
      </TagSheet>,
    );
    closeSheet();
    tap('/tag/0462415A7E2490');
    expect(push).toHaveBeenCalledWith('/tag/0462415A7E2490');
  });
});
