// the bill history's access rules read the group settings; no group matters to a new bill
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
// the mail of the bill reaches the Redis client, which would keep the test process alive
jest.mock('@/lib/db/redis', () => ({ __esModule: true, default: {} }));

import { createVisitDayBill } from '@/features/visit-day/billing/create-visit-day-bill';
import type { Payload, PayloadRequest } from 'payload';

const settings = {
  entryFee: 15,
  lunchFee: 5,
  railTicketPrice: 69,
  vatRate: 8.1,
  invoiceNumberPrefix: 'BT{{year}}-',
  paymentDeadlineDays: 30,
};

interface CreatedBill {
  invoiceAmount: number;
  lines: { label: string; quantity: number }[];
  travelPasses: { personNumber: number; pass: string }[];
}

/** The bill of two persons and two children with lunch, both persons with the SBB day pass. */
const billFamily = async (travelPassField: string | undefined): Promise<CreatedBill> => {
  const created: Record<string, unknown>[] = [];
  const payload = {
    findGlobal: () => Promise.resolve(settings),
    create: ({ data }: { data: Record<string, unknown> }) => {
      created.push(data);
      return Promise.resolve({ id: 'bill-1' });
    },
    jobs: { queue: () => Promise.resolve() },
  } as unknown as Payload;
  await createVisitDayBill(
    payload,
    {
      submissionId: 'submission-1',
      registrationId: 'registration-1',
      registrationNumber: '5321-B007',
      billNumber: 42,
      date: '2027-07-28',
      hofId: 'uster',
      persons: 4,
      children: 2,
      withLunch: true,
      locale: 'de',
      answers: [
        { field: 'oev_abo_1', value: 'kein_abo' },
        { field: 'oev_abo_2', value: 'kein_abo' },
      ],
    },
    travelPassField === undefined ? {} : { travelPassField },
    {} as PayloadRequest,
  );
  return created[0] as unknown as CreatedBill;
};

describe('createVisitDayBill with children under 6', () => {
  it.each([
    ['asks for the travel pass', 'oev_abo', 'kein_abo'],
    ['asks nobody for the travel pass', undefined, ''],
    ['has its travel pass answer cleared', '', ''],
  ])('bills them no SBB day pass where the form %s', async (_, travelPassField, adultPass) => {
    const bill = await billFamily(travelPassField);

    expect(bill.lines.map((line) => line.quantity)).toEqual([4, 4, 2]);
    expect(bill.invoiceAmount).toBe(235.66);
    expect(bill.travelPasses).toEqual([
      { personNumber: 1, pass: adultPass },
      { personNumber: 2, pass: adultPass },
      { personNumber: 3, pass: 'unter_6' },
      { personNumber: 4, pass: 'unter_6' },
    ]);
  });
});
