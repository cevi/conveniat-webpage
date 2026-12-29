jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('next/cache', () => ({ cacheLife: jest.fn(), cacheTag: jest.fn() }));
jest.mock('@/utils/build-phase', () => ({ isBuildPhase: (): boolean => false }));
jest.mock('@/utils/tracing-helpers', () => ({
  withSpan: async (_name: string, run: () => Promise<unknown>): Promise<unknown> => await run(),
}));

import { getAppLandingPageCached } from '@/features/payload-cms/api/cached-globals';
import { getPayload } from 'payload';

const german = [{ blockType: 'richTextSection', id: 'de' }];
const english = [{ blockType: 'richTextSection', id: 'en' }];

const readEnglishContent = async (stored: unknown): Promise<unknown> => {
  (getPayload as jest.Mock).mockResolvedValue({
    findGlobal: jest.fn(({ locale }: { locale: string }) =>
      Promise.resolve({ title: locale, pageContent: locale === 'de' ? german : stored }),
    ),
  });
  const { title, pageContent } = await getAppLandingPageCached('en');
  expect(title).toBe('en');
  return pageContent;
};

describe('getAppLandingPageCached', () => {
  it('shows the welcome content of the language', async () => {
    expect(await readEnglishContent(english)).toEqual(english);
  });

  it.each([[[]], [undefined]])(
    'shows the German content when the language has %p',
    async (stored) => {
      expect(await readEnglishContent(stored)).toEqual(german);
    },
  );
});
