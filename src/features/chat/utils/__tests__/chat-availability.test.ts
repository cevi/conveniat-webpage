import { chatAvailability } from '@/features/chat/utils/chat-availability';

const failed = {
  isLoading: false,
  isPaused: false,
  isPending: false,
  isError: true,
  errorUpdateCount: 1,
};
const notFound = { data: { code: 'NOT_FOUND' } };

describe('chatAvailability', () => {
  it('knows a cached chat the server no longer shows the user', () => {
    expect(chatAvailability({ ...failed, data: { name: 'Züri 11' }, error: notFound })).toBe(
      'notMember',
    );
  });

  it('does not call a chat that never was cached one the user left', () => {
    expect(chatAvailability({ ...failed, data: undefined, error: notFound })).toBe('error');
  });

  it('keeps showing a cached chat whose refresh failed for another reason', () => {
    expect(
      chatAvailability({
        ...failed,
        data: { name: 'Züri 11' },
        error: { data: { code: 'INTERNAL_SERVER_ERROR' } },
      }),
    ).toBe('ready');
  });
});
