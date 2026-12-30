import type { CollectionBeforeChangeHook } from 'payload';

/** The ids of the pages and map places the emails of a form link to. */
export const findEmailReferencedIds = (emails: unknown): string[] => {
  const ids = new Set<string>();

  if (Array.isArray(emails)) {
    const jsonString = JSON.stringify(emails);
    // Find internal link payload lexical nodes or just any 24-char hex strings
    // In lexical, doc id is typically inside {"relationTo": "generic-page", "value": "ID"}
    // This simple match will reliably find all valid ObjectIDs
    const regex = /"value":"([a-f0-9]{24})"/gi;
    let match;
    while ((match = regex.exec(jsonString)) !== null) {
      if (typeof match[1] === 'string') {
        ids.add(match[1]);
      }
    }
  }

  return [...ids];
};

export const extractEmailLinksHook: CollectionBeforeChangeHook = ({ data }) => {
  data['emailReferencedIds'] = findEmailReferencedIds(data['emails']);

  return data;
};
