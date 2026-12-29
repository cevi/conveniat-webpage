import type { StoryFigure } from '@/features/payload-cms/payload-types';
import {
  syncDeletedFigureImageVisibility,
  syncStoryImageVisibility,
} from '@/features/story/payload-cms/story-image-visibility';
import type { PayloadRequest } from 'payload';

const EARLY = '2027-07-25T19:00:00.000Z';
const LATE = '2027-07-29T19:00:00.000Z';

type Dates = Record<string, string | null>;

/** When each picture appears, once the hook has run with these figures published. */
const datesAfter = async (
  run: (request: PayloadRequest) => Promise<unknown>,
  publishedFigures: { photo: string; visibleFrom: string }[],
  before: Dates,
  { isDraftSave = false }: { isDraftSave?: boolean } = {},
): Promise<Dates> => {
  const dates = { ...before };
  const payload = {
    find: ({ collection }: { collection: string }): Promise<{ docs: object[] }> =>
      Promise.resolve({
        docs:
          collection === 'story-figures'
            ? publishedFigures
            : Object.entries(dates).map(([id, visibleFrom]) => ({ id, visibleFrom })),
      }),
    update: ({
      where,
      data,
    }: {
      where: { id: { equals: string } };
      data: Dates;
    }): Promise<void> => {
      dates[where.id.equals] = data['visibleFrom'] ?? null;
      return Promise.resolve();
    },
  };
  await run({ payload, context: { isDraftSave } } as unknown as PayloadRequest);
  return dates;
};

const save =
  (data: Partial<StoryFigure>) =>
  (request: PayloadRequest): Promise<unknown> =>
    Promise.resolve(
      syncStoryImageVisibility({ doc: data, data, req: request } as unknown as Parameters<
        typeof syncStoryImageVisibility
      >[0]),
    );

const remove = (request: PayloadRequest): Promise<unknown> =>
  Promise.resolve(
    syncDeletedFigureImageVisibility({ doc: { id: 'gone' }, req: request } as unknown as Parameters<
      typeof syncDeletedFigureImageVisibility
    >[0]),
  );

describe('when a picture of a figure appears', () => {
  it('follows the earliest published figure showing it', async () => {
    const figures = [
      { photo: 'shared', visibleFrom: LATE },
      { photo: 'shared', visibleFrom: EARLY },
    ];
    await expect(
      datesAfter(save({ _status: 'published' }), figures, { shared: null }),
    ).resolves.toEqual({ shared: EARLY });
  });

  it('hides the picture the published figure showed before', async () => {
    const figures = [{ photo: 'new', visibleFrom: EARLY }];
    await expect(
      datesAfter(save({ _status: 'published' }), figures, { old: EARLY, new: null }),
    ).resolves.toEqual({ old: null, new: EARLY });
  });

  it('does not move while a figure is only saved as a draft', async () => {
    const before = { picture: LATE };
    await expect(
      datesAfter(save({ _status: 'draft' }), [{ photo: 'picture', visibleFrom: EARLY }], before, {
        isDraftSave: true,
      }),
    ).resolves.toEqual(before);
  });

  it('follows the figures left when one is deleted', async () => {
    await expect(
      datesAfter(remove, [{ photo: 'shared', visibleFrom: LATE }], { shared: EARLY, own: EARLY }),
    ).resolves.toEqual({ shared: LATE, own: null });
  });
});
