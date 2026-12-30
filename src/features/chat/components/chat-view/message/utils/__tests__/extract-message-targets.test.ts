import {
  extractMessageForumPost,
  extractMessageTargets,
} from '@/features/chat/components/chat-view/message/utils/extract-message-targets';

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

describe('extractMessageForumPost', () => {
  it('names the post, in a language the announcement has no text in as well', () => {
    expect(extractMessageForumPost({ de: { text: 'Hallo', forumPost: 'post-1' } }, 'fr')).toBe(
      'post-1',
    );
  });

  it.each([['Hallo'], [{ text: 'Hallo' }], [{ de: { text: 'Hallo', forumPost: 7 } }]])(
    'names none for %j',
    (payload) => {
      expect(extractMessageForumPost(payload, 'de')).toBeUndefined();
    },
  );
});
