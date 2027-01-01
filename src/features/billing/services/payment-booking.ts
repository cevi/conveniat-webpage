import { formatChf, toRappen } from '@/features/billing-core/money';
import type { AllocatablePayment } from '@/features/billing-core/payment-allocation';
import {
  allocatedBillIds,
  CAMP_BILL_COLLECTION,
  isDoublePayment,
  paymentsCountingFor,
  settlingPayments,
  totalAllocatedTo,
} from '@/features/billing-core/payment-allocation';
import { PAYMENT_BOOKED_ACTION } from '@/features/billing/services/anmeldestatus-writeback';
import { PAID, PAYABLE_STATUSES } from '@/features/billing/services/billing-status';
import { BillingTaskSlug } from '@/features/billing/types';
import type { BillParticipant, BillPayment } from '@/features/payload-cms/payload-types';
import type { Payload } from 'payload';

/**
 * Brings a bill in line with the payments allocated to it.
 *
 * The one place that turns allocations into a paid bill and a double payment flag, for the
 * import and for an allocation finance changes by hand alike, so both book the same way.
 */

/** How many bills are written at once; enough to hide the round trips, few enough for Mongo. */
const PARALLEL_WRITES = 4;

export const DOUBLE_PAYMENT_DETECTED_ACTION = 'double_payment_detected';
export const DOUBLE_PAYMENT_RESOLVED_ACTION = 'double_payment_resolved';

/** The input of the `writeBackPayments` task. */
export interface WriteBackPaymentsInput {
  participantIds: string[];
}

/** Who changed the allocations, and how, for the bill's history. */
export interface BookingSource {
  actor: string;
  verb: 'importiert' | 'zugeordnet';
}

export interface ReconcileResult {
  /** Bills this run marked paid, whose Cevi.DB registration still has to follow. */
  bookedIds: string[];
  errors: string[];
  /** The invoice numbers of the bills that could not be updated. */
  failedInvoices: string[];
}

interface SyncHistoryEntry {
  date: string;
  action: string;
  value?: string;
  reviewReason?: string;
}

type BookedPayment = AllocatablePayment & Pick<BillPayment, 'transactionReference'>;

const formatSwissDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  return `${day ?? ''}.${month ?? ''}.${year ?? ''}`;
};

/**
 * `CHF 173.00, CHF 0.04 mehr als die Rechnung über CHF 172.96, gebucht am 19.10.2026,
 * Transaktion GS…, importiert von …`, for the bill's history.
 */
export const describeBooking = (
  payments: BookedPayment[],
  allocatedRappen: number,
  invoiceAmount: number | null | undefined,
  source: BookingSource,
): string => {
  const overpaid =
    invoiceAmount === null || invoiceAmount === undefined
      ? 0
      : allocatedRappen - toRappen(invoiceAmount);
  const [only] = payments;
  return [
    formatChf(allocatedRappen / 100),
    overpaid > 0
      ? `${formatChf(overpaid / 100)} mehr als die Rechnung über ${formatChf(invoiceAmount)}`
      : undefined,
    ...(payments.length === 1 && only !== undefined
      ? [
          typeof only.bookingDate === 'string' && only.bookingDate !== ''
            ? `gebucht am ${formatSwissDate(only.bookingDate)}`
            : undefined,
          `Transaktion ${only.transactionReference}`,
        ]
      : [
          `aus ${String(payments.length)} Zahlungen (Transaktionen ${payments.map((payment) => payment.transactionReference).join(', ')})`,
        ]),
    `${source.verb} von ${source.actor}`,
  ]
    .filter((part) => part !== undefined)
    .join(', ');
};

/** Every payment allocated to any of these bills, refunded or not. */
export async function findPaymentsAllocatedTo(
  payload: Payload,
  participantIds: string[],
): Promise<BillPayment[]> {
  if (participantIds.length === 0) return [];
  const found = await payload.find({
    collection: 'bill-payments',
    // a payment the previous release stored during a rolling deploy names the bill only in
    // the legacy field, until the next save or migration copies it into `bill`
    where: {
      or: [
        { 'allocations.bill.value': { in: participantIds } },
        { 'allocations.participant': { in: participantIds } },
      ],
    },
    pagination: false,
    depth: 0,
    context: { internal: true },
  });
  return found.docs;
}

/** Every camp bill marked as paid twice. */
export async function findDoublePaidBillIds(payload: Payload): Promise<string[]> {
  const found = await payload.find({
    collection: 'bill-participants',
    where: { doublePayment: { equals: true } },
    pagination: false,
    depth: 0,
    joins: false,
    select: {},
    context: { internal: true },
  });
  return found.docs.map((participant) => participant.id);
}

/**
 * Books every bill whose allocations now pay it, and flags or clears a double payment.
 *
 * A paid bill is never unbooked here: the Cevi.DB has it as definitiv by then, and the
 * collection refuses an allocation change that would leave it short.
 *
 * @param justSaved payments written in this request, used in place of what a read returns,
 *   which might not include them yet
 */
export async function reconcileParticipantPayments(
  payload: Payload,
  participantIds: Iterable<string>,
  source: BookingSource,
  justSaved: BillPayment[] = [],
): Promise<ReconcileResult> {
  const result: ReconcileResult = { bookedIds: [], errors: [], failedInvoices: [] };
  const ids = [...new Set(participantIds)];
  if (ids.length === 0) return result;

  // Two reads for the whole batch: a bank file after a mailing books hundreds of bills, and a
  // read per bill would make the import's request as long as the file.
  const participants = await payload.find({
    collection: 'bill-participants',
    where: { id: { in: ids } },
    pagination: false,
    depth: 0,
    joins: false,
    context: { internal: true },
  });
  const stored = await findPaymentsAllocatedTo(payload, ids);
  const paymentsById = new Map<string, BillPayment>();
  for (const payment of [...stored, ...justSaved]) paymentsById.set(payment.id, payment);
  // Grouped once, so each bill only looks at its own payments rather than the whole file's.
  const paymentsByParticipant = new Map<string, BillPayment[]>();
  for (const payment of paymentsById.values()) {
    for (const participantId of allocatedBillIds(payment, CAMP_BILL_COLLECTION)) {
      const list = paymentsByParticipant.get(participantId) ?? [];
      list.push(payment);
      paymentsByParticipant.set(participantId, list);
    }
  }

  const writes: { participant: BillParticipant; data: Partial<BillParticipant> }[] = [];
  for (const participant of participants.docs) {
    const id = participant.id;
    const payments = paymentsByParticipant.get(id) ?? [];
    const counting = paymentsCountingFor(payments, id);
    const allocated = totalAllocatedTo(payments, id);
    const invoiceAmount = participant.invoiceAmount;
    const now = new Date().toISOString();
    const history = Array.isArray(participant.syncHistory)
      ? [...(participant.syncHistory as SyncHistoryEntry[])]
      : [];
    const data: Partial<BillParticipant> = {};

    const settling =
      (PAYABLE_STATUSES as readonly string[]).includes(participant.status) &&
      invoiceAmount !== null &&
      invoiceAmount !== undefined
        ? settlingPayments(counting, id, toRappen(invoiceAmount))
        : [];
    const [first] = settling;
    const last = settling.at(-1);
    if (first !== undefined && last !== undefined) {
      const settled = totalAllocatedTo(settling, id);
      data.status = PAID;
      data.paidDate = last.bookingDate ?? now;
      data.paidAmount = settled / 100;
      data.paymentTransactionReference = first.transactionReference;
      history.push({
        date: now,
        action: PAYMENT_BOOKED_ACTION,
        value: describeBooking(settling, settled, invoiceAmount, source),
      });
    }

    const flagged = isDoublePayment(allocated, invoiceAmount);
    if (flagged !== (participant.doublePayment === true)) {
      data.doublePayment = flagged;
      history.push(
        flagged
          ? {
              date: now,
              action: DOUBLE_PAYMENT_DETECTED_ACTION,
              value:
                `${formatChf(allocated / 100)} erhalten für die Rechnung über ${formatChf(invoiceAmount)}, ` +
                `Transaktionen ${counting.map((payment) => payment.transactionReference).join(', ')}`,
            }
          : {
              date: now,
              action: DOUBLE_PAYMENT_RESOLVED_ACTION,
              value: `${source.verb} von ${source.actor}`,
            },
      );
    }

    if (Object.keys(data).length === 0) continue;
    writes.push({ participant, data: { ...data, syncHistory: history } });
  }

  // Each update re-reads its bill with every join, a few milliseconds that add up over a
  // file of thousands. The bills are independent of each other, so a few run at once.
  for (let start = 0; start < writes.length; start += PARALLEL_WRITES) {
    await Promise.all(
      writes.slice(start, start + PARALLEL_WRITES).map(async ({ participant, data }) => {
        try {
          await payload.update({
            collection: 'bill-participants',
            id: participant.id,
            depth: 0,
            context: { internal: true },
            data,
          });
          if (data.status === PAID) result.bookedIds.push(participant.id);
        } catch (error) {
          // The status rule refuses the write when the row moved on since it was read, e.g. a
          // cancellation in the same moment. The payment then needs a human like any other.
          const reason = error instanceof Error ? error.message : String(error);
          payload.logger.warn(
            `Could not bring bill participant ${participant.id} in line with its payments: ${reason}`,
          );
          result.failedInvoices.push(participant.invoiceNumber ?? participant.id);
          result.errors.push(`${participant.fullName}: konnte nicht verbucht werden – ${reason}`);
        }
      }),
    );
  }

  return result;
}

/**
 * Queues the Cevi.DB write-back for bills just marked paid.
 *
 * @returns why it could not be queued, for the operator; the nightly sync catches up
 */
export async function queuePaymentWriteBack(
  payload: Payload,
  participantIds: string[],
): Promise<string | undefined> {
  if (participantIds.length === 0) return undefined;
  try {
    await payload.jobs.queue({
      task: BillingTaskSlug.WriteBackPayments,
      input: { participantIds } satisfies WriteBackPaymentsInput,
    });
    return undefined;
  } catch (error) {
    payload.logger.error(
      { err: error },
      `Booked ${String(participantIds.length)} payments but could not queue the Cevi.DB write-back.`,
    );
    return (
      'Die Zahlungen sind verbucht, die Cevi.DB konnte aber nicht sofort nachgeführt werden. ' +
      'Das holt der nächste nächtliche Abgleich nach.'
    );
  }
}
