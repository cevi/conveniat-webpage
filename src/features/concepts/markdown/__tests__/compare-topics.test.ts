import { compareTopics } from '@/features/concepts/markdown/compare-topics';
import { archiveBlock, cutBlock, parseTopic } from '@/features/concepts/markdown/parse-topic';
import type { ConceptTopic } from '@/features/concepts/types';

const topicOf = (markdown: string): ConceptTopic =>
  parseTopic('essen', `## Essen\n\n${markdown}`).topic;

const blocksOf = (before: string, after: string): ConceptTopic['blocks'] =>
  compareTopics(topicOf(before), topicOf(after)).blocks;

const QUESTION = ':::frage{#wann}\nWann essen wir?\n\nAm Mittag oder am Abend?\n:::';

const flowOf = (end: string, next = 'Nein'): string =>
  `:::ablauf\n1. Anfang\n2. Offen?\n   - Ja: Das LVZ fragt${end}\n   - ${next}\n3. Ende\n:::`;

describe('comparing two states of a topic', () => {
  it('marks nothing when only the line breaks of the Markdown differ', () => {
    const text = JSON.stringify(blocksOf('Wir essen\num zwölf.', 'Wir essen um zwölf.'));
    expect(text).not.toMatch(/added|removed/);
  });

  it('marks a new and a former paragraph as a whole', () => {
    const blocks = blocksOf('Anfang.\n\nDer Tee ist warm.', 'Anfang.\n\nBesteck bringen alle mit.');
    expect(blocks).toMatchObject([
      { type: 'paragraph' },
      { type: 'paragraph', change: 'removed' },
      { type: 'paragraph', change: 'added' },
    ]);
    expect(blocks[0]).not.toHaveProperty('change');
  });

  it('keeps the formatting around a changed word', () => {
    const [paragraph] = blocksOf(
      'Es gibt **heute Reis** am See.',
      'Es gibt **heute Brot** am See.',
    );
    expect(paragraph).toMatchObject({
      children: [
        { type: 'text', value: 'Es gibt ' },
        { type: 'strong', children: [{ type: 'text', value: 'heute ' }] },
        { type: 'removed', children: [{ type: 'strong', children: [{ value: 'Reis' }] }] },
        { type: 'added', children: [{ type: 'strong', children: [{ value: 'Brot' }] }] },
        { type: 'text', value: ' am See.' },
      ],
    });
  });

  it('marks a source as a whole when another chapter is named', () => {
    const [paragraph] = blocksOf(
      'Wir kochen selbst [Quelle: Küchenkonzept, 2.1].',
      'Wir kochen selbst [Quelle: Küchenkonzept, 2.4].',
    );
    expect(paragraph).toMatchObject({
      children: [
        { type: 'text', value: 'Wir kochen selbst ' },
        { type: 'removed', children: [{ type: 'reference', chapter: '2.1' }] },
        { type: 'added', children: [{ type: 'reference', chapter: '2.4' }] },
        { type: 'text', value: '.' },
      ],
    });
  });

  it('marks a word in a box of a flow, and another arrow as another flow', () => {
    expect(blocksOf(flowOf(' nach'), flowOf(' an'))).toMatchObject([
      {
        type: 'flow',
        steps: [
          { box: { children: [{ value: 'Anfang' }] } },
          {
            answers: [
              {
                box: {
                  children: [{ value: 'Das LVZ fragt ' }, { type: 'removed' }, { type: 'added' }],
                },
              },
            ],
          },
          {},
        ],
      },
    ]);
    expect(blocksOf(flowOf(''), flowOf(' {zurück 1}'))).toMatchObject([
      { type: 'flow', change: 'removed' },
      { type: 'flow', change: 'added' },
    ]);
  });

  it('marks the entry of a list and the row of a table that is new', () => {
    const [list] = blocksOf('- Teller\n- Gabel', '- Teller\n- Löffel\n- Gabel');
    expect(list).toMatchObject({
      items: [[{ type: 'paragraph' }], [{ change: 'added' }], [{ type: 'paragraph' }]],
    });
    const head = '| Tag | Menü |\n| --- | --- |\n| Montag | Reis |';
    const [table] = blocksOf(head, `${head}\n| Dienstag | Brot |`);
    expect(table).toMatchObject({
      rows: [
        [{ children: [{ type: 'text' }] }, { children: [{ type: 'text' }] }],
        [{ children: [{ type: 'added' }] }, { children: [{ type: 'added' }] }],
      ],
    });
  });

  it('shows a picture that was taken off and one with another caption', () => {
    const [pictures] = blocksOf(
      '![Die Küche](bild:kueche)\n![Das Zelt](bild:zelt)',
      '![Die grosse Küche](bild:kueche)',
    );
    expect(pictures).toMatchObject({
      pictures: [
        { key: 'kueche', caption: 'Die grosse Küche' },
        { key: 'zelt', change: 'removed' },
      ],
    });
    expect(JSON.stringify(pictures)).toContain('captionChange');
  });

  it('tells a changed question from another one', () => {
    const changed = QUESTION.replace('Wann essen', 'Um welche Zeit essen');
    const [question] = blocksOf(QUESTION, changed);
    expect(question).toMatchObject({ key: 'wann', title: 'Um welche Zeit essen wir?' });
    expect(question).toHaveProperty('titleChange');
    expect(blocksOf(QUESTION, QUESTION.replace('#wann', '#wo'))).toMatchObject([
      { key: 'wann', change: 'removed' },
      { key: 'wo', change: 'added' },
    ]);
  });
});

describe('taking a question out of a text', () => {
  it('cuts exactly that one', () => {
    const other = QUESTION.replace('#wann', '#wo');
    const cut = cutBlock(`Oben.\n\n${QUESTION}\n\n${other}\n\nUnten.`, 'frage', 'wann');
    expect(cut?.block).toBe(QUESTION);
    expect(cut?.rest).toContain(other);
    expect(cut?.rest).not.toContain('#wann');
    expect(cutBlock(QUESTION, 'aufgabe', 'wann')).toBeUndefined();
  });

  it('takes it off the page once, however often it is done', () => {
    const archived = archiveBlock(QUESTION);
    expect(archived.split('\n')[0]).toBe(':::frage{#wann archiviert}');
    expect(archiveBlock(archived)).toBe(archived);
    expect(topicOf(archived).blocks).toMatchObject([{ key: 'wann', archived: true }]);
  });
});
