import type { HofAddressManager } from '@/features/billing/types';

export interface SyncedExternalParticipant {
  participationId: string;
  participantId: string;
  eventId: string;
  firstName: string;
  lastName: string;
  nickname: string;
  fullName: string;
  /** Every role of the participation; `resolveBilledRoleType` picks the one that is billed. */
  roleTypes: string[];
  enrollmentDate: string;
  street?: string | null;
  housenumber?: string | null;
  zip?: string | null;
  zipCode?: string | null;
  town?: string | null;
  country?: string | null;
  birthday?: string | null;
  gender?: string | null;
  active: boolean;
}

export interface HitobitoPersonDetails {
  firstName?: string | undefined;
  lastName?: string | undefined;
  street?: string | undefined;
  houseNumber?: string | undefined;
  zip?: string | undefined;
  town?: string | undefined;
  birthday?: string | undefined;
}

/** What a write-back to a single participation answer did. */
export interface ParticipationAnswerUpdate {
  /** False when the Cevi.DB already held the target value, or one that must be kept. */
  changed: boolean;
  /** The answer the form carried before the write. */
  previous: string;
}

export interface HitobitoServicePort {
  fetchParticipations(groupId: string, eventId: string): Promise<SyncedExternalParticipant[]>;
  fetchParticipationAnswers(
    eventId: string,
    participationId: string,
    groupId?: string,
  ): Promise<Record<string, string>>;
  fetchSubgroups(parentGroupId: string): Promise<{ id: string; name: string }[]>;
  fetchEventsForGroup(groupId: string): Promise<Array<{ id: string; name: string }>>;
  fetchPersonDetails(personId: string): Promise<HitobitoPersonDetails | null>;
  /**
   * Everyone holding the Adressverwalter role in a group, once per address. They are who a
   * Pflichtangaben reminder for that Hof goes to, and whom the Hof dashboard names as its
   * responsible people.
   */
  fetchAddressManagers(groupId: string): Promise<HofAddressManager[]>;
  /**
   * Writes one custom-question answer of a participation back to the Cevi.DB.
   *
   * The question is addressed by its text, because Hitobito numbers the questions per
   * event. The write is read back afterwards and rejected when the new value is not on
   * the form, so a caller may treat a resolved promise as confirmed.
   *
   * @param questionKeywords all of which the question text must contain, case-insensitively
   * @param value the answer to write
   * @param keepValues answers that must not be overwritten; the write is then skipped
   * @param onlyFrom write only while the answer still reads this; otherwise skip the write
   */
  updateParticipationAnswer(
    groupId: string,
    eventId: string,
    participationId: string,
    questionKeywords: string[],
    value: string,
    keepValues?: string[],
    onlyFrom?: string,
  ): Promise<ParticipationAnswerUpdate>;
  /**
   * Marks a participation as paid in the Cevi.DB: ticks its "bezahlt" box and writes one
   * custom-question answer in the same save, read back like `updateParticipationAnswer`.
   *
   * `changed` is false when both already held what was asked for.
   *
   * @param questionKeywords all of which the question text must contain, case-insensitively
   * @param value the answer to write
   */
  markParticipationPaid(
    groupId: string,
    eventId: string,
    participationId: string,
    questionKeywords: string[],
    value: string,
  ): Promise<ParticipationAnswerUpdate>;
}
