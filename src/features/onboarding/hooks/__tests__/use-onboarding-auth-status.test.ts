/**
 * @jest-environment jsdom
 */
import { useOnboardingAuthStatus } from '@/features/onboarding/hooks/use-onboarding-auth-status';
import { reloadLocation } from '@/utils/assign-location';
import { fetchSessionVerdict } from '@/utils/session-verdict';
import { act, renderHook } from '@testing-library/react';

const mockUpdate = jest.fn(() => Promise.resolve());
let mockSession: { data: object | null; status: string };
jest.mock('next-auth/react', () => ({
  useSession: (): object => ({ ...mockSession, update: mockUpdate }),
}));
jest.mock('@/utils/session-verdict', () => ({ fetchSessionVerdict: jest.fn() }));
jest.mock('@/utils/assign-location', () => ({ reloadLocation: jest.fn() }));

const verdict = jest.mocked(fetchSessionVerdict);
const noAnswer = (): Promise<undefined> => Promise.resolve() as Promise<undefined>;
const wait = (ms: number): Promise<void> =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

describe('who uses the onboarding', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    // what next-auth reports for nobody, and for a request that failed
    mockSession = { data: null, status: 'unauthenticated' };
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is nobody once the server says so', async () => {
    verdict.mockResolvedValue('expired');
    const { result } = renderHook(() => useOnboardingAuthStatus(true));
    expect(result.current.authStatus).toBe('loading');

    await wait(0);
    expect(result.current.authStatus).toBe('unauthenticated');
  });

  it('is unknown during an outage, and asks on its own until the server is back', async () => {
    verdict.mockImplementation(noAnswer);
    const { result } = renderHook(() => useOnboardingAuthStatus(true));
    await wait(0);
    expect(result.current.authStatus).toBe('unknown');

    verdict.mockResolvedValue('valid');
    await wait(5000);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('is unknown, not logged out, when the session request hangs', async () => {
    mockSession.status = 'loading';
    verdict.mockImplementationOnce(noAnswer).mockResolvedValue('valid');
    const { result } = renderHook(() => useOnboardingAuthStatus(true));
    await wait(3000);
    expect(result.current.authStatus).toBe('unknown');

    // next-auth is stuck with the first request, so only a new page takes the session
    await wait(5000);
    expect(reloadLocation).toHaveBeenCalledTimes(1);
  });

  it('asks nobody without a connection', async () => {
    const { result } = renderHook(() => useOnboardingAuthStatus(false));
    await wait(20_000);
    expect(result.current.authStatus).toBe('unknown');
    expect(verdict).not.toHaveBeenCalled();
  });
});
