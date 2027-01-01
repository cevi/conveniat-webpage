/**
 * @jest-environment jsdom
 */
import { StreamedPart } from '@/components/error-boundary/streamed-part';
import { reportPageError } from '@/utils/report-page-error';
import { render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@/utils/report-page-error', () => ({ reportPageError: jest.fn() }));

/** How React fails a server component whose rows never arrived. */
const DroppedStream: React.FC = () => {
  throw new Error('Minified React error #412; visit https://react.dev/errors/412');
};

describe('a streamed part of the layout', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => {
    jest.restoreAllMocks();
    jest.mocked(reportPageError).mockClear();
  });

  it('keeps the shell version, and the page around it, when its stream dropped', () => {
    render(
      <main>
        <StreamedPart fallback={<p>published menu</p>}>
          <DroppedStream />
        </StreamedPart>
        <p>page</p>
      </main>,
    );
    expect(screen.getByText('published menu')).toBeInTheDocument();
    expect(screen.getByText('page')).toBeInTheDocument();
  });

  it('leaves the part out, and not the page, when the shell version fails as well', () => {
    render(
      <main>
        <StreamedPart fallback={<DroppedStream />}>
          <DroppedStream />
        </StreamedPart>
        <p>page</p>
      </main>,
    );
    expect(screen.getByText('page')).toBeInTheDocument();
  });

  it('comes back with the next data of the page', () => {
    const { rerender } = render(
      <StreamedPart fallback={<DroppedStream />}>
        <DroppedStream />
      </StreamedPart>,
    );
    rerender(
      <StreamedPart fallback={<p>published menu</p>}>
        <p>draft menu</p>
      </StreamedPart>,
    );
    expect(screen.getByText('draft menu')).toBeInTheDocument();
  });

  it('shows the streamed version once it arrived', () => {
    render(
      <StreamedPart fallback={<p>published menu</p>}>
        <p>draft menu</p>
      </StreamedPart>,
    );
    expect(screen.getByText('draft menu')).toBeInTheDocument();
    expect(screen.queryByText('published menu')).not.toBeInTheDocument();
  });

  it.each([
    ['a fault in the browser', new TypeError('x is undefined'), 1],
    ['a dropped connection', new Error('Connection closed.'), 0],
    ['a server error', Object.assign(new Error('Server error'), { digest: '123' }), 0],
  ])('reports faults in the browser only: %s', (_name, error, reports) => {
    const Failing: React.FC = () => {
      throw error;
    };
    render(
      <StreamedPart fallback={<></>}>
        <Failing />
      </StreamedPart>,
    );
    expect(reportPageError).toHaveBeenCalledTimes(reports);
  });
});
