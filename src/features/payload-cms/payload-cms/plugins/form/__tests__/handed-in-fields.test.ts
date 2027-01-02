/** @jest-environment ./jest.payload-environment.ts */

// the real Payload applies the field access, see `jest.payload-environment.ts`
jest.mock('payload', () => (globalThis as unknown as { realPayload: unknown }).realPayload);
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [106],
    CEVIDB_GROUP_PROGRAM_TEAM: [107],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    BILLING_ADMIN_GROUP_ID: [900],
  },
}));

import { approvalTokenField } from '@/features/payload-cms/payload-cms/plugins/form/form-submission-server-fields';
import { lockHandedInFields } from '@/features/payload-cms/payload-cms/plugins/form/handed-in-fields';
import type { FormSubmission } from '@/features/payload-cms/payload-types';
import type { BaseDatabaseAdapter, Field, Payload, TypedUser, Where } from 'payload';
import { buildConfig, getPayload } from 'payload';

type StoredDocument = Record<string, unknown> & { id: string };

const stored = new Map<string, StoredDocument>();

/** The id a lookup asks for: Payload wraps `{ id: { equals } }` in `and` with its own conditions. */
const idIn = (where: Where): string | undefined => {
  const { equals } = (where['id'] ?? {}) as { equals?: unknown };
  if (typeof equals === 'string') return equals;
  return (where.and ?? []).map((part) => idIn(part)).find((id) => id !== undefined);
};

/** Keeps the submissions in a map, with the calls Payload makes to create, read and update one. */
const inMemoryDatabase = {
  // an update releases the document's edit lock, which these tests never take
  deleteMany: (): Promise<void> => Promise.resolve(),
  create: ({ data }: { data: Record<string, unknown> }): Promise<StoredDocument> => {
    const document_ = { ...structuredClone(data), id: `submission-${stored.size + 1}` };
    stored.set(document_.id, document_);
    return Promise.resolve(structuredClone(document_));
  },
  findOne: ({ where }: { where: Where }): Promise<StoredDocument | null> => {
    const document_ = stored.get(idIn(where) ?? '');
    return Promise.resolve(document_ === undefined ? null : structuredClone(document_));
  },
  updateOne: ({
    id,
    data,
  }: {
    id: string;
    data: Record<string, unknown>;
  }): Promise<StoredDocument> => {
    const document_ = { ...stored.get(id), ...structuredClone(data), id };
    stored.set(id, document_);
    return Promise.resolve(structuredClone(document_));
  },
};

/** The fields of the form builder's submissions that a person fills in, as the plugin adds them. */
const defaultFields: Field[] = [
  { name: 'form', type: 'text', required: true },
  {
    name: 'submissionData',
    type: 'array',
    fields: [
      { name: 'field', type: 'text', required: true },
      { name: 'value', type: 'textarea', required: true },
    ],
  },
];

const payloadPromise = getPayload({
  key: 'handed-in-fields',
  config: buildConfig({
    secret: 'only-for-this-test',
    telemetry: false,
    typescript: { autoGenerate: false },
    logger: { options: { level: 'silent' } },
    db: {
      allowIDOnCreate: false,
      defaultIDType: 'text',
      init: () => inMemoryDatabase as unknown as BaseDatabaseAdapter,
    },
    collections: [
      {
        slug: 'form-submissions',
        // open at the collection, as for the web core team or a group given "Bearbeiten": what
        // a reviewer may change is decided by the fields
        access: {
          create: (): boolean => true,
          read: (): boolean => true,
          update: (): boolean => true,
        },
        fields: [
          ...lockHandedInFields(defaultFields),
          approvalTokenField,
          { name: 'approved', type: 'checkbox', defaultValue: false },
        ],
      },
    ],
  }),
});

/** A member of the web core team. */
const WEB_CORE_TEAM = { id: 'web', collection: 'users', groups: [{ id: 105 }] } as TypedUser;
/** A full admin. */
const FULL_ADMIN = { id: 'admin', collection: 'users', groups: [{ id: 541 }] } as TypedUser;
/** A member of the translation team, who reviews no submission. */
const TRANSLATION_TEAM = {
  id: 'translator',
  collection: 'users',
  groups: [{ id: 106 }],
} as TypedUser;

const ANSWERS = [
  { field: 'email', value: 'answer@example.test' },
  { field: 'comment', value: 'as handed in' },
];

/** Hands in a form, as `POST /api/form-submissions` does for a visitor. */
const handIn = async (
  payload: Payload,
  data: Record<string, unknown> = {},
): Promise<FormSubmission> =>
  payload.create({
    collection: 'form-submissions',
    data: { form: 'contact-form', submissionData: ANSWERS, ...data },
    overrideAccess: false,
  });

/** Gives a stored submission its token, as the server does when it hands the form in. */
const giveToken = (id: string): void => {
  const document_ = stored.get(id);
  if (document_ !== undefined) stored.set(id, { ...document_, approvalToken: 'from-the-server' });
};

/** The answers without the row ids Payload adds. */
const answersOf = (document_: unknown): unknown =>
  ((document_ as { submissionData?: { field: string; value: string }[] }).submissionData ?? []).map(
    ({ field, value }) => ({ field, value }),
  );

describe('what a person handed in with a form', () => {
  it('stores the answers and the form, but not a token the sender chose', async () => {
    const payload = await payloadPromise;
    const { id } = await handIn(payload, { approvalToken: 'chosen-by-sender' });

    expect(answersOf(stored.get(String(id)))).toEqual(ANSWERS);
    expect(stored.get(String(id))?.['form']).toBe('contact-form');
    expect(stored.get(String(id))?.['approvalToken']).toBeUndefined();
  });

  it.each([
    ['the web core team', WEB_CORE_TEAM],
    ['a full admin', FULL_ADMIN],
  ])(
    'keeps the answers, the form and the token when %s changes them, and stores the approval',
    async (_, user) => {
      const payload = await payloadPromise;
      const { id } = await handIn(payload);
      giveToken(id);

      await payload.update({
        collection: 'form-submissions',
        id,
        data: {
          form: 'another-form',
          submissionData: [{ field: 'comment', value: 'rewritten' }],
          approvalToken: 'chosen-by-reviewer',
          approved: true,
        },
        overrideAccess: false,
        user,
      });

      expect(answersOf(stored.get(String(id)))).toEqual(ANSWERS);
      expect(stored.get(String(id))).toMatchObject({
        form: 'contact-form',
        approvalToken: 'from-the-server',
        approved: true,
      });
    },
  );

  it('lets server code write them, as the approval mail sets a token for an old submission', async () => {
    const payload = await payloadPromise;
    const { id } = await handIn(payload);

    await payload.update({
      collection: 'form-submissions',
      id,
      data: {
        submissionData: [...ANSWERS, { field: 'number', value: '17' }],
        approvalToken: 'from-the-server',
      },
    });

    expect(answersOf(stored.get(String(id)))).toEqual([
      ...ANSWERS,
      { field: 'number', value: '17' },
    ]);
    expect(stored.get(String(id))?.['approvalToken']).toBe('from-the-server');
  });

  it('shows the token to the reviewers and to nobody else', async () => {
    const payload = await payloadPromise;
    const { id } = await handIn(payload);
    giveToken(id);

    const read = (user?: TypedUser): Promise<FormSubmission> =>
      payload.findByID({
        collection: 'form-submissions',
        id,
        overrideAccess: false,
        user,
      });

    expect(await read(WEB_CORE_TEAM)).toMatchObject({ approvalToken: 'from-the-server' });
    expect(await read(TRANSLATION_TEAM)).not.toHaveProperty('approvalToken');
    expect(await read()).not.toHaveProperty('approvalToken');
  });
});
