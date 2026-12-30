/**
 * @jest-environment jsdom
 */

import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { SheetSnap } from '@/components/ui/peek-sheet';
import { settleSheet, snapHeightsIn } from '@/components/ui/peek-sheet';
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
        <p data-sheet-peek="">Jetzt geöffnet</p>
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

const rectangle = (top: number, height: number): DOMRect =>
  ({ top, height, bottom: top + height }) as DOMRect;

/** The grabber and the title take 80px, and the part for the peek ends 120px below them. */
const layOut = (contentHeight: number): void => {
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if ('sheetHeader' in this.dataset) return rectangle(500, 80);
    if ('sheetPeek' in this.dataset) return rectangle(580, 120);
    if ('sheetContent' in this.dataset) return rectangle(580, contentHeight);
    return rectangle(0, 0);
  });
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

  it('names what it is about under its title, with a way back before it', () => {
    const goBack = jest.fn();
    render(
      <BottomSheet
        modal={false}
        open
        onOpenChange={jest.fn()}
        snap="full"
        onSnapChange={jest.fn()}
        contentKey="toilet"
        title="Was ist los?"
        description="WC-Anlage Nord"
        leading={
          <button type="button" onClick={goBack}>
            Zurück
          </button>
        }
      >
        <p>Kein Papier</p>
      </BottomSheet>,
    );
    const sheet = screen.getByRole('dialog', { name: 'Was ist los?' });
    expect(sheet).toHaveAccessibleDescription('WC-Anlage Nord');
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(goBack).toHaveBeenCalledTimes(1);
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
    const peek = 'min(var(--sheet-peek, 236px), 45dvh)';
    expect(heights).toEqual([
      peek,
      'min(var(--sheet-content, 100dvh), 50dvh)',
      'min(var(--sheet-content, 100dvh), 85dvh)',
      peek,
    ]);
  });

  it('tells the page how much of it to keep clear, until it is closed', () => {
    const { container } = render(<PageWithSheet />);
    const height = (): string => container.style.getPropertyValue('--sheet-height');
    expect(height()).toBe('');

    openSheet();
    expect(height()).toContain('--sheet-peek');
    fireEvent.click(screen.getByRole('button', { name: 'Mehr anzeigen' }));
    expect(height()).toContain('50dvh');

    fireEvent.click(screen.getByRole('button', { name: 'Schliessen' }));
    expect(height()).toBe('');
  });

  describe('with its content measured', () => {
    afterEach(() => jest.restoreAllMocks());

    it('ends its peek where the marked part ends', () => {
      layOut(900);
      const { container } = render(<PageWithSheet />);
      openSheet();
      expect(container.style.getPropertyValue('--sheet-peek')).toBe('200px');
      expect(container.style.getPropertyValue('--sheet-content')).toBe('980px');

      fireEvent.click(screen.getByRole('button', { name: 'Schliessen' }));
      expect(container.style.getPropertyValue('--sheet-peek')).toBe('');
    });

    it('offers to show more only while there is more', () => {
      layOut(120);
      const { unmount } = render(<PageWithSheet />);
      openSheet();
      expect(screen.queryByRole('button', { name: 'Mehr anzeigen' })).toBeNull();
      unmount();

      // half of the 768px of the test screen shows all of it
      layOut(250);
      render(<PageWithSheet />);
      openSheet();
      fireEvent.click(screen.getByRole('button', { name: 'Mehr anzeigen' }));
      fireEvent.click(screen.getByRole('button', { name: 'Weniger anzeigen' }));
      expect(screen.getByRole('button', { name: 'Mehr anzeigen' })).toBeInTheDocument();
    });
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
    expect(settleSheet(height, velocity, snapHeightsIn(800))).toBe(expected);
  });
});
