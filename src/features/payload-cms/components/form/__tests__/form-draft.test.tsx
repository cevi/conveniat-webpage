/**
 * @jest-environment jsdom
 */

import { FormBlock } from '@/features/payload-cms/components/form';
import type { ExtendedFormType } from '@/features/payload-cms/components/form/types';
import { readFormDraft, saveFormDraft } from '@/lib/form-draft-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { Activity } from 'react';

jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));

jest.mock('@/providers/posthog-context', () => ({
  usePostHog: (): undefined => undefined,
}));

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'http://localhost:3000' },
}));

jest.mock('next/navigation', () => ({
  useRouter: (): object => ({ push: jest.fn() }),
}));

/*
 * The real field renderer transitively pulls untranspiled ESM (lexical, next-auth) that jest
 * cannot load. Which step is shown is decided before rendering any field, so a plain
 * registered <input> per field is enough.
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
      section: { fields: { name: string; label: string }[] };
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
            react.createElement('input', { id: f.name, ...register(f.name) }),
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

const section = (
  sectionTitle: string,
  fieldName: string,
  displayCondition?: { field: string; value: string },
): unknown => ({
  id: fieldName,
  formSection: {
    sectionTitle,
    layout: 'standard',
    displayCondition,
    fields: [{ blockType: 'text', name: fieldName, label: fieldName }],
  },
});

const config = {
  id: 'test-form',
  title: 'Test',
  submitButtonLabel: 'Absenden',
  confirmationType: 'message',
  _localized_status: { published: true },
  sections: [
    section('Anmeldeart', 'anmeldeart'),
    section('Rolle', 'jobhauptlager', { field: 'anmeldeart', value: 'rolle' }),
    section('Zeitfenster', 'zeitfenster', { field: 'anmeldeart', value: 'zeitfenster' }),
    section('Persönliches', 'vorname'),
  ],
} as unknown as ExtendedFormType;

const valueOf = (label: string): string | undefined =>
  screen.queryByLabelText<HTMLInputElement>(label)?.value;
const answer = (label: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const go = async (button: 'Weiter' | 'Zurück', label: string): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name: button }));
  await screen.findByLabelText(label);
};
const setVisibility = (state: DocumentVisibilityState): void => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

const fillIn = async (): Promise<void> => {
  answer('anmeldeart', 'rolle');
  await go('Weiter', 'jobhauptlager');
  answer('jobhauptlager', 'Kuechenhilfe');
  await go('Weiter', 'vorname');
  answer('vorname', 'Mia');
};
const expectEverythingBack = async (): Promise<void> => {
  expect(valueOf('vorname')).toBe('Mia');
  await go('Zurück', 'jobhauptlager');
  expect(valueOf('jobhauptlager')).toBe('Kuechenhilfe');
  await go('Zurück', 'anmeldeart');
  expect(valueOf('anmeldeart')).toBe('rolle');
};

describe('the draft of a form', () => {
  beforeEach(() => {
    sessionStorage.clear();
    setVisibility('visible');
    window.scrollTo = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    globalThis.history.replaceState(undefined, '', '/');
  });

  it('brings back the step and every answer when the form opens again', async () => {
    const { unmount } = render(<FormBlock form={config} />);
    await fillIn();
    unmount();

    render(<FormBlock form={config} />);
    await expectEverythingBack();
  });

  it('is saved when the page is hidden, before a pause in typing', async () => {
    render(<FormBlock form={config} />);
    await fillIn();
    expect(readFormDraft('test-form')?.values['vorname']).not.toBe('Mia');

    setVisibility('hidden');

    expect(readFormDraft('test-form')?.values['vorname']).toBe('Mia');
  });

  it('is saved once typing pauses', async () => {
    render(<FormBlock form={config} />);
    answer('anmeldeart', 'rolle');

    await waitFor(() => expect(readFormDraft('test-form')?.values['anmeldeart']).toBe('rolle'));
  });

  it('never replaces newer answers when a hidden page is shown again', async () => {
    saveFormDraft('test-form', { sectionId: 'anmeldeart', values: { vorname: 'Lena' } });
    const page = (mode: 'visible' | 'hidden'): React.ReactNode => (
      <Activity mode={mode}>
        <FormBlock form={config} />
      </Activity>
    );
    const { rerender } = render(page('visible'));
    await fillIn();

    rerender(page('hidden'));
    rerender(page('visible'));

    await expectEverythingBack();
  });

  it('leaves out an answer whose field an editor has removed', () => {
    saveFormDraft('test-form', {
      sectionId: 'vorname',
      values: { vorname: 'Mia', entfernt: 'x', _isUploading_plan: true },
    });
    render(<FormBlock form={config} />);

    answer('vorname', 'Lena');
    setVisibility('hidden');

    expect(readFormDraft('test-form')?.values).toEqual({
      anmeldeart: '',
      jobhauptlager: '',
      zeitfenster: '',
      vorname: 'Lena',
    });
  });

  it('starts over when a link leads down another branch', () => {
    saveFormDraft('test-form', {
      sectionId: 'vorname',
      values: { anmeldeart: 'rolle', jobhauptlager: 'Kuechenhilfe', vorname: 'Mia' },
    });
    const [first, ...others] = config.sections;
    const withChoice = {
      ...config,
      sections: [
        {
          id: 'anmeldeart',
          formSection: {
            ...first?.formSection,
            fields: [
              {
                blockType: 'select',
                name: 'anmeldeart',
                label: 'anmeldeart',
                options: [{ value: 'rolle' }, { value: 'zeitfenster' }],
              },
            ],
          },
        },
        ...others,
      ],
    } as unknown as ExtendedFormType;
    globalThis.history.replaceState(undefined, '', '/?anmeldeart=zeitfenster');

    render(<FormBlock form={withChoice} />);

    expect(valueOf('zeitfenster')).toBe('');
  });

  it.each([
    ['an embedded form', { presetValues: {} }],
    ['a preview', { isPreviewMode: true }],
  ])('is neither read nor saved by %s', (_, properties) => {
    saveFormDraft('test-form', { sectionId: 'vorname', values: { anmeldeart: 'rolle' } });
    const { unmount } = render(<FormBlock form={config} {...properties} />);
    expect(valueOf('anmeldeart')).toBe('');

    answer('anmeldeart', 'zeitfenster');
    unmount();

    expect(readFormDraft('test-form')?.values).toEqual({ anmeldeart: 'rolle' });
  });

  it('stays when sending fails and goes once the answers are sent', async () => {
    const fetchMock = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ ok: true });
    globalThis.fetch = fetchMock;
    const { unmount } = render(<FormBlock form={config} />);
    await fillIn();

    fireEvent.click(screen.getByRole('button', { name: 'Absenden' }));
    await screen.findByText(/Verbindung/);
    setVisibility('hidden');
    expect(readFormDraft('test-form')?.values['vorname']).toBe('Mia');

    fireEvent.click(screen.getByRole('button', { name: 'Absenden' }));
    await waitFor(() => expect(readFormDraft('test-form')).toBeUndefined());
    unmount();
    expect(readFormDraft('test-form')).toBeUndefined();
  });

  it('does not get in the way when the storage is full', async () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    render(<FormBlock form={config} />);
    await fillIn();
    await expectEverythingBack();
  });

  it.each([
    ['broken', '{'],
    ['in another shape', '{"anmeldeart":"rolle"}'],
    ['a day old', JSON.stringify({ savedAt: 0, sectionId: 'vorname', values: { vorname: 'Mia' } })],
  ])('is ignored when it is %s', (_, stored) => {
    saveFormDraft('test-form', { sectionId: undefined, values: {} });
    sessionStorage.setItem(sessionStorage.key(0) ?? '', stored);

    render(<FormBlock form={config} />);

    expect(valueOf('anmeldeart')).toBe('');
  });
});
