jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch' },
}));

import {
  extractMapLinkLocationIds,
  localizedMessageTextOf,
  replaceMapLinks,
} from '@/features/chat/components/chat-view/message/utils/map-links';

const ID = '6650c1f2a9e47d0013b8a5e4';
const OTHER_ID = '6650c1f2a9e47d0013b8a5e5';
const LINK = `https://conveniat27.ch/app/map?locationId=${ID}`;

describe('extractMapLinkLocationIds', () => {
  it.each([
    ['a full address', LINK],
    ['an address with a locale', `https://conveniat27.ch/fr/app/map?locationId=${ID}`],
    ['a path', `/app/map?locationId=${ID}`],
    ['a path with a locale', `Treffpunkt: /de/app/map?locationId=${ID}`],
    ['a markdown link', `Beim [Infopoint](${LINK}) um 14:00`],
    ['a markdown link to a path', `Beim [Infopoint](/en/app/map?locationId=${ID})`],
    ['other parameters around it', `/app/map?locate=1&locationId=${ID}&app-mode=true`],
    ['the end of a sentence', `Wir sind hier: ${LINK}.`],
    ['brackets', `Infopoint (${LINK})`],
    ['bold text', `*${LINK}*`],
  ])('finds the place in %s', (_, text) => {
    expect(extractMapLinkLocationIds(text)).toEqual([ID]);
  });

  it.each([
    ['plain text', 'Wir treffen uns um 14:00'],
    ['another host', `https://example.com/app/map?locationId=${ID}`],
    ['another page', `https://conveniat27.ch/app/schedule?locationId=${ID}`],
    ['the path inside another address', `https://example.com/x/app/map?locationId=${ID}`],
    ['the map without a place', 'https://conveniat27.ch/app/map'],
    ['an empty place', 'https://conveniat27.ch/app/map?locationId='],
    ['a broken address', 'https://[locationId=1'],
  ])('ignores %s', (_, text) => {
    expect(extractMapLinkLocationIds(text)).toEqual([]);
  });

  it('names each place once, in the order of the text', () => {
    const other = `/app/map?locationId=${OTHER_ID}`;
    expect(extractMapLinkLocationIds(`${other} ${LINK}\n[da](${LINK}) ${other}`)).toEqual([
      OTHER_ID,
      ID,
    ]);
  });
});

describe('replaceMapLinks', () => {
  const titles = new Map([[ID, 'Infopoint']]);

  it.each([
    ['only the link', LINK, ''],
    ['a link at the end', `Wir treffen uns hier: ${LINK}`, 'Wir treffen uns hier:'],
    ['a link on its own line', `Bis dann\n${LINK}\nGruss`, 'Bis dann\nGruss'],
    ['a link within a sentence', `Kommt zu ${LINK} um 14:00.`, 'Kommt zu Infopoint um 14:00.'],
    ['a markdown link', `Beim [Zelt](${LINK})`, `Beim [Zelt](${LINK})`],
    [
      'a place without a card',
      `/app/map?locationId=${OTHER_ID}`,
      `/app/map?locationId=${OTHER_ID}`,
    ],
  ])('handles %s', (_, text, expected) => {
    expect(replaceMapLinks(text, titles)).toBe(expected);
  });
});

describe('localizedMessageTextOf', () => {
  it('reads a chat message and an announcement in the language of the reader', () => {
    expect(localizedMessageTextOf('Hallo', 'de')).toBe('Hallo');
    expect(localizedMessageTextOf({ text: 'Hallo' }, 'fr')).toBe('Hallo');
    const announcement = { de: { text: 'Hallo' }, en: { text: 'Hello' } };
    expect(localizedMessageTextOf(announcement, 'de')).toBe('Hallo');
    expect(localizedMessageTextOf(announcement, 'en')).toBe('Hello');
    expect(localizedMessageTextOf(announcement, 'fr')).toBe('Hallo');
    expect(localizedMessageTextOf({ de: { text: 'Hallo' } }, 'fr')).toBe('Hallo');
    expect(localizedMessageTextOf({ url: 'x' }, 'de')).toBeUndefined();
  });
});
