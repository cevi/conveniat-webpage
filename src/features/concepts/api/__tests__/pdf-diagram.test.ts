import { flowRows } from '@/features/concepts/api/pdf-diagram';
import { textRows } from '@/features/concepts/api/pdf-flow';
import { parseTopic } from '@/features/concepts/markdown/parse-topic';
import PDFDocument from 'pdfkit';

describe('a flow in the PDF', () => {
  it('has a row for every step, so a long one is cut between two, and holds every text', async () => {
    const { topic } = parseTopic(
      'forum',
      '## Forum\n\n:::ablauf\n1. Anfang\n2. Offen?\n   - Ja: Nachfragen {zurück 1}\n   - Nein\n3. Ende\n:::',
    );
    const [block] = topic.blocks;
    if (block?.type !== 'flow') throw new Error('no flow');
    const document_ = new PDFDocument({ compress: false });
    const chunks: Buffer[] = [];
    const finished = new Promise<void>((resolve) => document_.on('end', () => resolve()));
    document_.on('data', (chunk: Buffer) => chunks.push(chunk));
    const rows = flowRows(document_, block.steps, (nodes, width, style) =>
      textRows(document_, nodes, width, style),
    );
    for (const [index, row] of rows.entries()) row.draw(20, 20 + index * 100);
    document_.end();
    await finished;
    // three steps and the gaps around them
    expect(rows).toHaveLength(5);
    const pdf = Buffer.concat(chunks).toString('latin1');
    // a word is written in pieces, with the room between two letters after each
    const words = [...pdf.matchAll(/\[(.*)\] TJ/g)].map(([, pieces = '']) =>
      Buffer.from(
        [...pieces.matchAll(/<([\da-f]+)>/g)].map(([, hex]) => hex).join(''),
        'hex',
      ).toString('latin1'),
    );
    expect(words.toSorted()).toEqual(
      ['Anfang', 'Ende', 'Ja', 'Nachfragen', 'Nein', 'Offen?', 'zurück'].toSorted(),
    );
  });
});
