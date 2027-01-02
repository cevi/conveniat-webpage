import type { Where } from 'payload';

/**
 * The documents published in the locale of the query, which Payload inserts into the path.
 *
 * Compares the one value and not the whole object: MongoDB finds an object only when it holds
 * exactly the keys it is compared with. Not for a filter the admin panel sends back to the REST
 * API, where `true` arrives as a string, see `filterOptionsOnlyPublished`.
 */
export const PUBLISHED_IN_LOCALE: Where = { '_localized_status.published': { equals: true } };
