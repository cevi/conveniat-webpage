import type { BillingAdminDocumentKey } from '@/features/billing/admin-documents';
import type { z } from 'zod';

import type {
  EventParticipationResourceSchema,
  EventParticipationWithPersonSchema,
} from '@/lib/hitobito/event-participation-schemas';

export type EventParticipationResource = z.infer<typeof EventParticipationResourceSchema>;
export type EventParticipationWithPerson = z.infer<typeof EventParticipationWithPersonSchema>;

/**
 * Represents a participant synced from the Cevi.DB into our local billing database.
 */
export interface SyncedParticipant {
  participationUuid: string;
  userId: string;
  eventId: string;
  groupId: string;
  eventName: string;
  firstName: string;
  lastName: string;
  nickname: string;
  fullName: string;
  roleType: string;
  enrollmentDate: string;
  street?: string | null;
  zip?: string | null;
  zipCode?: string | null;
  town?: string | null;
  email?: string | null;
  birthday?: string | null;
  gender?: string | null;
  active?: boolean;
}

/**
 * Summary returned after a sync operation.
 */
export interface SyncSummary {
  /**
   * Set when this execution did no work because another worker was already running the
   * same queued job. Its counters are meaningless and must not be shown as a result.
   */
  duplicate?: boolean;
  /** Set when an operator stopped the run early; the counters are then partial. */
  cancelled?: boolean;
  /** Admin documents an operator has to fix for this run to succeed. */
  relatedDocuments?: BillingAdminDocumentKey[];
  newCount: number;
  removedCount: number;
  reAddedCount: number;
  changedCount: number;
  unchangedCount: number;
  /** Already-billed participations the sync parked for an operator to judge. */
  needsReviewCount: number;
  syncDate: string;
  errors: string[];
}

/**
 * Summary returned after bill generation.
 */
export interface GenerationSummary {
  /**
   * Set when this execution did no work because another worker was already running the
   * same queued job. Its counters are meaningless and must not be shown as a result.
   */
  duplicate?: boolean;
  /** Set when an operator stopped the run early; the counters are then partial. */
  cancelled?: boolean;
  /** Admin documents an operator has to fix for this run to succeed. */
  relatedDocuments?: BillingAdminDocumentKey[];
  generatedCount: number;
  skippedCount: number;
  skippedAlreadyExistingCount: number;
  errors: string[];
}

/**
 * Summary returned after sending bills.
 */
export interface SendSummary {
  /**
   * Set when this execution did no work because another worker was already running the
   * same queued job. Its counters are meaningless and must not be shown as a result.
   */
  duplicate?: boolean;
  /** Set when an operator stopped the run early; the counters are then partial. */
  cancelled?: boolean;
  /** Admin documents an operator has to fix for this run to succeed. */
  relatedDocuments?: BillingAdminDocumentKey[];
  /** Bills sent on the spot, which is the single bill an operator asked for. */
  sentCount: number;
  /**
   * Bills in the outgoing mail queue, which they leave from: those of a bulk run, and a single
   * one the mail server refused for its limit.
   */
  queuedCount?: number;
  failedCount: number;
  errors: string[];
}

/**
 * Role-based pricing configuration (stored in bill-settings global).
 */
export interface RolePricing {
  roleTypePattern: string;
  label: string;
  amount: number;
}

/**
 * One bill in the finance export. The keys are the column headers: Banana's column names,
 * followed by whether and why the bill was cancelled.
 */
export interface FinanceCsvRow {
  Date: string;
  DocInvoice: string;
  ExternalReference: string;
  /** Empty for a bill replaced before `issuedBills` existed: its amount was overwritten. */
  Amount: number | undefined;
  DateExpiration: string;
  Description: string;
  AccountDebit: string;
  AccountCredit: string;
  Storniert: boolean;
  Stornogrund: string;
}

/**
 * Task slug enum representing billing background operations.
 */
export enum BillingTaskSlug {
  SyncParticipants = 'syncParticipants',
  GenerateBills = 'generateBills',
  SendBills = 'sendBills',
  SendWeeklyReport = 'sendWeeklyReport',
  SendPflichtangabenReminders = 'sendPflichtangabenReminders',
  WriteBackPayments = 'writeBackPayments',
  RunDailyBilling = 'runDailyBilling',
}

/**
 * Status enum representing the status of background job runs.
 */
export enum BillingJobStatus {
  Pending = 'pending',
  Failed = 'failed',
  Success = 'success',
}

/** Someone holding the Adressverwalter role of a Hof's group in Cevi.DB. */
export interface HofAddressManager {
  /** Formatted like a signed-in user's name: first and last name, then the v/o. */
  name: string;
  /** Lowercased, which is what the addresses are matched on. */
  email: string;
}

/**
 * One Cevi.DB event of a Hof, flattened: the event carries its Hof's group and addresses.
 *
 * The `hoefe` collection stores one document per group with its events nested; the billing
 * services work on this flat shape, one row per event, which is what the event list of the
 * bill settings used to hold. See `flattenHofEvents`.
 */
export interface HofEventRow {
  eventId: string;
  eventName: string;
  groupId: string;
  /** Comma-separated Adressverwalter addresses of the Hof, as synced from the Cevi.DB. */
  addressManagerEmails?: string;
  /** Comma-separated addresses an editor set instead; a sync never overwrites this. */
  reminderRecipientsOverride?: string;
}

/**
 * Frames streamed (newline-delimited JSON) by
 * `POST /api/confidential/billing/populate-subevents`.
 *
 * The walk over all subgroups takes ~45s, so the handler reports progress as it goes
 * instead of leaving the admin UI with a spinner and no information. Once the last
 * `progress` frame has arrived the walk is done and the merged list is being written,
 * which is the phase the UI labels as "saving" until `done` arrives.
 */
export type PopulateSubeventsStreamMessage =
  | {
      type: 'progress';
      processedGroups: number;
      totalGroups: number;
      /** Events found since the previous frame — append, do not replace. */
      foundEvents: HofEventRow[];
    }
  | {
      type: 'done';
      /** The subset of the discovered events that no Hof held yet. */
      newEvents: HofEventRow[];
      /** Every event of every Hof, as stored once the walk was written. */
      allEvents: HofEventRow[];
    }
  | { type: 'error'; error: string };
