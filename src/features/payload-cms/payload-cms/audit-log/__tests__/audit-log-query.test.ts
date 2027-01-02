jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('payload', () => ({}));
jest.mock('@/features/payload-cms/payload-cms/tasks/cleanup-stale-jobs', () => ({}));
jest.mock('@/features/next-auth/admin-mode/admin-sessions', () => ({}));

import { toCsvCell } from '@/features/payload-cms/payload-cms/audit-log/audit-log-csv';
import {
  parseAuditLogFilters,
  toAuditEventWhere,
} from '@/features/payload-cms/payload-cms/audit-log/audit-log-query';
import { auditLogCutoff } from '@/features/payload-cms/payload-cms/audit-log/cleanup-audit-log-task';

const whereOf = (address: string): object => {
  const parameters = new URLSearchParams(address);
  return toAuditEventWhere(parseAuditLogFilters((name) => parameters.get(name) ?? undefined));
};

describe('the filters of the audit log', () => {
  it.each([
    ['winter', '2027-01-10', '2027-01-09T23:00:00.000Z', '2027-01-10T23:00:00.000Z'],
    ['summer', '2027-07-24', '2027-07-23T22:00:00.000Z', '2027-07-24T22:00:00.000Z'],
    [
      'the day summer time starts',
      '2027-03-28',
      '2027-03-27T23:00:00.000Z',
      '2027-03-28T22:00:00.000Z',
    ],
    ['the day it ends', '2027-10-31', '2027-10-30T22:00:00.000Z', '2027-10-31T23:00:00.000Z'],
  ])('covers a whole Swiss day in %s', (_when, day, start, end) => {
    expect(whereOf(`from=${day}&until=${day}`)).toEqual({
      createdAt: { gte: new Date(start), lt: new Date(end) },
    });
  });

  it('finds a person as the target of an entry and among the people of a list', () => {
    expect(whereOf('target=u2')).toEqual({
      OR: [{ targetId: 'u2' }, { details: { path: ['ids'], array_contains: ['u2'] } }],
    });
  });

  it('ignores what is not a filter', () => {
    expect(whereOf('area=secret&action=&from=2027-02-31x&until=gestern&person=%20')).toEqual({});
  });
});

it('keeps an entry for two years', () => {
  expect(auditLogCutoff(new Date('2028-12-27T03:30:00Z'))).toEqual(
    new Date('2026-12-26T03:30:00Z'),
  );
});

it('never writes a cell a spreadsheet would run', () => {
  expect(toCsvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  expect(toCsvCell('Lea «Funke»')).toBe('"Lea «Funke»"');
});
