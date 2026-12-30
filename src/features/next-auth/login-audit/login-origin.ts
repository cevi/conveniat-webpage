import { environmentVariables } from '@/config/environment-variables';
import { createLogger } from '@/utils/server-logger';
import type { CityResponse } from 'mmdb-lib';
import { Reader } from 'mmdb-lib';
import { createHmac, hkdfSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';

const logger = createLogger('login-audit');

/**
 * Where a login came from and with what, as the audit log keeps it: the families of the browser
 * and the operating system, the country and, with a city database, the city of the address, and a
 * keyed hash of the address. The address itself, the full user agent and the cookies are never
 * kept.
 */
export interface LoginOrigin {
  browser: string;
  os: string;
  /** ISO 3166 code; missing when the address is unknown or not in the database */
  country?: string;
  city?: string;
  /** see `hashClientAddress` */
  ip?: string;
  /** the `User-Agent` header, cut to `USER_AGENT_LENGTH`; missing when the request sent none */
  userAgent?: string;
  /**
   * The address itself. Only the notice to the person and the page of its link show it, so that
   * they can recognise their own network; the audit log keeps the hash alone.
   */
  address?: string;
}

/**
 * The address of the client. Traefik drops the `X-Forwarded-For` a client sends and writes the
 * address it was connected from, and nginx passes the header on unchanged, so the last entry is
 * the one a proxy of ours wrote. Taking the last one also holds if a proxy in front ever appends.
 */
export const clientAddressOf = (headers: Pick<Headers, 'get'>): string | undefined => {
  const entries = (headers.get('x-forwarded-for') ?? '').split(',');
  const last =
    entries
      .at(-1)
      ?.trim()
      .replace(/^::ffff:(?=\d+\.)/, '') ?? '';
  return isIP(last) === 0 ? undefined : last;
};

const BROWSERS: [RegExp, string][] = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\b(?:OPR|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'],
  [/\bCriOS\//, 'Chrome'],
  [/\bChrome\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
  [/\bAppleWebKit\//, 'Safari'],
];

const SYSTEMS: [RegExp, string][] = [
  [/\b(?:iPhone|iPad|iPod)\b/, 'iOS'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bWindows\b/, 'Windows'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
];

/** The first name whose pattern matches, or `other`. */
const familyOf = (userAgent: string, families: [RegExp, string][]): string =>
  families.find(([pattern]) => pattern.test(userAgent))?.[1] ?? 'other';

/**
 * The browser and the operating system, by family and without versions, so that an update keeps a
 * device recognised. The app's WebView counts as the browser it is built on.
 */
export const deviceOf = (userAgent: string): Pick<LoginOrigin, 'browser' | 'os'> => ({
  browser: familyOf(userAgent, BROWSERS),
  os: familyOf(userAgent, SYSTEMS),
});

let addressKey: Buffer | undefined;

/**
 * A keyed hash of the address, cut to 16 bytes. The same address gives the same value for as long
 * as `PAYLOAD_SECRET` stays, so whoever holds the secret can test whether a suspected address
 * logged in, and nobody can read the address from the log.
 */
export const hashClientAddress = (address: string): string => {
  addressKey ??= Buffer.from(
    hkdfSync('sha256', environmentVariables.PAYLOAD_SECRET, '', 'conveniat27 login address', 32),
  );
  return createHmac('sha256', addressKey).update(address).digest('hex').slice(0, 32);
};

let database: Promise<Reader<CityResponse> | undefined> | undefined;

/**
 * The GeoIP database, read once. A missing or broken file is logged once and every login is then
 * from an unknown place; it never fails a login.
 */
const openDatabase = (): Promise<Reader<CityResponse> | undefined> => {
  database ??= readFile(environmentVariables.GEOIP_DATABASE_PATH)
    .then((file) => new Reader<CityResponse>(file))
    .catch((error: unknown): undefined => {
      logger.warn('No GeoIP database, logins are recorded without their place', {
        error,
        'file.path': environmentVariables.GEOIP_DATABASE_PATH,
      });
    });
  return database;
};

/** The country and, where the database has one, the city of an address. */
export const locate = async (address: string): Promise<Pick<LoginOrigin, 'country' | 'city'>> => {
  const reader = await openDatabase();
  try {
    const found = reader?.get(address);
    const country = found?.country?.iso_code;
    const city = found?.city?.names.de ?? found?.city?.names.en;
    return {
      ...(country === undefined ? {} : { country }),
      ...(city === undefined ? {} : { city }),
    };
  } catch (error: unknown) {
    logger.debug('Could not look up the place of a login', { error });
    return {};
  }
};

/** Where a request came from: what the audit log keeps, and the address for the notice. */
/**
 * How much of a `User-Agent` an entry keeps. Real browsers send under 300 characters; anybody can
 * send a longer one to a failed login.
 */
export const USER_AGENT_LENGTH = 512;

export const describeOrigin = async (headers: Pick<Headers, 'get'>): Promise<LoginOrigin> => {
  const address = clientAddressOf(headers);
  const userAgent = headers.get('user-agent')?.slice(0, USER_AGENT_LENGTH) ?? '';
  const device = {
    ...deviceOf(userAgent),
    ...(userAgent === '' ? {} : { userAgent }),
  };
  if (address === undefined) return device;
  return { ...device, ...(await locate(address)), ip: hashClientAddress(address), address };
};
