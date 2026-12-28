import { topicAnchorOf } from '@/features/concepts/markdown/anchors';
import { contentsOf } from '@/features/concepts/markdown/contents';
import { parseConcept } from '@/features/concepts/markdown/parse-page';

const topic = (title: string): { key: string; title: string } => ({ key: title, title });

const anchorsOf = (markdown: string): string[] =>
  parseConcept([{ key: 'hof-kueche', markdown: `## Küche\n\n${markdown}` }]).topics.flatMap(
    ({ blocks }) => blocks.flatMap((block) => (block.type === 'heading' ? [block.anchor] : [])),
  );

describe('contentsOf', () => {
  it('puts the topics without a number below the chapter before them', () => {
    const entries = contentsOf(
      ['Zugang', '1. Zelte', 'Aufbau', 'Abbau', '2. Küche', '10. Abfall'].map((title) =>
        topic(title),
      ),
    );

    expect(
      entries.map(({ title, children }) => [title, children.map((child) => child.title)]),
    ).toEqual([
      ['Zugang', []],
      ['1. Zelte', ['Aufbau', 'Abbau']],
      ['2. Küche', []],
      ['10. Abfall', []],
    ]);
  });

  it('is a flat list on a page without numbers', () => {
    const entries = contentsOf([topic('Zelte'), topic('3 Zelte für alle'), topic('Küche')]);

    expect(entries.map(({ children }) => children)).toEqual([[], [], []]);
  });
});

describe('the ids of subheadings', () => {
  it('are made of the topic and the words, each only once in a topic', () => {
    expect(anchorsOf('### Töpfe & **Geschirr**\n\n#### Regeln\n\n### Regeln\n\n### ?!')).toEqual([
      'thema-hof-kueche--toepfe-geschirr',
      'thema-hof-kueche--regeln',
      'thema-hof-kueche--regeln-2',
      'thema-hof-kueche--titel',
    ]);
  });

  it('name their topic, so a link still leads there after the words changed', () => {
    expect(topicAnchorOf('thema-hof-kueche--toepfe-geschirr')).toBe('thema-hof-kueche');
    expect(topicAnchorOf('thema-hof-kueche')).toBeUndefined();
  });
});
