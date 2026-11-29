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

    press('Übernachtung in der Region Goms');
    expect(answers()['oev_abo_1']).toBe('goms');
  });
});
