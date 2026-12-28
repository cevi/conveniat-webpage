jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [110],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
// the editor config only matters to the admin panel, and lexical ships as ESM only
jest.mock('@payloadcms/richtext-lexical', () => ({
  AlignFeature: jest.fn(),
  lexicalEditor: jest.fn(),
  UnorderedListFeature: jest.fn(),
}));
jest.mock('@/features/payload-cms/payload-cms/plugins/lexical-editor', () => ({
  minimalEditorFeatures: [],
}));

import { EmergencyCardsCollection } from '@/features/payload-cms/payload-cms/collections/emergency-cards';
import type { ArrayField, PayloadRequest, RelationshipField, RowField, TextField } from 'payload';

const read = (user?: PayloadRequest['user']): unknown =>
  EmergencyCardsCollection.access?.read?.({ req: { user } as PayloadRequest });

describe('EmergencyCardsCollection read access', () => {
  it('shows a visitor only the cards published in the locale read', () => {
    expect(read()).toEqual({ _localized_status: { equals: { published: true } } });
  });

  it('shows a participant only the published cards', () => {
    const participant = { id: 'u1', groups: [{ id: 4242 }] } as unknown as PayloadRequest['user'];
    expect(read(participant)).toEqual({ _localized_status: { equals: { published: true } } });
  });

  it('shows the Ressort Sicherheit every card, the unpublished ones included', () => {
    const safetyTeam = { id: 'u2', groups: [{ id: 110 }] } as unknown as PayloadRequest['user'];
    expect(read(safetyTeam)).toBe(true);
  });

  it('shows the web core team only the published cards', () => {
    const webCoreTeam = { id: 'u3', groups: [{ id: 105 }] } as unknown as PayloadRequest['user'];
    expect(read(webCoreTeam)).toEqual({ _localized_status: { equals: { published: true } } });
  });
});

describe('EmergencyCardsCollection PDFs', () => {
  const documents = EmergencyCardsCollection.fields.find(
    (field) => 'name' in field && field.name === 'documents',
  ) as RelationshipField;
  const save = (value: unknown): unknown =>
    documents.hooks?.beforeChange?.reduce<unknown>(
      (current, hook) => hook({ value: current } as Parameters<typeof hook>[0]),
      value,
    );

  it('saves an emptied list as no value, so that the language falls back to German', () => {
    expect(save([])).toBeNull();
  });

  it('keeps the PDFs of a language that has its own', () => {
    expect(save(['pdf-fr'])).toEqual(['pdf-fr']);
  });
});

describe('EmergencyCardsCollection phone numbers', () => {
  const phoneNumbers = EmergencyCardsCollection.fields.find(
    (field) => 'name' in field && field.name === 'phoneNumbers',
  ) as ArrayField;
  const label = (phoneNumbers.fields[0] as RowField).fields[0] as TextField;
  const validateLabel = (value: string | undefined, count: number): unknown => {
    const validate = label.validate as (value: unknown, options: unknown) => unknown;
    return validate(value, {
      data: { phoneNumbers: Array.from({ length: count }, () => ({})) },
      req: { i18n: { language: 'de' } },
    });
  };

  it('accepts a single number without a name', () => {
    expect(validateLabel(undefined, 1)).toBe(true);
  });

  it('asks for a name as soon as there are several numbers', () => {
    expect(validateLabel(' ', 2)).toBe('Bei mehreren Nummern braucht jede eine Bezeichnung.');
    expect(validateLabel('Feuerwehr', 2)).toBe(true);
  });
});
