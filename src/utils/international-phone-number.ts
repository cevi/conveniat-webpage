import { COUNTRY_DIAL_CODES } from '@/utils/country-dial-codes';

/** The country calling code of a number that names none. */
export const DEFAULT_DIAL_CODE = '41';

const DIAL_CODES = new Set(Object.values(COUNTRY_DIAL_CODES));

/** E.164 allows fifteen digits, the calling code included. */
const MAX_DIGITS = 15;

/** How many digits follow the calling code, for countries where a mobile number has one length. */
const NATIONAL_DIGITS: Readonly<Record<string, number>> = {
  '1': 10,
  '33': 9,
  '34': 9,
  '41': 9,
  '44': 10,
  '45': 8,
  '47': 8,
  '48': 9,
  '351': 9,
  '420': 9,
  '421': 9,
};

/** What people dial before a number within their country, where it is not a single 0. */
const TRUNK_PREFIXES: Readonly<Record<string, RegExp>> = {
  '7': /^8(?=\d{10}$)/,
  '36': /^06/,
  '375': /^8?0/,
  '993': /^8/,
};

/** In these countries a leading 0 is part of the number and is dialled from abroad as well. */
const KEEPS_LEADING_ZERO = new Set(['39', '225', '229', '242', '378']);

/** A phone number in two parts, the way the app asks for it. */
export interface PhoneNumberParts {
  /** the country calling code without the plus, e.g. `41` */
  dialCode: string;
  /** what comes after it */
  national: string;
}

/** Without whatever people put between the digits, and the trunk prefix in "+41 (0)79 ...". */
const compact = (input: string): string =>
  input.replaceAll(/\(0\)|[\s()./\-\u2010-\u2015]/g, '').replace(/^00/, '+');

/** Swiss numbers as they are written in Switzerland, any other in threes. */
const groupDigits = (dialCode: string, national: string): string =>
  dialCode === DEFAULT_DIAL_CODE
    ? national.replace(/^(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4')
    : national.replaceAll(/(\d{3})(?=\d{2})/g, '$1 ');

/**
 * Takes the calling code off a number that starts with one, as `+49` or `0049`. No calling code is
 * the start of another, so it is known as soon as its last digit is typed.
 *
 * @returns undefined for a number without a calling code, or with one no country has
 */
export const splitInternationalPhoneNumber = (input: string): PhoneNumberParts | undefined => {
  const number = compact(input);
  if (!/^\+\d+$/.test(number)) return undefined;
  const dialCode = [2, 3, 4]
    .map((end) => number.slice(1, end))
    .find((code) => DIAL_CODES.has(code));
  if (dialCode === undefined) return undefined;
  return { dialCode, national: groupDigits(dialCode, number.slice(1 + dialCode.length)) };
};

const isComplete = (dialCode: string, national: string): boolean => {
  if (!/^\d+$/.test(national) || dialCode.length + national.length > MAX_DIGITS) return false;
  const digits = NATIONAL_DIGITS[dialCode];
  if (digits !== undefined) return national.length === digits;
  // only small countries, whose calling codes have three digits, have numbers this short
  return national.length >= (dialCode.length === 3 ? 4 : 7);
};

/**
 * Turns a phone number as somebody types it into its international form without spaces, e.g.
 * `079 123 45 67` into `+41791234567`. A calling code in the number wins over the one given.
 *
 * @param dialCode the country calling code of a number that names none
 * @returns undefined when it is not a complete phone number
 */
export const toInternationalPhoneNumber = (
  input: string,
  dialCode: string = DEFAULT_DIAL_CODE,
): string | undefined => {
  const parts = splitInternationalPhoneNumber(input) ?? { dialCode, national: input };
  const digits = compact(parts.national);
  const national = KEEPS_LEADING_ZERO.has(parts.dialCode)
    ? digits
    : digits.replace(TRUNK_PREFIXES[parts.dialCode] ?? /^0/, '');
  return isComplete(parts.dialCode, national) ? `+${parts.dialCode}${national}` : undefined;
};

/** An international number the way people read it: `+41 79 123 45 67`. */
export const formatInternationalPhoneNumber = (phoneNumber: string): string => {
  const parts = splitInternationalPhoneNumber(phoneNumber);
  return parts === undefined ? phoneNumber : `+${parts.dialCode} ${parts.national}`;
};
