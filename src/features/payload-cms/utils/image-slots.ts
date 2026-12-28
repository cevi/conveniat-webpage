/**
 * How many submitted images one replica holds in memory at a time. An image of 50 MB costs
 * several times that while its smaller versions are made, and a replica has 2 GB in all.
 */
const MAX_IMAGES_AT_ONCE = 2;

/**
 * How long a request waits for its turn. Together with the few seconds of work that follow, the
 * answer is there before 30 seconds, when Firefox ends a service worker and its open requests.
 */
export const MAX_WAIT_MS = 15_000;

let running = 0;
const waiting: (() => void)[] = [];

/** Hands the slot to whoever waits longest, or frees it. */
const release = (): void => {
  const next = waiting.shift();
  if (next) next();
  else running--;
};

const acquire = (refuse: () => Error): Promise<void> => {
  if (running < MAX_IMAGES_AT_ONCE) {
    running++;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const start = (): void => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      waiting.splice(waiting.indexOf(start), 1);
      reject(refuse());
    }, MAX_WAIT_MS);
    waiting.push(start);
  });
};

/**
 * Runs `task` once this replica has room for another image, in the order of the calls.
 * Everything that holds the image belongs into the task, its download included.
 *
 * @param task - loads and processes one image
 * @param refuse - the error for a call that waited {@link MAX_WAIT_MS} in vain; its task never runs
 * @returns what the task returns
 */
export const withImageSlot = async <T>(task: () => Promise<T>, refuse: () => Error): Promise<T> => {
  await acquire(refuse);
  try {
    return await task();
  } finally {
    release();
  }
};
