/**
 * @jest-environment jsdom
 */

import {
  EarlierAnswers,
  EarlierAnswersContext,
} from '@/features/payload-cms/components/form/earlier-answers';
import type { EarlierSubmission } from '@/features/payload-cms/components/form/types';
import { render, screen, type RenderResult } from '@testing-library/react';

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const renderBlock = (value?: Record<string, EarlierSubmission[]>): RenderResult =>
  render(
    <EarlierAnswersContext.Provider value={value}>
      <EarlierAnswers blockType="earlierAnswers" id="block" label="Eure Angaben" />
    </EarlierAnswersContext.Provider>,
  );

describe('EarlierAnswers', () => {
  it('lists each earlier submission with its answers', () => {
    renderBlock({
      block: [
        {
          id: 'a',
          title: 'Cevi Uster',
          answers: [{ field: 'gaeste', label: 'Internationale Gäste', text: 'Ja' }],
        },
      ],
    });
    expect(screen.getByText('Cevi Uster')).toBeTruthy();
    expect(screen.getByText('Internationale Gäste')).toBeTruthy();
    expect(screen.getByText('Ja')).toBeTruthy();
  });

  it('says so when the Hof has no earlier answer', () => {
    renderBlock({ block: [] });
    expect(screen.getByText(/keine frühere Antwort/)).toBeTruthy();
  });

  it('shows nothing where nobody knows the answers: a page, or a dashboard stored before', () => {
    expect(renderBlock().container.textContent).toBe('');
    expect(renderBlock({}).container.textContent).toBe('');
  });
});
