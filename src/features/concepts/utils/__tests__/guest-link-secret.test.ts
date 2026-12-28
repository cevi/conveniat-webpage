import {
  hideGuestLinkSecret,
  takeGuestLinkSecret,
} from '@/features/concepts/utils/guest-link-secret';

const windowAt = (address: string): { target: Window; replaceState: jest.Mock } => {
  const replaceState = jest.fn();
  const target = {
    location: new URL(address),
    history: { state: null, replaceState },
    addEventListener: jest.fn(),
  } as unknown as Window;
  return { target, replaceState };
};

describe('hideGuestLinkSecret', () => {
  it('takes the secret out of the address and hands it over once', () => {
    const { target, replaceState } = windowAt('https://app.test/konzepte/material?a=1#gast=geheim');
    hideGuestLinkSecret(target);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/konzepte/material?a=1');
    expect(takeGuestLinkSecret()).toBe('geheim');
    expect(takeGuestLinkSecret()).toBeUndefined();
  });

  it.each([
    'https://app.test/konzepte/material#thema-ausleihe',
    'https://app.test/lagerplatz#gast=geheim',
  ])('leaves %s alone', (address) => {
    const { target, replaceState } = windowAt(address);
    hideGuestLinkSecret(target);
    expect(replaceState).not.toHaveBeenCalled();
    expect(takeGuestLinkSecret()).toBeUndefined();
  });
});
