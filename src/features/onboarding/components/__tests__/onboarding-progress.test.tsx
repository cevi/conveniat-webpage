/**
 * @jest-environment jsdom
 */
import { OnboardingProgress } from '@/features/onboarding/components/onboarding-progress';
import { OnboardingStep } from '@/features/onboarding/types';
import type { Locale } from '@/types/types';
import { render, screen } from '@testing-library/react';

const renderProgress = (currentStep: OnboardingStep, locale: Locale = 'de'): void => {
  render(<OnboardingProgress locale={locale} currentStep={currentStep} onStepClick={jest.fn()} />);
};

describe('OnboardingProgress', () => {
  it.each<[Locale, string, string]>([
    ['de', 'Schritt 4 von 6', 'Schritt 4 von 6, Notfallnummern'],
    ['en', 'Step 4 of 6', 'Step 4 of 6, Emergency numbers'],
    ['fr', 'Étape 4 sur 6', 'Étape 4 sur 6, Numéros d’urgence'],
  ])('names the open step in %s and marks it as current', (locale, line, name) => {
    renderProgress(OnboardingStep.EmergencyContact, locale);

    expect(screen.getByText(line)).toBeTruthy();
    expect(screen.getByRole('button', { current: 'step' }).getAttribute('aria-label')).toBe(name);
  });

  it('switches off the steps that are still ahead', () => {
    renderProgress(OnboardingStep.EmergencyContact);

    const isDisabled = screen
      .getAllByRole<HTMLButtonElement>('button')
      .map((button) => button.disabled);
    expect(isDisabled).toEqual([false, false, false, false, true, true]);
  });

  it('claims no open step while the app is still checking', () => {
    renderProgress(OnboardingStep.Checking);

    expect(screen.queryByRole('button', { current: 'step' })).toBeNull();
    expect(screen.queryByText(/^Schritt/)).toBeNull();
  });
});
