import { describeAlert } from '@/features/chat/api/utils/describe-alert';
import { MessageType } from '@/lib/prisma/enums';

const RAISED_AT = new Date('2027-07-28T17:14:00Z');

const message = (
  type: MessageType,
  payload: unknown,
  deletedAt?: Date,
): Parameters<typeof describeAlert>[1][number] => ({
  type,
  deletedAt,
  contentVersions: [{ payload }],
});

const raised = message(MessageType.SYSTEM_MSG, {
  system_msg_type: 'emergency_alert',
  userName: 'Anna Muster v/o Fuchs',
});
const location = message(MessageType.LOCATION_MSG, {
  location: { latitude: 46.5, longitude: 8.3 },
});

describe('describeAlert', () => {
  it('names who raised the alert, what happened and where', () => {
    const question = message(MessageType.ALERT_QUESTION, {
      question: 'Was ist passiert?',
      selectedOption: 'Person vermisst',
    });
    const followUp = message(MessageType.ALERT_QUESTION, {
      question: 'Seid ihr in Sicherheit?',
      selectedOption: 'Ja',
    });

    expect(describeAlert(RAISED_AT, [raised, location, question, followUp])).toEqual({
      raisedAt: RAISED_AT,
      raisedBy: 'Anna Muster v/o Fuchs',
      answer: 'Person vermisst',
      location: { latitude: 46.5, longitude: 8.3 },
    });
  });

  it('leaves out what the alert came without', () => {
    const unanswered = message(MessageType.ALERT_QUESTION, { question: 'Was ist passiert?' });
    const joined = message(MessageType.SYSTEM_MSG, 'Max wurde automatisch hinzugefügt');

    expect(describeAlert(RAISED_AT, [raised, unanswered, joined])).toMatchObject({
      answer: undefined,
      location: undefined,
    });
  });

  it('does not show the place of a deleted message', () => {
    const deleted = { ...location, deletedAt: RAISED_AT };

    expect(describeAlert(RAISED_AT, [raised, deleted]).location).toBeUndefined();
  });
});
