jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): Record<string, jest.Mock> => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
}));

import type { AlertChatMessage, AlertFacts } from '@/lib/els-webhook/emergency-payload';
import { composeEmergencyPayload } from '@/lib/els-webhook/emergency-payload';
import { MessageType } from '@/lib/prisma/enums';

const raised: AlertChatMessage = {
  type: MessageType.SYSTEM_MSG,
  payload: {
    system_msg_type: 'emergency_alert',
    userUuid: 'reporter-1',
    userName: 'Beat Beispiel',
    userNickname: 'Fuchs',
    caseNumber: '2027-07-28-003',
  },
};

const question = (text: string, answer?: string): AlertChatMessage => ({
  type: MessageType.ALERT_QUESTION,
  payload: { question: text, options: [], selectedOption: answer, questionRefId: text },
});

const facts = (messages: AlertChatMessage[], overrides: Partial<AlertFacts> = {}): AlertFacts => ({
  chat: {
    uuid: '3f0c2f0e-6f0b-4a53-9a55-0d8f1b0c7a11',
    caseNumber: '2027-07-28-003',
    createdAt: new Date('2027-07-28T14:03:12.480Z'),
  },
  messages,
  hof: 'Cevi Uster, Quartier 3',
  phoneNumber: '+41790000000',
  ...overrides,
});

describe('composeEmergencyPayload', () => {
  it('sends what is known of the alert in the fields of the ELS', () => {
    const payload = composeEmergencyPayload(
      facts([
        raised,
        {
          type: MessageType.LOCATION_MSG,
          payload: { location: { latitude: 46.5021, longitude: 8.2991, accuracy: 12 } },
        },
        question('Was ist passiert?', 'Unfall'),
        question('Bist du verletzt?', 'Nein'),
        { type: MessageType.SYSTEM_MSG, payload: 'Die Einsatzzentrale wurde alarmiert' },
      ]),
    );

    expect(payload).toEqual({
      externalId: '3f0c2f0e-6f0b-4a53-9a55-0d8f1b0c7a11',
      fallnummer: '2027-07-28-003',
      ausgeloest: '2027-07-28T14:03:12.480Z',
      name: 'Beat Beispiel v/o Fuchs',
      hof: 'Cevi Uster, Quartier 3',
      telefon: '+41790000000',
      lat: 46.5021,
      lng: 8.2991,
      genauigkeit: 12,
      antworten: [
        { frage: 'Was ist passiert?', antwort: 'Unfall' },
        { frage: 'Bist du verletzt?', antwort: 'Nein' },
      ],
    });
  });

  it('leaves out what is not known yet instead of waiting for it', () => {
    const payload = composeEmergencyPayload(
      facts([raised, question('Was ist passiert?')], { hof: '', phoneNumber: undefined }),
    );

    expect(payload).toEqual({
      externalId: '3f0c2f0e-6f0b-4a53-9a55-0d8f1b0c7a11',
      fallnummer: '2027-07-28-003',
      ausgeloest: '2027-07-28T14:03:12.480Z',
      name: 'Beat Beispiel v/o Fuchs',
      antworten: [],
    });
  });

  it('sends a location without its accuracy from an older app', () => {
    const payload = composeEmergencyPayload(
      facts([
        raised,
        {
          type: MessageType.LOCATION_MSG,
          payload: { location: { latitude: 46.5, longitude: 8.3 } },
        },
      ]),
    );

    expect(payload).toMatchObject({ lat: 46.5, lng: 8.3 });
    expect(payload).not.toHaveProperty('genauigkeit');
  });

  it('sends both coordinates or none', () => {
    const payload = composeEmergencyPayload(
      facts([
        raised,
        { type: MessageType.LOCATION_MSG, payload: { location: { latitude: 46.5 } } },
      ]),
    );

    expect(payload).not.toHaveProperty('lat');
    expect(payload).not.toHaveProperty('lng');
  });

  it('keeps to the limits of the ELS', () => {
    const payload = composeEmergencyPayload(
      facts([
        raised,
        ...Array.from({ length: 35 }, (_, index) => question(`Frage ${index}`, 'x'.repeat(600))),
      ]),
    );

    expect(payload.antworten).toHaveLength(30);
    expect(payload.antworten[0]?.antwort).toHaveLength(500);
  });
});
