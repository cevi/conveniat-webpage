/** Swiss numbers have nine digits after the country code; other countries up to fifteen in all. */
const INTERNATIONAL_NUMBER = /^\+(?:41[1-9]\d{8}|(?!41|0)\d{8,15})$/;

/**
 * Turns a phone number as somebody types it into its international form without spaces, e.g.
 * `079 123 45 67` into `+41791234567`. A number without a country code is a Swiss one.
 *
 * @returns undefined when it is not a complete phone number
 */
export const toInternationalPhoneNumber = (input: string): string | undefined => {
  // whatever people put between the digits, and the trunk prefix in "+41 (0)79 ..."
  const compact = input.replaceAll(/\(0\)|[\s()./\-\u2010-\u2015]/g, '');
  const number = compact.replace(/^00/, '+').replace(/^0/, '+41');
  return INTERNATIONAL_NUMBER.test(number) ? number : undefined;
};

/** An international number the way people read it: `+41 79 123 45 67`. Only Swiss ones are grouped. */
export const formatInternationalPhoneNumber = (phoneNumber: string): string =>
  phoneNumber.replace(/^\+41(\d{2})(\d{3})(\d{2})(\d{2})$/, '+41 $1 $2 $3 $4');
