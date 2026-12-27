import {
  applyFindings,
  groupFindingsByField,
  lexicalPlainText,
  type ProofreadFinding,
  type ProofreadPiece,
  replaceUniqueInLexical,
  replaceUniqueInText,
  undoFindings,
} from '@/features/payload-cms/payload-cms/utils/proofread';

const text = (value: string, format = 0): Record<string, unknown> => ({
  type: 'text',
  text: value,
  format,
});

const paragraph = (...children: unknown[]): Record<string, unknown> => ({
  type: 'paragraph',
  children,
});

const editorState = (...children: unknown[]): { root: Record<string, unknown> } => ({
  root: { type: 'root', children },
});

describe('lexicalPlainText', () => {
  it('puts each paragraph and list item on its own line, links included', () => {
    const state = editorState(
      paragraph(text('Bitte über die '), {
        type: 'link',
        children: [text('Cevi.DB')],
      }),
      paragraph(text(' anmelden.')),
      {
        type: 'list',
        children: [
          { type: 'listitem', children: [text('Züri 11')] },
          { type: 'listitem', children: [text('Cevi Uster')] },
        ],
      },
    );

    expect(lexicalPlainText(state)).toBe('Bitte über die Cevi.DB\n anmelden.\nZüri 11\nCevi Uster');
  });

  it('reads nothing from a value that is no editor state', () => {
    expect(lexicalPlainText(null)).toBe('');
    expect(lexicalPlainText({ root: 'broken' })).toBe('');
    expect(lexicalPlainText(editorState({ type: 'upload', value: 1 }))).toBe('');
  });
});

describe('replaceUniqueInText', () => {
  it('replaces a place that occurs once', () => {
    expect(replaceUniqueInText('Das Aufbaulger Höfe', 'Aufbaulger', 'Aufbaulager')).toBe(
      'Das Aufbaulager Höfe',
    );
  });

  it('refuses a place that occurs twice or not at all', () => {
    expect(replaceUniqueInText('der Hof und der Hof', 'Hof', 'Höfe')).toBeUndefined();
    expect(replaceUniqueInText('der Hof', 'Quartier', 'Quartiere')).toBeUndefined();
  });

  it('inserts a suggestion with a dollar sign literally', () => {
    expect(replaceUniqueInText('kostet 5 CHF', '5 CHF', 'CHF $&5')).toBe('kostet CHF $&5');
  });
});

describe('replaceUniqueInLexical', () => {
  it('replaces the place inside its text node and keeps the formatting', () => {
    const state = editorState(paragraph(text('über die '), text('CeviDB', 1), text(' anmelden')));

    const next = replaceUniqueInLexical(state, 'CeviDB', 'Cevi.DB');

    expect(next).toEqual(
      editorState(paragraph(text('über die '), text('Cevi.DB', 1), text(' anmelden'))),
    );
    expect(state).toEqual(
      editorState(paragraph(text('über die '), text('CeviDB', 1), text(' anmelden'))),
    );
  });

  it('refuses a place that occurs in two paragraphs', () => {
    const state = editorState(paragraph(text('Jede Abteilung')), paragraph(text('eine Abteilung')));
    expect(replaceUniqueInLexical(state, 'Abteilung', 'Abteilungen')).toBeUndefined();
  });

  it('refuses a place that spans differently formatted text', () => {
    const state = editorState(paragraph(text('Aufbau'), text('lger', 1)));
    expect(replaceUniqueInLexical(state, 'Aufbaulger', 'Aufbaulager')).toBeUndefined();
  });
});

const findingIn = (path: string, content: string, original: string): ProofreadFinding => {
  const position = content.indexOf(original);
  return {
    id: `${path}:${original}`,
    path,
    fieldType: 'textarea',
    fieldLabel: path,
    category: 'spelling',
    original,
    suggestion: original.toUpperCase(),
    explanation: '',
    before: content.slice(Math.max(0, position - 30), position),
    after: content.slice(position + original.length, position + original.length + 30),
    applicable: true,
  };
};
const readExcerpts = (excerpts: ProofreadPiece[][] | undefined): string[] | undefined =>
  excerpts?.map((pieces) =>
    pieces.map((piece) => (typeof piece === 'string' ? piece : `[${piece.original}]`)).join(''),
  );

describe('groupFindingsByField', () => {
  it('marks the findings of a field in the order of its text', () => {
    const texts: Record<string, string> = {
      title: 'Aufbaulger Höfe',
      teaser: 'Die Abteilungen trifft sich. Anmeldung über die CeviDB.',
    };
    const fields = groupFindingsByField(
      [
        findingIn('title', texts['title'] ?? '', 'Aufbaulger'),
        findingIn('teaser', texts['teaser'] ?? '', 'CeviDB'),
        findingIn('teaser', texts['teaser'] ?? '', 'trifft'),
      ],
      (path) => texts[path],
    );

    expect(fields.map(({ path }) => path)).toEqual(['title', 'teaser']);
    expect(readExcerpts(fields[0]?.excerpts)).toEqual(['[Aufbaulger] Höfe']);
    expect(readExcerpts(fields[1]?.excerpts)).toEqual([
      'Die Abteilungen [trifft] sich. Anmeldung über die [CeviDB].',
    ]);
  });

  it('cuts a long stretch without findings', () => {
    const content = `Der Hof ligt. ${'Viel Text dazwischen. '.repeat(20)}Das Quartir.`;
    const [field] = groupFindingsByField(
      [findingIn('text', content, 'ligt'), findingIn('text', content, 'Quartir')],
      () => content,
    );

    const excerpts = readExcerpts(field?.excerpts);
    expect(excerpts).toHaveLength(2);
    expect(excerpts?.[0]).toMatch(/^Der Hof \[ligt\]\. Viel Text .*…$/);
    expect(excerpts?.[1]).toMatch(/^… .*Das \[Quartir\]\.$/);
  });

  it('gives each paragraph an excerpt of its own', () => {
    const content = 'Der Hof ligt hier.\nDas Quartir.';
    const [field] = groupFindingsByField(
      [findingIn('text', content, 'ligt'), findingIn('text', content, 'Quartir')],
      () => content,
    );

    expect(readExcerpts(field?.excerpts)).toEqual(['Der Hof [ligt] hier.', 'Das [Quartir].']);
  });

  it('leaves out paragraphs without findings', () => {
    const content = `Ein Absatz davor.\nDer Hof ligt hier.\n${'Viel Text. '.repeat(20)}\nDas Quartir.\nEin Absatz danach.`;
    const [field] = groupFindingsByField(
      [findingIn('text', content, 'ligt'), findingIn('text', content, 'Quartir')],
      () => content,
    );

    expect(readExcerpts(field?.excerpts)).toEqual(['Der Hof [ligt] hier.', 'Das [Quartir].']);
  });

  it('keeps a finding whose place is gone or lies within another one', () => {
    const content = 'Die Abteilungen trifft sich.';
    const [field] = groupFindingsByField(
      [
        findingIn('text', content, 'Abteilungen trifft'),
        findingIn('text', content, 'trifft'),
        findingIn('text', 'Ein alter Satz.', 'alter'),
      ],
      () => content,
    );

    expect(readExcerpts(field?.excerpts)).toEqual([
      'Die [Abteilungen trifft] sich.',
      '…Ein [alter] Satz.…',
      '…Die Abteilungen [trifft] sich.…',
    ]);
  });
});

describe('undoFindings', () => {
  const checked = 'Die AVP fragt den Adressverwalter und den Koch Koch.';
  const term = { ...findingIn('text', checked, 'Adressverwalter'), suggestion: 'AVP' };
  const repeated = { ...findingIn('text', checked, ' Koch Koch'), suggestion: ' Koch' };
  const removed = { ...findingIn('text', checked, ' fragt'), suggestion: '' };
  const applied = [term, repeated, removed];
  const current = applyFindings(checked, applied).value;

  it('brings a replaced text back, also when the suggestion stands there twice or is empty', () => {
    expect(current).toBe('Die AVP den AVP und den Koch.');
    expect(undoFindings({ checked, current }, applied, [term])).toBe(
      'Die AVP den Adressverwalter und den Koch.',
    );
    expect(undoFindings({ checked, current }, applied, [removed])).toBe(
      'Die AVP fragt den AVP und den Koch.',
    );
    expect(undoFindings({ checked, current }, applied, applied)).toBe(checked);
  });

  it('keeps its hands off a field that changed otherwise', () => {
    const edited = `${String(current)} Neuer Satz.`;
    expect(undoFindings({ checked, current: edited }, applied, [term])).toBeUndefined();
  });

  it('keeps formatting added since, and refuses when it split the text to change', () => {
    const finding: ProofreadFinding = {
      ...findingIn('text', 'Der Hof ligt hier.', 'ligt'),
      fieldType: 'richText',
      suggestion: 'liegt',
    };
    const richChecked = editorState(
      paragraph(text('Der Hof ligt hier.')),
      paragraph(text('Das Quartier.')),
    );
    const undoIn = (value: unknown): unknown =>
      undoFindings({ checked: richChecked, current: value }, [finding], [finding]);
    const formatted = paragraph(text('Das '), text('Quartier.', 1));

    expect(undoIn(editorState(paragraph(text('Der Hof liegt hier.', 2)), formatted))).toEqual(
      editorState(paragraph(text('Der Hof ligt hier.', 2)), formatted),
    );
    const split = paragraph(text('Der Hof '), text('liegt', 1), text(' hier.'));
    expect(undoIn(editorState(split, formatted))).toBeUndefined();
  });

  it('refuses to undo a fix that another one builds on', () => {
    const first = { ...findingIn('text', 'ein Hof', 'ein'), suggestion: 'zwei' };
    const second = { ...findingIn('text', 'zwei Hof', 'zwei Hof'), suggestion: 'zwei Höfe' };
    expect(
      undoFindings({ checked: 'ein Hof', current: 'zwei Höfe' }, [first, second], [first]),
    ).toBeUndefined();
  });
});
