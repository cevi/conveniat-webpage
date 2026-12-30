import {
  describeHofRoles,
  formatHofRoles,
  getHofDirectory,
} from '@/features/payload-cms/payload-cms/utils/hof-directory';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT } from '@/lib/chat-shared';
import prisma from '@/lib/db/prisma';
import { ChatType, MessageType } from '@/lib/prisma/enums';
import { getContactDisplayName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload } from 'payload';

const logger = createLogger('els-webhook');

/** One answered question of the alert. */
export interface EmergencyAnswer {
  frage: string;
  antwort: string;
}

/**
 * What `POST /api/v1/notrufe` of the ELS takes. Unknown fields are left out, which the ELS
 * reads as "not known yet" and which never deletes what it already has.
 */
export interface EmergencyPayload {
  externalId: string;
  fallnummer?: string;
  /** when the alarm was raised, not when it is sent */
  ausgeloest: string;
  name?: string;
  hof?: string;
  telefon?: string;
  lat?: number;
  lng?: number;
  /** in metres */
  genauigkeit?: number;
  /** every answer given so far, in the order they were asked */
  antworten: EmergencyAnswer[];
}

/** The limits of the ELS. It cuts longer texts itself, but a shorter body is a faster alert. */
const MAX_ANSWERS = 30;
const MAX_ANSWER_LENGTH = 500;
const MAX_NAME_LENGTH = 200;
const MAX_HOF_LENGTH = 300;
const MAX_CASE_NUMBER_LENGTH = 50;
const MAX_PHONE_LENGTH = 50;

/** A message of the alert chat, with the payload of its latest revision. */
export interface AlertChatMessage {
  type: MessageType;
  payload: unknown;
}

/** What the payload is made of, read from the chat and from who raised the alarm. */
export interface AlertFacts {
  chat: { uuid: string; caseNumber: string | null; createdAt: Date };
  /** the messages of the chat in their order */
  messages: readonly AlertChatMessage[];
  /** e.g. "AVP, Cevi Uster, Quartier 3", empty or undefined when not known */
  hof: string | undefined;
  phoneNumber: string | undefined;
}

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const nonEmpty = (value: unknown, maxLength: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed.slice(0, maxLength);
};

/** Who raised the alarm, from the message that opens the chat. */
export const findAlertReporter = (
  messages: readonly AlertChatMessage[],
): { userUuid: string; name: string } | undefined => {
  for (const message of messages) {
    if (message.type !== MessageType.SYSTEM_MSG) continue;
    const payload = asRecord(message.payload);
    if (payload?.['system_msg_type'] !== SYSTEM_MSG_TYPE_EMERGENCY_ALERT) continue;
    const { userUuid, userName, userNickname } = payload;
    if (typeof userUuid !== 'string' || typeof userName !== 'string') return undefined;
    return {
      userUuid,
      name: getContactDisplayName({
        name: userName,
        nickname: typeof userNickname === 'string' ? userNickname : undefined,
      }),
    };
  }
  return undefined;
};

/** The first location of the alert, both coordinates or none. */
const findLocation = (
  messages: readonly AlertChatMessage[],
): Pick<EmergencyPayload, 'lat' | 'lng' | 'genauigkeit'> => {
  const message = messages.find((candidate) => candidate.type === MessageType.LOCATION_MSG);
  const payload = asRecord(message?.payload);
  if (payload === undefined) return {};
  const location = asRecord(payload['location']) ?? payload;
  const { latitude, longitude, accuracy } = location;
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return {};
  }
  return {
    lat: latitude,
    lng: longitude,
    ...(typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0
      ? { genauigkeit: accuracy }
      : {}),
  };
};

/** The questions answered so far, in the order they were asked. */
const findAnswers = (messages: readonly AlertChatMessage[]): EmergencyAnswer[] =>
  messages
    .flatMap((message): EmergencyAnswer[] => {
      if (message.type !== MessageType.ALERT_QUESTION) return [];
      const payload = asRecord(message.payload);
      const frage = nonEmpty(payload?.['question'], MAX_ANSWER_LENGTH);
      const antwort = nonEmpty(payload?.['selectedOption'], MAX_ANSWER_LENGTH);
      return frage === undefined || antwort === undefined ? [] : [{ frage, antwort }];
    })
    .slice(0, MAX_ANSWERS);

/**
 * The body for the ELS: only the fields it asks for, never a chat message, a picture or
 * anything about the people who were alerted.
 */
export const composeEmergencyPayload = (facts: AlertFacts): EmergencyPayload => {
  const reporter = findAlertReporter(facts.messages);
  const fallnummer = nonEmpty(facts.chat.caseNumber, MAX_CASE_NUMBER_LENGTH);
  const name = nonEmpty(reporter?.name, MAX_NAME_LENGTH);
  const hof = nonEmpty(facts.hof, MAX_HOF_LENGTH);
  const telefon = nonEmpty(facts.phoneNumber, MAX_PHONE_LENGTH);
  return {
    externalId: facts.chat.uuid,
    ...(fallnummer === undefined ? {} : { fallnummer }),
    ausgeloest: facts.chat.createdAt.toISOString(),
    ...(name === undefined ? {} : { name }),
    ...(hof === undefined ? {} : { hof }),
    ...(telefon === undefined ? {} : { telefon }),
    ...findLocation(facts.messages),
    antworten: findAnswers(facts.messages),
  };
};

/** The Hof line of whoever raised the alarm, as the Einsatzzentrale sees it in the admin chat. */
const describeHof = async (user: {
  hofIds: string[];
  avpHofIds: string[];
}): Promise<string | undefined> => {
  try {
    const payload = await getPayload({ config });
    const directory = await getHofDirectory(payload);
    return formatHofRoles(describeHofRoles(user.hofIds, user.avpHofIds, directory));
  } catch (error) {
    // the alert is worth more than its Hof, which comes from another database
    logger.warn('Could not read the Hof of the person who raised an alert', { error });
    return undefined;
  }
};

/**
 * Reads the current state of an alert and composes what the ELS is sent. Undefined when the chat
 * is gone or is no emergency alert.
 *
 * Reads the emergency number of whoever raised the alarm: the ELS is the Einsatzzentrale, which
 * may call them back, see "Rights inside the app" in `docs/agents/access-and-audit.md`.
 */
export const readEmergencyPayload = async (
  chatId: string,
): Promise<EmergencyPayload | undefined> => {
  const chat = await prisma.chat.findUnique({
    where: { uuid: chatId },
    select: { uuid: true, caseNumber: true, createdAt: true, type: true },
  });
  if (chat?.type !== ChatType.EMERGENCY) return undefined;

  const rows = await prisma.message.findMany({
    where: {
      chatId,
      deletedAt: null,
      type: { in: [MessageType.SYSTEM_MSG, MessageType.LOCATION_MSG, MessageType.ALERT_QUESTION] },
    },
    orderBy: { seq: 'asc' },
    select: {
      type: true,
      contentVersions: { orderBy: { revision: 'desc' }, take: 1, select: { payload: true } },
    },
  });
  const messages = rows.map((row) => ({
    type: row.type,
    payload: row.contentVersions[0]?.payload,
  }));

  const reporter = findAlertReporter(messages);
  const [user, stored] =
    reporter === undefined
      ? [undefined, undefined]
      : await Promise.all([
          prisma.user.findUnique({
            where: { uuid: reporter.userUuid },
            select: { hofIds: true, avpHofIds: true },
          }),
          prisma.emergencyPhoneNumber.findUnique({
            where: { userUuid: reporter.userUuid },
            select: { phoneNumber: true },
          }),
        ]);

  return composeEmergencyPayload({
    chat,
    messages,
    hof: user ? await describeHof(user) : undefined,
    phoneNumber: stored?.phoneNumber,
  });
};
