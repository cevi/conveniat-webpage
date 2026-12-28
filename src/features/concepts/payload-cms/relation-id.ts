/** The id of a relationship, whether it was populated or not; empty when there is none. */
export const relationId = (value: unknown): string => {
  const id = typeof value === 'object' && value !== null && 'id' in value ? value.id : value;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : '';
};
