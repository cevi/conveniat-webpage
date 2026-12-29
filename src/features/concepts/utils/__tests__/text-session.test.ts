import type { ConceptText } from '@/features/concepts/components/concept-context';
import { mergeTexts } from '@/features/concepts/utils/merge-text';
import type { TextSession } from '@/features/concepts/utils/text-session';
import { createTextSession, fieldValue } from '@/features/concepts/utils/text-session';

const START = 'Titel\n\nDer Hof holt das Material.\n\nEnde.';
const PIECE = 'Der Hof holt das Material.';

/** A server that brings changes together, as `concept-text.ts` does. */
const createServer = (): {
  page: () => ConceptText;
  write: (base: string, text: string) => ConceptText;
  text: () => string;
} => {
  let [text, version] = [START, 1];
  const page = (): ConceptText =>
    ({
      publishedAt: String(version).padStart(4, '0'),
      markdowns: { lager: text },
    }) as unknown as ConceptText;
  return {
    page,
    text: () => text,
    write: (base, next): ConceptText => {
      text = mergeTexts(base, next, text);
      version += 1;
      return page();
    },
  };
};

const openPiece = (session: TextSession, page: ConceptText): void => {
  const text = page.markdowns['lager'] ?? '';
  const start = text.indexOf('Der');
  const end = text.indexOf('\n\nEnde');
  session.open(page, 'lager', 'text', { start, end });
};
const valueOf = (session: TextSession): string | undefined => {
  const field = session.read();
  return field === undefined ? undefined : fieldValue(field);
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('createTextSession', () => {
  it('writes nothing twice when another field opens while a text is on its way', async () => {
    const server = createServer();
    const session = createTextSession(async ({ base, text }) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return server.write(base, text);
    }, jest.fn());
    openPiece(session, server.page());
    session.type('Der Hof holt das neue Material.');
    await jest.advanceTimersByTimeAsync(600);
    session.type('Der Hof holt das neue Material ab.');
    session.open(server.page(), 'lager', 'line', { start: 0, end: 5 });
    await jest.advanceTimersByTimeAsync(2000);
    expect(server.text()).toBe('Titel\n\nDer Hof holt das neue Material ab.\n\nEnde.');
  });

  it('ends with the same text for two people who write in the same sentence', async () => {
    const server = createServer();
    const sessions = [0, 1].map(() =>
      createTextSession(async ({ base, text }) => {
        await new Promise((resolve) => setTimeout(resolve, 120));
        return server.write(base, text);
      }, jest.fn()),
    );
    const [anna, beat] = sessions as [TextSession, TextSession];
    for (const session of sessions) openPiece(session, server.page());

    for (const [index, word] of ['im', 'grossen', 'Zelt'].entries()) {
      anna.type(`${(valueOf(anna) ?? '').slice(0, -1)} ${word}.`);
      beat.type(
        (valueOf(beat) ?? '').replace('Der ', `Der ${['ganze ', 'rote ', 'Uster '][index]}`),
      );
      await jest.advanceTimersByTimeAsync(700);
      for (const session of sessions) session.receive(server.page());
    }
    await jest.advanceTimersByTimeAsync(3000);
    for (const session of sessions) session.receive(server.page());

    expect(valueOf(anna)).toBe(valueOf(beat));
    expect(valueOf(anna)).toContain('Material im grossen Zelt.');
    expect(server.text()).toBe(`Titel\n\n${valueOf(anna) ?? ''}\n\nEnde.`);
    for (const word of ['ganze', 'rote', 'Uster']) expect(server.text()).toContain(word);
  });

  it('stays on its piece when others write above it', () => {
    const server = createServer();
    const session = createTextSession(() => new Promise(() => {}), jest.fn());
    openPiece(session, server.page());
    session.receive(server.write(START, `Neuer ${START}`));
    expect(valueOf(session)).toBe(PIECE);
  });

  it('keeps the text and sends it again when the connection fails', async () => {
    const server = createServer();
    const send = jest
      .fn<Promise<ConceptText>, [{ base: string; text: string }]>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(({ base, text }) => Promise.resolve(server.write(base, text)));
    const session = createTextSession(send, jest.fn());
    openPiece(session, server.page());
    session.type('Neu.');
    await jest.advanceTimersByTimeAsync(600);
    expect(session.read()?.status).toBe('failed');
    expect(valueOf(session)).toBe('Neu.');
    await jest.advanceTimersByTimeAsync(3100);
    expect(session.read()?.status).toBe('saved');
    expect(server.text()).toContain('Neu.');
  });

  it('deletes an emptied piece only when its field is closed', async () => {
    const server = createServer();
    const session = createTextSession(
      ({ base, text }) => Promise.resolve(server.write(base, text)),
      jest.fn(),
    );
    openPiece(session, server.page());
    session.type('');
    await jest.advanceTimersByTimeAsync(2000);
    expect(server.text()).toBe(START);
    session.close();
    await jest.advanceTimersByTimeAsync(10);
    expect(session.read()).toBeUndefined();
    expect(server.text()).not.toContain('Material');
  });

  it('sends what is left when the next piece is opened, and hands back what is refused', async () => {
    const server = createServer();
    const onLost = jest.fn();
    const session = createTextSession(() => Promise.reject(new Error('refused')), onLost);
    openPiece(session, server.page());
    session.type('Verloren?');
    openPiece(session, server.page());
    await jest.advanceTimersByTimeAsync(1);
    expect(onLost).toHaveBeenCalledWith('lager', 'Verloren?');
    expect(valueOf(session)).toBe(PIECE);
  });
});
