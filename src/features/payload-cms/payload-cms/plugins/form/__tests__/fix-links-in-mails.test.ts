const APPROVAL_TOKEN = '11111111-2222-4333-8444-555555555555';
const APPROVAL_URL = `https://conveniat27.ch/api/form-submissions/approve?token=${APPROVAL_TOKEN}`;
const FORGED_URL = 'https://evil.example/phish';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    APP_HOST_URL: 'https://conveniat27.ch',
    FEATURE_ENABLE_APP_FEATURE: false,
  },
}));
jest.mock('@payload-config', () => ({ default: {} }), { virtual: true });
jest.mock('@/lib/s3', () => ({
  FORM_FILE_BUCKET_NAME: 'form-files',
  s3Client: { send: jest.fn() },
}));
jest.mock('@aws-sdk/client-s3', () => ({ GetObjectCommand: jest.fn() }));
jest.mock('@/features/payload-cms/payload-cms/utils/phone-link-html-converter', () => ({
  phoneLinkHTMLConverters: {},
}));
jest.mock('@/features/payload-cms/payload-cms/utils/send-tracked-email', () => ({
  sendTrackedEmail: jest.fn(() => Promise.resolve({ success: true, outgoingEmailId: 'mail-1' })),
}));

interface TextNode {
  type?: string;
  text?: string;
  children?: TextNode[];
}

/** Renders the text of a Lexical tree, which is all the placeholders touch, a line break as `\n`. */
const textOf = (node: TextNode): string =>
  node.type === 'linebreak'
    ? '\n'
    : (node.text ?? '') + (node.children ?? []).map((child) => textOf(child)).join('');

// `@payloadcms/richtext-lexical` ships ESM only, which Jest cannot require
jest.mock('@payloadcms/richtext-lexical/html', () => ({
  defaultHTMLConverters: {},
  convertLexicalToHTML: ({ data }: { data: { root: TextNode } }): string => textOf(data.root),
}));

const mockPayload = {
  findByID: jest.fn(),
  find: jest.fn(() => Promise.resolve({ docs: [] })),
  update: jest.fn(() => Promise.resolve({})),
  create: jest.fn(() => Promise.resolve({ id: 'mail-1' })),
  db: { updateOne: jest.fn(() => Promise.resolve({ id: 'mail-1' })) },
  logger: { debug: jest.fn(), error: jest.fn() },
};
jest.mock('payload', () => ({ getPayload: (): Promise<unknown> => Promise.resolve(mockPayload) }));

import { beforeEmailChangeHook } from '@/features/payload-cms/payload-cms/plugins/form/fix-links-in-mails';
import type { FormattedEmail } from '@payloadcms/plugin-form-builder/types';

/** A form whose one email asks the approver to confirm, with a Lexical message. */
const formWithMessage = (text: string, fields: unknown[] = []): Record<string, unknown> => ({
  id: 'form-1',
  sections: [{ formSection: { fields } }],
  emails: [
    {
      message: {
        root: {
          type: 'root',
          children: [{ type: 'paragraph', children: [{ type: 'text', text }] }],
        },
      },
    },
  ],
});

/** The HTML of the one email sent for a submission with the given answers. */
const sentHtmlFor = async (
  text: string,
  submissionData: { field: string; value: string }[],
  fields: unknown[] = [],
): Promise<string> => {
  mockPayload.findByID.mockResolvedValue(formWithMessage(text, fields));
  const email = { to: 'approver@example.com', subject: 'Bitte bestätigen', html: '' };
  await beforeEmailChangeHook([email as FormattedEmail], {
    doc: { id: 'submission-1', form: 'form-1', approvalToken: APPROVAL_TOKEN, submissionData },
  } as unknown as Parameters<typeof beforeEmailChangeHook>[1]);
  const [[{ data }]] = mockPayload.create.mock.calls as unknown as [[{ data: { html: string } }]];
  return data.html;
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('beforeEmailChangeHook — reserved placeholders', () => {
  it('fills in the answers a message names', async () => {
    await expect(
      sentHtmlFor('Stand: {{stand}}', [{ field: 'stand', value: 'Crêpes' }]),
    ).resolves.toContain('Stand: Crêpes');
  });

  it.each(['approvalLink', 'approval-link', 'approvalUrl'])(
    'keeps the approval link when an answer is named %s',
    async (field) => {
      const html = await sentHtmlFor(`Bestätigen: {{${field}}}`, [{ field, value: FORGED_URL }]);
      expect(html).toContain(APPROVAL_URL);
      expect(html).not.toContain(FORGED_URL);
    },
  );

  it('keeps the submission id when an answer is named formSubmissionID', async () => {
    const html = await sentHtmlFor('Antwort {{formSubmissionID}}', [
      { field: 'formSubmissionID', value: 'forged-id' },
    ]);
    expect(html).toContain('Antwort submission-1');
    expect(html).not.toContain('forged-id');
  });
});

/** The text a mail client shows for the HTML, with the character references decoded. */
const readerSees = (html: string): string =>
  html.replaceAll(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)));

describe('beforeEmailChangeHook — placeholders in answers', () => {
  const submittedPlaceholders = [
    '{{approval-link}}',
    '{{approval-link::ok}}',
    '{{ approval-link : Freigeben }}',
    '{{approvalUrl}}',
    '{{formSubmissionID}}',
    '{{*:table}}',
  ];

  it.each(submittedPlaceholders)('shows an answer of %s as text in the message', async (value) => {
    const html = await sentHtmlFor('Name: {{name}}', [{ field: 'name', value }]);
    expect(html).not.toContain('approve?token=');
    expect(html).not.toContain('submission-1');
    expect(html).not.toContain('<table');
    expect(readerSees(html)).toContain(`Name: ${value}`);
  });

  it.each(submittedPlaceholders)(
    'shows an answer of %s as text in the {{*:table}}',
    async (value) => {
      const html = await sentHtmlFor('{{*:table}}', [{ field: 'name', value }]);
      expect(html).not.toContain('approve?token=');
      expect(html).not.toContain('submission-1');
      expect(readerSees(html)).toContain(`<td>${value}</td>`);
    },
  );

  it('shows a field named {{approval-link}} as text in the {{*}} list', async () => {
    const html = await sentHtmlFor('{{*}}', [{ field: '{{approval-link}}', value: 'Züri 11' }]);
    expect(html).not.toContain('approve?token=');
    expect(readerSees(html)).toContain('<strong>{{approval-link}}</strong>: Züri 11');
  });

  it('still links the approval placeholder the message itself contains', async () => {
    const html = await sentHtmlFor('{{approval-link :: Freigeben}} für {{hof}}', [
      { field: 'hof', value: '{{approval-link::ok}}' },
    ]);
    expect(html).toContain(`<a href="${APPROVAL_URL}">Freigeben</a> für `);
    expect(html.split('approve?token=')).toHaveLength(2);
  });

  it('still lists every answer in the {{*:table}}', async () => {
    const html = await sentHtmlFor('{{*:table}}', [
      { field: 'hof', value: 'Cevi Uster' },
      { field: 'anzahl', value: '42' },
    ]);
    expect(html).toContain('<tr><td><strong>hof</strong></td><td>Cevi Uster</td></tr>');
    expect(html).toContain('<tr><td><strong>anzahl</strong></td><td>42</td></tr>');
  });

  it('leaves an answer the subject names as text', async () => {
    mockPayload.findByID.mockResolvedValue(formWithMessage('Danke'));
    // The form builder fills the subject in before the hook, in one pass
    const email = { to: 'avp@example.com', subject: 'Anmeldung {{approval-link}}', html: '' };
    await beforeEmailChangeHook([email as FormattedEmail], {
      doc: {
        id: 'submission-1',
        form: 'form-1',
        approvalToken: APPROVAL_TOKEN,
        submissionData: [],
      },
    } as unknown as Parameters<typeof beforeEmailChangeHook>[1]);
    const [[{ data }]] = mockPayload.create.mock.calls as unknown as [
      [{ data: { subject: string } }],
    ];
    expect(data.subject).toBe('Anmeldung {{approval-link}}');
  });
});

describe('beforeEmailChangeHook — answers shown for people', () => {
  it('lists the marked days one range per line, as the calendar showed them', async () => {
    const html = await sentHtmlFor(
      'Deine Zeiten: {{zeitfenster}}',
      [{ field: 'zeitfenster', value: '2027-07-15 – 2027-07-23, 2027-08-10 – 2027-08-12' }],
      [{ blockType: 'dateSlotSelection', name: 'zeitfenster' }],
    );
    expect(html).toBe(
      '<div>Deine Zeiten: Do., 15.07.2027 – Fr., 23.07.2027 · 9 Tage\nDi., 10.08.2027 – Do., 12.08.2027 · 3 Tage</div>',
    );
  });

  it('keeps the lines of a multi-line answer', async () => {
    const html = await sentHtmlFor('Bemerkungen: {{bemerkungen}}', [
      { field: 'bemerkungen', value: 'Ab Mittag\nMit Velo' },
    ]);
    expect(html).toBe('<div>Bemerkungen: Ab Mittag\nMit Velo</div>');
  });

  it('shows a question from a branch the person never saw as nothing, not as its placeholder', async () => {
    const html = await sentHtmlFor(
      'Hallo {{vorname}}, Pioniertechnik: {{pioniertechnik}}',
      [{ field: 'vorname', value: 'Anna' }],
      [
        { blockType: 'text', name: 'vorname' },
        {
          blockType: 'conditionedBlock',
          fields: [{ blockType: 'select', name: 'pioniertechnik', options: [] }],
        },
      ],
    );
    expect(html).toBe('<div>Hallo Anna, Pioniertechnik: </div>');
  });
});

/** The one mail of a submission sent in `locale`, with the subject the form builder made. */
const sentMailIn = async (
  locale: string | undefined,
  form: Record<string, unknown>,
  options: {
    german?: Record<string, unknown>;
    subject?: string;
    html?: string;
    context?: Record<string, unknown>;
  } = {},
): Promise<{ subject: string; html: string }> => {
  mockPayload.findByID.mockImplementation((query: { locale?: string }) =>
    Promise.resolve(query.locale === 'de' ? (options.german ?? form) : form),
  );
  const email = { to: 'avp@example.com', subject: options.subject, html: options.html ?? '' };
  await beforeEmailChangeHook([email as FormattedEmail], {
    req: { locale, context: options.context ?? {} },
    doc: {
      id: 'submission-1',
      form: 'form-1',
      approvalToken: APPROVAL_TOKEN,
      submissionData: [{ field: 'tage', value: '2027-07-15 – 2027-07-23' }],
    },
  } as unknown as Parameters<typeof beforeEmailChangeHook>[1]);
  const [[{ data }]] = mockPayload.create.mock.calls as unknown as [
    [{ data: { subject: string; html: string } }],
  ];
  return data;
};

describe('beforeEmailChangeHook — language of the mail', () => {
  const PAGE_ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';

  it.each([
    ['fr', 'fr'],
    ['en', 'en'],
    ['de', 'de'],
    [undefined, 'de'],
    ['all', 'de'],
  ])(
    'reads the form for a request in %s in %s, with German as the fallback',
    async (sent, read) => {
      await sentMailIn(sent, formWithMessage('Merci'), { subject: 'Merci' });
      expect(mockPayload.findByID).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'forms', locale: read, fallbackLocale: 'de' }),
      );
    },
  );

  const days = [{ blockType: 'dateSlotSelection', name: 'tage' }];
  const germanForm = {
    ...formWithMessage('Danke, {{tage}}', days),
    emails: [
      {
        ...(formWithMessage('Danke, {{tage}}')['emails'] as object[])[0],
        subject: 'Anmeldung {{tage}}',
      },
    ],
  };

  it('sends the translated subject and message, with the days in that language', async () => {
    const { subject, html } = await sentMailIn('fr', formWithMessage('Merci, {{tage}}', days), {
      german: germanForm,
      subject: 'Ton inscription',
    });
    expect(subject).toBe('Ton inscription');
    expect(html).toContain('Merci, ');
    expect(html).toContain('9 jours');
  });

  it.each([undefined, '', "You've received a new message."])(
    'takes the German subject for a translated message with the subject %p',
    async (subject) => {
      const mail = await sentMailIn('fr', formWithMessage('Merci'), {
        german: germanForm,
        ...(subject === undefined ? {} : { subject }),
      });
      expect(mail.subject).toBe('Anmeldung 2027-07-15 – 2027-07-23');
      expect(mail.html).toBe('<div>Merci</div>');
    },
  );

  it('keeps the subject when the form cannot be read', async () => {
    const { subject } = await sentMailIn('fr', {}, { subject: 'Ton inscription' });
    expect(subject).toBe('Ton inscription');
  });

  it('sends a mail whose message has no translation in German as a whole', async () => {
    const { subject, html } = await sentMailIn('en', germanForm, {
      subject: "You've received a new message.",
    });
    expect(subject).toBe('Anmeldung 2027-07-15 – 2027-07-23');
    expect(html).toContain('9 Tage');
  });

  it('shows the Besuchstag, stored in German, in the language of the mail', async () => {
    const { html } = await sentMailIn('fr', formWithMessage('{{tag}}, {{hof}}'), {
      german: germanForm,
      subject: 'Merci',
      context: {
        visitDayPendingVisit: {
          hofId: undefined,
          date: '2027-07-28',
          hofField: 'hof',
          dayField: 'tag',
        },
      },
    });
    expect(html).toBe('<div>mercredi, 28 juillet 2027, Sans lien avec un groupe local</div>');
  });

  it.each([
    [true, 'https://conveniat27.ch/fr/visites'],
    [false, 'https://conveniat27.ch/de/besuch'],
  ])('links a page whose French is published: %s to %s', async (published, url) => {
    mockPayload.find.mockImplementation(((query: { collection: string; locale?: string }) =>
      Promise.resolve({
        docs:
          query.collection === 'generic-page'
            ? [
                {
                  id: PAGE_ID,
                  seo: { urlSlug: query.locale === 'fr' ? 'visites' : 'besuch' },
                  _localized_status: { published: query.locale === 'fr' ? published : true },
                },
              ]
            : [],
      })) as never);
    const form = {
      id: 'form-1',
      sections: [],
      emails: [{ message: [{ doc: { relationTo: 'generic-page', value: PAGE_ID } }] }],
    };
    const { html } = await sentMailIn('fr', form, {
      subject: 'Merci',
      html: `<a href="${PAGE_ID}">Infos</a>`,
    });
    expect(html).toBe(`<a href="${url}">Infos</a>`);
  });
});
