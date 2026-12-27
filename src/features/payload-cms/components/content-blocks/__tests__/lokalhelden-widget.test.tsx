/**
 * @jest-environment jsdom
 */

import { LokalheldenWidget } from '@/features/payload-cms/components/content-blocks/lokalhelden-widget';
import { render, screen } from '@testing-library/react';

jest.mock('@/features/payload-cms/components/content-blocks/lokalhelden-widget.css', () => ({}));

// Stands in for the lokalhelden script: `outcome` decides whether it loads.
let outcome: 'ready' | 'error' = 'ready';
jest.mock('next/script', () => ({
  __esModule: true,
  default: ({ onReady, onError }: { onReady?: () => void; onError?: () => void }): null => {
    // Like next/script, the callbacks fire after mount.
    queueMicrotask(() => (outcome === 'ready' ? onReady?.() : onError?.()));
    return null;
  },
}));

const projectUrl = 'https://www.lokalhelden.ch/conveniat27-mir-sind-cevi';

/** Mimics widget.js: renders every container it finds by prepending its card. */
const loadWidget = jest.fn((): void => {
  for (const element of document.querySelectorAll<HTMLElement>('.cf-project-widget')) {
    element.innerHTML = `<p>card ${element.dataset['id'] ?? ''}</p>` + element.innerHTML;
  }
});

beforeEach(() => {
  outcome = 'ready';
  loadWidget.mockClear();
  Object.assign(globalThis, { loadWidget });
});

describe('LokalheldenWidget', () => {
  it('renders the project in the page language', async () => {
    const { container } = render(
      <LokalheldenWidget projectId={27_125} projectUrl={projectUrl} locale="fr" />,
    );

    expect(await screen.findByText('card 27125')).toBeInTheDocument();
    const widget = container.querySelector<HTMLElement>('.cf-project-widget');
    expect(widget?.dataset['lang']).toBe('fr');
    expect(screen.getByRole('link', { name: 'Faire un don' })).toHaveAttribute('href', projectUrl);
  });

  it('removes the widget when the block unmounts', async () => {
    const { unmount } = render(
      <LokalheldenWidget projectId={27_125} projectUrl={projectUrl} locale="de" />,
    );
    await screen.findByText('card 27125');
    unmount();

    expect(document.querySelector('.cf-project-widget')).toBeNull();
  });

  it('links to the project when the script cannot load', async () => {
    outcome = 'error';
    render(<LokalheldenWidget projectId={27_125} projectUrl={projectUrl} locale="de" />);

    expect(await screen.findByRole('link', { name: /Jetzt spenden/ })).toHaveAttribute(
      'href',
      projectUrl,
    );
    expect(loadWidget).not.toHaveBeenCalled();
  });

  it('renders nothing for a draft without a valid project', () => {
    const { container } = render(
      <LokalheldenWidget projectId={27_125} projectUrl="https://example.com/x" locale="de" />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
