/**
 * What an operator reads when the stored Cevi.DB session is gone.
 *
 * Only the write-back to Cevi.DB needs that session, and it can do nothing but point at the
 * one field that fixes it. The reads go through the API token.
 */
export const CEVIDB_SESSION_EXPIRED_MESSAGE =
  'Die Cevi.DB-Sitzung ist abgelaufen, die Anfrage landete auf der Anmeldeseite. Bitte hinterlege einen neuen Browser-Cookie unter «Cevi.DB-Sitzung».';
