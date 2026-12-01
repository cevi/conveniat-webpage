jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { FEATURE_ENABLE_HOF_DASHBOARD: true },
}));
jest.mock('@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change', () => ({
  isDraftOnlySave: (request: { draft?: boolean }): boolean => request.draft === true,
}));

import {
  logFormChange,
  logSettingsChange,
  logSubmissionEdit,
  logSubmissionWithdrawn,
  rememberFormForLog,
  rememberSettingsForLog,
} from '@/features/hof-dashboard/payload-cms/hooks/hof-log-hooks';

const EDITOR = { id: 'editor-1', collection: 'users', fullName: 'Sara Keller', nickname: 'Biber' };

const NAMES: Record<string, Record<string, unknown>> = {
  hoefe: { name: 'Hof Nord' },
  forms: { title: 'Hofplan' },
  users: { fullName: 'Anna Beispiel', nickname: 'Fuchs' },
};

const mockCreate = jest.fn<Promise<unknown>, [{ data: Record<string, unknown> }]>();
let stored: Record<string, unknown> = {};
let request: Record<string, unknown>;

beforeEach(() => {
  mockCreate.mockReset().mockResolvedValue({});
  request = {
    user: EDITOR,
    context: {},
    payload: {
      create: mockCreate,
      find: (): Promise<unknown> => Promise.resolve({ docs: [] }),
      findByID: ({ collection, id }: { collection: string; id: string }): Promise<unknown> =>
        Promise.resolve({
          id,
          ...NAMES[collection],
          ...(id === 'hof-sued' && { name: 'Hof Süd' }),
        }),
      logger: { error: jest.fn() },
      db: {
        findOne: (): Promise<unknown> => Promise.resolve(stored),
        findGlobal: (): Promise<unknown> => Promise.resolve(stored),
      },
    },
  };
});

type Hook = (arguments_: never) => unknown;

/** Runs a hook as a save in the admin panel does. */
const run = async (hook: Hook, arguments_: Record<string, unknown>): Promise<void> => {
  await hook({ operation: 'update', req: request, context: {}, ...arguments_ } as never);
};

const logged = (): Record<string, unknown>[] => mockCreate.mock.calls.map(([{ data }]) => data);

const PLAN = {
  id: 'plan-1',
  form: 'form-plan',
  hof: 'hof-nord',
  createdAt: '2026-11-01T10:00:00.000Z',
  submittedBy: 'avp-1',
  submissionData: [{ field: 'area', value: '40 m2' }],
};

/** A material order of one line. */
const orderOf = (quantity: number): Record<string, unknown> => ({
  ...PLAN,
  submissionData: [
    { field: 'list', value: JSON.stringify([{ id: 'rope', name: 'Bindestrick', quantity }]) },
  ],
});

/** A published form, as it is stored. */
const storedForm = (deadline: string, published = true): Record<string, unknown> => ({
  id: 'form-plan',
  hofDashboard: { area: 'infrastructure', deadline },
  _localized_status: { de: { published } },
});

/** Publishes a form that was `before` as `after`. */
const publish = async (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Promise<void> => {
  stored = before;
  await run(rememberFormForLog as Hook, { data: {}, originalDoc: { id: 'form-plan' } });
  stored = after;
  await run(logFormChange as Hook, { doc: { id: 'form-plan' } });
};

/** A row of the settings' deadlines, as it is stored. */
const row = (id: string, title: string, date: string): Record<string, unknown> => ({
  id,
  title: { de: title },
  date,
});

describe('logSubmissionEdit', () => {
  it('keeps who changed an answer, from what to what, and the Hof it moved to', async () => {
    await run(logSubmissionEdit as Hook, {
      previousDoc: PLAN,
      doc: { ...PLAN, hof: 'hof-sued', submissionData: [{ field: 'area', value: '60 m2' }] },
    });
    expect(logged()).toMatchObject([
      // the Hof it left reads that it went, not what was changed for the other
      { hof: 'hof-nord', changes: [{ field: 'hof', from: 'Hof Nord', to: 'Hof Süd' }] },
      {
        action: 'answersChanged',
        actor: 'editor-1',
        actorName: 'Sara Keller v/o Biber',
        hof: 'hof-sued',
        hofName: 'Hof Süd',
        form: 'form-plan',
        formTitle: 'Hofplan',
        submission: 'plan-1',
        changes: [
          { field: 'answer:area', from: '40 m2', to: '60 m2' },
          { field: 'hof', from: 'Hof Nord', to: 'Hof Süd' },
        ],
      },
    ]);
  });

  it('keeps nothing of a save that changes the review, or of a mail that was sent', async () => {
    await run(logSubmissionEdit as Hook, {
      previousDoc: PLAN,
      doc: { ...PLAN, approved: true, smtpResults: [{ success: true }] },
    });
    expect(logged()).toEqual([]);
  });

  it('keeps nothing of an answer that belongs to no Hof', async () => {
    await run(logSubmissionEdit as Hook, {
      previousDoc: { ...PLAN, hof: null },
      doc: { ...PLAN, hof: null, submissionData: [] },
    });
    expect(logged()).toEqual([]);
  });

  it('reads a material order as its lines', async () => {
    await run(logSubmissionEdit as Hook, { previousDoc: orderOf(5), doc: orderOf(10) });
    expect(logged()[0]?.['changes']).toEqual([
      { field: 'answer:list', from: 'Bindestrick: 5', to: 'Bindestrick: 10' },
    ]);
  });

  it('never fails the save it records', async () => {
    mockCreate.mockRejectedValue(new Error('down'));
    await expect(
      run(logSubmissionEdit as Hook, { previousDoc: PLAN, doc: { ...PLAN, submissionData: [] } }),
    ).resolves.toBeUndefined();
  });
});

describe('logSubmissionWithdrawn', () => {
  it('keeps who took it back, who had handed it in and when, and its review', async () => {
    const hofReviewLog = [{ changedAt: '2026-11-02T10:00:00.000Z', feedback: 'Bitte neu' }];
    await run(logSubmissionWithdrawn as Hook, {
      doc: { ...PLAN, hofReviewLog },
      context: { hofReviewer: { id: 'avp-2', name: 'Tom Frei v/o Dachs' } },
    });
    expect(logged()[0]).toMatchObject({
      action: 'withdrawn',
      actor: 'avp-2',
      actorName: 'Tom Frei v/o Dachs',
      hofName: 'Hof Nord',
      changes: [
        { field: 'submittedAt', to: '2026-11-01T10:00:00.000Z' },
        { field: 'submittedBy', to: 'Anna Beispiel v/o Fuchs' },
      ],
      reviews: hofReviewLog,
    });
  });
});

describe('logFormChange', () => {
  it('keeps a moved deadline and a form taken offline', async () => {
    await publish(
      storedForm('2027-01-31T12:00:00.000Z'),
      storedForm('2027-02-15T12:00:00.000Z', false),
    );
    expect(logged()[0]).toMatchObject({
      action: 'formChanged',
      actorName: 'Sara Keller v/o Biber',
      form: 'form-plan',
      changes: [
        {
          field: 'form.deadline',
          from: '2027-01-31T12:00:00.000Z',
          to: '2027-02-15T12:00:00.000Z',
        },
        { field: 'form.published', from: 'true', to: 'false' },
      ],
    });
  });

  it('keeps nothing of a draft, nor of a form that is not on the dashboard', async () => {
    request['draft'] = true;
    await publish(storedForm('2027-01-31T12:00:00.000Z'), storedForm('2027-02-15T12:00:00.000Z'));
    request['draft'] = false;
    await publish({ id: 'form-plan', sections: [1] }, { id: 'form-plan', sections: [2] });
    expect(logged()).toEqual([]);
  });
});

const fails = (): Promise<never> => Promise.reject(new Error('down'));

describe('a log that cannot read', () => {
  it.each([
    ['rememberFormForLog', rememberFormForLog, { data: {}, originalDoc: { id: 'form-plan' } }],
    ['rememberSettingsForLog', rememberSettingsForLog, { data: {} }],
    ['logSubmissionEdit', logSubmissionEdit, { previousDoc: PLAN, doc: { ...PLAN, hof: 'x' } }],
    ['logSubmissionWithdrawn', logSubmissionWithdrawn, { doc: PLAN }],
  ])('%s fails no save', async (_name, hook, arguments_) => {
    const payload = request['payload'] as Record<string, unknown>;
    payload['findByID'] = fails;
    payload['db'] = { findOne: fails, findGlobal: fails };
    await expect(run(hook as Hook, arguments_)).resolves.toBeUndefined();
    expect((payload['logger'] as { error: jest.Mock }).error).toHaveBeenCalled();
  });

  it.each([
    ['logFormChange', logFormChange, 'hofLogFormBefore'],
    ['logSettingsChange', logSettingsChange, 'hofLogSettingsBefore'],
  ])('%s fails no save', async (_name, hook, key) => {
    const payload = request['payload'] as Record<string, unknown>;
    payload['db'] = { findOne: fails, findGlobal: fails };
    request['context'] = { [key]: { id: 'form-plan' } };
    await expect(run(hook as Hook, { doc: { id: 'form-plan' } })).resolves.toBeUndefined();
    expect((payload['logger'] as { error: jest.Mock }).error).toHaveBeenCalled();
  });
});

describe('logSettingsChange', () => {
  it('keeps what was added, removed, changed and moved, row by row', async () => {
    stored = {
      deadlines: [row('a', 'Grobkonzept', 'x'), row('b', 'Feinkonzept', 'y'), row('c', 'Weg', 'z')],
    };
    await run(rememberSettingsForLog as Hook, { data: {} });
    stored = {
      deadlines: [
        row('b', 'Feinkonzept', 'y'),
        row('a', 'Grobkonzept', 'neu'),
        row('d', 'Neu', 'z'),
      ],
    };
    await run(logSettingsChange as Hook, { doc: {} });
    expect(logged()[0]?.['changes']).toEqual([
      { field: 'deadlines', to: 'Neu' },
      { field: 'deadlines', from: 'Weg' },
      { field: 'deadlines.date', label: 'Grobkonzept', from: 'x', to: 'neu' },
      { field: 'deadlines.order' },
    ]);
  });

  it('keeps nothing of a save that changed none of them, such as the time of an export', async () => {
    stored = { deadlines: [] };
    await run(rememberSettingsForLog as Hook, { data: {} });
    await run(logSettingsChange as Hook, { doc: {} });
    expect(logged()).toEqual([]);
  });
});
