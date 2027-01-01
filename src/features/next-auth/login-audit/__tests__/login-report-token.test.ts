import {
  createLoginReportToken,
  readLoginReportToken,
} from '@/features/next-auth/login-audit/login-report-token';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { PAYLOAD_SECRET: 'a-secret-for-tests', APP_HOST_URL: 'https://x.example' },
}));

const EVENT_ID = '0190a1b2-c3d4-7e5f-8a9b-000000000001';
const NOW = new Date('2026-12-30T20:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

describe('login report token', () => {
  it('names the login it was made for for two weeks', () => {
    const token = createLoginReportToken(EVENT_ID, NOW);
    expect(readLoginReportToken(token, new Date(NOW.getTime() + 13 * DAY))).toBe(EVENT_ID);
    expect(readLoginReportToken(token, new Date(NOW.getTime() + 15 * DAY))).toBeUndefined();
  });

  it('refuses a token whose login or expiry was changed', () => {
    const [, expiry, signature] = createLoginReportToken(EVENT_ID, NOW).split('.');
    const otherEvent = EVENT_ID.replace(/1$/, '2');
    expect(readLoginReportToken(`${otherEvent}.${expiry}.${signature}`, NOW)).toBeUndefined();
    expect(readLoginReportToken(`${EVENT_ID}.9999999999.${signature}`, NOW)).toBeUndefined();
    expect(readLoginReportToken('nonsense', NOW)).toBeUndefined();
    expect(readLoginReportToken(undefined, NOW)).toBeUndefined();
  });
});
