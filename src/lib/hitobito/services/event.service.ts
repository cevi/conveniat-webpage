import type { HitobitoClient } from '@/lib/hitobito/client';
import {
  EventParticipationListResponseSchema,
  type EventParticipationWithPersonSchema,
  type IncludedPersonSchema,
} from '@/lib/hitobito/event-participation-schemas';
import type { Logger } from '@/lib/hitobito/types';
import { traceMethod } from '@/utils/tracing-helpers';
import type { z } from 'zod';

function listEventParticipationsAttributes(
  groupId: string,
  eventId: string,
): Record<string, string> {
  return {
    'group.id': groupId,
    'event.id': eventId,
  };
}

export class EventService {
  constructor(
    private readonly client: HitobitoClient,
    private readonly logger?: Logger,
  ) {}

  /**
   * List all participations for an event using the official JSON:API.
   *
   * Uses GET /api/event_participations with filter[event_id][eq] and
   * include=participant,roles to sideload person data and role types.
   * Handles pagination automatically via links.next, and throws unless the pages add up
   * to the total Cevi.DB reports.
   *
   * Reads with the API token alone. A participation whose person Cevi.DB did not include
   * stays in the list with an empty `participantId`, which marks it as unreadable.
   */
  listEventParticipations = traceMethod(
    'Hitobito.listEventParticipations',
    // eslint-disable-next-line unicorn/consistent-function-scoping
    async function (
      this: EventService,
      /** Only names the group on the span; the event id alone selects the list. */
      _groupId: string,
      eventId: string,
    ): Promise<z.infer<typeof EventParticipationWithPersonSchema>[]> {
      const allParticipations: z.infer<typeof EventParticipationWithPersonSchema>[] = [];
      const includedPeople = new Map<string, z.infer<typeof IncludedPersonSchema>['attributes']>();
      // participationId -> every role the participation holds, in the order Cevi.DB lists them
      const roleTypes = new Map<string, string[]>();

      let nextUrl: string | null = `/api/event_participations`;
      const baseParameters: Record<string, string> = {
        'filter[event_id][eq]': eventId,
        include: 'participant,roles',
        // Pages are cut from an ordered list. Without an order of its own a Hof's list is
        // ordered by role and name, which ties, so a participation could land on two pages
        // and another on none — and the one on none reads as a deregistration. The `next`
        // link carries these parameters on to every later page.
        sort: 'id',
        'page[size]': '100',
        // The total is what the pages are checked against below.
        'stats[total]': 'count',
      };

      const seenParticipationIds = new Set<string>();
      let reportedTotal: number | undefined;
      let isFirstPage = true;

      while (nextUrl !== null) {
        const response = await this.client.apiRequest<unknown>(
          'GET',
          nextUrl,
          isFirstPage ? { params: baseParameters } : {},
        );

        const parsed = EventParticipationListResponseSchema.safeParse(response);
        if (!parsed.success) {
          // Throw rather than break. Breaking returned whatever had been collected so far,
          // so an unparseable body — a login page after the cookie expired, say — was
          // indistinguishable from an event that genuinely has no participants, and a
          // failure part-way through pagination silently returned a partial list. Callers
          // decide removal from this list, so "empty" has to mean empty.
          this.logger?.error(
            `Failed to parse event_participations response: ${parsed.error.message}`,
          );
          throw new Error(
            `Antwort von Cevi.DB für Anlass ${eventId} konnte nicht gelesen werden: ${parsed.error.message}`,
          );
        }

        const pageTotal = parsed.data.meta?.stats?.total?.count;
        if (pageTotal === undefined) {
          throw new Error(
            `Cevi.DB hat für Anlass ${eventId} keine Gesamtzahl der Anmeldungen geliefert, ` +
              'die Vollständigkeit der Liste lässt sich nicht prüfen.',
          );
        }
        if (reportedTotal !== undefined && reportedTotal !== pageTotal) {
          throw new Error(
            `Die Anmeldungen für Anlass ${eventId} haben sich während des Abrufs geändert ` +
              `(${String(reportedTotal)}, dann ${String(pageTotal)}).`,
          );
        }
        reportedTotal = pageTotal;

        // Collect included people resources
        if (parsed.data.included) {
          for (const included of parsed.data.included) {
            if (included.type === 'people') {
              includedPeople.set(included.id, included.attributes);
            } else {
              // event_roles type (from discriminated union)
              const participationId = String(included.attributes.participation_id ?? '');
              if (
                participationId.length > 0 &&
                included.attributes.type !== undefined &&
                included.attributes.type !== ''
              ) {
                const roles = roleTypes.get(participationId) ?? [];
                roles.push(included.attributes.type);
                roleTypes.set(participationId, roles);
              }
            }
          }
        }

        // Process participation data
        for (const participation of parsed.data.data) {
          if (seenParticipationIds.has(participation.id)) continue;
          seenParticipationIds.add(participation.id);

          const linkedPersonId = participation.relationships?.participant?.data?.id ?? '';
          const person = includedPeople.get(linkedPersonId);
          // Without the person there is no name and no address, and a caller would store the
          // empty ones. An id alone is not enough to call the participation read.
          const participantId = person === undefined ? '' : linkedPersonId;
          if (person === undefined) {
            this.logger?.warn(
              `Cevi.DB did not include the person of participation ${participation.id} of event ${eventId}`,
            );
          }

          const firstName = person?.first_name ?? '';
          const lastName = person?.last_name ?? '';
          const nickname = person?.nickname ?? '';
          const trimmedName = `${firstName} ${lastName}`.trim();
          const fullName = trimmedName.length > 0 ? trimmedName : `Person ${participantId}`;

          allParticipations.push({
            participationId: participation.id,
            participantId,
            eventId: String(participation.attributes.event_id ?? eventId),
            firstName,
            lastName,
            nickname,
            fullName,
            roleTypes: roleTypes.get(participation.id) ?? [],
            enrollmentDate: participation.attributes.created_at ?? new Date().toISOString(),
            active: participation.attributes.active ?? true,
            email: person?.email ?? undefined,
            address: person?.address ?? undefined,
            street: person?.street ?? undefined,
            housenumber: person?.housenumber ?? undefined,
            zip: person?.zip_code ?? undefined,
            zipCode: person?.zip_code ?? undefined,
            town: person?.town ?? undefined,
            birthday: person?.birthday ?? undefined,
            gender: person?.gender ?? undefined,
            country: person?.country ?? undefined,
          });
        }

        // API may return null for last page
        nextUrl = parsed.data.links?.next ?? null;
        isFirstPage = false;
      }

      // The caller treats a participation missing from this list as deregistered, and a
      // deregistration cancels a bill. A list short of the total Cevi.DB reports is a
      // failed read, never a smaller event.
      if (allParticipations.length !== reportedTotal) {
        throw new Error(
          `Cevi.DB meldet für Anlass ${eventId} ${String(reportedTotal)} Anmeldungen, ` +
            `abgerufen wurden ${String(allParticipations.length)}.`,
        );
      }

      this.logger?.info(`Fetched ${allParticipations.length} participations for event ${eventId}`);
      return allParticipations;
    },
    {
      getAttributes: listEventParticipationsAttributes,
    },
  );
}
