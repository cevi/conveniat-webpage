import { backgroundWorkDone, trackBackgroundWork } from '@/lib/background-work';

describe('background work', () => {
  it('forgets work that failed, without an unhandled rejection', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      trackBackgroundWork(Promise.reject(new Error('mail server is down')));
      await backgroundWorkDone();
      await new Promise((resolve) => setImmediate(resolve));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});
