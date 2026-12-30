/** What a text typed into the field links to; undefined for words to search for. */
export type ForumPostLink = { kind: 'post'; id: string } | { kind: 'chat' } | { kind: 'other' };

const postRegex = /\/app\/forum\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})(?![\da-f-])/i;

/**
 * Reads a pasted link. The host does not count: only the forum of this deployment is asked for
 * the post.
 */
export const parseForumPostLink = (text: string): ForumPostLink | undefined => {
  const id = postRegex.exec(text)?.[1];
  if (id !== undefined) return { kind: 'post', id: id.toLowerCase() };
  if (text.includes('/app/chat/')) return { kind: 'chat' };
  return /^\s*https?:\/\//i.test(text) || text.includes('/app/') ? { kind: 'other' } : undefined;
};
