import { isPushReminderDue } from '@/features/onboarding/utils/push-reminder-due';

const at = (iso: string): Date => new Date(iso);

describe('the push reminder on Home', () => {
  it('shows for somebody who never went on without push', () => {
    expect(isPushReminderDue(0, at('2027-03-01T10:00:00Z'))).toBe(true);
  });

  it('is gone after going on without push, until the Hauptlager starts', () => {
    const declinedAt = at('2027-03-01T10:00:00Z').getTime();
    expect(isPushReminderDue(declinedAt, at('2027-07-23T21:59:00Z'))).toBe(false);
    // midnight in Zurich
    expect(isPushReminderDue(declinedAt, at('2027-07-23T22:00:00Z'))).toBe(true);
  });

  it('stays gone for whoever goes on without push during the camp', () => {
    const declinedAt = at('2027-07-24T08:00:00Z').getTime();
    expect(isPushReminderDue(declinedAt, at('2027-07-30T10:00:00Z'))).toBe(false);
  });
});
