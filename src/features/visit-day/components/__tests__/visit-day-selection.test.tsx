/**
 * @jest-environment jsdom
 */

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

jest.mock('@/trpc/client', () => ({
  useTRPC: (): unknown => ({
    visitDay: {
      getVisitDayHofList: { queryOptions: (): unknown => ({ queryKey: ['hoefe'] }) },
      getVisitDayList: { queryOptions: (): unknown => ({ queryKey: ['days'] }) },
    },
  }),
}));

// one day without a Hof, with places to spare
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }): unknown => ({
    data:
      queryKey[0] === 'days'
        ? [{ date: '2027-07-28', free: 100, freeWithoutLunch: 100, freeExternal: 50 }]
        : [],
    isLoading: false,
    isError: false,
    fetchStatus: 'idle',
  }),
}));

import type { VisitDaySelectionBlock } from '@/features/payload-cms/components/form/types';
import { VisitDaySelection } from '@/features/visit-day/components/visit-day-selection';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type React from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { FormProvider, useForm } from 'react-hook-form';

const field: VisitDaySelectionBlock = {
  blockType: 'visitDaySelection',
  name: 'hof',
  personCountField: 'anzahl_personen',
  dayField: 'besuchstag',
  registrationNumberField: 'anmeldenummer',
  lunchField: 'mittagessen',
  maxPersons: 2,
  childCountField: 'anzahl_kinder',
  mealField: 'essen',
  travelPassField: 'oev_abo',
};

let form: UseFormReturn<FieldValues> | undefined;

const Harness: React.FC<{ onForm?: (methods: UseFormReturn<FieldValues>) => void }> = ({
  onForm = (methods): void => {
    form = methods;
  },
}) => {
  const methods = useForm<FieldValues>();
  onForm(methods);
  return (
    <FormProvider {...methods}>
      <VisitDaySelection
        {...field}
        control={methods.control}
        registerAction={methods.register as never}
      />
    </FormProvider>
  );
};

const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

const answers = (): FieldValues => form?.getValues() ?? {};

/** The rows of a person's SBB question, by their label. */
const travelPassRows = (heading: string): HTMLElement[] => {
  const section = screen.getByRole('heading', { name: heading }).closest('section');
  if (section === null) throw new Error(`no section ${heading}`);
  return within(within(section).getByRole('group', { name: /SBB-Tageskarte/ })).getAllByRole(
    'button',
  );
};

describe('children under 6 in the Besuchstag field', () => {
  it('follow the persons, travel under 6 without choice, and pay no day pass', () => {
    render(<Harness />);
    press('1 Person');
    press('Kind unter 6 Jahren hinzufügen');

    const rows = travelPassRows('Kind 1 (unter 6 Jahren)');
    const chosen = rows.filter((row) => row.getAttribute('aria-pressed') === 'true');
    expect(chosen.map((row) => row.textContent)).toEqual([
      'Ohne SBB-Tageskarte',
      'Unter 6 Jahre alt',
    ]);
    expect(rows.filter((row) => !row.hasAttribute('disabled')).length).toBe(2);
    expect(answers()).toMatchObject({ anzahl_kinder: '1', oev_abo_2: 'unter_6' });
  });

  it('move behind a second person, who chooses their own travel pass', () => {
    render(<Harness />);
    press('1 Person');
    press('Kind unter 6 Jahren hinzufügen');

    press('2 Personen');

    expect(answers()).toMatchObject({ oev_abo_3: 'unter_6' });
    expect(answers()['oev_abo_2']).toBeUndefined();
    expect(screen.getByRole('heading', { name: 'Person 2' })).toBeTruthy();
  });

  it('leave no answers behind once removed', () => {
    render(<Harness />);
    press('1 Person');
    press('Kind unter 6 Jahren hinzufügen');
    press('Kind unter 6 Jahren hinzufügen');

    press('Kind 1 entfernen');

    expect(answers()).toMatchObject({ anzahl_kinder: '1', oev_abo_2: 'unter_6' });
    expect(answers()['oev_abo_3']).toBeUndefined();
  });

  it('are offered no more after five, without saying so', () => {
    render(<Harness />);
    press('1 Person');
    for (let child = 0; child < 5; child++) press('Kind unter 6 Jahren hinzufügen');

    expect(screen.queryByRole('button', { name: 'Kind unter 6 Jahren hinzufügen' })).toBeNull();
    expect(screen.queryByText(/höchstens|maximal/i)).toBeNull();
  });

  it('ask a person without the day pass why', async () => {
    render(<Harness />);
    press('1 Person');
    const [, without] = travelPassRows('Person 1');
    fireEvent.click(without as HTMLElement);

    let valid = true;
    await act(async () => {
      valid = (await form?.trigger('oev_abo_1')) ?? true;
    });
    expect(valid).toBe(false);
    expect(screen.getByText('Bitte wähle einen Grund.')).toBeTruthy();

    press('Übernachtung in der Region Goms (nehme den Zug mit eigenem Billett)');
    expect(answers()['oev_abo_1']).toBe('goms_mit_zug');
  });
});

/** Opens a person's meal dropdown and takes an option of it. */
const chooseMeal = (heading: string, meal: string): void => {
  const section = screen.getByRole('heading', { name: heading }).closest('section');
  if (section === null) throw new Error(`no section ${heading}`);
  fireEvent.keyDown(within(section).getByRole('combobox'), { key: 'ArrowDown' });
  fireEvent.click(within(section).getByRole('option', { name: meal }));
};

/** The meal a person's dropdown shows, or its placeholder. */
const shownMeal = (heading: string): string => {
  const section = screen.getByRole('heading', { name: heading }).closest('section');
  return (
    section?.querySelector('[class*="singleValue"],[class*="single-value"]')?.textContent ?? ''
  );
};

describe('the eating habits in the Besuchstag field', () => {
  const familyWithLunch = (): void => {
    render(<Harness />);
    press('1 Person');
    press('Kind unter 6 Jahren hinzufügen');
    press('Kind unter 6 Jahren hinzufügen');
    press(/Ja, wir essen/);
    chooseMeal('Person 1', 'Fleisch');
    chooseMeal('Kind 1 (unter 6 Jahren)', 'Vegi');
    chooseMeal('Kind 2 (unter 6 Jahren)', 'Laktosefrei (Vegi)');
  };

  it('are asked of every person and child, each under their own number', () => {
    familyWithLunch();

    expect(answers()).toMatchObject({
      essen_1: 'fleisch',
      essen_2: 'vegi',
      essen_3: 'laktosefrei_vegi',
    });
  });

  it('are required of a child too', async () => {
    render(<Harness />);
    press('1 Person');
    press('Kind unter 6 Jahren hinzufügen');
    press(/Ja, wir essen/);
    chooseMeal('Person 1', 'Fleisch');

    let isValid: boolean | undefined;
    await act(async () => {
      isValid = await form?.trigger('essen_2');
    });

    expect(isValid).toBe(false);
  });

  it('stay with the child when a second person comes', () => {
    familyWithLunch();

    press('2 Personen');

    expect(answers()).toMatchObject({
      essen_1: 'fleisch',
      essen_3: 'vegi',
      essen_4: 'laktosefrei_vegi',
    });
    expect(answers()['essen_2']).toBeUndefined();
    expect(shownMeal('Person 2')).toBe('');
    expect(shownMeal('Kind 1 (unter 6 Jahren)')).toBe('Vegi');
  });

  it('go with the child that is removed, not with the last one', () => {
    familyWithLunch();

    press('Kind 1 entfernen');

    expect(answers()).toMatchObject({ essen_1: 'fleisch', essen_2: 'laktosefrei_vegi' });
    expect(answers()['essen_3']).toBeUndefined();
    expect(shownMeal('Kind 1 (unter 6 Jahren)')).toBe('Laktosefrei (Vegi)');
  });

  it('are neither asked nor sent without lunch', () => {
    familyWithLunch();

    press(/Nein, wir verpflegen/);

    expect(screen.queryByText('Essgewohnheiten')).toBeNull();
    expect(answers()['essen_1']).toBeUndefined();
    expect(answers()['essen_3']).toBeUndefined();
  });
});
