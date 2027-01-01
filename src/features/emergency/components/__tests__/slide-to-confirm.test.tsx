/**
 * @jest-environment jsdom
 */
import { ConfirmationSlider } from '@/features/emergency/components/slide-to-confirm';
import { fireEvent, render, screen } from '@testing-library/react';

const TRACK_WIDTH = 350;
const HANDLE_WIDTH = 48;
const FINGER = 1;
const OTHER_FINGER = 2;

class FakePointerEvent extends MouseEvent {
  readonly pointerId: number;

  constructor(type: string, init: PointerEventInit) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
  }
}

const show = (): { slider: HTMLElement; onConfirm: jest.Mock } => {
  const onConfirm = jest.fn(() => Promise.resolve());
  render(<ConfirmationSlider onConfirm={onConfirm} text="Alarmieren" confirmedText="Ausgelöst" />);
  return { slider: screen.getByRole('slider'), onConfirm };
};

/** A tap on the right side of the screen, with the tiny movement a finger has. */
const tapOnTheRight = (target: HTMLElement): void => {
  fireEvent.pointerDown(target, { pointerId: OTHER_FINGER, clientX: 320 });
  fireEvent.pointerMove(target, { pointerId: OTHER_FINGER, clientX: 322 });
  fireEvent.pointerUp(target, { pointerId: OTHER_FINGER, clientX: 322 });
};

const startSlide = (slider: HTMLElement, toX: number): void => {
  fireEvent.pointerDown(slider, { pointerId: FINGER, clientX: 30 });
  fireEvent.pointerMove(slider, { pointerId: FINGER, clientX: toX });
};

describe('ConfirmationSlider', () => {
  beforeEach(() => {
    // jsdom has no layout, no pointer capture and no PointerEvent
    Object.defineProperty(globalThis, 'PointerEvent', {
      configurable: true,
      value: FakePointerEvent,
    });
    jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'slider' ? TRACK_WIDTH : HANDLE_WIDTH;
    });
    HTMLElement.prototype.setPointerCapture = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
    Reflect.deleteProperty(globalThis, 'PointerEvent');
  });

  it('raises the alarm once after a complete slide', async () => {
    const { slider, onConfirm } = show();
    startSlide(slider, 330);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.pointerUp(slider, { pointerId: FINGER, clientX: 330 });

    expect(await screen.findByText('Ausgelöst')).toBeInTheDocument();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a little', 90],
    ['almost to the end', 330],
  ])('goes back to the start when a slide moved %s is interrupted', (_, toX) => {
    const { slider, onConfirm } = show();
    startSlide(slider, toX);
    const handle = slider.querySelector<HTMLElement>('[style*="translateX"]');
    expect(handle).not.toHaveStyle({ transform: 'translateX(0px)' });

    fireEvent.pointerCancel(slider, { pointerId: FINGER });
    expect(handle).toHaveStyle({ transform: 'translateX(0px)' });
    expect(slider).toHaveAttribute('aria-disabled', 'false');

    tapOnTheRight(document.body);
    tapOnTheRight(slider);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('still raises the alarm with a complete slide after an interrupted one', async () => {
    const { slider, onConfirm } = show();
    startSlide(slider, 90);
    fireEvent.pointerCancel(slider, { pointerId: FINGER });

    startSlide(slider, 330);
    fireEvent.pointerUp(slider, { pointerId: FINGER, clientX: 330 });
    expect(await screen.findByText('Ausgelöst')).toBeInTheDocument();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('ignores every finger but the one that slides', async () => {
    const { slider, onConfirm } = show();
    startSlide(slider, 90);
    tapOnTheRight(document.body);
    tapOnTheRight(slider);
    fireEvent.pointerCancel(slider, { pointerId: OTHER_FINGER });
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.pointerMove(slider, { pointerId: FINGER, clientX: 330 });
    fireEvent.pointerUp(slider, { pointerId: FINGER, clientX: 330 });
    expect(await screen.findByText('Ausgelöst')).toBeInTheDocument();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('does not confirm a handle the keyboard left halfway when it is tapped', () => {
    const { slider, onConfirm } = show();
    for (let press = 0; press < 3; press++) fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.pointerDown(slider, { pointerId: FINGER, clientX: 320 });
    fireEvent.pointerUp(slider, { pointerId: FINGER, clientX: 320 });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
