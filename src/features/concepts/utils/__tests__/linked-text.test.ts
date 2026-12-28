import { linkedText } from '@/features/concepts/utils/linked-text';

/** The text with every link as `[text](href)`. */
const shown = (text: string): string =>
  linkedText(text)
    .map((node) => {
      if (node.type === 'text') return node.value;
      if (node.type !== 'link') return node.type;
      return `[${node.children.map((child) => (child.type === 'text' ? child.value : '')).join('')}](${node.href})`;
    })
    .join('');

describe('linkedText', () => {
  it.each([
    [
      'Hier ändern:\nhttps://example.org/a-b/1',
      'Hier ändern:\n[https://example.org/a-b/1](https://example.org/a-b/1)',
    ],
    ['Siehe https://example.org/a.', 'Siehe [https://example.org/a](https://example.org/a).'],
    ['(https://example.org/a)', '([https://example.org/a](https://example.org/a))'],
    ['https://example.org/a_(b)', '[https://example.org/a_(b)](https://example.org/a_(b))'],
    [
      'https://example.org/a, https://example.org/b!',
      '[https://example.org/a](https://example.org/a), [https://example.org/b](https://example.org/b)!',
    ],
  ])('makes the addresses in %j links', (text, expected) => {
    expect(shown(text)).toBe(expected);
  });

  it.each(['Ohne Link', 'javascript:alert(1)', 'https://', 'http://.', '<b>fett</b>', ''])(
    'leaves %j as it was typed',
    (text) => {
      expect(shown(text)).toBe(text);
      expect(linkedText(text).some(({ type }) => type === 'link')).toBe(false);
    },
  );
});
