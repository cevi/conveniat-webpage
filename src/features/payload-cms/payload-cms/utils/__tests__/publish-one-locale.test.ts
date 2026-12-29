/** @jest-environment node */
// Payload does not export the function, and it is what `patches/payload.patch` changes
import { mergeLocalizedData } from '../../../../../../node_modules/payload/dist/utilities/mergeLocalizedData.js';

type Row = Record<string, unknown>;

/** What is live after French is published: the draft's rows, with the other languages as live. */
const publishFrench = (fields: unknown[], draft: Row, live: Row): Row =>
  mergeLocalizedData({
    configBlockReferences: [],
    dataWithLocales: draft,
    docWithLocales: live,
    fields: fields as Parameters<typeof mergeLocalizedData>[0]['fields'],
    localesToUpdate: ['fr'],
  });

// Payload adds the id to the fields of every array and block itself
const rowFields = [
  { name: 'text', type: 'text', localized: true },
  { name: 'id', type: 'text' },
];

describe('publishing one language of a document with rows', () => {
  it('keeps the German text of a row that moved down', () => {
    const live = {
      sections: [
        { id: 'a', text: { de: 'A', fr: 'A fr' } },
        { id: 'b', text: { de: 'B', fr: 'B fr' } },
      ],
    };
    const draft = {
      sections: [
        { id: 'new', text: { fr: 'Neu fr' } },
        { id: 'a', text: { de: 'A Entwurf', fr: 'A fr' } },
        { id: 'b', text: { de: 'B', fr: 'B fr neu' } },
      ],
    };

    expect(
      publishFrench([{ name: 'sections', type: 'array', fields: rowFields }], draft, live),
    ).toEqual({
      sections: [
        { id: 'new', text: { fr: 'Neu fr' } },
        { id: 'a', text: { de: 'A', fr: 'A fr' } },
        { id: 'b', text: { de: 'B', fr: 'B fr neu' } },
      ],
    });
  });

  it('does not give a block the German text of the block it replaced', () => {
    const blocks = [
      { slug: 'quote', fields: rowFields },
      { slug: 'note', fields: rowFields },
    ];
    const live = {
      content: [
        { id: 'a', blockType: 'quote', text: { de: 'A' } },
        { id: 'b', blockType: 'note', text: { de: 'B' } },
      ],
    };
    const draft = { content: [{ id: 'b', blockType: 'note', text: { de: 'B', fr: 'B fr' } }] };

    expect(publishFrench([{ name: 'content', type: 'blocks', blocks }], draft, live)).toEqual({
      content: [{ id: 'b', blockType: 'note', text: { de: 'B', fr: 'B fr' } }],
    });
  });
});
