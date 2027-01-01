import type {
  HitobitoServicePort,
  ParticipationAnswerUpdate,
  SyncedExternalParticipant,
} from '@/features/billing/ports/hitobito-service.port';
import type { HofAddressManager } from '@/features/billing/types';
import { HOF_ADMINISTRATOR_ROLE_CLASS } from '@/features/payload-cms/payload-cms/access-rules/hof-administrator-role';
import { HitobitoClient } from '@/lib/hitobito/client';
import {
  decodeDisplayText,
  extractFormFields,
  parseParticipationAnswerFields,
  type ParticipationAnswerField,
} from '@/lib/hitobito/html-parser';
import { EventService } from '@/lib/hitobito/services/event.service';
import { GroupService } from '@/lib/hitobito/services/group.service';
import { formatUserFullName } from '@/utils/format-user-name';
import { trace } from '@opentelemetry/api';
import { z } from 'zod';

interface EventResource {
  id: string;
  attributes?: {
    name?: string;
  };
}

interface EventApiResponse {
  data?: EventResource[];
}

const LegacyIdSchema = z.union([z.string(), z.number()]).transform(String);

/**
 * One page of `participations.json`. Everything that tells "no answers" from "not read" is
 * required, so a body that lacks it fails the read instead of looking like an empty event.
 */
const LegacyParticipationsPageSchema = z.object({
  total_pages: z.number(),
  event_participations: z.array(
    z.object({
      id: LegacyIdSchema,
      links: z.object({ event_answers: z.array(LegacyIdSchema).optional() }).optional(),
    }),
  ),
  linked: z
    .object({
      event_answers: z
        .array(
          z.object({
            id: LegacyIdSchema,
            question: z.string().nullish(),
            answer: z.string().nullish(),
          }),
        )
        .optional(),
    })
    .optional(),
});

/** The answers of an event, by participation id and then by question text. */
type EventAnswers = Map<string, Record<string, string>>;

/** The participation's "bezahlt" checkbox on the edit form. */
const PAYED_FIELD = 'event_participation[payed]';

/** The answer control whose question text contains every keyword, case-insensitively. */
function findAnswerField(
  html: string,
  questionKeywords: string[],
): ParticipationAnswerField | undefined {
  return parseParticipationAnswerFields(html).find((field) =>
    questionKeywords.every((keyword) => field.label.toLowerCase().includes(keyword.toLowerCase())),
  );
}

/**
 * Refuses to post an answer the question does not offer. Hitobito would save it anyway, and
 * the Cevi.DB would then show the participation with no choice ticked: a Hof whose choice
 * reads «definitv» lost its Anmeldestatus that way.
 */
function assertOffered(field: ParticipationAnswerField, value: string): void {
  // A blank answer is never listed as a choice, but it is what an unanswered question
  // holds, and a reverted write-back may have to put it back.
  if (value.trim() === '') return;
  if (field.choices.length === 0 || field.choices.includes(value.trim())) return;
  throw new Error(
    `Die Frage «${field.label}» bietet «${value}» nicht an, nur ${field.choices.map((choice) => `«${choice}»`).join(', ')}. Bitte die Auswahl in der Cevi.DB korrigieren.`,
  );
}

export class HitobitoServiceAdapter implements HitobitoServicePort {
  private readonly client: HitobitoClient;
  private readonly eventService: EventService;
  private readonly groupService: GroupService;
  private readonly eventAnswersCache = new Map<string, EventAnswers>();

  constructor(
    configOrClient: { baseUrl: string; apiToken: string; browserCookie: string } | HitobitoClient,
    logger: {
      info: (message: string) => void;
      warn: (message: string) => void;
      error: (message: string) => void;
    },
  ) {
    this.client =
      'apiRequest' in configOrClient ? configOrClient : new HitobitoClient(configOrClient, logger);
    this.eventService = new EventService(this.client, logger);
    this.groupService = new GroupService(this.client);
  }

  async fetchParticipations(
    groupId: string,
    eventId: string,
  ): Promise<SyncedExternalParticipant[]> {
    const participations = await this.eventService.listEventParticipations(groupId, eventId);
    return participations.map((p) => ({
      participationId: p.participationId,
      participantId: p.participantId,
      eventId: p.eventId,
      firstName: p.firstName,
      lastName: p.lastName,
      nickname: p.nickname,
      fullName: p.fullName,
      roleTypes: p.roleTypes,
      enrollmentDate: p.enrollmentDate,
      street: p.street ?? null,
      housenumber: p.housenumber ?? null,
      zip: p.zip ?? null,
      zipCode: p.zipCode ?? null,
      town: p.town ?? null,
      country: p.country ?? null,
      birthday: p.birthday ?? null,
      gender: p.gender ?? null,
      active: p.active,
    }));
  }

  async fetchParticipationAnswers(
    eventId: string,
    participationId: string,
    groupId: string,
  ): Promise<Record<string, string>> {
    const activeSpan = trace.getActiveSpan();
    const attempts: string[] = [];
    const recordAttempt = (message: string): void => {
      attempts.push(message);
      if (activeSpan) {
        activeSpan.setAttribute('fetch_answers.fallback_path', attempts.join(' -> '));
      }
    };

    // 1. First try to fetch using new JSON API
    recordAttempt(`Try JSON:API (/api/event_participations/${participationId})`);
    try {
      const path = `/api/event_participations/${participationId}`;
      const response = await this.client.apiRequest<{
        data?: {
          attributes?: {
            answers?: Record<string, unknown>;
            [key: string]: unknown;
          };
        };
      }>('GET', path);

      const attributes = response.data?.attributes;
      if (attributes !== undefined) {
        const answers: Record<string, string> = {};

        const answersObject = attributes.answers;
        if (answersObject !== undefined) {
          for (const [k, v] of Object.entries(answersObject)) {
            if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
              answers[k] = String(v);
            }
          }
        }

        for (const [k, v] of Object.entries(attributes)) {
          if (
            (k.startsWith('answer_') || k.startsWith('answer-')) &&
            (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
          ) {
            answers[k] = String(v);
          }
        }

        if (Object.keys(answers).length > 0) {
          recordAttempt(`Success JSON:API (${Object.keys(answers).length} answers)`);
          return answers;
        }
      }
      recordAttempt('Fail JSON:API (no answers found in response attributes)');
    } catch (error) {
      recordAttempt(`Fail JSON:API (${error instanceof Error ? error.message : String(error)})`);
    }

    // 2. Read them from the legacy list of the event, which has to answer: a failure here
    // is thrown, because an empty map would read as a registration without any answers.
    recordAttempt(`Try Legacy API (/groups/${groupId}/events/${eventId}/participations.json)`);
    try {
      const eventAnswers = await this.getEventAnswers(groupId, eventId);
      const answers = eventAnswers.get(participationId);
      if (answers === undefined) {
        throw new Error(
          `Participation ${participationId} is missing from participations.json of event ${eventId}`,
        );
      }
      recordAttempt(`Success Legacy API (${Object.keys(answers).length} answers)`);
      return answers;
    } catch (error) {
      recordAttempt(`Fail Legacy API (${error instanceof Error ? error.message : String(error)})`);
      throw error;
    }
  }

  async fetchListedParticipationIds(
    groupId: string,
    eventId: string,
  ): Promise<ReadonlySet<string>> {
    const eventAnswers = await this.getEventAnswers(groupId, eventId);
    return new Set(eventAnswers.keys());
  }

  /** The answers of an event, read once per adapter; a failed read is not kept. */
  private async getEventAnswers(groupId: string, eventId: string): Promise<EventAnswers> {
    const cacheKey = `${groupId}:${eventId}`;
    const eventAnswers =
      this.eventAnswersCache.get(cacheKey) ?? (await this.fetchEventAnswers(groupId, eventId));
    this.eventAnswersCache.set(cacheKey, eventAnswers);
    return eventAnswers;
  }

  /**
   * Reads the answers of every registration of an event from `participations.json`, which
   * Cevi.DB pages at 50. `apiRequest` sends the API token and never the browser cookie: with
   * both, Cevi.DB answers as the signed-in person, who may not see every question.
   */
  private async fetchEventAnswers(groupId: string, eventId: string): Promise<EventAnswers> {
    const path = `/groups/${groupId}/events/${eventId}/participations.json`;
    const eventAnswers: EventAnswers = new Map();

    let totalPages = 1;
    for (let page = 1; page <= totalPages; page++) {
      const body = await this.client.apiRequest<unknown>('GET', path, {
        params: { page: String(page) },
      });
      const parsed = LegacyParticipationsPageSchema.safeParse(body);
      if (!parsed.success) {
        throw new Error(
          `Unreadable participations.json of event ${eventId} (page ${String(page)}): ${parsed.error.message}`,
        );
      }

      totalPages = parsed.data.total_pages;
      const linkedAnswers = new Map(
        parsed.data.linked?.event_answers?.map((answer) => [answer.id, answer]),
      );
      for (const participation of parsed.data.event_participations) {
        const answers: Record<string, string> = {};
        for (const answerId of participation.links?.event_answers ?? []) {
          const answer = linkedAnswers.get(answerId);
          if (answer === undefined) {
            throw new Error(
              `Answer ${answerId} of participation ${participation.id} is missing from participations.json`,
            );
          }
          const question = answer.question ?? '';
          if (question !== '') answers[question] = answer.answer ?? '';
        }
        eventAnswers.set(participation.id, answers);
      }
    }

    return eventAnswers;
  }

  async fetchSubgroups(parentGroupId: string): Promise<{ id: string; name: string }[]> {
    const subgroups = await this.groupService.listSubgroups(parentGroupId);
    return subgroups.map(({ id, name }) => ({ id, name: decodeDisplayText(name) }));
  }

  async fetchEventsForGroup(groupId: string): Promise<Array<{ id: string; name: string }>> {
    const response = await this.client.apiRequest<EventApiResponse>('GET', '/api/events', {
      params: {
        'filter[group_id][eq]': groupId,
      },
    });
    if (!response.data) return [];
    return response.data.map((event) => ({
      id: event.id,
      // The name is stored and shown as text everywhere downstream — on the bill, in the
      // exports and in the reminder mails — so the entities Cevi.DB wraps it in come off
      // here, at the only door they enter through.
      name: decodeDisplayText(event.attributes?.name ?? ''),
    }));
  }

  async fetchAddressManagers(groupId: string): Promise<HofAddressManager[]> {
    const holders = await this.groupService.listPeopleWithRole(
      groupId,
      HOF_ADMINISTRATOR_ROLE_CLASS,
    );

    const managers = new Map<string, HofAddressManager>();
    for (const holder of holders) {
      if (holder.email === '' || managers.has(holder.email)) continue;
      const fullName = [holder.firstName, holder.lastName]
        .map((part) => decodeDisplayText(part).trim())
        .filter((part) => part !== '')
        .join(' ');
      const name = formatUserFullName(fullName, decodeDisplayText(holder.nickname));
      managers.set(holder.email, { name, email: holder.email });
    }

    return [...managers.values()];
  }

  /**
   * Writes one answer of a participation back to the Cevi.DB. See the port for the
   * contract; the mechanics below are Hitobito's.
   */
  async updateParticipationAnswer(
    groupId: string,
    eventId: string,
    participationId: string,
    questionKeywords: string[],
    value: string,
    keepValues: string[] = [],
    onlyFrom?: string,
  ): Promise<ParticipationAnswerUpdate> {
    const editPath = `/groups/${groupId}/events/${eventId}/participations/${participationId}/edit`;

    // Always read the form fresh, never a cached answers map: the PATCH re-sends every
    // other answer, so it must carry what the Cevi.DB holds at this moment.
    const before = findAnswerField(await this.fetchEditForm(editPath), questionKeywords);
    if (before === undefined) {
      throw new Error(
        `Keine Frage mit «${questionKeywords.join(' ')}» auf dem Anmeldeformular ${editPath} gefunden.`,
      );
    }

    const previous = (before.value ?? '').trim();
    const isKept = keepValues.some((kept) => kept.toLowerCase() === previous.toLowerCase());
    const isMovedOn = onlyFrom !== undefined && onlyFrom.toLowerCase() !== previous.toLowerCase();
    if (previous === value.trim() || isKept || isMovedOn) {
      return { changed: false, previous };
    }
    assertOffered(before, value);

    await this.patchParticipation(groupId, eventId, participationId, {
      [before.fieldName]: value,
    });

    const after = findAnswerField(await this.fetchEditForm(editPath), questionKeywords);
    const confirmed = (after?.value ?? '').trim();
    if (confirmed !== value.trim()) {
      throw new Error(
        `Rückschreibung für Teilnahme ${participationId} nicht bestätigt: vorher «${previous}», erwartet «${value}», Formular zeigt «${confirmed}».`,
      );
    }

    return { changed: true, previous };
  }

  async markParticipationPaid(
    groupId: string,
    eventId: string,
    participationId: string,
    questionKeywords: string[],
    value: string,
  ): Promise<ParticipationAnswerUpdate> {
    const editPath = `/groups/${groupId}/events/${eventId}/participations/${participationId}/edit`;

    const form = await this.fetchEditForm(editPath);
    const before = findAnswerField(form, questionKeywords);
    if (before === undefined) {
      throw new Error(
        `Keine Frage mit «${questionKeywords.join(' ')}» auf dem Anmeldeformular ${editPath} gefunden.`,
      );
    }
    // Rails renders the box behind a hidden zero, so the field is there whether or not it is
    // ticked. Missing means this session may not see it, and a save would not set it.
    const wasPaid = extractFormFields(form)[PAYED_FIELD];
    if (wasPaid === undefined) {
      throw new Error(`Das Feld «bezahlt» fehlt auf dem Anmeldeformular ${editPath}.`);
    }

    const previous = (before.value ?? '').trim();
    if (previous === value.trim() && wasPaid === '1') {
      return { changed: false, previous };
    }
    assertOffered(before, value);

    await this.patchParticipation(groupId, eventId, participationId, {
      [before.fieldName]: value,
      [PAYED_FIELD]: '1',
    });

    const after = await this.fetchEditForm(editPath);
    const confirmed = (findAnswerField(after, questionKeywords)?.value ?? '').trim();
    const isPaid = extractFormFields(after)[PAYED_FIELD] === '1';
    if (confirmed === value.trim() && !isPaid) {
      // hitobito_cevi shows the box to whoever may edit the participation, but saves it only
      // for someone who may edit the event, and drops it without an error otherwise.
      throw new Error(
        `Zahlung für Teilnahme ${participationId} nicht bestätigt: Die Cevi.DB hat «bezahlt» nicht übernommen, weil das Konto der Cevi.DB-Sitzung den Anlass ${eventId} nicht bearbeiten darf.`,
      );
    }
    if (confirmed !== value.trim() || !isPaid) {
      throw new Error(
        `Zahlung für Teilnahme ${participationId} nicht bestätigt: erwartet «${value}» und bezahlt, Formular zeigt «${confirmed}» und ${isPaid ? 'bezahlt' : 'nicht bezahlt'}.`,
      );
    }

    return { changed: true, previous };
  }

  /**
   * Saves the participation form with every field as the Cevi.DB holds it, except those in
   * `overrides`.
   */
  private async patchParticipation(
    groupId: string,
    eventId: string,
    participationId: string,
    overrides: Record<string, string>,
  ): Promise<void> {
    const participationPath = `/groups/${groupId}/events/${eventId}/participations/${participationId}`;
    const { response } = await this.client.submitRailsForm({
      getFormUrl: `${participationPath}/edit`,
      postUrl: participationPath,
      method: 'PATCH',
      // Every other answer is re-sent unchanged; only the overridden fields change.
      extractExtraFields: true,
      formData: { ...overrides, button: '' },
      extraHeaders: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml',
        Origin: this.client.config.baseUrl,
      },
    });

    // Turbo answers a successful update with a redirect, so a 3xx is not a failure.
    if (response.status < 200 || response.status >= 400) {
      throw new Error(
        `Rückschreibung für Teilnahme ${participationId} fehlgeschlagen: Status ${String(response.status)}.`,
      );
    }
  }

  /** Fetches the participation edit page, failing loudly rather than parsing an error page. */
  private async fetchEditForm(editPath: string): Promise<string> {
    const { response, body } = await this.client.frontendRequest('GET', editPath);
    if (!response.ok) {
      throw new Error(
        `Anmeldeformular ${editPath} konnte nicht geladen werden: Status ${String(response.status)}.`,
      );
    }
    return body;
  }
}
