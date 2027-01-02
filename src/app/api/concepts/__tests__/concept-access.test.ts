import { POST as openGuestLink } from '@/app/api/concepts/[slug]/guest/route';
import { GET as getPicture } from '@/app/api/concepts/[slug]/images/[key]/route';
import { GET as getPdf } from '@/app/api/concepts/[slug]/pdf/route';
import { syncConceptItems } from '@/features/concepts/api/concept-items';
import { readConceptRequest } from '@/features/concepts/api/concept-request';
import { conceptRouter } from '@/features/concepts/api/concept-router';
import { recordPageChange } from '@/features/concepts/api/concept-text-changes';
import { createGuestToken, guestCookieName } from '@/features/concepts/api/guest-token';
import { loadConceptPage } from '@/features/concepts/api/load-concept-page';
import {
  createInMemoryPayload,
  createInMemoryRedis,
  DuplicateKeyError,
} from '@/features/concepts/test-support/in-memory-payload';
import type { ConceptFeedback } from '@/features/concepts/types';
import { stopText } from '@/features/concepts/utils/history-text';
import type { ConceptPage } from '@/features/payload-cms/payload-types';
import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';
import { generatePreviewToken, getPreviewTokenId } from '@/utils/preview-token';
import type { NextRequest } from 'next/server';

const mockStore = createInMemoryPayload();
const mockRedis = createInMemoryRedis();
const mockCookies = new Map<string, string>();
let mockUser: { uuid: string; name: string; group_ids: number[] } | undefined;
const mockRenderPdf = jest.fn<Promise<Buffer>, [{ feedback?: ConceptFeedback; locale: string }]>();
const mockEnvironment = {
  FEATURE_ENABLE_CONCEPT_PAGES: true,
  APP_HOST_URL: 'https://app.test',
  NEXTAUTH_SECRET: 'secret',
  PAYLOAD_SECRET: 'secret',
  JWT_SECRET: 'secret',
  CEVIDB_GROUP_FULL_ADMIN: [1],
  CEVIDB_GROUP_MATERIAL_TEAM: [2],
  CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [3],
  CEVIDB_GROUP_WEB_CORE_TEAM: [4],
  CEVIDB_GROUP_TRANSLATION_TEAM: [],
  CEVIDB_GROUP_PROGRAM_TEAM: [],
  BILLING_ADMIN_GROUP_ID: [],
  CEVIDB_GROUP_REGION_MANAGERS: [],
  CEVIDB_GROUP_EMERGENCY_CENTER: [],
  CEVIDB_GROUP_SAFETY_TEAM: [],
  CEVIDB_GROUP_INTERNATIONAL_TEAM: [5],
  CEVIDB_GROUP_LOGISTICS_TEAM: [6],
  CEVIDB_GROUP_LVZ: [],
  CEVIDB_GROUP_HELPER_POOL: [],
};

jest.mock('payload', () => ({
  getPayload: (): unknown => Promise.resolve(mockStore.payload),
  get ValidationError(): unknown {
    return DuplicateKeyError;
  },
}));
jest.mock('server-only', () => ({}));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): unknown {
    return mockEnvironment;
  },
}));
jest.mock('next/headers', () => ({
  cookies: (): unknown =>
    Promise.resolve({
      get: (name: string): unknown => {
        const value = mockCookies.get(name);
        return value === undefined ? undefined : { value };
      },
      set: (name: string, value: string): unknown => mockCookies.set(name, value),
    }),
}));
jest.mock('@/utils/auth', () => ({
  auth: (): unknown =>
    Promise.resolve(
      mockUser === undefined
        ? null
        : { user: { ...mockUser, email: 'person@app.test', nickname: '' } },
    ),
}));
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (key: string, value: string): unknown => mockRedis.set(key, value),
    eval: (script: string, count: number, key: string, value: string): unknown =>
      mockRedis.eval(script, count, key, value),
  },
}));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/prisma/client', () => ({ Prisma: {} }));
jest.mock('@/lib/s3', () => ({}));
jest.mock('@/lib/presigned-urls', () => ({}));
jest.mock('@/lib/cevi-qr-code', () => ({
  fetchCeviQrCodeSvg: (): unknown => Promise.reject(new Error('offline')),
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: (): unknown => Promise.resolve('en'),
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): unknown => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
}));
jest.mock('@/features/concepts/api/render-concept-pdf', () => ({
  renderConceptPdf: (input: { feedback?: ConceptFeedback; locale: string }): unknown =>
    mockRenderPdf(input),
}));
jest.mock('@/features/concepts/api/concept-pictures', () => ({
  findConceptPicture: (_payload: unknown, _pageId: string, key: string): unknown =>
    Promise.resolve({ id: key }),
  loadPictureDimensions: (): unknown => Promise.resolve({ start: { width: 390, height: 800 } }),
  isAnimated: (): boolean => false,
  pictureFilename: ({ id }: { id: string }): unknown => `${id}.webp`,
  readPictureFile: (): unknown => Promise.resolve({ body: 'picture', contentType: 'image/webp' }),
}));

const createCaller = createCallerFactory(conceptRouter);

const anna = { uuid: 'anna', name: 'Anna Muster v/o Luchs', group_ids: [2] };
const reviewer = { uuid: 'reviewer', name: 'Beat Beispiel v/o Fuchs', group_ids: [3] };
const admin = { uuid: 'admin', name: 'Carla Beispiel', group_ids: [1] };
const outsider = { uuid: 'outsider', name: 'Dora Beispiel', group_ids: [4, 99] };
const guestName = { firstName: 'Emil', lastName: 'Gastmann', ceviName: '' };

const TOPICS = [
  {
    key: 'ausleihe',
    markdown: `## Ausleihe

![Die Übersicht](bild:start)
![Das Detail](bild:detail)

:::frage{#dauer}
Wie lange?
:::

:::frage{#kosten}
Wer bezahlt?
:::

:::aufgabe{#bestand}
Bestand zählen
:::`,
  },
];

const DAY_MS = 86_400_000;

const addPage = async (slug: string, more: Record<string, unknown> = {}): Promise<string> => {
  const page = mockStore.add('concept-pages', {
    slug,
    title: slug,
    topics: TOPICS,
    audience: ['material-team', 'hof-dashboard-reviewer'],
    _status: 'published',
    publishedAt: '2026-12-01T10:00:00.000Z',
    ...more,
  });
  if (page['_status'] === 'published') {
    await syncConceptItems(mockStore.payload, page);
  }
  return page.id;
};

const addLink = (page: string, more: Record<string, unknown> = {}): string => {
  const { token, tokenHash } = createGuestToken();
  mockStore.add('concept-guest-links', {
    page,
    label: 'Samariterverein',
    tokenHash,
    showAnswers: true,
    expiresAt: new Date(Date.now() + DAY_MS).toISOString(),
    ...more,
  });
  return token;
};

/** Opens a guest link, by default in a browser without a login. */
const open = async (slug: string, token: string, user?: typeof mockUser): Promise<number> => {
  mockUser = user;
  const request = new Request(`https://app.test/api/concepts/${slug}/guest`, {
    method: 'POST',
    headers: { origin: 'https://app.test' },
    body: JSON.stringify({ token }),
  });
  const { status } = await openGuestLink(request, { params: Promise.resolve({ slug }) });
  return status;
};

const as = (user?: typeof mockUser): ReturnType<typeof createCaller> => {
  mockUser = user;
  return createCaller({ user, locale: 'de', prisma: {} } as unknown as Context);
};

const urlRequest = (path: string): NextRequest =>
  ({
    nextUrl: new URL(path, 'https://app.test'),
    headers: new Headers(),
  }) as unknown as NextRequest;
const pdfStatus = async (slug = 'material'): Promise<number> => {
  const { status } = await getPdf(urlRequest('/pdf'), { params: Promise.resolve({ slug }) });
  return status;
};
const pictureStatus = async (key = 'start', slug = 'material'): Promise<number> => {
  const { status } = await getPicture(urlRequest('/bild'), {
    params: Promise.resolve({ slug, key }),
  });
  return status;
};

const hasAccess = async (slug: string, wantsDraft = false): Promise<boolean> => {
  const { access } = await readConceptRequest(slug, { wantsDraft });
  return access !== undefined;
};

const question = (key: string): { kind: 'question'; key: string } => ({ kind: 'question', key });

let pageId: string;

beforeEach(async () => {
  mockStore.clear();
  mockRedis.clear();
  mockCookies.clear();
  mockUser = undefined;
  mockEnvironment.FEATURE_ENABLE_CONCEPT_PAGES = true;
  mockRenderPdf.mockReset().mockResolvedValue(Buffer.from('%PDF'));
  pageId = await addPage('material');
});

const reads = async (user: typeof mockUser): Promise<unknown[]> => {
  const caller = as(user);
  return [
    await hasAccess('material'),
    await caller.getFeedback({ slug: 'material' }).then(
      () => 200,
      (error: unknown) => (error as { code: string }).code,
    ),
    await pictureStatus(),
    await pdfStatus(),
  ];
};

describe('who sees a concept page', () => {
  it.each([
    ['the Ressort', anna],
    ['a Hof-Dashboard reviewer', reviewer],
    ['a full admin no page names', admin],
  ])('opens the page, its answers, pictures and PDF to %s', async (_, user) => {
    await expect(reads(user)).resolves.toEqual([true, 200, 200, 200]);
  });

  it.each([
    ['somebody with other roles', outsider],
    ['somebody without a login', undefined],
  ])('gives %s none of them', async (_, user) => {
    await expect(reads(user)).resolves.toEqual([false, 'FORBIDDEN', 404, 404]);
  });

  it('opens the pages shared with the Ressort International to it, and no other', async () => {
    await addPage('international', { audience: ['international-team'] });
    mockUser = { uuid: 'international', name: 'Finn Beispiel', group_ids: [5] };
    await expect(hasAccess('international')).resolves.toBe(true);
    await expect(hasAccess('material')).resolves.toBe(false);
  });

  it('opens the pages shared with the Ressort Logistik to it, and no other', async () => {
    await addPage('logistik', { audience: ['logistics-team'] });
    await addPage('international', { audience: ['international-team'] });
    mockUser = { uuid: 'logistics', name: 'Lena Beispiel', group_ids: [6] };
    await expect(hasAccess('logistik')).resolves.toBe(true);
    await expect(hasAccess('international')).resolves.toBe(false);
    await expect(hasAccess('material')).resolves.toBe(false);
  });

  it('is closed to everybody while the feature is off', async () => {
    mockEnvironment.FEATURE_ENABLE_CONCEPT_PAGES = false;
    await expect(reads(admin)).resolves.toEqual([false, 'FORBIDDEN', 404, 404]);
  });

  it('shows a page that was never published to a full admin alone, in the preview', async () => {
    await addPage('entwurf', { _status: 'draft' });
    mockUser = anna;
    expect(await hasAccess('entwurf', true)).toBe(false);
    mockUser = admin;
    expect(await hasAccess('entwurf')).toBe(false);
    expect(await hasAccess('entwurf', true)).toBe(true);
  });

  it('keeps a picture that is only in a draft from everybody but full admins', async () => {
    mockUser = anna;
    await expect(pictureStatus('neu')).resolves.toBe(404);
    mockUser = admin;
    await expect(pictureStatus('neu')).resolves.toBe(200);
  });
});

describe('answers, comments and ticks', () => {
  it('keeps every one of several answers sent at once', async () => {
    await Promise.all(
      [anna, reviewer, admin].map((user) =>
        as(user).createEntry({ slug: 'material', target: question('dauer'), text: user.name }),
      ),
    );
    const { questions } = await as(anna).getFeedback({ slug: 'material' });
    expect(questions[0]).toMatchObject({ number: 1, state: 'answered' });
    expect(questions[0]?.entries.map(({ by }) => by).toSorted()).toEqual([
      anna.name,
      reviewer.name,
      admin.name,
    ]);
  });

  it('gives comments placed at once numbers of their own', async () => {
    await Promise.all(
      [anna, reviewer, admin].map((user, index) =>
        as(user).createEntry({
          slug: 'material',
          // one number is one comment on the page, whichever picture it is on
          target: { kind: 'spot', picture: index === 0 ? 'detail' : 'start', x: 10 * index, y: 20 },
          text: 'Hier',
        }),
      ),
    );
    const { pins } = await as(anna).getFeedback({ slug: 'material' });
    expect(pins.map(({ number }) => number)).toEqual([1, 2, 3]);
    expect(new Set(pins.map(({ picture }) => picture)).size).toBe(2);
  });

  it('keeps a comment on a passage when its words are changed', async () => {
    const slug = 'material';
    const target = {
      kind: 'passage',
      place: 'ausleihe',
      quote: 'Die Übersicht',
      before: '',
    } as const;
    await as(anna).createEntry({
      slug,
      target: { kind: 'spot', picture: 'start', x: 1, y: 1 },
      text: 'Hier',
    });
    const { passages, pins } = await as(reviewer).createEntry({ slug, target, text: 'Welche?' });
    expect(pins).toHaveLength(1);
    // one row of numbers for the comments on pictures and on the text
    expect(passages[0]).toMatchObject({
      number: 2,
      place: 'ausleihe',
      quote: 'Die Übersicht',
      isChanged: false,
      entries: [{ text: 'Welche?' }],
    });

    await mockStore.payload.update({
      collection: 'concept-pages',
      id: pageId,
      data: {
        topics: TOPICS.map((topic) => ({
          ...topic,
          markdown: topic.markdown.replace('Die Übersicht', 'Die Startseite'),
        })),
      },
    });
    const changed = await as(anna).getFeedback({ slug });
    expect(changed.passages[0]).toMatchObject({ quote: 'Die Übersicht', isChanged: true });
    // others can still reply to it
    const id = passages[0]?.id ?? '';
    const replied = await as(anna).createEntry({ slug, target: { kind: 'pin', id }, text: 'Die' });
    expect(replied.passages[0]?.entries).toHaveLength(2);
  });

  it.each([
    ['words the page does not say', { place: 'ausleihe', quote: 'Alles ist gratis' }],
    ['a topic the page does not have', { place: 'kueche', quote: 'Die Übersicht' }],
  ])('takes no comment on %s', async (_, passage) => {
    const target = { kind: 'passage', before: '', ...passage } as const;
    await expect(
      as(anna).createEntry({ slug: 'material', target, text: 'Stimmt' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('lets people change and delete their own entries alone', async () => {
    const slug = 'material';
    const { questions } = await as(anna).createEntry({
      slug,
      target: question('dauer'),
      text: 'Zwei Tage',
    });
    const id = questions[0]?.entries[0]?.id ?? '';
    // not even a full admin puts words into somebody's mouth
    for (const user of [reviewer, admin]) {
      await expect(as(user).updateEntry({ slug, id, text: 'Nie' })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(as(user).deleteEntry({ slug, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    const changed = await as(anna).updateEntry({ slug, id, text: 'Drei Tage' });
    expect(changed.questions[0]?.entries[0]).toMatchObject({ text: 'Drei Tage', isEdited: true });
    const deleted = await as(anna).deleteEntry({ slug, id });
    expect(deleted.questions[0]).toMatchObject({ state: 'open', entries: [] });
  });

  it('shares one tick per task, which anybody of the page may take back', async () => {
    const target = { kind: 'task', key: 'bestand' } as const;
    await as(anna).setItemClosed({ slug: 'material', target, isClosed: true });
    // the second of two people who tick at once changes nothing
    const ticked = await as(reviewer).setItemClosed({ slug: 'material', target, isClosed: true });
    expect(ticked.tasks[0]?.done?.by).toBe(anna.name);
    const reopened = await as(reviewer).setItemClosed({
      slug: 'material',
      target,
      isClosed: false,
    });
    expect(reopened.tasks[0]?.done).toBeUndefined();
  });

  it('lets full admins alone settle a question, which then takes no more answers', async () => {
    const slug = 'material';
    const target = question('dauer');
    await expect(as(anna).setItemClosed({ slug, target, isClosed: true })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const { questions } = await as(admin).setItemClosed({ slug, target, isClosed: true });
    expect(questions[0]?.state).toBe('closed');
    await expect(as(anna).createEntry({ slug, target, text: 'Noch etwas' })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await as(admin).setItemClosed({ slug, target, isClosed: false });
    await expect(as(anna).createEntry({ slug, target, text: 'Jetzt' })).resolves.toBeDefined();
  });
});

describe('guest links', () => {
  const slug = 'material';
  const answer = (text: string, user?: typeof mockUser): Promise<ConceptFeedback> =>
    as(user).createEntry({
      slug,
      target: question('dauer'),
      text,
      ...(user === undefined ? { guest: guestName } : {}),
    });

  it('lets a guest read and answer under their name, marked as a guest', async () => {
    await answer('Zwei Tage', anna);
    await expect(open(slug, addLink(pageId))).resolves.toBe(201);
    const { questions } = await answer('Eine Woche');
    expect(questions[0]?.entries).toMatchObject([
      { by: anna.name, isGuest: false, isOwn: false },
      { by: 'Emil Gastmann', isGuest: true, isOwn: true },
    ]);
    await expect(pdfStatus()).resolves.toBe(200);
    await expect(pictureStatus()).resolves.toBe(200);
  });

  it('asks a guest for the first and last name', async () => {
    await open(slug, addLink(pageId));
    const send = (guest?: typeof guestName): Promise<unknown> =>
      as().createEntry({ slug, target: question('dauer'), text: 'Hallo', guest });
    await expect(send()).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(send({ ...guestName, lastName: ' \u200B ' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  it.each([
    ['an expired link', { expiresAt: new Date(Date.now() - 1000).toISOString() }],
    ['a revoked link', { revokedAt: new Date().toISOString() }],
  ])('does not open with %s', async (_, state) => {
    await expect(open(slug, addLink(pageId, state))).resolves.toBe(404);
    expect(mockCookies.size).toBe(0);
  });

  it('does not open with a changed secret, nor with one for another page', async () => {
    const token = addLink(pageId);
    const changed = `${token.startsWith('A') ? 'B' : 'A'}${token.slice(1)}`;
    await expect(open(slug, changed)).resolves.toBe(404);
    const otherId = await addPage('sicherheit');
    await expect(open('sicherheit', token)).resolves.toBe(404);

    // nor when somebody moves the cookie over
    await open(slug, token);
    mockCookies.set(guestCookieName(otherId), mockCookies.get(guestCookieName(pageId)) ?? '');
    await expect(as().getFeedback({ slug: 'sicherheit' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('ends at once when the link is revoked or runs out, and keeps what was written', async () => {
    await open(slug, addLink(pageId));
    await answer('Eine Woche');
    const [link] = mockStore.rows('concept-guest-links');
    await mockStore.payload.update({
      collection: 'concept-guest-links',
      id: link?.id ?? '',
      data: { revokedAt: new Date().toISOString() },
    });
    await expect(answer('Noch etwas')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(pdfStatus()).resolves.toBe(404);
    await expect(pictureStatus()).resolves.toBe(404);
    const { questions } = await as(anna).getFeedback({ slug });
    expect(questions[0]?.entries).toHaveLength(1);
  });

  it('is no preview token, and a preview token is no guest link', async () => {
    expect(getPreviewTokenId(addLink(pageId))).toBeUndefined();
    const previewToken = await generatePreviewToken(pageId);
    expect(getPreviewTokenId(previewToken)).toBe(pageId);
    await expect(open(slug, previewToken)).resolves.toBe(404);
  });

  it('shows a guest no draft, whatever they ask for', async () => {
    await open(slug, addLink(pageId));
    await mockStore.payload.update({
      collection: 'concept-pages',
      id: pageId,
      draft: true,
      data: { title: 'Geheimer Entwurf' },
    });
    const { access } = await readConceptRequest(slug, { wantsDraft: true });
    expect(access?.page.title).toBe('material');
  });

  it('lets a guest neither tick nor settle, nor touch what another guest wrote', async () => {
    const token = addLink(pageId);
    await open(slug, token);
    const { questions } = await answer('Vom ersten Gast');
    const id = questions[0]?.entries[0]?.id ?? '';
    for (const target of [question('dauer'), { kind: 'task', key: 'bestand' } as const]) {
      await expect(as().setItemClosed({ slug, target, isClosed: true })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    }

    // the same link in another browser is another guest
    mockCookies.clear();
    await open(slug, token);
    await expect(as().updateEntry({ slug, id, text: 'Falsch' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(as().deleteEntry({ slug, id })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('keeps somebody of the Ressort who they are when they open a link', async () => {
    const token = addLink(pageId);
    await expect(open(slug, token, anna)).resolves.toBe(204);
    const { questions } = await answer('Ich bin es', anna);
    expect(questions[0]?.entries[0]).toMatchObject({ by: anna.name, isGuest: false });
  });

  it('limits how much a guest writes', async () => {
    await open(slug, addLink(pageId));
    for (let count = 0; count < 15; count += 1) await answer('Hallo');
    await expect(answer('Hallo')).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
  });

  it('shows the page and the PDF in German to somebody who uses the app in English', async () => {
    await open(slug, addLink(pageId));
    const { access, payload } = await readConceptRequest(slug);
    if (access === undefined) throw new Error('The guest should see the page');
    const page = await loadConceptPage(payload, access, { user: undefined, isPreview: false });
    await pdfStatus();
    expect(page.locale).toBe('de');
    expect(mockRenderPdf.mock.lastCall?.[0].locale).toBe('de');
  });

  it('leaves the answers of the others out of everything when the link hides them', async () => {
    await answer('Zwei Tage', anna);
    const { pins } = await as(reviewer).createEntry({
      slug,
      target: { kind: 'spot', picture: 'start', x: 1, y: 1 },
      text: 'Knopf fehlt',
    });
    await as(reviewer).createEntry({
      slug,
      target: { kind: 'passage', place: 'ausleihe', quote: 'Das Detail', before: '' },
      text: 'Welches Detail',
    });
    const task = { kind: 'task', key: 'bestand' } as const;
    await as(anna).setItemClosed({ slug, target: task, isClosed: true });

    await open(slug, addLink(pageId, { showAnswers: false }));
    const feedback = await answer('Eine Woche');
    const { access, payload } = await readConceptRequest(slug);
    if (access === undefined) throw new Error('The guest should see the page');
    const page = await loadConceptPage(payload, access, { user: undefined, isPreview: false });
    await pdfStatus();
    const pdf = mockRenderPdf.mock.lastCall?.[0].feedback;

    for (const output of [feedback, page, pdf]) {
      const text = JSON.stringify(output);
      expect(text).toContain('Eine Woche');
      for (const hidden of [
        'Zwei Tage',
        'Knopf fehlt',
        'Welches Detail',
        'Luchs',
        'Fuchs',
        pins[0]?.id ?? '?',
      ]) {
        expect(text).not.toContain(hidden);
      }
    }
    // done is told, by whom is not
    expect(feedback.tasks[0]?.done).not.toHaveProperty('by');
    // nor does a comment of somebody else answer to its id
    await expect(
      as().createEntry({
        slug,
        target: { kind: 'pin', id: pins[0]?.id ?? '' },
        text: 'Finde ich auch',
        guest: guestName,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('the numbers of the questions', () => {
  it('follow the page without a gap, and the answers stay with their question', async () => {
    await as(anna).createEntry({ slug: 'material', target: question('kosten'), text: 'Der Hof' });
    await as(anna).createEntry({ slug: 'material', target: question('dauer'), text: 'Eine Woche' });
    const before = await as(anna).getFeedback({ slug: 'material' });
    expect(before.questions.find(({ key }) => key === 'kosten')?.number).toBe(2);

    const topics = [
      {
        key: 'ausleihe',
        markdown:
          '## Ausleihe\n\n:::frage{#dauer archiviert}\nWie lange?\n:::\n\n:::frage{#kosten}\nWer bezahlt?\n:::\n\n:::frage{#neu}\nNeu?\n:::',
      },
    ];
    await mockStore.payload.update({
      collection: 'concept-pages',
      id: pageId,
      data: { topics },
    });
    await syncConceptItems(mockStore.payload, { id: pageId, topics });
    const { questions } = await as(anna).getFeedback({ slug: 'material' });
    expect(questions.map(({ key, number }) => [key, number])).toEqual([
      ['kosten', 1],
      ['neu', 2],
    ]);
    expect(questions[0]?.entries.map(({ text }) => text)).toEqual(['Der Hof']);

    const { stops } = await as(anna).getHistory({ slug: 'material' });
    const answered = stops.filter(({ event }) => event === 'answered');
    expect(answered.map((stop) => stopText(stop, 'de'))).toEqual([
      expect.stringContaining('hat Frage 1 beantwortet'),
      expect.stringContaining('hat Frage (nicht mehr auf der Seite) beantwortet'),
    ]);
  });
});

const textNow = async (user: typeof mockUser = anna): Promise<string | undefined> => {
  const { markdowns } = await as(user).getText({ slug: 'lager' });
  return markdowns['lager'];
};

describe('changing the text of a page', () => {
  const START =
    '## Lager\n\nDer Hof holt das Material.\n\nEr bringt es am Abend.\n\n:::frage{#wer}\nWer?\n:::';
  const lager = { slug: 'lager', topic: 'lager' };
  beforeEach(async () => {
    await addPage('lager', { topics: [{ key: 'lager', markdown: START }] });
  });

  it('brings together what several people write at the same moment', async () => {
    const change = (user: typeof mockUser, from: string, to: string): Promise<unknown> =>
      as(user).updateText({ ...lager, base: START, text: START.replace(from, to) });
    await Promise.all([
      change(anna, 'das Material', 'das Material im Zelt'),
      change(reviewer, 'am Abend', 'am Morgen'),
      change(admin, 'Wer?', 'Wer hilft?'),
    ]);
    const text = await textNow();
    expect(text).toContain('Der Hof holt das Material im Zelt.');
    expect(text).toContain('Er bringt es am Morgen.');
    expect(text).toContain('Wer hilft?');
  });

  it('lets a guest write, under their name, for everybody at once', async () => {
    const page = mockStore.rows('concept-pages').find(({ slug }) => slug === 'lager');
    await open('lager', addLink(page?.id ?? ''));
    const text = START.replace('Hof', 'ganze Hof');
    await expect(as().updateText({ ...lager, base: START, text })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await as().updateText({ ...lager, base: START, text, guest: guestName });
    expect(await textNow()).toBe(text);
    const { textChanges, publishedAt } = await as(anna).getFeedback({ slug: 'lager' });
    expect(textChanges['lager']).toMatchObject({
      by: 'Emil Gastmann',
      isGuest: true,
      isOwn: false,
      isWriting: true,
    });
    expect(publishedAt).not.toBe('2026-12-01T10:00:00.000Z');
  });

  it('keeps names from a guest who does not see others', async () => {
    await as(anna).updateText({ ...lager, base: START, text: START.replace('Hof', 'Hof A') });
    const page = mockStore.rows('concept-pages').find(({ slug }) => slug === 'lager');
    await open('lager', addLink(page?.id ?? '', { showAnswers: false }));
    const { stops } = await as().getHistory({ slug: 'lager' });
    expect(stops.at(-1)).toMatchObject({ event: 'textChanged', topics: [{ key: 'lager' }] });
    expect(JSON.stringify(stops)).not.toContain('Anna');
  });

  it('makes one change of what somebody types in one go, and takes it back on its own', async () => {
    const first = START.replace('Abend', 'späten Abend');
    await as(anna).updateText({ ...lager, base: START, text: first });
    const second = first.replace('späten', 'ganz späten');
    await as(anna).updateText({ ...lager, base: first, text: second });
    await as(reviewer).updateText({
      ...lager,
      base: second,
      text: second.replace('Der Hof', 'Jeder Hof'),
    });
    const { stops } = await as(reviewer).getHistory({ slug: 'lager' });
    expect(stops.map(({ by }) => by)).toEqual([undefined, anna.name, reviewer.name]);

    await as(reviewer).undoTextChange({ slug: 'lager', id: stops[1]?.changes[0]?.id ?? '' });
    expect(await textNow()).toBe(START.replace('Der Hof', 'Jeder Hof'));
  });

  it.each([
    ['takes a question off', START.replace(/:::frage[^]*/, '')],
    ['empties a title', START.replace('Wer?', '')],
    ['adds HTML', START.replace('Material', '<b>Material</b>')],
    ['adds a block', `${START}\n\n:::uns\nNeu\n:::`],
    ['adds a picture', `${START}\n\n![x](bild:start)`],
  ])('refuses a text that %s', async (_, text) => {
    await expect(as(anna).updateText({ ...lager, base: START, text })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(await textNow()).toBe(START);
  });

  it('takes a source with or without an address, and says when the address is wrong', async () => {
    const text = START.replace('das Material', '[Quelle: Regeln, 2](http://example.org)');
    await expect(as(anna).updateText({ ...lager, base: START, text })).rejects.toMatchObject({
      reason: 'badSource',
    });
    expect(await textNow()).toBe(START);
    const without = text.replace('(http://example.org)', '');
    await as(anna).updateText({ ...lager, base: START, text: without });
    const whole = text.replace('http:', 'https:');
    await as(anna).updateText({ ...lager, base: without, text: whole });
    expect(await textNow()).toBe(whole);
  });

  it('is only for full admins once the text is final', async () => {
    const page = mockStore.rows('concept-pages').find(({ slug }) => slug === 'lager');
    Object.assign(page ?? {}, { textLocked: true });
    const change = { ...lager, base: START, text: `${START}\n\nEnde.` };
    expect(await textNow()).toBeUndefined();
    await expect(as(anna).updateText(change)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await as(admin).updateText(change);
    expect(await textNow(admin)).toContain('Ende.');
  });

  it('puts the change into a draft too, which keeps its own', async () => {
    const page = mockStore.rows('concept-pages').find(({ slug }) => slug === 'lager');
    await mockStore.payload.update({
      collection: 'concept-pages',
      id: page?.id ?? '',
      draft: true,
      data: {
        title: 'Neuer Titel',
        topics: [{ key: 'lager', markdown: START.replace('am Abend', 'am Morgen') }],
        _status: 'draft',
      },
    });
    await as(anna).updateText({ ...lager, base: START, text: START.replace('Der', 'Jeder') });
    expect(await textNow()).toContain('Jeder Hof holt das Material.\n\nEr bringt es am Abend.');
    const draft = await as(admin).getText({ slug: 'lager', preview: true });
    expect(draft.title).toBe('Neuer Titel');
    expect(draft.markdowns['lager']).toContain(
      'Jeder Hof holt das Material.\n\nEr bringt es am Morgen.',
    );
  });

  it('is closed to whoever does not see the page', async () => {
    await expect(
      as(outsider).updateText({ ...lager, base: START, text: `${START} x` }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

/** Two things of a test never happen in the same millisecond. */
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 3));

type PastPage = Awaited<ReturnType<ReturnType<typeof as>['getPastPage']>>;

const now = async (): Promise<string> => {
  await tick();
  const at = new Date().toISOString();
  await tick();
  return at;
};
const titles = ({ text }: PastPage): string[] => text.topics.map(({ title }) => title);

describe('the history of a page', () => {
  const slug = 'zelte';
  const [ONE, TWO] = [
    '## Aufbau\n\nWir bauen am Morgen.\n\n:::frage{#wann}\nWann?\n:::',
    '## Abbau\n\nWir räumen auf.\n\n![Der Platz](bild:start)',
  ];
  let id: string;
  beforeEach(async () => {
    id = await addPage(slug, {
      topics: [
        { key: 'aufbau', markdown: ONE },
        { key: 'abbau', markdown: TWO },
      ],
      createdAt: new Date().toISOString(),
    });
    mockStore.add('concept-images', { page: id, key: 'start' });
    // the first visit notes the outline
    await as(anna).getFeedback({ slug });
    await tick();
  });
  const livePage = (): ConceptPage | undefined =>
    mockStore.rows('concept-pages').find((page) => page.id === id) as ConceptPage | undefined;
  const past = (at: string, user: typeof mockUser = anna): Promise<PastPage> =>
    as(user).getPastPage({ slug, at, changes: [] });
  const write = (
    from: string,
    to: string,
    user: typeof mockUser = anna,
    topic = 'aufbau',
  ): Promise<unknown> => as(user).updateText({ slug, topic, base: from, text: to });
  const questionAt = async (
    at: string,
  ): Promise<ConceptFeedback['questions'][number] | undefined> => {
    const { feedback } = await past(at);
    return feedback.questions[0];
  };

  it('shows every state in between, also within one change', async () => {
    const [second, third] = [ONE.replace('Morgen', 'Mittag'), ONE.replace('Morgen', 'Abend')];
    const times = [await now()];
    await write(ONE, second);
    times.push(await now());
    await write(second, third);
    times.push(await now());
    const states = await Promise.all(times.map((at) => past(at)));
    expect(states.map(({ text }) => JSON.stringify(text.topics[0]))).toEqual([
      expect.stringContaining('am Morgen'),
      expect.stringContaining('am Mittag'),
      expect.stringContaining('am Abend'),
    ]);
    const { stops } = await as(anna).getHistory({ slug });
    expect(stops.map(({ event }) => event)).toEqual(['start', 'textChanged']);
  });

  it('keeps what an entry said, when it was closed, and only that one was deleted', async () => {
    const target = { kind: 'question', key: 'wann' } as const;
    const empty = await now();
    await as(anna).createEntry({ slug, target, text: 'Am Freitag' });
    const written = await now();
    const { questions } = await as(anna).getFeedback({ slug });
    const entry = questions[0]?.entries[0]?.id ?? '';
    await as(anna).updateEntry({ slug, id: entry, text: 'Am Samstag' });
    const changed = await now();
    await as(admin).setItemClosed({ slug, target, isClosed: true });
    const closed = await now();
    await as(admin).setItemClosed({ slug, target, isClosed: false });
    const reopened = await now();

    expect(await questionAt(empty)).toMatchObject({ state: 'open', entries: [] });
    expect(await questionAt(written)).toMatchObject({
      state: 'answered',
      entries: [{ text: 'Am Freitag', isEdited: false }],
    });
    expect(await questionAt(changed)).toMatchObject({
      entries: [{ text: 'Am Samstag', isEdited: true }],
    });
    expect(await questionAt(closed)).toMatchObject({ state: 'closed', closed: { by: admin.name } });
    expect(await questionAt(reopened)).toMatchObject({ state: 'answered' });

    await as(anna).deleteEntry({ slug, id: entry });
    const deleted = await questionAt(changed);
    expect(deleted?.entries).toMatchObject([{ isDeleted: true, text: '', by: '' }]);
    expect(JSON.stringify([deleted, mockStore.rows('concept-items')])).not.toMatch(
      /Freitag|Samstag/,
    );
    expect(await questionAt(await now())).toMatchObject({ entries: [] });
    const { stops } = await as(anna).getHistory({ slug });
    expect(stops.map(({ event }) => event)).toEqual([
      'start',
      'settled',
      'reopened',
      'entryDeleted',
    ]);
  });

  it('tells a guest who does not see others nothing about them', async () => {
    const target = { kind: 'question', key: 'wann' } as const;
    await as(anna).createEntry({ slug, target, text: 'Am Freitag' });
    const spot = { kind: 'spot', picture: 'start', x: 1, y: 1 } as const;
    await as(anna).createEntry({ slug, target: spot, text: 'Zu klein' });
    const { pins } = await as(anna).getFeedback({ slug });
    await as(admin).setItemClosed({
      slug,
      target: { kind: 'pin', id: pins[0]?.id ?? '' },
      isClosed: true,
    });
    await write(ONE, ONE.replace('Morgen', 'Mittag'));
    const written = await now();
    await as(anna).deleteEntry({ slug, id: pins[0]?.entries[0]?.id ?? '' });

    await open(slug, addLink(id, { showAnswers: false }));
    const { stops } = await as().getHistory({ slug });
    expect(stops.map(({ event }) => event)).toEqual(['start', 'textChanged']);
    const { feedback } = await as().getPastPage({ slug, at: written, changes: [] });
    expect(feedback.pins).toEqual([]);
    expect(feedback.questions[0]?.entries).toEqual([]);
    expect(JSON.stringify([stops, feedback])).not.toMatch(/Anna|Carla|Freitag|klein/);
  });

  it('marks what a change put in and took out, and not where a comment is', async () => {
    await write(ONE, ONE.replace('am Morgen', 'erst am Nachmittag'));
    const { stops } = await as(anna).getHistory({ slug });
    const last = stops.at(-1);
    const { text, undoable } = await as(anna).getPastPage({
      slug,
      at: last?.at ?? '',
      changes: last?.changes.map((change) => change.id) ?? [],
    });
    const [paragraph] = text.topics[0]?.blocks ?? [];
    expect(paragraph).toMatchObject({
      children: [
        { type: 'text', value: 'Wir bauen ' },
        { type: 'added', children: [{ value: 'erst ' }] },
        { type: 'text', value: 'am ' },
        { type: 'removed', children: [{ value: 'Morgen' }] },
        { type: 'added', children: [{ value: 'Nachmittag' }] },
        { type: 'text', value: '.' },
      ],
    });
    expect(undoable).toEqual(last?.changes.map((change) => change.id));
  });

  it('lets a guest bring one topic back, as a change of its own', async () => {
    const before = await now();
    await write(ONE, ONE.replace('Morgen', 'Mittag'));
    await write(TWO, TWO.replace('auf', 'alles auf'), reviewer, 'abbau');
    await open(slug, addLink(id));
    await as().restorePage({ slug, at: before, topic: 'aufbau', guest: guestName });

    const { markdowns } = await as(anna).getText({ slug });
    expect(markdowns['aufbau']).toBe(ONE);
    expect(markdowns['abbau']).toContain('alles auf');
    const { stops } = await as(anna).getHistory({ slug });
    expect(stops.at(-1)).toMatchObject({
      event: 'restored',
      by: 'Emil Gastmann',
      isGuest: true,
      restoredFrom: before,
    });
  });

  it('brings the whole page back and loses neither answers nor newer topics', async () => {
    const before = await now();
    const added = '## Neu\n\n:::frage{#neu}\nNeu?\n:::\n\n:::frage{#wann}\nWann genau?\n:::';
    const topics = [
      { key: 'neu', markdown: added },
      { key: 'aufbau', markdown: '## Aufbau\n\nKurz.' },
    ];
    const live = livePage();
    await recordPageChange(
      mockStore.payload,
      { pageId: id, before: live, after: { title: 'Neuer Titel', topics } },
      { authorName: admin.name },
    );
    await mockStore.payload.update({
      collection: 'concept-pages',
      id,
      data: { title: 'Neuer Titel', topics },
    });
    await syncConceptItems(mockStore.payload, { id, topics });
    const target = { kind: 'question', key: 'neu' } as const;
    await as(anna).createEntry({ slug, target, text: 'Ja' });
    const after = await now();
    expect(titles(await past(before))).toEqual(['Aufbau', 'Abbau']);
    expect(titles(await past(after))).toEqual(['Neu', 'Aufbau']);

    const restored = await as(anna).restorePage({ slug, at: before });
    expect(restored.topics.map(({ title }) => title)).toEqual(['Aufbau', 'Abbau']);
    expect(restored.title).not.toBe('Neuer Titel');
    const { questions } = await as(anna).getFeedback({ slug });
    expect(questions.map(({ key }) => key)).toEqual(['wann']);

    // and the way back to what was there before
    await as(anna).restorePage({ slug, at: after });
    expect(titles(await past(await now()))).toEqual(['Neu', 'Aufbau']);
    const again = await as(anna).getFeedback({ slug });
    expect(again.questions.find(({ key }) => key === 'neu')?.entries).toHaveLength(1);
  });

  it('keeps the draft of an editor when a state is brought back', async () => {
    const before = await now();
    const changed = ONE.replace('Morgen', 'Mittag');
    await write(ONE, changed);
    await mockStore.payload.update({
      collection: 'concept-pages',
      id,
      draft: true,
      data: {
        topics: [
          { key: 'abbau', markdown: TWO },
          { key: 'aufbau', markdown: changed.replace('Wir', 'Alle') },
        ],
        _status: 'draft',
      },
    });
    await as(anna).restorePage({ slug, at: before });
    const draft = await as(admin).getText({ slug, preview: true });
    expect(draft.topics.map(({ key }) => key)).toEqual(['abbau', 'aufbau']);
    expect(draft.markdowns['aufbau']).toContain('Alle bauen am Morgen.');
  });

  it('is only brought back by full admins once the text is final', async () => {
    const before = await now();
    await write(ONE, ONE.replace('Morgen', 'Mittag'));
    Object.assign(livePage() ?? {}, { textLocked: true });
    expect(await past(before)).toMatchObject({ restorable: { page: false, topics: [] } });
    await expect(as(anna).restorePage({ slug, at: before })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await as(admin).restorePage({ slug, at: before });
  });

  it('is closed to whoever does not see the page', async () => {
    const at = await now();
    await expect(as(outsider).getHistory({ slug })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(past(at, outsider)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(as(outsider).restorePage({ slug, at })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('still serves a picture that left the page, and none of a draft', async () => {
    const topics = [{ key: 'aufbau', markdown: ONE }];
    await recordPageChange(
      mockStore.payload,
      {
        pageId: id,
        before: livePage(),
        after: { topics },
      },
      { authorName: admin.name },
    );
    await mockStore.payload.update({ collection: 'concept-pages', id, data: { topics } });
    mockUser = anna;
    expect(await pictureStatus('start', slug)).toBe(200);
    expect(await pictureStatus('entwurf', slug)).toBe(404);
  });
});

const variantsFor = async (
  user: typeof anna | undefined,
  address: string,
  isPreview = false,
): Promise<string[]> => {
  mockUser = user;
  const { access, payload } = await readConceptRequest(address, { wantsDraft: isPreview });
  if (access === undefined) throw new Error('There is no such page for this person');
  const { variants } = await loadConceptPage(payload, access, { user, isPreview });
  return variants.map(({ slug: variant, label }) => `${variant}: ${label}`);
};
const addVariant = (row: Record<string, unknown>): void => {
  mockStore.add('concept-pages', {
    title: 'Alles für die Ausleihe',
    topics: TOPICS,
    _status: 'published',
    audience: ['material-team'],
    variantOf: pageId,
    ...row,
  });
};

describe('the variants of a concept', () => {
  const slug = 'material';

  it('offers them on every one of their pages, the main one first', async () => {
    addVariant({ slug: 'variante-b', variantLabel: 'Ganzes System' });
    addVariant({ slug: 'variante-c' });
    mockStore.add('concept-pages', { slug: 'andere', title: 'Andere', _status: 'published' });
    const main = mockStore.rows('concept-pages').find(({ id }) => id === pageId);
    const expected = [
      `${slug}: ${String(main?.['title'])}`,
      'variante-b: Ganzes System',
      'variante-c: Alles für die Ausleihe',
    ];
    await expect(variantsFor(anna, slug)).resolves.toEqual(expected);
    await expect(variantsFor(anna, 'variante-b')).resolves.toEqual(expected);
  });

  it('hides a variant from whoever may not open it, and the switch with the last one', async () => {
    addVariant({ slug: 'variante-b', variantLabel: 'Ganzes System', audience: [] });
    await expect(variantsFor(anna, slug)).resolves.toEqual([]);
    await expect(variantsFor(admin, slug)).resolves.toHaveLength(2);
  });

  it('shows an unpublished variant in the preview of a full admin only', async () => {
    addVariant({ slug: 'variante-b', variantLabel: 'Ganzes System', _status: 'draft' });
    await expect(variantsFor(anna, slug)).resolves.toEqual([]);
    await expect(variantsFor(admin, slug)).resolves.toEqual([]);
    await expect(variantsFor(admin, slug, true)).resolves.toHaveLength(2);
  });

  it('offers a guest none, as their link opens one page', async () => {
    addVariant({ slug: 'variante-b', variantLabel: 'Ganzes System' });
    await open(slug, addLink(pageId));
    await expect(variantsFor(undefined, slug)).resolves.toEqual([]);
  });
});
