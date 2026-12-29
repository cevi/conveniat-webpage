import { parseConcept } from '@/features/concepts/markdown/parse-page';
import { placeText, TASKS_PLACE } from '@/features/concepts/markdown/place-text';
import { findPassage, withoutSpaces } from '@/features/concepts/utils/passage';

const find = (text: string, quote: string, before = ''): number | undefined =>
  findPassage(withoutSpaces(text), { quote, before: withoutSpaces(before) })?.start;

describe('finding a passage', () => {
  it('does not mind other spaces and line breaks', () => {
    expect(find('Der Hof\nholt  das\tZelt.', 'holt das Zelt')).toBe(6);
  });

  it('takes the place that follows the same words', () => {
    const text = 'Am Abend um acht. Am Morgen um acht.';
    expect(find(text, 'um acht', 'Am Abend ')).toBe(7);
    expect(find(text, 'um acht', 'Am Morgen ')).toBe(22);
    // the words before it were changed, the passage is still there
    expect(find(text, 'um acht', 'Etwa ')).toBe(7);
  });

  it('says when the passage is gone', () => {
    expect(find('Der Hof holt das Zelt.', 'bringt das Zelt')).toBeUndefined();
    expect(find('Der Hof holt das Zelt.', '  ')).toBeUndefined();
  });
});

describe('the text of a place', () => {
  const parsed = parseConcept([
    {
      key: 'lager',
      markdown:
        '## Lager\n\nErst **fett**.\n\n- eins\n- zwei\n\n| Ort | Zeit |\n| --- | --- |\n| Zelt | acht |\n\n:::schritte\n![Der Plan](bild:plan)\n\n1. Öffnen {1,2}\n:::\n\n:::frage{#wann}\n### Wann?\nAm Abend.\n:::\n\n:::aufgabe{#liste}\nListe holen\n\nBeim Zelt.\n:::',
    },
  ]);

  it('holds everything the page shows there, in its order', () => {
    expect(withoutSpaces(placeText(parsed, 'lager') ?? '')).toBe(
      'LagerErstfett.einszweiOrtZeitZeltachtDerPlanÖffnenWann?AmAbend.',
    );
    expect(withoutSpaces(placeText(parsed, TASKS_PLACE) ?? '')).toBe('ListeholenBeimZelt.');
  });

  it('holds of a source what the page shows, so a comment that runs over it is found', () => {
    const text = placeText(
      parseConcept([
        {
          key: 'lager',
          markdown: '## Lager\n\nLaut [Quelle: Regeln, 2.1](https://example.org) gilt Ruhe.',
        },
      ]),
      'lager',
    );
    expect(find(text ?? '', 'Laut Regeln 2.1 gilt')).toBeDefined();
  });

  it('holds a flow in the order the page shows it, with the label of an arrow back', () => {
    const flow = parseConcept([
      {
        key: 'forum',
        markdown:
          '## Forum\n\n:::ablauf\n1. **Beitrag** im Forum\n2. Beantwortet?\n   - Ja\n   - Nein: LVZ {zurück 1}\n3. Erledigt\n:::',
      },
    ]);
    expect(withoutSpaces(placeText(flow, 'forum') ?? '')).toBe(
      'ForumBeitragimForumBeantwortet?NeinLVZzurückJaErledigt',
    );
  });

  it('is undefined for a place that is not on the page', () => {
    expect(placeText(parsed, 'kueche')).toBeUndefined();
    expect(placeText(parseConcept([]), TASKS_PLACE)).toBeUndefined();
  });
});
