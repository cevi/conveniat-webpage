import { DEFAULT_HOF_DASHBOARD_AREAS as AREAS } from '@/features/hof-dashboard/constants';
import { expect, test, type Page } from '@playwright/test';
import superjson, { type SuperJSONResult } from 'superjson';

/**
 * The Hof dashboard block, with the session, the dashboard's tRPC procedures and the form
 * submission endpoint mocked. Needs the page `/hof-dashboard` of the dev seed and
 * `FEATURE_ENABLE_HOF_DASHBOARD=true`.
 */

/**
 * A day from today (in Zurich) at noon UTC, the way Payload stores a date; counted in calendar
 * days, so a change to or from summer time in between does not shift it.
 */
const inDays = (days: number): string => {
  // today as the dashboard counts it, in Zurich
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' })
    .format(new Date())
    .split('-')
    .map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString();
};

/** A date as the dashboard writes it, e.g. 31.01.2027. */
const swissDate = (iso: string): string =>
  new Intl.DateTimeFormat('de-CH', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Zurich',
  }).format(new Date(iso));

/** The Hof field every dashboard form asks, which the dashboard answers itself. */
const HOF_FIELD = { blockType: 'hofSelection', name: 'hof', label: 'Dein Hof', required: true };

const MATERIAL_ITEMS = [
  { id: 'rope', name: 'Bindestrick', section: 'Seile' },
  { id: 'axe', name: 'Handbeil', section: 'Werkzeug' },
];

/** A form as its block renders it, with one section of the given fields after the Hof. */
const renderedForm = (id: string, fields: Record<string, unknown>[]): Record<string, unknown> => ({
  id,
  title: id,
  autocomplete: false,
  sections: [
    {
      id: `${id}-section`,
      formSection: {
        id: `${id}-section`,
        sectionTitle: '',
        layout: 'standard',
        fields: [HOF_FIELD, ...fields],
      },
    },
  ],
  submitButtonLabel: 'Einreichen',
  confirmationType: 'message',
  _localized_status: { published: true },
});

const entry = (id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  submittedAt: inDays(-2),
  title: undefined,
  status: 'submitted',
  submittedBy: undefined,
  answers: [],
  withdrawable: false,
  // the Ressort's own status, where it answered
  reviewStatus: ['inReview', 'revisionRequired', 'accepted'].includes(String(overrides['status']))
    ? overrides['status']
    : undefined,
  final: false,
  reviewLog: [],
  ...overrides,
});

const dashboardForm = (
  id: string,
  overrides: Record<string, unknown> & { fields?: Record<string, unknown>[] },
): Record<string, unknown> => {
  const { fields = [], ...rest } = overrides;
  return {
    id,
    area: 'infrastructure',
    title: id,
    description: undefined,
    deadline: inDays(40),
    closed: false,
    finalized: false,
    mode: 'versions',
    hofField: 'hof',
    initialValues: {},
    form: renderedForm(id, fields),
    entries: [],
    ...rest,
  };
};

const ORDERED = JSON.stringify([
  { id: 'rope', name: 'Bindestrick', section: 'Seile', quantity: 4 },
  { id: 'axe', name: 'Handbeil', section: 'Werkzeug', quantity: 2 },
]);

/** Sent back for a revision, due in five days: first in the overview. */
const PLAN = dashboardForm('form-plan', {
  title: 'Hofplan',
  deadline: inDays(5),
  fields: [{ blockType: 'text', name: 'beschreibung', label: 'Beschreibung', required: true }],
  entries: [
    entry('plan-2', {
      status: 'revisionRequired',
      submittedBy: 'Anna Beispiel v/o Fuchs',
      reviewLog: [
        {
          at: '2026-09-20T08:30:00.000Z',
          by: 'Sara Keller v/o Biber',
          status: 'revisionRequired',
          final: undefined,
          comment: 'Die Statik fehlt noch.',
        },
      ],
      answers: [
        { field: 'beschreibung', label: 'Beschreibung', kind: 'text', text: 'Zweiter Entwurf' },
        {
          field: 'plan',
          label: 'Plan',
          kind: 'files',
          files: [
            {
              id: 'file-1',
              name: 'Hofplan.pdf',
              url: '/api/form-file/file-1',
              size: 240 * 1024,
              mimeType: 'application/pdf',
            },
          ],
        },
      ],
    }),
    entry('plan-1', {
      submittedAt: inDays(-20),
      status: 'inReview',
      answers: [
        { field: 'beschreibung', label: 'Beschreibung', kind: 'text', text: 'Erste Skizze' },
      ],
    }),
  ],
});

/** Nothing handed in yet. */
const TENT = dashboardForm('form-tent', {
  title: 'Schlafzelt',
  deadline: inDays(40),
  fields: [{ blockType: 'text', name: 'zeltname', label: 'Zeltname', required: true }],
});

/** Handed in and not yet taken up, so it can still be taken back. */
const PROGRAM = dashboardForm('form-program', {
  area: 'program',
  title: 'Hofprogramm',
  deadline: inDays(20),
  fields: [{ blockType: 'text', name: 'idee', label: 'Idee', required: true }],
  entries: [
    entry('program-1', {
      withdrawable: true,
      answers: [{ field: 'idee', label: 'Idee', kind: 'text', text: 'Seilbrücke' }],
    }),
  ],
});

/** Schichteinsätze: a Hof hands in several, and every entry counts on its own. */
const SHIFTS = dashboardForm('form-shifts', {
  area: 'program',
  mode: 'entries',
  title: 'Schichteinsätze',
  deadline: inDays(60),
  fields: [{ blockType: 'text', name: 'einsatz', label: 'Einsatz', required: true }],
  entries: [
    entry('shift-1', {
      title: 'Küche',
      answers: [{ field: 'einsatz', label: 'Einsatz', kind: 'text', text: 'Küche' }],
    }),
  ],
});

const ORDER = dashboardForm('form-order', {
  area: 'material',
  title: 'Materialbestellung',
  deadline: inDays(30),
  fields: [
    { blockType: 'materialList', name: 'material', label: 'Material', items: MATERIAL_ITEMS },
  ],
  initialValues: { material: ORDERED },
  entries: [
    entry('order-1', {
      answers: [
        {
          field: 'material',
          label: 'Material',
          kind: 'materials',
          materials: [
            { id: 'rope', name: 'Bindestrick', section: 'Seile', quantity: 4 },
            { id: 'axe', name: 'Handbeil', section: 'Werkzeug', quantity: 2 },
          ],
        },
      ],
    }),
  ],
});

/** The order the Ressort accepted and marked final: the Hof hands in no further version. */
const FINAL_ORDER = {
  ...ORDER,
  finalized: true,
  entries: [
    {
      ...(ORDER['entries'] as Record<string, unknown>[])[0],
      status: 'accepted',
      reviewStatus: 'accepted',
      final: true,
      reviewLog: [
        {
          at: '2026-09-21T08:30:00.000Z',
          by: 'Sara Keller v/o Biber',
          status: 'accepted',
          final: true,
          comment: 'Bestellung übernommen.',
        },
      ],
    },
  ],
};

const HOF_NORD = { id: 'hof-nord', name: 'Hof Nord' };
const HOF_SUED = { id: 'hof-sued', name: 'Hof Süd' };

interface Dashboard {
  hof: { id: string; name: string };
  responsible: { name?: string; email: string }[];
  deadlines: unknown[];
  areas: typeof AREAS;
  forms: Record<string, unknown>[];
  infos: unknown[];
  documents: unknown[];
  isReviewer: boolean;
}

const dashboardOf = (
  hof: { id: string; name: string },
  forms: Record<string, unknown>[],
): Dashboard => ({
  hof,
  // the address managers of the Hof's Cevi.DB group; one of them never signed in
  responsible: [
    { name: 'Anna Beispiel v/o Fuchs', email: 'anna@example.com' },
    { email: 'bau@hof-nord.example.com' },
  ],
  deadlines: [],
  areas: AREAS,
  forms,
  infos: [],
  documents: [],
  isReviewer: false,
});

const DASHBOARD = dashboardOf(HOF_NORD, [PLAN, TENT, PROGRAM, ORDER]);

type TrpcError = { message: string; code: number; httpStatus: number; name: string };

const LOCKED: TrpcError = {
  message: 'submission_locked',
  code: -32_009,
  httpStatus: 409,
  name: 'CONFLICT',
};

interface Backend {
  /** The tRPC procedures called, with their input, in order. */
  calls: { procedure: string; input: unknown }[];
  /** The bodies POSTed to the form submission endpoint. */
  submissions: { form: string; submissionData: { field: string; value: unknown }[] }[];
  /** How often each Hof's dashboard was loaded. */
  loads: (hofId: string) => number;
}

/**
 * Answers the batched tRPC calls the dashboard makes and the form submissions, and records
 * both. `dashboards` is read on every load, so a test can change what the next load returns.
 */
const mockBackend = async (
  page: Page,
  {
    signedIn = true,
    hoefe = [HOF_NORD],
    dashboards = { [HOF_NORD.id]: DASHBOARD },
    deleteError,
    onSubmission,
    overview,
    ownHoefe = [],
    queue = [],
    orders = [],
    auditEvents = [],
  }: {
    signedIn?: boolean;
    hoefe?: { id: string; name: string }[];
    dashboards?: Record<string, Dashboard>;
    /** What `deleteSubmission` fails with, if it fails. */
    deleteError?: TrpcError;
    /** Runs once a submission was received, before the answer to it. */
    onSubmission?: () => void;
    /** Every Hof as the reviewers' overview counts it; makes the user a reviewer. */
    overview?: Record<string, unknown>[];
    /** The Höfe a reviewer is AVP of. */
    ownHoefe?: { id: string; name: string }[];
    /** What waits for the Ressort, by form; read on every load. */
    queue?: Record<string, unknown>[];
    orders?: Record<string, unknown>[];
    auditEvents?: Record<string, unknown>[];
  } = {},
): Promise<Backend> => {
  const backend: Backend = {
    calls: [],
    submissions: [],
    loads: (hofId) =>
      backend.calls.filter(
        ({ procedure, input }) =>
          procedure === 'hofDashboard.getHofDashboard' &&
          (input as { hofId?: string } | undefined)?.hofId === hofId,
      ).length,
  };
  // on the context: once the service worker controls the page it sends these requests itself,
  // and a route on the page no longer sees them; the real server then signs the app out
  await page.context().route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      // NextAuth answers "no session" with null
      body: JSON.stringify(
        signedIn
          ? {
              user: {
                name: 'Hof-Adressverwaltung',
                email: 'hof@example.com',
                uuid: 'user-8',
                group_ids: [],
              },
              expires: inDays(1),
            }
          : null,
      ),
    });
  });
  await page.context().route('**/api/form-submissions', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    backend.submissions.push(route.request().postDataJSON() as Backend['submissions'][number]);
    onSubmission?.();
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'created', doc: { id: 'new-submission' } }),
    });
  });
  await page.context().route('**/api/trpc/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const procedures = url.pathname.split('/api/trpc/')[1]?.split(',') ?? [];
    const inputs = (
      request.method() === 'POST'
        ? request.postDataJSON()
        : JSON.parse(url.searchParams.get('input') ?? '{}')
    ) as Record<string, SuperJSONResult | undefined>;
    const answers = procedures.map((procedure, index): { data: unknown } | TrpcError => {
      // decoded as the server does: superjson sends an undefined as null and a marker
      const encoded = inputs[String(index)];
      const input = encoded === undefined ? undefined : superjson.deserialize(encoded);
      backend.calls.push({ procedure, input });
      if (procedure === 'hofDashboard.getMyHofList') return { data: hoefe };
      if (procedure === 'hofDashboard.getHofList') return { data: hoefe };
      if (procedure === 'hofDashboard.getHofOverview') {
        return {
          data:
            overview === undefined
              ? { isReviewer: false, areas: AREAS, hoefe: [] }
              : {
                  isReviewer: true,
                  areas: AREAS,
                  forms: OVERVIEW_FORMS,
                  hoefe: overview,
                  ownHoefe,
                },
        };
      }
      if (procedure === 'hofDashboard.getReviewQueueList') return { data: queue };
      if (procedure === 'hofDashboard.getAuditLogList') {
        return { data: { events: auditEvents, total: auditEvents.length } };
      }
      if (procedure === 'hofDashboard.getMaterialOrderList') return { data: orders };
      if (procedure === 'hofDashboard.getHofDashboard') {
        const { hofId = '', asAvp = false } =
          (input as { hofId?: string; asAvp?: boolean } | undefined) ?? {};
        const dashboard = dashboards[hofId];
        return dashboard === undefined
          ? { message: 'FORBIDDEN', code: -32_003, httpStatus: 403, name: 'FORBIDDEN' }
          : { data: { ...dashboard, isReviewer: dashboard.isReviewer && !asAvp } };
      }
      if (procedure === 'hofDashboard.deleteSubmission' && deleteError !== undefined) {
        return deleteError;
      }
      return { data: null };
    });
    const failed = answers.find((answer): answer is TrpcError => !('data' in answer));
    // a batch that partly failed answers 207, one that failed alone with its own status
    let status = 200;
    if (failed !== undefined) status = answers.length > 1 ? 207 : failed.httpStatus;
    await route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(
        answers.map((answer) =>
          'data' in answer
            ? { result: { data: { json: answer.data } } }
            : {
                error: {
                  json: {
                    message: answer.message,
                    code: answer.code,
                    data: { code: answer.name, httpStatus: answer.httpStatus },
                  },
                },
              },
        ),
      ),
    });
  });
  return backend;
};

/** A form as the server sends it to a reviewer: nothing to take back, that is the Hof's. */
const forReviewer = (form: Record<string, unknown>): Record<string, unknown> => ({
  ...form,
  entries: (form['entries'] as Record<string, unknown>[]).map((submitted) => ({
    ...submitted,
    withdrawable: false,
  })),
});

const formCard = (page: Page, formId: string): ReturnType<Page['locator']> =>
  page.locator(`[data-form="${formId}"]`);

/** Picks a form beside the one that is open. */
const chooseForm = async (page: Page, title: string): Promise<void> => {
  await page
    .getByRole('navigation', { name: 'Abgaben' })
    .getByRole('button', { name: new RegExp(`^${title}`) })
    .click();
};

/** The list of every Hof, chosen. */
const allHoefe = (page: Page): ReturnType<Page['locator']> =>
  page
    .getByRole('navigation', { name: 'Ansichten' })
    .locator('[aria-current="page"]', { hasText: 'Alle Höfe' });

/** The row of a form in the list, named by it and by where it stands. */
const formRow = (page: Page, title: string): ReturnType<Page['locator']> =>
  page.getByRole('listitem').getByRole('button', { name: new RegExp(`^${title}`) });

/** One area of a Hof in the reviewers' overview, from where each of its forms stands. */
const areaSummary = (
  formStates: ('accepted' | 'waiting' | 'missing')[],
  toReview = 0,
): Record<string, unknown> => ({
  forms: formStates.length,
  done: formStates.filter((state) => state !== 'missing').length,
  overdue: 0,
  toReview,
  toAccept: toReview,
});

/** The columns of the reviewers' grid, the tent due before the plan. */
const OVERVIEW_FORMS = [
  { id: 'form-plan', title: 'Hofplan', area: 'infrastructure', deadline: inDays(5), daysLeft: 5 },
  {
    id: 'form-tent',
    title: 'Schlafzelt',
    area: 'infrastructure',
    deadline: inDays(3),
    daysLeft: 3,
  },
];

const overviewRow = (
  hof: { id: string; name: string },
  states: ['accepted' | 'waiting' | 'missing', 'accepted' | 'waiting' | 'missing'],
  files: number,
): Record<string, unknown> => ({
  ...hof,
  areas: {
    infrastructure: areaSummary(states, states.filter((state) => state === 'waiting').length),
    program: areaSummary(['missing']),
    material: areaSummary(['missing']),
  },
  forms: { 'form-plan': states[0], 'form-tent': states[1] },
  contacts: [],
  excluded: false,
  files,
});

/** One version of a Hof's material order. */
const orderVersion = (id: string, rope: number, days: number): Record<string, unknown> => ({
  id,
  submittedAt: inDays(days),
  status: 'submitted',
  final: false,
  feedback: '',
  quantities: rope === 0 ? { axe: 2 } : { rope, axe: 2 },
  remarks: [],
  reviewLog: [],
});

/** A Hof's versions of its order, the newest first. */
const orderOf = (
  hof: { id: string; name: string },
  versions: Record<string, unknown>[],
): Record<string, unknown> => ({
  hofId: hof.id,
  hofName: hof.name,
  quantities: versions[0]?.['quantities'] ?? {},
  orderedAt: versions[0]?.['submittedAt'],
  changedSinceExport: false,
  versions,
});

/** A material form with every Hof's order. */
const orderForm = (
  id: string,
  title: string,
  hoefe: Record<string, unknown>[],
): Record<string, unknown> => ({
  id,
  title,
  mode: 'versions',
  deadline: inDays(20),
  items: MATERIAL_ITEMS,
  exportedAt: undefined,
  hoefe,
});

test.describe('Hof dashboard', () => {
  test('shows the Ressort who still owes a form, and opens a Hof from there', async ({ page }) => {
    const hofWest = { id: 'hof-west', name: 'Züri 11' };
    await mockBackend(page, {
      hoefe: [HOF_NORD, HOF_SUED, hofWest],
      dashboards: { [HOF_NORD.id]: { ...DASHBOARD, isReviewer: true } },
      overview: [
        overviewRow(HOF_NORD, ['waiting', 'missing'], 2),
        overviewRow(HOF_SUED, ['accepted', 'accepted'], 3),
        overviewRow(hofWest, ['missing', 'missing'], 0),
      ],
    });
    await page.goto('/hof-dashboard');

    const here = page.getByRole('navigation', { name: 'Pfad' }).locator('[aria-current="page"]');
    await expect(allHoefe(page)).toBeVisible();
    const rows = page.getByRole('button', { name: /^Dashboard von .* öffnen$/ });
    const states = page.getByRole('list').filter({ hasText: 'Zu überarbeiten' });

    // the form due next, and who owes it first
    await expect(page.getByRole('heading', { name: 'Schlafzelt', level: 2 })).toBeVisible();
    await expect(page.getByText(/^Frist .+, in 3 Tagen$/)).toBeVisible();
    await expect(states).toHaveText('Freigegeben 1Eingereicht 0Zu überarbeiten 0Fehlt 2');
    await expect(rows).toHaveText(['Hof Nord', 'Züri 11', 'Hof Süd']);
    await page.getByRole('button', { name: 'Hofplan', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Hofplan', level: 2 })).toBeVisible();
    await expect(states).toHaveText('Freigegeben 1Eingereicht 1Zu überarbeiten 0Fehlt 1');
    await expect(rows).toHaveText(['Züri 11', 'Hof Nord', 'Hof Süd']);
    await expect(page.getByRole('row', { name: /^3 Höfe/ })).toHaveText(/21$/);

    // without the accents a phone keyboard leaves out
    const search = page.getByRole('searchbox', { name: 'Hof suchen' });
    await search.fill('sud');
    await expect(rows).toHaveText(['Hof Süd']);
    // the summary stays over every Hof, whatever is searched
    await expect(states).toHaveText('Freigegeben 1Eingereicht 1Zu überarbeiten 0Fehlt 1');
    await search.fill('genf');
    await expect(page.getByText('Kein Hof passt zur Suche.')).toBeVisible();
    await search.fill('');

    // what was handed in opens that form, and the way back returns to every Hof
    await page.getByRole('button', { name: 'Hof Nord, Hofplan: Eingereicht' }).click();
    await expect(here).toContainText('Hof Nord');
    await expect(formCard(page, 'form-plan')).toBeVisible();
    await page.goBack();
    await expect(allHoefe(page)).toBeVisible();
    await page.getByRole('button', { name: 'Dashboard von Hof Nord öffnen' }).click();
    await expect(formRow(page, 'Hofplan')).toBeVisible();
    await page.goBack();
    await expect(allHoefe(page)).toBeVisible();
  });

  test('goes through what waits for the Ressort, one after the other', async ({ page }) => {
    const item = (id: string, title?: string): Record<string, unknown> => ({
      id,
      hof: HOF_NORD,
      title,
      submittedAt: inDays(-12),
    });
    const queue = [
      {
        id: 'form-shifts',
        title: 'Schichteinsätze',
        area: 'program',
        items: [item('shift-2', 'Bar'), item('shift-1', 'Küche')],
      },
      { id: 'form-order', title: 'Materialbestellung', area: 'material', items: [item('order-1')] },
    ];
    const backend = await mockBackend(page, {
      dashboards: {
        [HOF_NORD.id]: {
          ...dashboardOf(
            HOF_NORD,
            [
              {
                ...SHIFTS,
                entries: [
                  entry('shift-2', { title: 'Bar' }),
                  ...(SHIFTS['entries'] as Record<string, unknown>[]),
                ],
              },
              ORDER,
            ].map((form) => forReviewer(form)),
          ),
          isReviewer: true,
        },
      },
      overview: [overviewRow(HOF_NORD, ['waiting', 'missing'], 2)],
      queue,
    });
    const reviews = (): unknown[] =>
      backend.calls
        .filter(({ procedure }) => procedure === 'hofDashboard.updateSubmissionReview')
        .map(({ input }) => input);
    await page.goto('/hof-dashboard#review');

    // the longest waiting is open beside the list
    const title = page.getByRole('heading', { level: 2 });
    await expect(title).toHaveText('Bar');
    await expect(page.getByText('Hof Nord · seit 12 Tagen')).toBeVisible();

    // sent back without a word, the Hof would not know what to change
    await page.getByRole('button', { name: 'Überarbeiten lassen' }).click();
    await expect(page.getByText('Schreib dem Hof, was er ändern soll.')).toBeVisible();
    expect(reviews()).toEqual([]);

    // a look at another one keeps what was typed
    const comment = page.getByLabel('Kommentar an den Hof');
    // key by key: choosing it on the first one must not take the focus away
    await comment.pressSequentially('Wer steht an der Bar?');
    await expect(comment).toHaveValue('Wer steht an der Bar?');
    await page.getByRole('button', { name: /^Küche/ }).click();
    await expect(title).toHaveText('Küche');
    await expect(title).toBeFocused();
    await expect(comment).toHaveValue('');
    await page.getByRole('button', { name: /^Bar/ }).click();
    await expect(comment).toHaveValue('Wer steht an der Bar?');
    await expect(page).toHaveURL(/#review\/shift-2$/);

    queue[0] = { ...queue[0], items: [item('shift-1', 'Küche')] } as (typeof queue)[number];
    await page.getByRole('button', { name: 'Überarbeiten lassen' }).click();
    await expect.poll(reviews).toEqual([
      {
        hofId: 'hof-nord',
        submissionId: 'shift-2',
        status: 'revisionRequired',
        final: false,
        comment: 'Wer steht an der Bar?',
      },
    ]);
    await expect(title).toHaveText('Küche');
    await expect(page.getByRole('button', { name: /^Bar/ })).toHaveCount(0);

    // an order is confirmed with its acceptance
    await page
      .getByRole('region', { name: 'Materialbestellung' })
      .getByRole('button', { name: /^Hof Nord/ })
      .click();
    await expect(title).toHaveText('Hof Nord');
    await page.getByRole('button', { name: 'Definitiv bestätigen' }).click();
    await expect.poll(reviews).toHaveLength(2);
    expect(reviews()[1]).toEqual({
      hofId: 'hof-nord',
      submissionId: 'order-1',
      status: 'accepted',
      final: true,
    });
  });

  test('sums up the material orders, and answers one of them', async ({ page }) => {
    const backend = await mockBackend(page, {
      hoefe: [HOF_NORD, HOF_SUED],
      dashboards: { [HOF_NORD.id]: { ...DASHBOARD, isReviewer: true } },
      overview: [
        overviewRow(HOF_NORD, ['waiting', 'missing'], 0),
        overviewRow(HOF_SUED, ['missing', 'missing'], 0),
      ],
      orders: [
        orderForm('form-none', 'Materialbestellung Stadtleben', [
          orderOf(HOF_NORD, []),
          orderOf(HOF_SUED, []),
        ]),
        orderForm('form-order', 'Materialbestellung Hof', [
          orderOf(HOF_NORD, [orderVersion('order-2', 0, -1), orderVersion('order-1', 4, -5)]),
          orderOf(HOF_SUED, [orderVersion('order-3', 6, -2)]),
        ]),
      ],
    });
    await page.goto('/hof-dashboard#orders');
    await expect(page.getByText('0 von 2 Höfen haben bestellt')).toBeVisible();
    await page.getByRole('button', { name: 'Hof', exact: true }).click();
    await expect(page.getByText('2 von 2 Höfen haben bestellt')).toBeVisible();
    await expect(page.getByRole('row', { name: /Bindestrick/ })).toContainText('6');
    await page.getByRole('button', { name: 'Pro Hof', exact: true }).click();
    const opens = page.getByRole('button', { name: 'Bestellung von Hof Nord öffnen' });
    await opens.click();

    // what the newest version changed, and what it took out
    const title = page.getByRole('heading', { name: 'Hof Nord', level: 2 });
    await expect(title).toBeFocused();
    await expect(page.getByRole('row', { name: /Bindestrick/ })).toContainText('gestrichen');

    // a comment half written outlives a look at the list, which is as it was left
    const comment = page.getByLabel('Kommentar an den Hof');
    await comment.fill('Seile');
    await page.getByRole('button', { name: 'Alle Materialbestellungen' }).click();
    await expect(opens).toBeFocused();
    await opens.click();
    await expect(comment).toHaveValue('Seile');
    await page.getByRole('button', { name: 'Definitiv bestätigen' }).click();
    await expect
      .poll(() =>
        backend.calls
          .filter(({ procedure }) => procedure === 'hofDashboard.updateSubmissionReview')
          .map(({ input }) => input),
      )
      .toEqual([
        {
          hofId: HOF_NORD.id,
          submissionId: 'order-2',
          status: 'accepted',
          final: true,
          comment: 'Seile',
        },
      ]);

    // the order's own form in the Hof
    await page.getByRole('button', { name: /^Im Hof/ }).click();
    await expect(formCard(page, 'form-order')).toBeVisible();

    // an address no order stands for
    await page.goto('/hof-dashboard#order/form-gone/hof-nord');
    await page.reload();
    await expect(page).toHaveURL(/#orders$/);
    await expect(page.getByText('0 von 2 Höfen haben bestellt')).toBeVisible();
  });

  test('shows the Ressort who did what when', async ({ page }) => {
    const event = (id: string, overrides: Record<string, unknown>): Record<string, unknown> => ({
      id,
      at: inDays(-1),
      by: 'Sara Keller v/o Biber',
      hof: HOF_NORD,
      form: { id: 'form-plan', title: 'Hofplan' },
      changes: [],
      ...overrides,
    });
    const backend = await mockBackend(page, {
      hoefe: [HOF_NORD, HOF_SUED],
      dashboards: { [HOF_NORD.id]: { ...DASHBOARD, isReviewer: true } },
      overview: [
        overviewRow(HOF_NORD, ['waiting', 'missing'], 0),
        overviewRow(HOF_SUED, ['missing', 'missing'], 0),
      ],
      auditEvents: [
        event('e1', { action: 'reviewed', status: 'accepted', final: true, comment: 'Passt so.' }),
        event('e2', { action: 'withdrawn', by: '' }),
        event('e3', {
          action: 'answersChanged',
          changes: [{ field: 'answer', label: 'Fläche', from: '40 m2', to: '60 m2' }],
        }),
        event('e4', {
          action: 'settingsChanged',
          hof: undefined,
          form: undefined,
          changes: [{ field: 'deadlines.date', label: 'Grobkonzept', from: 'x', to: 'y' }],
        }),
      ],
    });
    await page.goto('/hof-dashboard');
    await page
      .getByRole('navigation', { name: 'Ansichten' })
      .getByRole('button', { name: 'Protokoll' })
      .click();
    const rows = page.getByRole('main').locator('li:has(time)');
    await expect(rows).toHaveText([
      /Freigegeben · definitiv.*Sara Keller v\/o Biber.*Hofplan · Hof Nord.*«Passt so\.»/,
      /Zurückgezogen.*System/,
      /Abgabe bearbeitet.*Fläche: 40 m2 → 60 m2/,
      /Einstellungen geändert.*Termine · Grobkonzept · Frist: x → y/,
    ]);
    await page.getByRole('searchbox').fill('uster');
    await expect
      .poll(() => backend.calls.findLast(({ procedure }) => procedure.endsWith('AuditLogList')))
      .toMatchObject({ input: { search: 'uster' } });
    await page.getByRole('button', { name: 'Hofplan · Hof Nord' }).first().click();
    await expect(formCard(page, 'form-plan')).toBeVisible();

    // of one Hof only
    await page.getByRole('button', { name: 'Alle Abgaben' }).click();
    await page.getByRole('button', { name: 'Protokoll' }).click();
    await expect
      .poll(() => backend.calls.findLast(({ procedure }) => procedure.endsWith('AuditLogList')))
      .toMatchObject({ input: { hofId: HOF_NORD.id } });
  });

  test('shows a Hof who did what when in it', async ({ page }) => {
    const backend = await mockBackend(page, {
      auditEvents: [
        {
          id: 'e1',
          at: inDays(-1),
          by: 'Sara Keller v/o Biber',
          hof: HOF_NORD,
          form: { id: 'form-plan', title: 'Hofplan' },
          action: 'reviewed',
          status: 'revisionRequired',
          changes: [],
        },
      ],
    });
    await page.goto('/hof-dashboard');
    await page.getByRole('button', { name: 'Protokoll' }).click();
    await expect(page.getByRole('main').locator('li:has(time)')).toHaveText([
      /Zu überarbeiten.*Sara Keller v\/o Biber.*Hofplan/,
    ]);
    expect(
      backend.calls.find(({ procedure }) => procedure.endsWith('AuditLogList'))?.input,
    ).toMatchObject({ hofId: HOF_NORD.id });
    await page.getByRole('button', { name: 'Hofplan' }).click();
    await expect(formCard(page, 'form-plan')).toBeVisible();
  });

  test('lets a reviewer who is AVP of a Hof choose to see it as its AVP', async ({ page }) => {
    const backend = await mockBackend(page, {
      hoefe: [HOF_NORD, HOF_SUED],
      dashboards: { [HOF_NORD.id]: { ...DASHBOARD, isReviewer: true } },
      overview: [
        overviewRow(HOF_NORD, ['waiting', 'missing'], 2),
        overviewRow(HOF_SUED, ['missing', 'missing'], 0),
      ],
      ownHoefe: [HOF_NORD],
    });
    await page.goto('/hof-dashboard');

    const role = page.getByRole('combobox', { name: 'Rolle' });
    const here = page.getByRole('navigation', { name: 'Pfad' }).locator('[aria-current="page"]');
    await expect(role).toHaveText('Ressort-Ansicht');
    await expect(allHoefe(page)).toBeVisible();

    await role.click();
    await page.getByRole('option', { name: 'AVP-Ansicht' }).click();
    // the only Hof of theirs, so there is none to choose
    await expect(here).toHaveText('Hof Nord');
    await formRow(page, 'Hofplan').click();
    const card = formCard(page, 'form-plan');
    const handIn = card.getByRole('button', { name: 'Überarbeiten', exact: true });
    await expect(handIn).toBeVisible();
    expect(
      backend.calls.find(({ procedure }) => procedure === 'hofDashboard.getHofDashboard')?.input,
    ).toMatchObject({ hofId: HOF_NORD.id, asAvp: true });

    // a reload to check an upload finds the same role and form
    await page.reload();
    await expect(role).toHaveText('AVP-Ansicht');
    await expect(handIn).toBeVisible();

    await role.click();
    await page.getByRole('option', { name: 'Ressort-Ansicht' }).click();
    // what was open belongs to the Hof of the other role
    await expect(allHoefe(page)).toBeVisible();
    await page.getByRole('button', { name: 'Hof Nord, Hofplan: Eingereicht' }).click();
    await expect(card.getByRole('heading', { name: 'Abgaben des Hofs' })).toBeVisible();
    await expect(handIn).toHaveCount(0);
  });

  test('offers no role to choose to those with one', async ({ page }) => {
    await mockBackend(page);
    await page.goto('/hof-dashboard');
    await expect(formRow(page, 'Hofplan')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Rolle' })).toHaveCount(0);
  });

  test('asks a signed-out visitor to sign in and loads nothing of a Hof', async ({ page }) => {
    const backend = await mockBackend(page, { signedIn: false });
    await page.goto('/hof-dashboard');
    await expect(page.getByRole('button', { name: 'Mit Cevi.DB anmelden' })).toBeVisible();
    // what a signed-in user would load by now has had time to go out
    await page.waitForTimeout(1500);
    expect(
      backend.calls.filter(({ procedure }) =>
        ['hofDashboard.getHofDashboard', 'hofDashboard.getMyHofList'].includes(procedure),
      ),
    ).toEqual([]);
  });

  test('leads with what is still open, and opens it beside the others', async ({ page }) => {
    await mockBackend(page);
    await page.goto('/hof-dashboard');

    await expect(page.getByRole('heading', { name: '2 Abgaben offen' })).toBeVisible();
    // by deadline: the revision due in five days, then what is missing; done comes last
    await expect(page.getByRole('main').getByRole('region')).toHaveText([
      /in 5 Tagen.*Hofplan.*Zu überarbeiten/,
      /in 40 Tagen.*Schlafzelt/,
      /Erledigt.*Hofprogramm.*Eingereicht.*Materialbestellung/,
    ]);

    const row = formRow(page, 'Hofplan');
    await row.click();
    const card = formCard(page, 'form-plan');
    await expect(card).toBeFocused();
    await expect(card).toBeInViewport();
    await expect(page).toHaveURL(/#form\/form-plan$/);
    // what the Ressort wants changed comes before the form
    await expect(card.getByText('Die Statik fehlt noch.', { exact: true })).toBeVisible();

    // beside it every other form, without a step back of its own
    await chooseForm(page, 'Schlafzelt');
    await expect(formCard(page, 'form-tent')).toBeFocused();
    await expect(card).toBeHidden();
    await page.goBack();
    await expect(row).toBeVisible();
    await expect(page).toHaveURL(/\/hof-dashboard$/);

    await row.click();
    await page.reload();
    await expect(card).toBeVisible();
    await page.getByRole('button', { name: 'Alle Abgaben' }).click();
    await expect(row).toBeFocused();
  });

  test('shows what there is to know below the forms, folded up', async ({ page }) => {
    const document = {
      id: 'doc-1',
      title: 'Antrag J+S-Urlaub',
      url: '/api/documents/file/antrag.pdf',
      filename: 'antrag.pdf',
      mimeType: 'application/pdf',
      updatedAt: inDays(-1),
      area: 'infrastructure',
    };
    const text = { type: 'text', text: 'Du unterschreibst als AVP.', version: 1 };
    await mockBackend(page, {
      dashboards: {
        [HOF_NORD.id]: {
          ...DASHBOARD,
          documents: [document],
          infos: [
            {
              id: 'info-1',
              area: 'infrastructure',
              title: 'J+S-Urlaub',
              summary: 'Antrag für Arbeitgebende',
              body: {
                root: { type: 'root', children: [{ type: 'paragraph', children: [text] }] },
              },
              documents: [document],
            },
          ],
        },
      },
    });
    await page.goto('/hof-dashboard');
    // nothing to hand in, so it counts as nothing open
    await expect(page.getByRole('heading', { name: '2 Abgaben offen' })).toBeVisible();
    const info = page.getByRole('button', { name: /^J\+S-Urlaub/ });
    const file = page.getByRole('link', { name: /Antrag J\+S-Urlaub/ });
    await expect(info).toContainText('Antrag für Arbeitgebende');
    await expect(file).toBeHidden();
    await info.click();
    await expect(page.getByText(text.text)).toBeVisible();
    await expect(file).toBeVisible();

    // not with the forms of its tab, and still among all documents
    await formRow(page, 'Hofplan').click();
    await expect(formCard(page, 'form-plan')).toBeVisible();
    await expect(file).toHaveCount(0);
    await page.goBack();
    await page.getByRole('button', { name: 'Dokumente', exact: true }).click();
    await expect(file).toBeVisible();
  });

  test('keeps what was typed over a look at the list', async ({ page }) => {
    await mockBackend(page);
    await page.goto('/hof-dashboard#form/form-tent');
    const name = formCard(page, 'form-tent').getByLabel('Zeltname');
    // nothing typed, nothing to lose
    await name.fill('Jurte');
    await page.getByRole('button', { name: 'Alle Abgaben' }).click();
    await expect(name).toBeHidden();
    await formRow(page, 'Schlafzelt').click();
    await expect(name).toHaveValue('Jurte');
  });

  test('tells two open forms with a field of the same name apart', async ({ page }) => {
    const options = [
      { label: 'Ja', value: 'ja' },
      { label: 'Nein', value: 'nein' },
    ];
    const fields = [
      { blockType: 'select', name: 'wahl', label: 'Wahl', optionType: 'cards', options },
    ];
    await mockBackend(page, {
      dashboards: {
        [HOF_NORD.id]: dashboardOf(HOF_NORD, [
          dashboardForm('form-a', { title: 'Formular A', fields }),
          dashboardForm('form-b', { title: 'Formular B', fields }),
        ]),
      },
    });
    await page.goto('/hof-dashboard#form/form-a');
    await formCard(page, 'form-a').getByText('Ja', { exact: true }).click();
    await chooseForm(page, 'Formular B');
    await formCard(page, 'form-b').getByText('Nein', { exact: true }).click();
    const ids = await page
      .locator('[data-form] [id]')
      .evaluateAll((elements) => elements.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('offers the form again once what was handed in is taken back', async ({ page }) => {
    const dashboards = { [HOF_NORD.id]: DASHBOARD };
    const withTent = (entries: Record<string, unknown>[]): Dashboard =>
      dashboardOf(HOF_NORD, [PLAN, { ...TENT, entries }, PROGRAM, ORDER]);
    await mockBackend(page, {
      dashboards,
      onSubmission: () => {
        dashboards[HOF_NORD.id] = withTent([entry('tent-1', { withdrawable: true })]);
      },
    });
    await page.goto('/hof-dashboard#form/form-tent');
    const card = formCard(page, 'form-tent');
    await card.getByLabel('Zeltname').fill('Jurte');
    await card.getByRole('button', { name: 'Einreichen' }).click();
    await expect(card.getByRole('status')).toBeFocused();
    await card.getByRole('button', { name: 'Zurückziehen' }).click();
    dashboards[HOF_NORD.id] = withTent([]);
    await card.getByRole('button', { name: 'Löschen' }).click();
    await expect(card.getByRole('button', { name: 'Abgeben', exact: true })).toBeVisible();
    await expect(card.getByRole('status')).toHaveCount(0);
  });

  test('confirms a revision at once, and leaves the next step to choose', async ({ page }) => {
    const dashboards = { [HOF_NORD.id]: DASHBOARD };
    await mockBackend(page, {
      dashboards,
      onSubmission: () => {
        dashboards[HOF_NORD.id] = dashboardOf(HOF_NORD, [
          {
            ...PLAN,
            entries: [entry('plan-3'), ...(PLAN['entries'] as Record<string, unknown>[])],
          },
          TENT,
          PROGRAM,
          ORDER,
        ]);
      },
    });
    await page.goto('/hof-dashboard#form/form-plan');
    const card = formCard(page, 'form-plan');
    await card.getByRole('button', { name: 'Überarbeiten', exact: true }).click();
    await card.getByLabel('Beschreibung').fill('Dritter Entwurf');
    await card.getByRole('button', { name: 'Einreichen' }).click();
    await expect(card.getByRole('status')).toContainText('Eingereicht');
    await expect(card.getByRole('button', { name: 'Überarbeiten', exact: true })).toHaveCount(0);
    await card.getByRole('button', { name: 'Weiter mit Schlafzelt' }).click();
    await expect(formCard(page, 'form-tent')).toBeVisible();
    // said once, not on the next visit
    await chooseForm(page, 'Hofplan');
    await expect(card.getByRole('status')).toHaveCount(0);
  });

  test('takes one entry after the other', async ({ page }) => {
    const shiftEntries = SHIFTS['entries'] as Record<string, unknown>[];
    const dashboards = { [HOF_NORD.id]: dashboardOf(HOF_NORD, [SHIFTS]) };
    await mockBackend(page, {
      dashboards,
      onSubmission: () => {
        dashboards[HOF_NORD.id] = dashboardOf(HOF_NORD, [
          { ...SHIFTS, entries: [entry('shift-2', { title: 'Bar' }), ...shiftEntries] },
        ]);
      },
    });
    await page.goto('/hof-dashboard#form/form-shifts');
    const card = formCard(page, 'form-shifts');
    const another = card.getByRole('button', { name: 'Weiteren Eintrag abgeben' });
    await another.click();
    await card.getByLabel('Einsatz').fill('Bar');
    await card.getByRole('button', { name: 'Einreichen' }).click();
    await expect(card.getByRole('heading', { name: 'Bar' })).toBeVisible();
    await expect(another).toBeVisible();
  });

  test('keeps a form open for who fills it in while a colleague hands it in', async ({ page }) => {
    const dashboards = { [HOF_NORD.id]: DASHBOARD };
    const backend = await mockBackend(page, { dashboards });
    await page.goto('/hof-dashboard#form/form-tent');
    const name = formCard(page, 'form-tent').getByLabel('Zeltname');
    await name.fill('Jurte');

    dashboards[HOF_NORD.id] = dashboardOf(HOF_NORD, [
      PLAN,
      { ...TENT, entries: [entry('tent-1')] },
      PROGRAM,
      ORDER,
    ]);
    const loadsBefore = backend.loads(HOF_NORD.id);
    await page.clock.install();
    await page.clock.fastForward('01:00');
    await page.evaluate(() => globalThis.dispatchEvent(new Event('visibilitychange')));
    await expect.poll(() => backend.loads(HOF_NORD.id)).toBeGreaterThan(loadsBefore);
    await expect(name).toHaveValue('Jurte');
  });

  test('shows the way to the camp with what was handed in and what is due', async ({ page }) => {
    await mockBackend(page, {
      dashboards: {
        [HOF_NORD.id]: {
          ...DASHBOARD,
          deadlines: [
            { id: 'a', date: inDays(40), title: 'Nur die Frist nochmals', area: 'infrastructure' },
            { id: 'b', date: inDays(200), title: 'Aufbaulager Höfe', area: 'infrastructure' },
          ],
        },
      },
    });
    await page.goto('/hof-dashboard#timeline');
    await expect(page.getByRole('listitem').filter({ hasText: 'Heute' })).toHaveAttribute(
      'aria-current',
      'date',
    );
    await expect(page.getByText('Aufbaulager Höfe')).toBeVisible();
    await expect(page.getByText('Nur die Frist nochmals')).toHaveCount(0);
    // the next thing to do is the one action of the view
    await page.getByRole('button', { name: 'Überarbeiten', exact: true }).click();
    await expect(formCard(page, 'form-plan')).toBeVisible();
    await page.getByRole('button', { name: 'Alle Abgaben' }).click();
    await expect(page.getByText('Aufbaulager Höfe')).toBeVisible();
  });

  test('shows the newest version and folds the earlier ones away', async ({ page }) => {
    await mockBackend(page);
    await page.goto('/hof-dashboard#infrastructure');

    const card = formCard(page, 'form-plan');
    await expect(card.getByRole('heading', { name: 'Version 2' })).toBeVisible();
    // the Hof reads the same history as the Ressort: who handed in, who answered what, and when
    const history = card.getByRole('listitem').filter({ hasText: 'Zu überarbeiten' });
    await expect(card.getByText('Verlauf', { exact: true }).first()).toBeVisible();
    await expect(card.getByText(/· Anna Beispiel v\/o Fuchs$/)).toBeVisible();
    await expect(
      history.getByText(/20\.09\.2026, \d\d:\d\d · Sara Keller v\/o Biber/),
    ).toBeVisible();
    // what is to be changed is said once, above the form
    await expect(card.getByText('Die Statik fehlt noch.')).toHaveCount(1);
    await expect(card.getByText('Zweiter Entwurf')).toBeVisible();
    const file = card.getByRole('link', { name: /Hofplan\.pdf/ });
    await expect(file).toHaveAttribute('href', '/api/form-file/file-1');
    await expect(file).toContainText('PDF · 240 kB');
    // a revision asked for makes handing in the new version the card's main action
    await expect(card.getByRole('button', { name: 'Überarbeiten', exact: true })).toBeVisible();

    const earlier = card.getByRole('button', { name: 'Frühere Versionen (1)' });
    await expect(earlier).toHaveAttribute('aria-expanded', 'false');
    await expect(card.getByText('Erste Skizze')).toHaveCount(0);
    await earlier.click();
    await expect(earlier).toHaveAttribute('aria-expanded', 'true');
    await expect(card.getByRole('heading', { name: 'Version 1' })).toBeVisible();
    await expect(card.getByText('Erste Skizze')).toBeVisible();
    await expect(card.getByText('In Prüfung')).toBeVisible();

    await chooseForm(page, 'Materialbestellung');
    const order = formCard(page, 'form-order');
    await expect(order.getByText('Seile', { exact: true })).toBeVisible();
    await expect(order.getByRole('listitem').filter({ hasText: 'Bindestrick' })).toHaveText(
      /Bindestrick\s*4/,
    );
    await expect(order.getByRole('listitem').filter({ hasText: 'Handbeil' })).toHaveText(
      /Handbeil\s*2/,
    );
  });

  test('hands a form in with the Hof filled in', async ({ page }) => {
    const dashboards = { [HOF_NORD.id]: DASHBOARD };
    const backend = await mockBackend(page, {
      dashboards,
      // what the reload after it finds
      onSubmission: () => {
        dashboards[HOF_NORD.id] = dashboardOf(HOF_NORD, [
          PLAN,
          {
            ...TENT,
            entries: [
              entry('tent-1', {
                withdrawable: true,
                answers: [{ field: 'zeltname', label: 'Zeltname', kind: 'text', text: 'Jurte' }],
              }),
            ],
          },
          PROGRAM,
          ORDER,
        ]);
      },
    });
    await page.goto('/hof-dashboard#infrastructure');

    // the revision asked for is shown first; the tent is a pick from the list
    await expect(formCard(page, 'form-plan')).toBeVisible();
    await expect(formCard(page, 'form-tent')).toBeHidden();
    await chooseForm(page, 'Schlafzelt');
    const card = formCard(page, 'form-tent');
    await expect(card.getByLabel('Zeltname')).toBeVisible();
    // the dashboard answers which Hof it is
    await expect(card.getByText('Dein Hof')).toHaveCount(0);

    const loadsBefore = backend.loads(HOF_NORD.id);
    await card.getByLabel('Zeltname').fill('Jurte');
    await card.getByRole('button', { name: 'Einreichen' }).click();

    await expect.poll(() => backend.submissions).toHaveLength(1);
    expect(backend.submissions[0]?.form).toBe('form-tent');
    expect(backend.submissions[0]?.submissionData).toEqual(
      expect.arrayContaining([
        { field: 'hof', value: 'hof-nord' },
        { field: 'zeltname', value: 'Jurte' },
      ]),
    );
    await expect(card.getByLabel('Zeltname')).toHaveCount(0);
    // it says so and offers what is open next
    await expect(card.getByRole('status')).toContainText('Eingereicht');
    await expect(card.getByRole('button', { name: 'Weiter mit Hofplan' })).toBeVisible();
    await expect.poll(() => backend.loads(HOF_NORD.id)).toBeGreaterThan(loadsBefore);
    await expect(card.getByRole('heading', { name: 'Deine Abgabe' })).toBeVisible();
    await expect(card.getByText('Jurte')).toBeVisible();
  });

  test('changes the order starting from the last one', async ({ page }) => {
    const backend = await mockBackend(page);
    await page.goto('/hof-dashboard#material');

    const card = formCard(page, 'form-order');
    await card.getByRole('button', { name: 'Bestellung anpassen' }).click();
    const rope = card.getByLabel('Bindestrick', { exact: true });
    await expect(rope).toHaveValue('4');
    await expect(card.getByLabel('Handbeil', { exact: true })).toHaveValue('2');

    // kept as typed and flagged, not read as 2 or 25
    await rope.fill('2.5');
    await expect(rope).toHaveAttribute('aria-invalid', 'true');
    await expect(rope).toHaveAccessibleDescription(/Eine ganze Zahl von 0 bis/);
    await card.getByRole('button', { name: 'Einreichen' }).click();
    await expect(card.getByText('Bitte korrigiere die markierten Mengen.')).toBeVisible();
    // what holds the submission back has had time to let it through
    await page.waitForTimeout(500);
    expect(backend.submissions).toHaveLength(0);

    await rope.fill('7');
    await expect(rope).toHaveAttribute('aria-invalid', 'false');
    await card.getByRole('button', { name: 'Einreichen' }).click();
    await expect.poll(() => backend.submissions).toHaveLength(1);
    const material = backend.submissions[0]?.submissionData.find(
      ({ field }) => field === 'material',
    );
    expect(JSON.parse(String(material?.value))).toEqual([
      { id: 'rope', quantity: 7 },
      { id: 'axe', quantity: 2 },
    ]);
  });

  test('takes a submission back after asking in place', async ({ page }) => {
    let dialogs = 0;
    page.on('dialog', (dialog) => {
      dialogs += 1;
      void dialog.dismiss();
    });
    const backend = await mockBackend(page);
    await page.goto('/hof-dashboard#program');

    const card = formCard(page, 'form-program');
    const withdraw = card.getByRole('button', { name: 'Zurückziehen' });
    await withdraw.click();
    await expect(card.getByText('Diese Abgabe mit ihren Dateien löschen?')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await card.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(card.getByText('Diese Abgabe mit ihren Dateien löschen?')).toHaveCount(0);
    await expect(withdraw).toBeVisible();
    await expect(card.getByText('Seilbrücke')).toBeVisible();

    const loadsBefore = backend.loads(HOF_NORD.id);
    await withdraw.click();
    await card.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('Abgabe zurückgezogen')).toBeVisible();
    expect(
      backend.calls.filter(({ procedure }) => procedure === 'hofDashboard.deleteSubmission'),
    ).toEqual([
      {
        procedure: 'hofDashboard.deleteSubmission',
        input: { hofId: 'hof-nord', submissionId: 'program-1' },
      },
    ]);
    await expect.poll(() => backend.loads(HOF_NORD.id)).toBeGreaterThan(loadsBefore);
    expect(dialogs).toBe(0);
  });

  test('says so when the Ressort took the submission up in the meantime', async ({ page }) => {
    await mockBackend(page, { deleteError: LOCKED });
    await page.goto('/hof-dashboard#program');

    const card = formCard(page, 'form-program');
    await card.getByRole('button', { name: 'Zurückziehen' }).click();
    await card.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('Das Ressort hat die Abgabe schon aufgenommen.')).toBeVisible();
    await expect(page.getByText('Abgabe zurückgezogen')).toHaveCount(0);
  });

  test('keeps the data of two Höfe apart', async ({ page }) => {
    const backend = await mockBackend(page, {
      hoefe: [HOF_NORD, HOF_SUED],
      dashboards: {
        [HOF_NORD.id]: DASHBOARD,
        [HOF_SUED.id]: dashboardOf(HOF_SUED, [
          dashboardForm('form-sued', { area: 'program', title: 'Hofspiel Süd' }),
        ]),
      },
    });
    await page.goto('/hof-dashboard');

    await expect(formRow(page, 'Hofplan')).toBeVisible();
    const selector = page.getByRole('combobox', { name: 'Hof' });
    await selector.click();
    await page.getByRole('option', { name: 'Hof Süd' }).click();

    await expect(selector).toHaveText('Hof Süd');
    await expect(formRow(page, 'Hofspiel Süd')).toBeVisible();
    await expect(formRow(page, 'Hofplan')).toHaveCount(0);
    expect(backend.loads(HOF_SUED.id)).toBeGreaterThan(0);

    await selector.click();
    await page.getByRole('option', { name: 'Hof Nord' }).click();
    await expect(formRow(page, 'Hofplan')).toBeVisible();
    await expect(formRow(page, 'Hofspiel Süd')).toHaveCount(0);
  });

  test('explains why a user without a Hof sees no dashboard', async ({ page }) => {
    const backend = await mockBackend(page, { hoefe: [] });
    await page.goto('/hof-dashboard');
    await expect(page.getByText('Du hast keinen Zugriff auf ein Hof-Dashboard.')).toBeVisible();
    // whoever has several accounts signs out right here
    await expect(page.getByRole('button', { name: /Abmelden$/ })).toBeVisible();
    expect(backend.loads(HOF_NORD.id)).toBe(0);
  });

  test('offers nothing to hand in once a form has closed', async ({ page }) => {
    const deadline = inDays(-3);
    await mockBackend(page, {
      dashboards: {
        [HOF_NORD.id]: dashboardOf(HOF_NORD, [{ ...TENT, closed: true, deadline }]),
      },
    });
    await page.goto('/hof-dashboard#infrastructure');

    const card = formCard(page, 'form-tent');
    await expect(
      card.getByText(`Die Abgabe ist seit dem ${swissDate(deadline)} geschlossen.`),
    ).toBeVisible();
    await expect(card.getByRole('button')).toHaveCount(0);
  });

  test('lets a reviewer answer instead of hand in, saved as it is given', async ({ page }) => {
    const backend = await mockBackend(page, {
      dashboards: {
        [HOF_NORD.id]: {
          ...dashboardOf(
            HOF_NORD,
            [PLAN, TENT, PROGRAM, SHIFTS, FINAL_ORDER].map((form) => forReviewer(form)),
          ),
          isReviewer: true,
        },
      },
    });
    const reviews = (): unknown[] =>
      backend.calls
        .filter(({ procedure }) => procedure === 'hofDashboard.updateSubmissionReview')
        .map(({ input }) => input);
    await page.goto('/hof-dashboard#infrastructure');

    // nothing to hand in, whether handed in before or not
    await chooseForm(page, 'Schlafzelt');
    const tent = formCard(page, 'form-tent');
    await expect(tent.getByText('Noch nichts abgegeben', { exact: true })).toBeVisible();
    await expect(tent.getByRole('button')).toHaveCount(0);

    // the Ressort's answer so far, and the way back to plain handed in
    await chooseForm(page, 'Hofplan');
    const plan = formCard(page, 'form-plan');
    await plan.getByRole('button', { name: 'Antwort ändern' }).first().click();
    await expect(plan.getByRole('button', { name: 'Neue Version abgeben' })).toHaveCount(0);
    await expect(plan.getByRole('radio', { name: 'Zu überarbeiten' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // who changed what, and when, open in the history
    await expect(plan.getByText(/20\.09\.2026, \d\d:\d\d · Sara Keller v\/o Biber/)).toBeVisible();
    await expect(plan.getByText('«Die Statik fehlt noch.»')).toBeVisible();
    // no save button: a status is saved the moment it is chosen
    await expect(plan.getByRole('button', { name: 'Speichern' })).toHaveCount(0);
    await plan.getByRole('radio', { name: 'Eingereicht' }).click();
    await expect.poll(reviews).toHaveLength(1);
    // a status alone leaves the comment as it is
    expect(reviews()[0]).toEqual({ hofId: 'hof-nord', submissionId: 'plan-2', final: false });
    // no status of the Ressort: back to plain handed in
    expect((reviews()[0] as { status?: unknown }).status).toBeUndefined();

    // the version that counts can be made the last one, saved the moment it is ticked
    const final = plan.getByRole('checkbox', { name: /^Definitiv: keine weiteren Versionen/ });
    await expect(final).not.toBeChecked();
    await final.check();
    await expect.poll(reviews).toHaveLength(2);
    expect(reviews()[1]).toEqual({ hofId: 'hof-nord', submissionId: 'plan-2', final: true });
    // an earlier version is not the one to mark
    await plan.getByRole('button', { name: 'Frühere Versionen (1)' }).click();
    await expect(plan.getByRole('heading', { name: 'Version 1' })).toBeVisible();
    await expect(plan.getByRole('checkbox')).toHaveCount(1);

    // each entry stands on its own: none is the last one
    await chooseForm(page, 'Schichteinsätze');
    const shifts = formCard(page, 'form-shifts');
    // what waits is answered as in the inbox, the rest is a step further
    await expect(shifts.getByRole('button', { name: 'Freigeben', exact: true })).toBeVisible();
    await shifts.getByRole('button', { name: 'Weitere Optionen' }).click();
    await expect(shifts.getByRole('radio', { name: 'Eingereicht' }).first()).toBeVisible();
    await expect(shifts.getByRole('checkbox')).toHaveCount(0);
    await chooseForm(page, 'Hofprogramm');
    const program = formCard(page, 'form-program');
    await expect(program.getByRole('button', { name: /abgeben/ })).toHaveCount(0);
    await expect(program.getByRole('button', { name: 'Zurückziehen' })).toHaveCount(0);
    const loadsBefore = backend.loads(HOF_NORD.id);
    await program.getByRole('button', { name: 'Weitere Optionen' }).click();
    // accepting is the approval the form builder knows
    await program.getByRole('radio', { name: 'Freigegeben' }).click();
    await expect.poll(reviews).toHaveLength(3);
    expect(reviews()[2]).toEqual({
      hofId: 'hof-nord',
      submissionId: 'program-1',
      status: 'accepted',
      final: false,
    });
    // the pill beside the title says so, no toast
    await expect(program.getByText('Gespeichert', { exact: true })).toBeVisible();
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
    await expect.poll(() => backend.loads(HOF_NORD.id)).toBeGreaterThan(loadsBefore);

    // a comment is sent as a whole, never saved while it is typed
    const comments = (): unknown[] =>
      backend.calls
        .filter(({ procedure }) => procedure === 'hofDashboard.addSubmissionComment')
        .map(({ input }) => input);
    const send = program.getByRole('button', { name: 'Kommentar senden' });
    await expect(send).toBeDisabled();
    await program.getByLabel('Kommentar an den Hof').pressSequentially('Danke, passt so.');
    await page.waitForTimeout(1200);
    expect(comments()).toHaveLength(0);
    await send.click();
    await expect
      .poll(comments)
      .toEqual([{ hofId: 'hof-nord', submissionId: 'program-1', comment: 'Danke, passt so.' }]);
    // the box is empty again for the next one
    await expect(program.getByLabel('Kommentar an den Hof')).toHaveValue('');
    expect(reviews()).toHaveLength(3);

    // an order accepted and marked final reads so, in the answer and in the history
    await chooseForm(page, 'Materialbestellung');
    const order = formCard(page, 'form-order');
    await order.getByRole('button', { name: 'Antwort ändern' }).click();
    await expect(order.getByRole('radio', { name: 'Freigegeben' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(
      order.getByRole('checkbox', { name: /^Definitiv: keine weiteren Versionen/ }),
    ).toBeChecked();
    await expect(order.getByText('Freigegeben · definitiv')).toBeVisible();
    await expect(order.getByText('«Bestellung übernommen.»')).toBeVisible();
  });

  test("names the Hof's responsible people from Cevi.DB under its name", async ({ page }) => {
    await mockBackend(page);
    await page.goto('/hof-dashboard');

    const anna = page.getByRole('link', { name: 'Anna Beispiel v/o Fuchs' });
    await expect(anna).toHaveAttribute('href', 'mailto:anna@example.com');
    // known by address only, until they sign in once
    await expect(page.getByRole('link', { name: 'bau@hof-nord.example.com' })).toHaveAttribute(
      'href',
      'mailto:bau@hof-nord.example.com',
    );

    // under the Hof's name, so whom to ask stays the same in every section
    await formRow(page, 'Hofplan').click();
    await expect(anna).toBeVisible();
  });

  test('says so when Cevi.DB names nobody responsible for the Hof', async ({ page }) => {
    await mockBackend(page, {
      dashboards: { [HOF_NORD.id]: { ...DASHBOARD, responsible: [] } },
    });
    await page.goto('/hof-dashboard');
    await expect(
      page
        .getByText('In der Cevi.DB ist für diesen Hof noch keine Adressverwaltung eingetragen.')
        .filter({ visible: true }),
    ).toBeVisible();
  });

  test('offers no further version once the Ressort marked the order final', async ({ page }) => {
    await mockBackend(page, {
      dashboards: { [HOF_NORD.id]: dashboardOf(HOF_NORD, [PLAN, FINAL_ORDER]) },
    });
    await page.goto('/hof-dashboard#material');

    const order = formCard(page, 'form-order');
    await expect(
      order.getByText(
        'Das Ressort hat diese Version als definitiv markiert. Änderungen laufen über das Ressort.',
      ),
    ).toBeVisible();
    await expect(order.getByText('Bestellung übernommen.')).toBeVisible();
    await expect(order.getByRole('button')).toHaveCount(0);
    // nothing left open of it
    await expect(
      page
        .getByRole('navigation', { name: 'Abgaben' })
        .getByRole('button', { name: /^Materialbestellung/ }),
    ).toContainText('Freigegeben');
  });
});
