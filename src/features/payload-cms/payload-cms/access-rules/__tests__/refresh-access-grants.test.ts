import {
  getAccessGrants,
  setAccessGrants,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { refreshAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/refresh-access-grants';
import type { BasePayload } from 'payload';

interface Answer {
  docs: { groupId: number; target: string }[];
}

const RIGHT: Answer = { docs: [{ groupId: 4087, target: 'role/billing-team' }] };
const NO_RIGHT: Answer = { docs: [] };

const find = jest.fn<Promise<Answer>, []>();
const logError = jest.fn();
const payload = { find, logger: { error: logError } } as unknown as BasePayload;

/** A load whose answer comes when the test says so. */
const startLoad = (): {
  done: Promise<boolean>;
  answer: (answer: Answer) => void;
  fail: () => void;
} => {
  const { promise, resolve, reject } = Promise.withResolvers<Answer>();
  find.mockReturnValueOnce(promise);
  return {
    done: refreshAccessGrants(payload),
    answer: resolve,
    fail: (): void => reject(new Error('database is gone')),
  };
};

describe('refreshAccessGrants', () => {
  beforeEach(async () => {
    find.mockResolvedValueOnce(NO_RIGHT);
    await refreshAccessGrants(payload);
    setAccessGrants([]);
    jest.clearAllMocks();
  });

  it('does not bring back a removed right when an older load answers late', async () => {
    const beforeRemoval = startLoad();
    const afterRemoval = startLoad();
    afterRemoval.answer(NO_RIGHT);
    await afterRemoval.done;

    beforeRemoval.answer(RIGHT);

    await expect(beforeRemoval.done).resolves.toBe(true);
    expect(getAccessGrants()).toEqual([]);
  });

  it('keeps the rights of a newer load when an older one fails late', async () => {
    const older = startLoad();
    const newer = startLoad();
    newer.answer(RIGHT);
    await newer.done;

    older.fail();

    await expect(older.done).resolves.toBe(true);
    expect(getAccessGrants()).toHaveLength(1);
  });

  it('leaves nobody a right while the database does not answer, and says so once', async () => {
    const first = startLoad();
    first.answer(RIGHT);
    await first.done;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const load = startLoad();
      load.fail();
      await expect(load.done).resolves.toBe(false);
    }

    expect(getAccessGrants()).toEqual([]);
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
