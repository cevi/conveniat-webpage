/** @jest-environment node */
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    GOOGLE_TRANSLATE_API_KEY: 'key',
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));
jest.mock('payload', () => ({ APIError: class extends Error {} }));

import { autoTranslateHandler } from '@/features/payload-cms/payload-cms/endpoints/auto-translate';
import type { PayloadRequest } from 'payload';

type Localized = Record<string, string>;
interface Page {
  _status: string;
  title: Localized;
  _localized_status: Record<string, { published: boolean }>;
}

const LIVE: Page = {
  _status: 'published',
  title: { de: 'Alter Titel', fr: 'Ancien titre' },
  _localized_status: { de: { published: true }, fr: { published: true } },
};

/** A page with a live state and a draft, read and saved by the rules Payload has for the two. */
const createStore = (
  draftTitle: Localized,
): { live: Page; draft: Page; request: (body: object) => PayloadRequest } => {
  const store = {
    live: structuredClone(LIVE),
    draft: { ...structuredClone(LIVE), _status: 'draft', title: draftTitle },
  };
  const read = ({ draft, locale }: { draft?: boolean; locale: string }): Promise<object> => {
    const page = draft === true ? store.draft : store.live;
    return Promise.resolve({
      _status: page._status,
      title: page.title[locale],
      _localized_status: page._localized_status[locale],
    });
  };
  const update = ({
    draft,
    locale,
    data,
  }: {
    draft?: boolean;
    locale: string;
    data: { title: string; _status?: string };
  }): Promise<object> => {
    store.draft.title[locale] = data.title;
    // everything but a draft save writes the whole latest draft to the live page
    if (draft !== true || data._status === 'published') store.live = structuredClone(store.draft);
    return Promise.resolve({});
  };
  return {
    get live(): Page {
      return store.live;
    },
    get draft(): Page {
      return store.draft;
    },
    request: (body) =>
      ({
        context: {},
        user: { id: 'u1', groups: [{ id: 106 }] },
        json: (): Promise<unknown> => Promise.resolve(body),
        payload: {
          collections: {
            pages: {
              config: { custom: {}, fields: [{ name: 'title', type: 'text', localized: true }] },
            },
          },
          findByID: read,
          update,
          logger: { error: jest.fn() },
        },
      }) as unknown as PayloadRequest,
  };
};

describe('translating a document', () => {
  beforeEach(() => {
    globalThis.fetch = jest.fn((_url: string, init: { body: string }) => {
      const { q, target } = JSON.parse(init.body) as { q: string[]; target: string };
      const translations = q.map((text) => ({ translatedText: `${target}: ${text}` }));
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: { translations } }) });
    }) as unknown as typeof fetch;
  });

  it('translates the draft and leaves everything that is live as it is', async () => {
    const store = createStore({ de: 'Neuer Titel', fr: 'Ancien titre' });

    const response = await autoTranslateHandler(
      store.request({ collection: 'pages', id: 'p1', sourceLocale: 'de', targetLocale: 'fr' }),
    );

    expect(response.status).toBe(200);
    expect(store.draft.title).toEqual({ de: 'Neuer Titel', fr: 'fr: Neuer Titel' });
    expect(store.live).toEqual(LIVE);
  });
});
