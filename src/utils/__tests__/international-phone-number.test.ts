import {
  formatInternationalPhoneNumber,
  splitInternationalPhoneNumber,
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
    ['79 555 01 23', '+41795550123'],
    ['+423 555 01 23', '+4235550123'],
  ])('takes %s as %s', (typed, stored) => {
    expect(toInternationalPhoneNumber(typed)).toBe(stored);
  });

  it.each([
    '',
    '079 12',
    '079 555 01 234',
    '112',
    '+999 79 555 01 23',
    '+49 151 5',
    '+1 555 0123',
    'Anna',
  ])('refuses «%s»', (typed) => {
    expect(toInternationalPhoneNumber(typed)).toBeUndefined();
  });
});

describe('toInternationalPhoneNumber with a chosen country code', () => {
  it.each([
    ['0151 5550 1234', '49', '+4915155501234'],
    ['06 20 555 0123', '36', '+36205550123'],
    // in Italy the 0 belongs to the number
    ['06 5550 1234', '39', '+390655501234'],
    ['(555) 555-0123', '1', '+15555550123'],
    ['+44 7700 900123', '49', '+447700900123'],
  ])('takes %s with +%s as %s', (typed, dialCode, stored) => {
    expect(toInternationalPhoneNumber(typed, dialCode)).toBe(stored);
  });

  it('refuses a number that is too short for the country', () => {
    expect(toInternationalPhoneNumber('079 555 01 23', '1')).toBeUndefined();
  });
});

describe('splitInternationalPhoneNumber', () => {
  it('knows the country code as soon as its last digit is typed', () => {
    expect(splitInternationalPhoneNumber('+4')).toBeUndefined();
    expect(splitInternationalPhoneNumber('+49')).toEqual({ dialCode: '49', national: '' });
    expect(splitInternationalPhoneNumber('0044')).toEqual({ dialCode: '44', national: '' });
    expect(splitInternationalPhoneNumber('+42')).toBeUndefined();
    expect(splitInternationalPhoneNumber('+423')).toEqual({ dialCode: '423', national: '' });
  });

  it('leaves a number without a country code alone', () => {
    expect(splitInternationalPhoneNumber('079 555 01 23')).toBeUndefined();
  });
});

describe('formatInternationalPhoneNumber', () => {
  it('groups the digits behind the country code', () => {
    expect(formatInternationalPhoneNumber('+41795550123')).toBe('+41 79 555 01 23');
    expect(formatInternationalPhoneNumber('+4915155501234')).toBe('+49 151 555 012 34');
  });
});
