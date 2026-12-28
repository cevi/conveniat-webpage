const changes = new EventTarget();

/** Tells every part of the page that shows this browser's push state to read it again. */
export const announcePushSubscriptionChange = (): void => {
  changes.dispatchEvent(new Event('change'));
};

/** Calls `onChange` after this page subscribed or unsubscribed the browser. Returns the way out. */
export const onPushSubscriptionChange = (onChange: () => void): (() => void) => {
  changes.addEventListener('change', onChange);
  return (): void => changes.removeEventListener('change', onChange);
};
