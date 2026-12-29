import { extractMessageTargets } from '@/features/chat/components/chat-view/message/utils/extract-message-targets';

describe('extractMessageTargets', () => {
  const german = { kind: 'block', id: 'block-1', title: 'Ballspiele' };
  const english = { kind: 'block', id: 'block-1', title: 'Ball games' };
  const announcement = { de: { targets: [german] }, en: { targets: [english] } };

  it('names a target in the language of the reader', () => {
    expect(extractMessageTargets(announcement, 'en')).toEqual([english]);
  });

  it('names it in German, like the text, when the language of the reader is missing', () => {
    expect(extractMessageTargets(announcement, 'fr')).toEqual([german]);
  });
});
