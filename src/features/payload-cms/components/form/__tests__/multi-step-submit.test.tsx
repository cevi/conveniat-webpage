/**
 * @jest-environment jsdom
 */

import { FormBlock } from '@/features/payload-cms/components/form';
import type { ExtendedFormType } from '@/features/payload-cms/components/form/types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const submitSpy = jest.fn();
let submission = { status: 'idle', errorMessage: '' };

jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));

jest.mock('@/providers/posthog-context', () => ({
  usePostHog: (): undefined => undefined,
}));

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'http://localhost:3000' },
}));

jest.mock('@/features/payload-cms/components/form/hooks/use-form-submission', () => ({
  useFormSubmission: (): Record<string, unknown> => ({
    ...submission,
    previewData: undefined,
    submit: submitSpy,
    reset: jest.fn(),
  }),
}));

/*
 * The real field renderer transitively pulls untranspiled ESM (lexical, next-auth) that jest
 * cannot load. This bug lives in the step/submit wiring, not in field rendering, so a plain
 * registered <input> per field is enough to exercise validation and navigation.
 */
jest.mock('@/features/payload-cms/components/form/components/form-field-renderer', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, unicorn/prefer-module
  const react = require('react') as typeof import('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports, unicorn/prefer-module
  const rhf = require('react-hook-form') as typeof import('react-hook-form');
  return {
    HiddenFieldsContext: react.createContext<ReadonlySet<string>>(new Set()),
    FormFieldRenderer: ({
      section,
    }: {
      section: { fields: { name: string; label: string; required?: boolean }[] };
    }): React.ReactNode => {
      const { register } = rhf.useFormContext();
      return react.createElement(
        react.Fragment,
        undefined,
        ...section.fields.map((f) =>
          react.createElement(
            'div',
            { key: f.name },
            react.createElement('label', { htmlFor: f.name }, f.label),
            react.createElement('input', {
              id: f.name,
              ...register(f.name, { required: f.required === true }),
            }),
          ),
        ),
      );
    },
  };
});

jest.mock('@/features/payload-cms/components/form/components/submission-message', () => ({
  SubmissionMessage: (): undefined => undefined,
}));

// reaches for @payload-config (server-only) at import time
// the price summary reads the prices over tRPC, which these tests have no client for
jest.mock('@/features/visit-day/components/visit-day-price-summary', () => ({
  VisitDayPriceSummary: (): null => null,
}));

jest.mock('@/features/payload-cms/components/form/job-selection', () => ({
  JobSelectionProvider: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));

const lexical = {
  root: { type: 'root', children: [], direction: undefined, format: '', indent: 0, version: 1 },
};

const config = {
  id: 'test-form',
  title: 'Test',
  submitButtonLabel: 'Absenden',
  confirmationType: 'message',
  confirmationMessage: lexical,
  _localized_status: { published: true },
  sections: [
    {
      formSection: {
        sectionTitle: 'Schritt 1',
        layout: 'standard',
        fields: [{ blockType: 'text', name: 'feld1', label: 'Feld 1', required: true }],
      },
    },
    {
      formSection: {
        sectionTitle: 'Schritt 2',
        layout: 'standard',
        fields: [{ blockType: 'text', name: 'feld2', label: 'Feld 2', required: true }],
      },
    },
  ],
} as unknown as ExtendedFormType;

const type = (label: RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

describe('multi-step form navigation', () => {
  beforeEach(() => {
    submitSpy.mockClear();
    sessionStorage.clear();
  });

  it('submits only when the submit button is clicked', async () => {
    render(<FormBlock form={config} />);

    type(/Feld 1/, 'a');
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    await screen.findByRole('button', { name: 'Absenden' });
    type(/Feld 2/, 'b');

    expect(submitSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Absenden' }));
    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1));
  });

  it('does not submit when stepping forward onto the last step again', async () => {
    render(<FormBlock form={config} />);

    // fill the whole form, reaching the last step once
    type(/Feld 1/, 'a');
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    await screen.findByRole('button', { name: 'Absenden' });
    type(/Feld 2/, 'b');

    // navigate back, then forward again -- without ever clicking "Absenden"
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    await screen.findByRole('button', { name: 'Weiter' });
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    await screen.findByRole('button', { name: 'Absenden' });

    await waitFor(() => expect(submitSpy).not.toHaveBeenCalled());
  });

  /*
   * jsdom runs a button's activation behaviour synchronously inside dispatchEvent, so it cannot
   * observe the real-browser race this guards against. What it *can* pin down is the property
   * the fix relies on: the forward button and the submit button must never be the same DOM node,
   * because patching `type` on a live node mid-click is what makes the browser submit.
   */
  it('mounts a separate DOM node for the submit button instead of retyping the next button', async () => {
    render(<FormBlock form={config} />);

    const nextButton = screen.getByRole('button', { name: 'Weiter' });
    expect(nextButton).toHaveAttribute('type', 'button');

    type(/Feld 1/, 'a');
    fireEvent.click(nextButton);

    const submitButton = await screen.findByRole('button', { name: 'Absenden' });
    expect(submitButton).toHaveAttribute('type', 'submit');
    expect(submitButton).not.toBe(nextButton);
    expect(nextButton).not.toHaveAttribute('type', 'submit');
  });
});

/** Places the form's box at `top`/`bottom` in viewport coordinates (jsdom is 768px tall). */
const placeForm = (top: number, bottom: number): void => {
  jest
    .spyOn(HTMLFormElement.prototype, 'getBoundingClientRect')
    .mockReturnValue({ top, bottom } as DOMRect);
};

const goToNextStep = async (): Promise<void> => {
  render(<FormBlock form={config} />);
  type(/Feld 1/, 'a');
  fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
  await screen.findByRole('button', { name: 'Absenden' });
};

describe('scrolling between steps', () => {
  const scrollTo = jest.fn();

  beforeEach(() => {
    sessionStorage.clear();
    scrollTo.mockClear();
    window.scrollTo = scrollTo;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('leaves the page alone when the whole form is on screen', async () => {
    placeForm(200, 700);
    await goToNextStep();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leaves the page alone when only the bottom of the form is cut off', async () => {
    placeForm(200, 1400);
    await goToNextStep();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('brings the top of the form back when the helper scrolled past it', async () => {
    placeForm(-300, 400);
    await goToNextStep();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

describe('a refused submission', () => {
  afterEach(() => {
    submission = { status: 'idle', errorMessage: '' };
  });

  it('is announced to a screen reader, with the reason', () => {
    const { rerender } = render(<FormBlock form={config} />);
    expect(screen.queryByRole('alert')).toBeNull();

    submission = { status: 'error', errorMessage: 'Es sind nicht mehr genug Plätze frei.' };
    rerender(<FormBlock form={{ ...config }} />);

    expect(screen.getByRole('alert').textContent).toBe('Es sind nicht mehr genug Plätze frei.');
  });
});
