const findMany = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: { auditEvent: { findMany: (): unknown => findMany() as unknown } },
}));
jest.mock('@/utils/server-logger', () => ({ createLogger: (): object => ({ warn: jest.fn() }) }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

import {
  loadLastSwitched,
  toLastSwitched,
} from '@/features/payload-cms/payload-cms/feature-flags/last-switched';

const entry = (
  day: number,
  actorName: string,
  more: { targetId?: string; fields?: string[] },
): Parameters<typeof toLastSwitched>[0][number] => ({
  createdAt: new Date(Date.UTC(2026, 11, day)),
  actorName,
  targetId: more.targetId ?? null,
  details: more.fields === undefined ? {} : { fields: more.fields },
});

describe('who changed a flag last', () => {
  it('takes the newest entry of each flag, also from a save of several', () => {
    const last = toLastSwitched([
      entry(28, 'Kim Beispiel', { targetId: 'forumEnabled' }),
      entry(20, 'Lea Muster', { fields: ['forumEnabled', 'photoContestEnabled'] }),
    ]);
    expect(last['forumEnabled']?.by).toBe('Kim Beispiel');
    expect(last['photoContestEnabled']).toEqual({
      at: new Date('2026-12-20T00:00:00Z'),
      by: 'Lea Muster',
    });
    expect(last['imageUploadEnabled']).toBeUndefined();
  });

  it('shows the switches without it when the log never answers', async () => {
    jest.useFakeTimers();
    try {
      findMany.mockReturnValue(new Promise(() => {}));
      const loaded = loadLastSwitched();
      await jest.advanceTimersByTimeAsync(2000);
      await expect(loaded).resolves.toEqual({});
    } finally {
      jest.useRealTimers();
    }
  });
});
