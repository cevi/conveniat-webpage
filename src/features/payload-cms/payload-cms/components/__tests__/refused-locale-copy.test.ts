import { withRefusedCopy } from '@/features/payload-cms/payload-cms/components/refused-locale-copy';
import type { ServerFunctionClient } from 'payload';

jest.mock('@payloadcms/ui', () => ({}));

const answering = (answer: unknown): ServerFunctionClient =>
  withRefusedCopy(() => Promise.resolve(answer));

describe('withRefusedCopy', () => {
  it('fails a copy the server refused with the text the editor reads', async () => {
    const send = answering({ refusal: 'Es wurde nichts gespeichert' });
    await expect(send({ name: 'copy-data-from-locale', args: {} })).rejects.toThrow(
      'Es wurde nichts gespeichert',
    );
  });

  it('passes on a document that was copied', async () => {
    const send = answering({ id: '1' });
    await expect(send({ name: 'copy-data-from-locale', args: {} })).resolves.toEqual({ id: '1' });
  });
});
