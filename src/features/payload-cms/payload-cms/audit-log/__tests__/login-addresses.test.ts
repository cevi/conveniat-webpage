import {
  deleteOldLoginAddresses,
  findLoginAddresses,
} from '@/features/payload-cms/payload-cms/audit-log/login-addresses';

const mockDelete = jest.fn<Promise<{ count: number }>, [unknown]>(() =>
  Promise.resolve({ count: 2 }),
);
const mockFind = jest.fn<Promise<unknown[]>, [unknown]>(() => Promise.resolve([]));
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    loginAddress: {
      deleteMany: (input: unknown): unknown => mockDelete(input),
      findMany: (input: unknown): unknown => mockFind(input),
    },
  },
}));

describe('deleteOldLoginAddresses', () => {
  it('deletes the addresses older than 90 days', async () => {
    expect(await deleteOldLoginAddresses(new Date('2027-04-01T03:30:00Z'))).toBe(2);
    expect(mockDelete).toHaveBeenCalledWith({
      where: { createdAt: { lt: new Date('2027-01-01T03:30:00Z') } },
    });
  });
});

describe('findLoginAddresses', () => {
  it('shows the network only when the table cannot answer', async () => {
    mockFind.mockRejectedValueOnce(new Error('relation "LoginAddress" does not exist'));
    expect(await findLoginAddresses(['e1'])).toEqual(new Map());
  });
});
