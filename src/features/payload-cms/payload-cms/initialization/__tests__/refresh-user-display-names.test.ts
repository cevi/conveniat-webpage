import { refreshUserDisplayNames } from '@/features/payload-cms/payload-cms/initialization/refresh-user-display-names';
import type { BasePayload } from 'payload';

const payloadWith = (stored: object[], bulkWrite: jest.Mock): BasePayload =>
  ({
    db: {
      collections: {
        users: { collection: { find: () => ({ toArray: () => stored }), bulkWrite } },
      },
    },
  }) as unknown as BasePayload;

const update = (id: string, displayName: string): object => ({
  updateOne: { filter: { _id: id }, update: { $set: { displayName } } },
});

describe('refreshUserDisplayNames', () => {
  it('stores the name without the email', async () => {
    const bulkWrite = jest.fn().mockResolvedValue({ modifiedCount: 2 });
    const stored = [{ _id: 'a', fullName: 'Anna Muster', nickname: 'Fuchs' }, { _id: 'b' }];

    await expect(refreshUserDisplayNames(payloadWith(stored, bulkWrite))).resolves.toBe(2);

    expect(bulkWrite).toHaveBeenCalledWith([
      update('a', 'Anna Muster v/o Fuchs'),
      update('b', 'Unnamed User'),
    ]);
  });

  it('writes nothing once no title holds an email', async () => {
    const bulkWrite = jest.fn();
    await expect(refreshUserDisplayNames(payloadWith([], bulkWrite))).resolves.toBe(0);
    expect(bulkWrite).not.toHaveBeenCalled();
  });
});
