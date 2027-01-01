import { environmentVariables } from '@/config/environment-variables';
import { createLogger } from '@/utils/server-logger';
import type { CityResponse } from 'mmdb-lib';
import { Reader } from 'mmdb-lib';
import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';

const logger = createLogger('login-audit');

/**
 * Where a login came from and with what, as the audit log keeps it: the IP address, the country
 * and, with a city database, the city of it, the user agent and the families of browser and
 * operating system read from it. Tokens and cookies are never kept.
 */
export interface LoginOrigin {
  browser: string;
  os: string;
  /** ISO 3166 code; missing when the address is unknown or not in the database */
  country?: string;
  city?: string;
  /** the IP address, see `clientAddressOf` */
  ip?: string;
  /** the `User-Agent` header, cut to `USER_AGENT_LENGTH`; missing when the request sent none */
  userAgent?: string;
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

/**
 * The network of an address, as the audit log keeps it for two years: the first three parts of an
 * IPv4 address (`/24`), the first three groups of an IPv6 address (`/48`). Enough to tell a home
 * network or a provider from another, not one connection.
 */
export const networkOf = (ip: string): string => {
  if (isIP(ip) === 4) return `${ip.split('.').slice(0, 3).join('.')}.0/24`;
  const [head = '', tail] = ip.split('::');
  const headGroups = head === '' ? [] : head.split(':');
  const tailGroups = tail === undefined || tail === '' ? [] : tail.split(':');
  const groups = [
    ...headGroups,
    ...Array.from({ length: 8 - headGroups.length - tailGroups.length }, () => '0'),
    ...tailGroups,
  ];
  const network = groups.slice(0, 3).map((group) => group.replace(/^0+(?=.)/, ''));
  return `${network.join(':')}::/48`;
};

/**
 * How much of a `User-Agent` an entry keeps. Real browsers send under 300 characters; anybody can
 * send a longer one to a failed login.
 */
export const USER_AGENT_LENGTH = 512;

/** Where a request came from, as the audit log keeps it. */
export const describeOrigin = async (headers: Pick<Headers, 'get'>): Promise<LoginOrigin> => {
  const address = clientAddressOf(headers);
  const userAgent = headers.get('user-agent')?.slice(0, USER_AGENT_LENGTH) ?? '';
  const device = {
    ...deviceOf(userAgent),
    ...(userAgent === '' ? {} : { userAgent }),
  };
  if (address === undefined) return device;
  return { ...device, ...(await locate(address)), ip: address };
};
