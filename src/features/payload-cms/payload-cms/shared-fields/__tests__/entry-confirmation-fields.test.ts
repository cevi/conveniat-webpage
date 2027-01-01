import {
  ENTRY_CONFIRMATION_CONTEXT,
  keepEntryConfirmation,
} from '@/features/payload-cms/payload-cms/shared-fields/entry-confirmation-fields';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';

const block = {
  id: 'e1',
  title: 'Seilbrücke bauen',
  timeslot: { date: '2027-07-27T12:00:00.000Z', time: '16:00 - 17:00' },
  location: 'lagerplatz',
  quartiere: ['q3', 'q4'],
};

type Block = Partial<CampScheduleEntry>;

/** Runs the hook the way Payload does for one save. */
const save = async (
  data: Block,
  {
    stored,
    decision,
  }: {
    /** left out for a new block */
    stored?: Block;
    decision?: boolean;
  } = {},
): Promise<Block> => {
  const change = (await keepEntryConfirmation({
    data,
    originalDoc: stored,
    operation: stored === undefined ? 'create' : 'update',
    req: {
      user: { id: 'luchs' },
      context: decision === undefined ? {} : { [ENTRY_CONFIRMATION_CONTEXT]: decision },
    },
  } as never)) as Block;
  return { ...stored, ...change };
};

const confirm = (stored: Block): Promise<Block> => save({}, { stored, decision: true });

describe('whether a Lager-Programmblock is confirmed', () => {
  it('starts provisional, for a copy of a confirmed block as well', async () => {
    await expect(save(block)).resolves.toMatchObject({ confirmationStatus: 'provisional' });

    const copy = await save(await confirm(block));
    expect(copy).toMatchObject({
      confirmationStatus: 'provisional',
      confirmedAt: null,
      confirmedBy: null,
      confirmedValues: null,
    });
  });

  it('remembers who confirmed it, and when', async () => {
    const confirmed = await confirm(block);
    expect(confirmed).toMatchObject({ confirmationStatus: 'confirmed', confirmedBy: 'luchs' });
    expect(Date.parse(confirmed.confirmedAt ?? '')).not.toBeNaN();
  });

  it.each([
    ['the day', { timeslot: { ...block.timeslot, date: '2027-07-28T12:00:00.000Z' } }],
    ['the time', { timeslot: { ...block.timeslot, time: '15:45 - 16:45' } }],
    ['the place', { location: 'spielwiese' }],
    ['the Quartiere', { quartiere: ['q3'] }],
    ['the Quartiere, for the whole camp', { quartiere: [] }],
  ])('is provisional again once somebody changes %s, until it is back', async (_what, change) => {
    const confirmed = await confirm(block);

    const changed = await save(change, { stored: confirmed });
    expect(changed.confirmationStatus).toBe('provisional');
    // what the list and the edit view tell a changed block from a new one by
    expect(changed.confirmedAt).toBe(confirmed.confirmedAt);

    const { timeslot, location, quartiere } = block;
    const restored = await save({ timeslot, location, quartiere }, { stored: changed });
    expect(restored.confirmationStatus).toBe('confirmed');
  });

  it.each([
    ['a text', { title: 'Seilbrücken bauen' }],
    ['the hour the date picker adds', { timeslot: { ...block.timeslot, date: '2027-07-27' } }],
    ['the order of the Quartiere', { quartiere: ['q4', 'q3'] }],
    ['how the place is given', { location: { id: 'lagerplatz' } as CampScheduleEntry['location'] }],
  ])('stays confirmed when a save only changes %s', async (_what, change) => {
    const confirmed = await confirm(block);
    await expect(save(change, { stored: confirmed })).resolves.toMatchObject({
      confirmationStatus: 'confirmed',
    });
  });

  it('forgets the confirmation when somebody takes it back', async () => {
    const takenBack = await save({}, { stored: await confirm(block), decision: false });
    expect(takenBack).toMatchObject({ confirmationStatus: 'provisional', confirmedAt: null });

    const saved = await save({ title: 'Seilbrücke' }, { stored: takenBack });
    expect(saved.confirmationStatus).toBe('provisional');
  });
});
