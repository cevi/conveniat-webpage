/**
 * @jest-environment jsdom
 */

import { Phone } from '@/features/payload-cms/components/form/phone';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';
import { useEffect } from 'react';
import type { FieldError, FieldValues, UseFormReturn } from 'react-hook-form';
import { useForm } from 'react-hook-form';

jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));

let form: UseFormReturn<FieldValues>;
const keepForm = (methods: UseFormReturn<FieldValues>): void => {
  form = methods;
};

const Harness: React.FC<{ answer: string; required: boolean }> = ({ answer, required }) => {
  const methods = useForm<FieldValues>({ defaultValues: { phone: answer } });
  useEffect(() => keepForm(methods), [methods]);
  const error = methods.formState.errors['phone'] as FieldError | undefined;
  return (
    <Phone
      blockType="phone"
      name="phone"
      label="Telefonnummer"
      required={required}
      control={methods.control}
      {...(error === undefined ? {} : { error })}
    />
  );
};

const show = (answer = '', required = true): HTMLInputElement => {
  render(<Harness answer={answer} required={required} />);
  return screen.getByRole<HTMLInputElement>('textbox', { name: 'Telefonnummer' });
};

const type = (input: HTMLInputElement, value: string): void => {
  fireEvent.change(input, { target: { value } });
};

const validate = async (): Promise<boolean> => {
  let isValid = false;
  await act(async () => {
    isValid = await form.trigger('phone');
  });
  return isValid;
};

describe('Phone', () => {
  it('starts with +41 and answers a Swiss number in its international form', async () => {
    const input = show();
    expect(screen.getByRole('button', { name: 'Vorwahl +41' })).toBeTruthy();

    type(input, '079 555 01 23');

    expect(input.value).toBe('079 555 01 23');
    expect(form.getValues('phone')).toBe('+41795550123');
    await expect(validate()).resolves.toBe(true);
  });

  it('takes the country code of a pasted number', () => {
    const input = show();
    type(input, '+49 151 5550 1234');

    expect(screen.getByRole('button', { name: 'Vorwahl +49' })).toBeTruthy();
    expect(form.getValues('phone')).toBe('+4915155501234');
  });

  it('refuses an incomplete number and says so', async () => {
    const input = show();
    type(input, '079 555');

    await expect(validate()).resolves.toBe(false);
    expect(screen.getByText(/Diese Nummer stimmt nicht/)).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('may stay empty only when it is optional', async () => {
    show('', false);
    await expect(validate()).resolves.toBe(true);
    document.body.innerHTML = '';
    show('', true);
    await expect(validate()).resolves.toBe(false);
  });

  it('keeps an answer the browser saved while the field was plain text', async () => {
    const input = show('079 555 01 23');

    expect(input.value).toBe('079 555 01 23');
    await expect(validate()).resolves.toBe(true);
  });

  it('empties when the form is reset', () => {
    const input = show();
    type(input, '079 555 01 23');
    act(() => form.reset({ phone: '' }));

    expect(input.value).toBe('');
  });
});
