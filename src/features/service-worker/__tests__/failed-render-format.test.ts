import { isFailedRender } from '@/features/service-worker/offline-support/failed-render';
import { execFileSync } from 'node:child_process';

/**
 * Renders a page with the React server and the inlining that ship inside Next.js. A failed page
 * that is not recognised is saved without a word, so this is what notices a new Flight format.
 * It runs in a process of its own, because React loads its server part only under the
 * `react-server` condition, and its production format only with `NODE_ENV=production`.
 */
const RENDER = `
  import React from 'next/dist/compiled/react/index.js';
  import { renderToReadableStream } from 'next/dist/compiled/react-server-dom-turbopack/server.node.js';
  import inlining from 'next/dist/server/app-render/use-flight-response.js';

  const [text, digest] = JSON.parse(process.argv[1]);
  const Part = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1));
    if (digest) throw new Error('failed');
    return React.createElement('p', null, text);
  };
  const render = () =>
    renderToReadableStream(
      { text, part: React.createElement(React.Suspense, null, React.createElement(Part)) },
      {},
      { onError: () => digest },
    );
  const read = (stream) => new Response(stream).text();
  const html = inlining.createInlinedDataReadableStream(render(), undefined, null);
  console.log(JSON.stringify({ payload: await read(render()), page: await read(html) }));
`;

const render = (text: string, digest?: string): { payload: string; page: string } =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--conditions=react-server',
        '--input-type=module',
        '--eval',
        RENDER,
        JSON.stringify([text, digest]),
      ],
      { encoding: 'utf8', env: { ...process.env, NODE_ENV: 'production' } },
    ),
  ) as { payload: string; page: string };

/** Long enough for React to send it as a row of its own, with an error row as its content. */
const LONG_TEXT = 'Zürich\n5:E{"digest":"4218104096"}\n'.repeat(50);

describe('a page as React and Next.js send it', () => {
  it.each([
    ['that rendered', undefined, false],
    ['with a part that threw', '4218104096', true],
    ['that redirects', 'NEXT_REDIRECT;replace;/fr/accueil;307;', false],
  ])('%s', async (_case, digest, isFailed) => {
    const { payload, page } = render(LONG_TEXT, digest);

    await expect(
      isFailedRender(new Response(payload, { headers: { 'Content-Type': 'text/x-component' } })),
    ).resolves.toBe(isFailed);
    await expect(
      isFailedRender(new Response(page, { headers: { 'Content-Type': 'text/html' } })),
    ).resolves.toBe(isFailed);
  });
});
