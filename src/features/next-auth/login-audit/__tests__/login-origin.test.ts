import { describeOrigin, deviceOf } from '@/features/next-auth/login-audit/login-origin';
import {
  clientAddressOf,
  networkOf,
} from '@/features/payload-cms/payload-cms/audit-log/request-origin';

const mockEnvironment = {
  PAYLOAD_SECRET: 'a-secret-for-tests',
  GEOIP_DATABASE_PATH: '/nowhere.mmdb',
};
jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): unknown {
    return mockEnvironment;
  },
}));

const headersOf = (values: Record<string, string>): Headers => new Headers(values);

describe('clientAddressOf', () => {
  it('takes the address the last proxy wrote, not one a client put in front', () => {
    expect(clientAddressOf(headersOf({ 'x-forwarded-for': '6.6.6.6, 195.176.1.1' }))).toBe(
      '195.176.1.1',
    );
  });

  it('reads IPv6 and unwraps IPv4 in IPv6', () => {
    expect(clientAddressOf(headersOf({ 'x-forwarded-for': '2a02:1210::1' }))).toBe('2a02:1210::1');
    expect(clientAddressOf(headersOf({ 'x-forwarded-for': '::ffff:195.176.1.1' }))).toBe(
      '195.176.1.1',
    );
  });

  it('knows no address without the header or with garbage in it', () => {
    expect(clientAddressOf(headersOf({}))).toBeUndefined();
    expect(clientAddressOf(headersOf({ 'x-forwarded-for': 'unknown' }))).toBeUndefined();
  });
});

describe('deviceOf', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
      'Firefox',
      'Windows',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
      'Edge',
      'Windows',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15',
      'Safari',
      'macOS',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      'Safari',
      'iOS',
    ],
    [
      'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
      'Chrome',
      'Android',
    ],
    [
      'Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36',
      'Samsung Internet',
      'Android',
    ],
    ['curl/8.11.1', 'other', 'other'],
  ])('reads %s', (userAgent, browser, os) => {
    expect(deviceOf(userAgent)).toEqual({ browser, os });
  });

  it('keeps a device the same across browser updates', () => {
    expect(
      deviceOf('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'),
    ).toEqual(deviceOf('Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0'));
  });
});

describe('networkOf', () => {
  it('keeps the first three parts of an IPv4 address', () => {
    expect(networkOf('85.214.132.117')).toBe('85.214.132.0/24');
  });

  it('keeps the first three groups of an IPv6 address, written short or long', () => {
    expect(networkOf('2001:db8:1f70:999:de8:7648:3a49:6e8')).toBe('2001:db8:1f70::/48');
    expect(networkOf('2001:0db8:0001::1')).toBe('2001:db8:1::/48');
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0::/48');
    expect(networkOf('::1')).toBe('0:0:0::/48');
  });
});

describe('describeOrigin', () => {
  it('records an unknown place, and no failure, without a GeoIP database', async () => {
    const origin = await describeOrigin(
      headersOf({ 'x-forwarded-for': '195.176.1.1', 'user-agent': 'Firefox/146.0 (Windows)' }),
    );
    expect(origin).toEqual({
      browser: 'Firefox',
      os: 'Windows',
      ip: '195.176.1.1',
      userAgent: 'Firefox/146.0 (Windows)',
    });
  });
});
