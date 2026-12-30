import { flowCells } from '@/features/concepts/markdown/flow';
import {
  parseConcept,
  pictureKeysIn,
  questionNumbers,
} from '@/features/concepts/markdown/parse-page';
import { normalizeMarkdown } from '@/features/concepts/markdown/parse-topic';
import type { ConceptSource } from '@/features/concepts/types';

const problemsOf = (markdown: string): string[] =>
  parseConcept([{ key: 'essen', markdown }]).problems.map((problem) => problem.message.en);

describe('parseConcept', () => {
  it('reads the five blocks of a topic', () => {
    const page = parseConcept([
      {
        key: 'warnstufen',
        markdown: `## Warnstufen

Künftig schreibt die Zentrale die **Warnung** selbst.

:::bilder
![Auf der Startseite.](bild:warnung-start)
![Nach dem Antippen.](bild:warnung-detail)
:::

:::frage{#warnstufen}
### Wie sollen die Warnstufen gelten?
- Stimmt Stufe 2?
- Dürfen wir Grün nehmen?
:::

:::aufgabe{#name}
Überall den gleichen Namen schreiben
:::

:::schritte
![Das Adminpanel](bild:admin)

1. Warnung öffnen {3,42.3,94,24.6}
2. Stufe wählen {50, 10}
:::

:::uns
Farben anpassen
:::`,
      },
    ]);

    expect(page.problems).toEqual([]);
    expect(page.topics[0]?.title).toBe('Warnstufen');
    expect(page.topics[0]?.blocks.map((block) => block.type)).toEqual([
      'paragraph',
      'pictures',
      'question',
      'task',
      'steps',
      'appTeam',
    ]);
    expect(page.questions).toMatchObject([
      { key: 'warnstufen', title: 'Wie sollen die Warnstufen gelten?', topicKey: 'warnstufen' },
    ]);
    expect(page.tasks).toMatchObject([{ key: 'name', archived: false }]);
    expect(page.pictures.map((picture) => picture.key)).toEqual([
      'warnung-start',
      'warnung-detail',
      'admin',
    ]);
    const steps = page.topics[0]?.blocks.find((block) => block.type === 'steps');
    expect(steps).toMatchObject({
      steps: [
        {
          children: [{ children: [{ value: 'Warnung öffnen' }] }],
          marks: [{ x: 3, y: 42.3, width: 94, height: 24.6 }],
        },
        { marks: [{ x: 50, y: 10 }] },
      ],
    });
  });

  it('never passes on raw HTML or a link that runs code', () => {
    const page = parseConcept([
      {
        key: 'essen',
        markdown:
          '## Essen\n\n<script>alert(1)</script>\n\nHallo <b onclick="x()">du</b> [hier](javascript:alert(1)) [dort](//evil.example)',
      },
    ]);
    const rendered = JSON.stringify(page.topics);
    expect(rendered).not.toContain('script');
    expect(rendered).not.toContain('onclick');
    expect(rendered).not.toContain('evil');
    expect(rendered).toContain('hier');
    expect(page.problems.length).toBeGreaterThan(0);
  });

  it('reads the document and the chapter of a source', () => {
    const { topics, problems } = parseConcept([
      {
        key: 'notfall',
        markdown:
          '## Notfall\n\nLaut [Quelle: Sanitätskonzept, 7, 8.1.2](https://example.org/a).\n\n| Woher |\n| --- |\n| [quelle:  **Lagerregeln**](https://example.org/b) |',
      },
    ]);
    expect(problems).toEqual([]);
    expect(topics[0]?.blocks).toMatchObject([
      {
        children: [
          { value: 'Laut ' },
          {
            type: 'reference',
            href: 'https://example.org/a',
            title: 'Sanitätskonzept',
            chapter: '7, 8.1.2',
          },
          { value: '.' },
        ],
      },
      {
        rows: [
          [
            {
              children: [
                { type: 'reference', href: 'https://example.org/b', title: 'Lagerregeln' },
              ],
            },
          ],
        ],
      },
    ]);
  });

  it.each([
    '[Quelle: Regeln, 2]',
    '[quelle: Regeln,\n2]',
    '[Quelle: Regeln, 2]()',
    '[Quelle: Regeln, 2](https://)',
  ])('shows the source %j without an address as one that leads nowhere', (source) => {
    const { topics, problems } = parseConcept([
      { key: 'lager', markdown: `## Lager\n\nLaut ${source} (neu) gilt Ruhe.` },
    ]);
    expect(problems).toEqual([]);
    expect(topics[0]?.blocks).toMatchObject([
      {
        children: [
          { type: 'text', value: 'Laut ' },
          { type: 'reference', title: 'Regeln', chapter: '2' },
          { type: 'text', value: ' (neu) gilt Ruhe.' },
        ],
      },
    ]);
    expect(JSON.stringify(topics)).not.toContain('"href"');
  });

  it.each([
    ['[Quelle: Regeln, 2](https://example.org/ein Ordner)', 'has to start with https://'],
    ['[Quelle: Regeln, 2](http://example.org)', 'has to start with https://'],
    ['[Quelle: Regeln, 2](example.org/regeln)', 'has to start with https://'],
    ['[Quelle: Regeln, 2](javascript:alert(1))', 'has to start with https://'],
    ['[Quelle: ](https://example.org)', 'has no title'],
    ['[Quelle: , 2]', 'has no title'],
  ])('says what is wrong with the source %j and leaves out the link', (markdown, problem) => {
    const { topics, problems } = parseConcept([
      { key: 'lager', markdown: `## Lager\n\n${markdown}` },
    ]);
    expect(problems.map(({ message }) => message.en)).toEqual([expect.stringContaining(problem)]);
    expect(JSON.stringify(topics)).not.toContain('"href"');
    expect(JSON.stringify(topics)).toContain(problem === 'has no title' ? 'Quelle:' : 'Regeln');
  });

  it('lets people tap a phone number', () => {
    const page = parseConcept([
      { key: 'notfall', markdown: '## Notfall\n\nRuf [+41 27 000 00 00](tel:+41270000000) an.' },
    ]);
    expect(page.problems).toEqual([]);
    expect(JSON.stringify(page.topics)).toContain('"href":"tel:+41270000000"');
  });

  it.each([
    'tel:',
    'tel:*21*0270000000#',
    'tel:%2A21%2A0270000000%23',
    'tel:+41270000000;ext=1',
    'tel:javascript:alert(1)',
    'sms:+41270000000',
  ])('refuses %j as a phone link', (href) => {
    const page = parseConcept([{ key: 'notfall', markdown: `## Notfall\n\n[Anrufen](${href})` }]);
    expect(page.problems).toHaveLength(1);
    expect(JSON.stringify(page.topics)).not.toContain('"href"');
  });

  it.each([
    ['## Essen\n\n:::frage{#menu}\nWas esst ihr?', 'not closed'],
    ['## Essen\n\n:::frage\nWas esst ihr?\n:::', 'needs a key'],
    ['## Essen\n\n:::umfrage{#menu}\nWas esst ihr?\n:::', 'There is no'],
    ['Kein Titel', 'does not start with a title'],
    ['## Essen\n\n![Foto](https://example.org/a.png)', 'has to look like'],
    ['## Essen\n\n:::schritte\n1. Ohne Bild\n:::', 'exactly one picture'],
    ['## Essen\n\n:::schritte\n![A](bild:a)\n\n1. Weg {200,1}\n:::', 'mark'],
    ['## Essen\n\n:::frage{#a}\nEins\n:::\n\n:::frage{#a}\nZwei\n:::', 'two “:::frage”'],
  ])('names what is wrong with %j', (markdown, expected) => {
    expect(problemsOf(markdown).join('\n')).toContain(expected);
  });

  it.each([
    undefined,
    null,
    [],
    [{}],
    [{ key: null, markdown: null }],
    [{ key: 'a', markdown: ':::' }, { key: 'a' }],
    [{ key: 'tief', markdown: `## Tief\n\n${'> '.repeat(500)}x` }],
  ])('reads a half-finished draft without failing: %j', (stored) => {
    expect(() => parseConcept(stored)).not.toThrow();
  });

  it('keeps an archived question out of the page but knows it is still there', () => {
    const page = parseConcept([
      { key: 'essen', markdown: '## Essen\n\n:::frage{#menu archiviert}\nWas esst ihr?\n:::' },
      { key: 'alt', archived: true, markdown: '## Alt\n\n:::frage{#zelt}\nWelches Zelt?\n:::' },
    ]);
    expect(page.topics).toHaveLength(1);
    expect(page.topics[0]?.blocks).toEqual([]);
    expect(page.questions.map(({ key, archived }) => [key, archived])).toEqual([
      ['menu', true],
      ['zelt', true],
    ]);
  });

  it('leaves a block that only looks like one in a code fence alone', () => {
    const page = parseConcept([
      { key: 'essen', markdown: '## Essen\n\n```\n:::frage{#menu}\n:::\n```' },
    ]);
    expect(page.questions).toEqual([]);
    expect(page.topics[0]?.blocks).toMatchObject([{ type: 'code', value: ':::frage{#menu}\n:::' }]);
  });

  it('makes a picture inside a link lead there, and keeps no empty link in the text', () => {
    const markdown =
      '## App\n\n:::bilder\n[![Der Plan](bild:qr-plan)](https://example.org/plan)\n![Die Liste](bild:liste)\n:::';
    const { topics, problems } = parseConcept([{ key: 'app', markdown }]);
    expect(problems).toEqual([]);
    const [block] = topics[0]?.blocks ?? [];
    expect(topics[0]?.blocks).toHaveLength(1);
    if (block?.type !== 'pictures') throw new Error('no pictures');
    const [linked, plain] = block.pictures;
    expect(linked).toMatchObject({
      key: 'qr-plan',
      caption: 'Der Plan',
      href: 'https://example.org/plan',
    });
    expect(markdown.slice(linked?.source?.start, linked?.source?.end)).toBe('Der Plan');
    expect(plain).not.toHaveProperty('href');
  });

  it('shows a picture without its link when the address is not allowed', () => {
    const { pictures, problems, topics } = parseConcept([
      { key: 'app', markdown: '## App\n\n[![Der Plan](bild:qr-plan)](javascript:alert)' },
    ]);
    expect(problems).toHaveLength(1);
    expect(pictures.map(({ key }) => key)).toEqual(['qr-plan']);
    expect(JSON.stringify(topics)).not.toContain('javascript');
  });

  it('knows where every piece of text is written that can be changed on the page', () => {
    const markdown =
      '\n## Material **holen**\r\n\nErst der Text.\n\n- eins\n- zwei\n\n:::frage{#wann}\n### Wann?\nAm Abend.\n:::\n\n| Ort | Zeit |\n| --- | --- |\n| Zelt | acht |\n\n![Die Liste](bild:liste)\n\n:::schritte\n![Plan](bild:plan)\n\n1. Öffnen {1,2,3,4}\n:::';
    const text = normalizeMarkdown(markdown);
    const { topics } = parseConcept([{ key: 'material', markdown }]);
    const written = (source: ConceptSource | undefined): string =>
      text.slice(source?.start, source?.end);
    const [topic] = topics;
    expect(written(topic?.titleSource)).toBe('Material **holen**');
    expect(
      topic?.blocks.flatMap((block) => {
        switch (block.type) {
          case 'question': {
            return [
              written(block.titleSource),
              ...block.children.map((child) => written(child.source)),
            ];
          }
          case 'table': {
            return [...block.header, ...block.rows.flat()].map((cell) => written(cell.source));
          }
          case 'pictures': {
            return block.pictures.map((picture) => written(picture.source));
          }
          case 'steps': {
            return block.steps.flatMap(({ children }) =>
              children.map((child) => written(child.source)),
            );
          }
          default: {
            return [written(block.source)];
          }
        }
      }),
    ).toEqual([
      'Erst der Text.',
      '- eins\n- zwei',
      'Wann?',
      'Am Abend.',
      'Ort',
      'Zeit',
      'Zelt',
      'acht',
      'Die Liste',
      'Öffnen',
    ]);
  });
});

const parseFlow = (list: string): ReturnType<typeof parseConcept> =>
  parseConcept([{ key: 'forum', markdown: `## Forum\n\n:::ablauf\n${list}\n:::` }]);

describe('a flow', () => {
  it('reads its questions, the ways to the side, on and back, and where each text is written', () => {
    const list =
      '1. **Beitrag** im Forum\n2. Beantwortet?\n   - Nein: **LVZ** fasst nach {betont} {zurück 1}\n   - Ja\n3. Erledigt';
    const { topics, problems } = parseFlow(list);
    expect(problems).toEqual([]);
    const [block] = topics[0]?.blocks ?? [];
    expect(block).toMatchObject({
      type: 'flow',
      steps: [
        { answers: [] },
        {
          answers: [
            {
              label: { children: [{ value: 'Nein' }] },
              box: { isAccent: true, children: [{ type: 'strong' }, { value: ' fasst nach' }] },
              back: 0,
            },
          ],
          next: { children: [{ value: 'Ja' }] },
        },
        { answers: [] },
      ],
    });
    const markdown = `## Forum\n\n:::ablauf\n${list}`;
    expect(
      flowCells(block?.type === 'flow' ? block.steps : []).map(({ source }) =>
        source === undefined ? undefined : markdown.slice(source.start, source.end),
      ),
    ).toEqual([
      '**Beitrag** im Forum',
      'Beantwortet?',
      'Nein',
      '**LVZ** fasst nach',
      undefined,
      'Ja',
      'Erledigt',
    ]);
  });

  it.each([
    ['Nur Text', 'numbered list'],
    ['1. Allein', 'numbered list'],
    ['1. Offen?\n   - Ja: Weiter\n2. Ende', 'numbered list'],
    ['1. Offen?\n   - Ja\n   - Nein\n2. Ende', 'numbered list'],
    ['1. Offen?\n   - Ja\n2. Ende', 'numbered list'],
    ['1. Offen?\n   - Ja:\n   - Nein\n2. Ende', 'numbered list'],
    ['1. Anfang\n2. Offen?\n   - Ja: Gut\n   - Nein', 'numbered list'],
    ['1. Anfang\n2. Offen?\n   - Ja: Gut {zurück 2}\n   - Nein\n3. Ende', 'leads nowhere'],
    ['1. Anfang\n2. Ende {zurück 1}', 'leads nowhere'],
  ])('names what is wrong with %j and still shows its text', (list, problem) => {
    const { topics, problems } = parseFlow(list);
    expect(problems.map(({ message }) => message.en).join('\n')).toContain(problem);
    expect(topics[0]?.blocks).not.toEqual([]);
  });
});

const questionBlock = (key: string, attributes = ''): string =>
  `:::frage{#${key}${attributes}}\nWarum?\n:::`;
const numbersOf = (...topics: { markdown: string; archived?: boolean }[]): unknown => {
  const stored = topics.map((topic, index) => ({ key: `t-${index}`, ...topic }));
  return Object.fromEntries(questionNumbers(parseConcept(stored).questions));
};

describe('questionNumbers', () => {
  it('counts the questions over all topics in the order of the page', () => {
    expect(
      numbersOf(
        { markdown: `## Eins\n\n${questionBlock('z')}\n\n${questionBlock('a')}` },
        { markdown: `## Zwei\n\n${questionBlock('m')}` },
      ),
    ).toEqual({ z: 1, a: 2, m: 3 });
  });

  it('leaves no gap for a question that is archived or in an archived topic', () => {
    expect(
      numbersOf(
        { markdown: `## Eins\n\n${questionBlock('a', ' archiviert')}\n\n${questionBlock('b')}` },
        { markdown: `## Zwei\n\n${questionBlock('c')}`, archived: true },
        { markdown: `## Drei\n\n${questionBlock('d')}` },
      ),
    ).toEqual({ b: 1, d: 2 });
  });

  it('ignores a number written into the text', () => {
    expect(numbersOf({ markdown: `## Eins\n\n${questionBlock('a', ' nr=7')}` })).toEqual({ a: 1 });
  });
});

describe('pictureKeysIn', () => {
  it('finds the pictures inside a question too', () => {
    const page = parseConcept([
      {
        key: 'essen',
        markdown: `## Essen

![Die Küche.](bild:kueche)

:::frage{#zeit}
### Wann essen wir?

![Der Plan.](bild:plan)
:::`,
      },
    ]);
    expect(page.problems).toEqual([]);
    expect(pictureKeysIn(page.topics[0]?.blocks ?? [])).toEqual(['kueche', 'plan']);
  });
});
