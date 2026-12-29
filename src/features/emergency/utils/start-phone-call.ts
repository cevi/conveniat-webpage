import { assignLocation } from '@/utils/assign-location';
import { isIosDevice } from '@/utils/browser-detection';
import { isNativeAppWebView } from '@/utils/standalone-check';

const FRAME_LIFETIME_MS = 10_000;

/**
 * Hands a number to the phone, as a tap on a link to it does. The page stays open, and what happens
 * next is up to the phone: an iPhone asks before it calls, Android opens the dialler.
 *
 * The Android app gives itself 250 ms to say that it takes an address over, and loads it as a page
 * when it is too busy to answer. Right after an alarm it is, and the user would come back from the
 * call to an error page. In a frame that nobody sees, the late answer costs nothing: the dialler
 * opens all the same and the page around the frame stays.
 *
 * @param telHref the `tel:` address of the number
 */
export const startPhoneCall = (telHref: string): void => {
  if (!isNativeAppWebView() || isIosDevice()) {
    assignLocation(telHref);
    return;
  }

  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.src = telHref;
  document.body.append(frame);
  setTimeout(() => frame.remove(), FRAME_LIFETIME_MS);
};
