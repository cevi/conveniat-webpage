import type { Field } from 'payload';

/** Who wrote something on a concept page: a person, a guest, or Claude through a person's key. */
export const authorshipFields: Field[] = [
  // none for a guest
  { name: 'author', type: 'relationship', relationTo: 'users' },
  // as it was at the time, since the person may be gone by the time it is read
  { name: 'authorName', type: 'text', required: true },
  // written by Claude through the author's key
  { name: 'viaMcp', type: 'checkbox' },
  { name: 'guestLink', type: 'relationship', relationTo: 'concept-guest-links' },
  // hash of the secret in the guest's browser
  { name: 'guestId', type: 'text' },
];
