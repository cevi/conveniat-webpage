/**
 * The answers the Besuchstag field writes itself, shared by the form and the server that reads
 * them. German, because the confirmation email shows them as they are.
 */

/**
 * The Hof answer of a visitor without a connection to a Hof, who picks the day themselves, and
 * the answer to "Wen besucht ihr?" that says so.
 */
export const EXTERNAL_VISIT = 'extern';

/** The answer to "Wen besucht ihr?" of relatives visiting a child at the camp. */
export const VISITING_CHILD = 'kind';

/** The lunch answers. */
export const WITH_LUNCH = 'ja';
export const WITHOUT_LUNCH = 'nein';

/**
 * The most children under 6 a registration brings besides its persons. The form offers to add
 * one until then, without naming the limit.
 */
export const MAX_CHILDREN = 5;

/** The children an answer names, none before any is added. */
export const childrenOf = (answer: unknown): number => {
  const count = Number(answer);
  return Number.isInteger(count) && count > 0 ? Math.min(count, MAX_CHILDREN) : 0;
};

/** The eating habits a visitor with lunch chooses from, in the order the form offers them. */
export const MEALS = ['fleisch', 'vegi', 'laktosefrei_vegi'] as const;

/** The travel pass answer of a person who gets the SBB day pass with the ticket. */
export const WITH_RAIL_TICKET = 'kein_abo';

/** The travel pass answer of a child under 6, who travels for free. */
export const UNDER_SIX = 'unter_6';

/**
 * The travel pass answers of persons who travel without the SBB day pass the Besuchstag ticket
 * otherwise includes, in the order the form offers them: who sleeps in the Goms needs no
 * journey, a GA already covers it, children under 6 travel for free, and other cases are agreed
 * beforehand. Whether someone holds a Halbtax does not change the price.
 */
export const TRAVEL_PASSES_WITHOUT_RAIL_TICKET = ['goms', 'ga', UNDER_SIX, 'andere'] as const;

/** Every travel pass answer a registration may hold; `halbtax` is from the form's first weeks. */
export const TRAVEL_PASSES: readonly string[] = [
  WITH_RAIL_TICKET,
  'halbtax',
  ...TRAVEL_PASSES_WITHOUT_RAIL_TICKET,
];

/** Whether a person with this travel pass answer is billed the SBB day pass. */
export const needsRailTicket = (travelPass: string | undefined): boolean =>
  travelPass === undefined ||
  !(TRAVEL_PASSES_WITHOUT_RAIL_TICKET as readonly string[]).includes(travelPass);

/**
 * The persons and children a registration brings, by number: the persons come first as person
 * 1 and 2, the children follow them. Each person's own answers end in their number, like
 * `oev_abo_3`.
 */
export const personAnswerName = (field: string, personNumber: number): string =>
  `${field}_${String(personNumber)}`;
