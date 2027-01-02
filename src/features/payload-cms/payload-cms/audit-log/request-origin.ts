import { isIP } from 'node:net';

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
