import { parseForumPostLink } from '@/features/payload-cms/payload-cms/components/announcement-forum-post/parse-forum-post-link';

const ID = '3f0c1c1e-8a55-4c39-9d53-0f0a4b8f2f11';

describe('parseForumPostLink', () => {
  it.each([
    [`https://conveniat27.ch/app/forum/${ID}`],
    [`https://conveniat27.ch/fr/app/forum/${ID}?from=zentrale`],
    [`  /app/forum/${ID.toUpperCase()}`],
  ])('finds the post in %s', (link) => {
    expect(parseForumPostLink(link)).toEqual({ kind: 'post', id: ID });
  });

  it.each([
    ['chat', `https://conveniat27.ch/app/chat/${ID}`],
    ['other', 'https://conveniat27.ch/app/forum'],
    ['other', `https://conveniat27.ch/app/forum/${ID}00`],
    ['other', 'https://conveniat27.ch/faq'],
  ])('tells a link to something else, %s', (kind, link) => {
    expect(parseForumPostLink(link)).toEqual({ kind });
  });

  it.each([['Regen'], ['Zelte / Blachen'], ['']])('searches for the words %j', (text) => {
    expect(parseForumPostLink(text)).toBeUndefined();
  });
});
