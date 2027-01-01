/**
 * @jest-environment jsdom
 */

import { NfcOffStage } from '@/features/wristbands/components/nfc-off-stage';
import type { NativeNfcBridge } from '@/features/wristbands/native-nfc';
import { act, fireEvent, render, screen } from '@testing-library/react';

let nfcOn = false;
const openSettings = jest.fn(() => 'settings');

/** An app that answers every question for the state of NFC a moment later. */
const putInApp = (withSettings: boolean): void => {
  let next = 0;
  globalThis.AppWebViewNativeNfc = {
    getStatus: () => {
      const requestId = `request-${++next}`;
      setTimeout(() => {
        const detail = { requestId, supported: true, enabled: nfcOn };
        globalThis.dispatchEvent(new CustomEvent('app-webview-native-nfc-status', { detail }));
      }, 10);
      return requestId;
    },
    ...(withSettings && { openSettings }),
  } as unknown as NativeNfcBridge;
};

const show = (): jest.Mock => {
  const onBackOn = jest.fn();
  render(<NfcOffStage locale="de" onBackOn={onBackOn} cancelButton={undefined} />);
  return onBackOn;
};

const wait = async (ms: number): Promise<void> => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  nfcOn = false;
  openSettings.mockClear();
});

afterEach(() => {
  globalThis.AppWebViewNativeNfc = undefined;
  jest.useRealTimers();
});

describe('the scanner while NFC is off', () => {
  it('goes on by itself once NFC is switched on', async () => {
    putInApp(false);
    const onBackOn = show();
    await wait(5000);
    expect(onBackOn).not.toHaveBeenCalled();

    nfcOn = true;
    await wait(2100);
    expect(onBackOn).toHaveBeenCalledTimes(1);
  });

  it('opens the NFC settings in an app that can', () => {
    putInApp(true);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'NFC einschalten' }));
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  it('keeps saying that NFC is off while it checks again', async () => {
    putInApp(false);
    const onBackOn = show();
    fireEvent.click(screen.getByRole('button', { name: 'Nochmals prüfen' }));
    expect(screen.getByRole('button', { name: 'Nochmals prüfen' })).toBeDisabled();
    expect(screen.getByText('NFC ist aus')).toBeInTheDocument();

    await wait(700);
    expect(screen.getByRole('button', { name: 'Nochmals prüfen' })).toBeEnabled();
    expect(onBackOn).not.toHaveBeenCalled();
  });
});
