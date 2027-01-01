/**
 * Adds an entry at the end of a chosen list, or takes it out.
 *
 * @param chosen - the chosen entries in their order
 * @param id - the entry to add or remove
 */
export const toggleChoice = <Id extends string>(chosen: readonly Id[], id: Id): Id[] =>
  chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id];

/**
 * Moves an entry one place up or down among the entries the user sees: past its next visible
 * neighbour. A chosen entry hidden here, like the Materialdepot of a guest, is stepped over and
 * every other entry keeps its order, so the hidden one comes back where it was once it is shown.
 *
 * @param chosen - the chosen entries in their order, hidden ones included
 * @param id - the entry to move
 * @param direction - -1 for up, 1 for down
 * @param visible - the entries shown here
 */
export const moveChoice = <Id extends string>(
  chosen: readonly Id[],
  id: Id,
  direction: -1 | 1,
  visible: ReadonlySet<Id>,
): Id[] => {
  const from = chosen.indexOf(id);
  if (from === -1) return [...chosen];
  let neighbourIndex = from + direction;
  while (
    neighbourIndex >= 0 &&
    neighbourIndex < chosen.length &&
    !visible.has(chosen[neighbourIndex] as Id)
  ) {
    neighbourIndex += direction;
  }
  const neighbour = chosen[neighbourIndex];
  if (neighbour === undefined) return [...chosen];
  const rest = chosen.filter((other) => other !== id);
  rest.splice(rest.indexOf(neighbour) + (direction === 1 ? 1 : 0), 0, id);
  return rest;
};
