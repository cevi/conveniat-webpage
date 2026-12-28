/**
 * @jest-environment jsdom
 */

import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { SheetSnap } from '@/components/ui/peek-sheet';
import { settleSheet } from '@/components/ui/peek-sheet';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { useState } from 'react';

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const PageWithSheet: React.FC<{ onPin?: () => void }> = ({ onPin }) => {
  const [open, setOpen] = useState(false);
  const [snap, setSnap] = useState<SheetSnap>('peek');
  return (
    <>
      <input aria-label="Suche" />
      <button
        type="button"
        onClick={() => {
          onPin?.();
          setOpen(true);
        }}
      >
        Verpflegungszelt
      </button>
      <BottomSheet
        modal={false}
        open={open}
        onOpenChange={setOpen}
        title="Verpflegungszelt"
        snap={snap}
        onSnapChange={setSnap}
        contentKey="tent"
        areaAttribute="data-covered"
      >
        <p>Täglich</p>
      </BottomSheet>
    </>
  );
};

const openSheet = (): HTMLElement => {
  const pin = screen.getByRole('button', { name: 'Verpflegungszelt' });
  act(() => pin.focus());
  fireEvent.click(pin);
  return pin;
};

describe('BottomSheet with modal={false}', () => {
  it('leaves the page above it in use', () => {
    const onPin = jest.fn();
    render(<PageWithSheet onPin={onPin} />);
    const pin = openSheet();

    expect(screen.getByRole('dialog', { name: 'Verpflegungszelt' })).toBeInTheDocument();
    // nothing dims the page, hides it from a screen reader or takes its focus
    expect(document.querySelector('.fixed.inset-0')).toBeNull();
    expect(document.body.style.pointerEvents).not.toBe('none');
    expect(document.activeElement).toBe(pin);

    fireEvent.pointerDown(pin);
    fireEvent.click(pin);
    expect(onPin).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('is pulled up step by step with a tap on its grabber, and back to its peek', () => {
    render(<PageWithSheet />);
    openSheet();
    const area = document.querySelector<HTMLElement>('[data-covered]');
    const heights = [area?.style.height];
    for (const name of ['Mehr anzeigen', 'Mehr anzeigen', 'Weniger anzeigen']) {
      fireEvent.click(screen.getByRole('button', { name }));
      heights.push(area?.style.height);
    }
    expect(heights).toEqual(['min(236px, 50dvh)', '50dvh', '85dvh', 'min(236px, 50dvh)']);
  });

  it('tells the page how much of it to keep clear, until it is closed', () => {
    const { container } = render(<PageWithSheet />);
    const height = (): string => container.style.getPropertyValue('--sheet-height');
    expect(height()).toBe('');

    openSheet();
    expect(height()).toBe('min(236px, 50dvh)');
    fireEvent.click(screen.getByRole('button', { name: 'Mehr anzeigen' }));
    expect(height()).toBe('50dvh');

    fireEvent.click(screen.getByRole('button', { name: 'Schliessen' }));
    expect(height()).toBe('');
  });

  it('closes with Escape and hands focus back', async () => {
    render(<PageWithSheet />);
    const pin = openSheet();
    act(() => screen.getByRole('button', { name: 'Schliessen' }).focus());
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(pin));
  });

  it('leaves the focus where the user moved it meanwhile', async () => {
    render(<PageWithSheet />);
    openSheet();
    const search = screen.getByRole('textbox', { name: 'Suche' });
    act(() => search.focus());
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(document.activeElement).toBe(search);
  });
});

describe('settleSheet', () => {
  // a phone of 800px: peek 236, half 400, full 680
  it.each([
    [250, 0, 'peek'],
    [330, 0, 'half'],
    [600, 0, 'full'],
    // a flick carries on
    [260, -900, 'half'],
    [560, 900, 'half'],
    // from its peek it closes, slowly pulled far enough or with a flick
    [200, 0, 'peek'],
    [120, 0, 'closed'],
    [220, 700, 'closed'],
    // a flick down from half stops at the peek
    [380, 3000, 'peek'],
  ])('let go at %i with %i px/s rests at %s', (height, velocity, expected) => {
    expect(settleSheet(height, velocity, 800)).toBe(expected);
  });
});
