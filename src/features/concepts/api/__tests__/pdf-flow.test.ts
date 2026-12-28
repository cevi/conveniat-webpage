import { textRows } from '@/features/concepts/api/pdf-flow';
import type { ConceptInline } from '@/features/concepts/types';
import PDFDocument from 'pdfkit';

const SOURCE: ConceptInline = {
  type: 'reference',
  href: 'https://example.org/regeln',
  title: 'Regeln',
  chapter: '2.1',
};

const draw = async (
  nodes: ConceptInline[],
  width: number,
): Promise<{ rows: number; pdf: string }> => {
  const document_ = new PDFDocument({ compress: false });
  const chunks: Buffer[] = [];
  const finished = new Promise<void>((resolve) => document_.on('end', () => resolve()));
  document_.on('data', (chunk: Buffer) => chunks.push(chunk));
  const rows = textRows(document_, nodes, width, { size: 10, color: '#000000' });
  for (const [index, row] of rows.entries()) row.draw(20, 20 + index * row.height);
  document_.end();
  await finished;
  return { rows: rows.length, pdf: Buffer.concat(chunks).toString('latin1') };
};

describe('a source in the PDF', () => {
  it('leads to the document from its title and its chapter', async () => {
    const { rows, pdf } = await draw([{ type: 'text', value: 'Laut ' }, SOURCE], 400);
    expect(rows).toBe(1);
    // the title, the space and the chapter
    expect(pdf.split('/URI (https://example.org/regeln)')).toHaveLength(4);
  });

  it('is drawn without a link when the document has no address', async () => {
    const { pdf } = await draw([{ type: 'reference', title: 'Regeln' }], 400);
    expect(pdf).not.toContain('/URI');
    // the grey ground
    expect(pdf).toMatch(/ re\n/);
  });

  it('stays in a column that is narrower than its title', async () => {
    const { rows, pdf } = await draw([SOURCE], 25);
    expect(rows).toBeGreaterThan(2);
    expect(pdf).toContain('/URI (https://example.org/regeln)');
  });
});
