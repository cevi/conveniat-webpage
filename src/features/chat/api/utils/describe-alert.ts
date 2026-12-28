import type { AlertSummary } from '@/features/chat/types/api-dto-types';
import { SYSTEM_MSG_TYPE_EMERGENCY_ALERT } from '@/lib/chat-shared';
import { MessageType } from '@/lib/prisma/enums';

interface AlertMessage {
  type: MessageType;
  deletedAt?: Date | null | undefined;
  contentVersions: { payload: unknown }[];
}

const payloadOf = (message: AlertMessage | undefined): Record<string, unknown> => {
  const payload = message?.contentVersions[0]?.payload;
  return typeof payload === 'object' && payload !== null
    ? (payload as Record<string, unknown>)
    : {};
};

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const locationOf = (message: AlertMessage): AlertSummary['location'] => {
  const payload = payloadOf(message);
  const { latitude, longitude } = (payload['location'] ?? payload) as Record<string, unknown>;
  return typeof latitude === 'number' && typeof longitude === 'number'
    ? { latitude, longitude }
    : undefined;
};

/**
 * What the list and the map of the emergency alerts show of one alert: who raised it, what they
 * answered to its first question, and where they were.
 *
 * @param createdAt - when the alert was raised
 * @param messages - the messages of its chat, oldest first, each with its newest content first
 */
export const describeAlert = (createdAt: Date, messages: AlertMessage[]): AlertSummary => {
  const standing = messages.filter((message) => !(message.deletedAt instanceof Date));
  const raised = standing.find(
    (message) => payloadOf(message)['system_msg_type'] === SYSTEM_MSG_TYPE_EMERGENCY_ALERT,
  );
  const firstQuestion = standing.find((message) => message.type === MessageType.ALERT_QUESTION);

  return {
    raisedAt: createdAt,
    raisedBy: nonEmptyString(payloadOf(raised)['userName']),
    answer: nonEmptyString(payloadOf(firstQuestion)['selectedOption']),
    location: standing.map((message) => locationOf(message)).find(Boolean),
  };
};
