import {
  formatInternationalPhoneNumber,
  toInternationalPhoneNumber,
} from '@/utils/international-phone-number';

describe('toInternationalPhoneNumber', () => {
  it.each([
    ['079 555 01 23', '+41795550123'],
    ['0795550123', '+41795550123'],
    ['+41 79 555 01 23', '+41795550123'],
    ['+41 (0)79 555 01 23', '+41795550123'],
    ['0041 79 555 01 23', '+41795550123'],
    ['079/555.01-23', '+41795550123'],
    ['+49 151 5550 1234', '+4915155501234'],
    ['0033 6 55 50 12 34', '+33655501234'],
  ])('takes %s as %s', (typed, stored) => {
    expect(toInternationalPhoneNumber(typed)).toBe(stored);
  });

  it.each(['', '079 12', '079 555 01 234', '112', '79 555 01 23', '+41 079 555 01 23', 'Anna'])(
    'refuses «%s»',
    (typed) => {
      expect(toInternationalPhoneNumber(typed)).toBeUndefined();
    },
  );
});

describe('formatInternationalPhoneNumber', () => {
  it('groups a Swiss number and leaves any other as it is', () => {
    expect(formatInternationalPhoneNumber('+41795550123')).toBe('+41 79 555 01 23');
    expect(formatInternationalPhoneNumber('+4915155501234')).toBe('+4915155501234');
  });
});
