import { isConnectionLostError } from '@/utils/connection-lost-error';

describe('isConnectionLostError', () => {
  it.each([
    ['Chrome, request failed', 'Failed to fetch'],
    ['Chrome, request failed, with the host', 'Failed to fetch (conveniat27.ch)'],
    ['Chrome, answer cut off', 'network error'],
    ['Firefox, request failed', 'NetworkError when attempting to fetch resource.'],
    ['Firefox, answer cut off', 'Error in input stream'],
    ['Safari, request failed', 'Load failed'],
    ['Safari, answer cut off', 'The network connection was lost.'],
  ])('recognises a lost connection in %s', (_browser, message) => {
    expect(isConnectionLostError(new TypeError(message))).toBe(true);
  });

  it.each(['Connection closed.', 'Minified React error #412; visit https://react.dev/errors/412'])(
    'recognises a page stream that ended early: %s',
    (message) => {
      expect(isConnectionLostError(new Error(message))).toBe(true);
    },
  );

  it.each([
    'Failed to fetch dynamically imported module: https://conveniat27.ch/_next/a.js',
    'Failed to fetch the people of group 1: status 403',
    'Minified React error #4120; visit https://react.dev/errors/4120',
    "Cannot read properties of undefined (reading 'id')",
  ])('leaves other errors alone: %s', (message) => {
    expect(isConnectionLostError(new Error(message))).toBe(false);
  });

  it('ignores anything that is not an error', () => {
    expect(isConnectionLostError('Failed to fetch')).toBe(false);
  });
});
