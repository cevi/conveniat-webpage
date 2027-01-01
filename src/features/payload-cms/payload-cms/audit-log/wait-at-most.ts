/**
 * Waits for the audit log no longer than this. A database that accepts the query and never answers
 * must not hold up a switch that is there for emergencies.
 */
export const LOG_PATIENCE_MS = 1500;

/** The answer, or `fallback` once the time is up; the work itself goes on. */
export const waitAtMost = async <T>(work: Promise<T>, ms: number, fallback: T): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  try {
    return await Promise.race([work, timeUp]);
  } finally {
    clearTimeout(timer);
  }
};
