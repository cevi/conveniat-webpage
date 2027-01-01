/**
 * The number of the Einsatzzentrale that is part of the build, for a phone that never loaded the
 * alert settings. The settings in the CMS win wherever they are known. Undefined where a deployment
 * sets none, which leaves 112.
 *
 * Read from `process.env` and not through `@/config/environment-variables`, which the service
 * worker must not import. A docker build without the argument sets an empty text.
 */
// eslint-disable-next-line n/no-process-env
const fromBuild = process.env['NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER'];

export const BUILT_IN_EMERGENCY_PHONE_NUMBER: string | undefined =
  fromBuild === '' ? undefined : fromBuild;
