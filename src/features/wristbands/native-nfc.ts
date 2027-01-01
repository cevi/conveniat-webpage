/*
The NFC bridge of the native app, `window.AppWebViewNativeNfc`, as cevi/conveniat27-app#31
describes it. Every call returns a request id at once, and its results come back as events on
`window`, named `app-webview-native-nfc-<type>`, whose detail carries that request id. The
global only exists inside the native app; a browser has no way to write a band.

Nothing here logs: the credentials of a band pass through this file.
*/

/** Why the page ends a session that asked for credentials without writing the band. */
export type NfcAbortReason = 'not-genuine' | 'assigned-to-other' | 'revoked' | 'network' | 'other';

/** What the native app reports when a session fails. */
export type NfcErrorCode =
  | 'unsupported'
  | 'disabled'
  | 'busy'
  | 'unsupported-tag'
  | 'tag-lost'
  | 'timeout'
  | 'credentials-timeout'
  | 'aborted'
  | 'invalid-credentials'
  | 'wrong-password'
  | 'tag-locked'
  | 'invalid-url'
  | 'tag-too-small'
  | 'write-failed'
  | 'verification-failed'
  | 'password-unusable'
  | 'tap-again'
  | 'unknown';

/** How a session ended without its result: an error of the app, or cancelled by someone. */
export type NfcFailureCode = NfcErrorCode | 'cancelled';

export interface NfcChip {
  product: 'NTAG213' | 'NTAG215' | 'NTAG216' | 'unknown';
  vendorByte: string;
  genuineNxp: boolean;
}

export interface NfcProtection {
  enabled: boolean;
  configLocked: boolean;
  staticLockBits: boolean;
}

export type NfcProgressStep = 'identify' | 'assess' | 'write' | 'read-back' | 'reselect' | 'verify';

/** The tag on the phone, while the app waits for the page to answer with its credentials. */
export interface NfcCredentialsNeeded {
  requestId: string;
  purpose: 'provision' | 'unprovision';
  uid: string;
  /** NXP's signature over the UID, or null for a chip that returns none */
  signature: string | null;
  chip: NfcChip;
  protection: NfcProtection;
  url: string | null;
}

export interface NfcProvisioned {
  requestId: string;
  uid: string;
  url: string;
  /** the band was already protected with this password and carried the URL: nothing written */
  alreadyProvisioned: boolean;
}

/** The band on the phone as a read-only session found it. */
export interface NfcIdentified {
  requestId: string;
  uid: string;
  /** NXP's signature over the UID, or null for a chip that returns none */
  signature: string | null;
  chip: NfcChip;
  protection: NfcProtection;
  url: string | null;
}

/** The page's answer to `credentials-needed`: the band's password, or why it is refused. */
export type NfcCredentialsAnswer = { password: string; pack: string } | { abort: NfcAbortReason };

/**
 * The texts of iOS's scan sheet during one session, in the page's language. An app that predates
 * them ignores them and shows its own English ones.
 */
export interface NfcSheetMessages {
  /** when the sheet opens */
  hold: string;
  /** while the app works on the band */
  keep: string;
  /** when the session succeeded */
  done: string;
  cancelled: string;
  /** when the session failed; the page says why once the sheet is gone */
  failed: string;
}

/** The global the native app injects. Each method returns the id of the request it starts. */
export interface NativeNfcBridge {
  getStatus: () => string;
  identify: (options?: { messages?: NfcSheetMessages }) => string;
  provision: (options: { urlTemplate: string; messages?: NfcSheetMessages }) => string;
  unprovision: (options?: { messages?: NfcSheetMessages }) => string;
  submitCredentials: (requestId: string, credentials: { password: string; pack: string }) => string;
  abort: (requestId: string, reason: NfcAbortReason) => string;
  cancel: () => string;
  /** opens the phone's NFC settings; an app that predates it, and the iPhone, lack it */
  openSettings?: () => string;
}

declare global {
  var AppWebViewNativeNfc: NativeNfcBridge | undefined;
}

const EVENT_PREFIX = 'app-webview-native-nfc-';

/**
 * The URL every band carries; the tag fills in its own UID. One host of the app's universal
 * links, which the native app insists on, and the same on both deployments: the bands are
 * conveniat27's.
 */
export const WRISTBAND_URL_TEMPLATE = 'https://conveniat27.ch/tag/{uid}';

/**
 * Android shows no sheet of its own and never gives up waiting for a tag, so the page cancels
 * the session after this long. iOS ends its own after about as long.
 */
export const NFC_SESSION_TIMEOUT_MS = 60_000;

/** A session that ended without its result, with the app's code. */
export class NativeNfcError extends Error {
  readonly code: NfcFailureCode;
  /** for `aborted`: why the page refused the band */
  readonly reason: NfcAbortReason | undefined;

  constructor(code: NfcFailureCode, message?: string, reason?: NfcAbortReason) {
    super(message ?? code);
    this.name = 'NativeNfcError';
    this.code = code;
    this.reason = reason;
  }
}

/** Whether the page runs inside a native app that can read and write NFC tags. */
export const isNativeNfcAvailable = (): boolean =>
  typeof globalThis.AppWebViewNativeNfc?.provision === 'function';

/** Whether the app can open the phone's NFC settings. */
export const canOpenNfcSettings = (): boolean =>
  typeof globalThis.AppWebViewNativeNfc?.openSettings === 'function';

/** Opens the phone's NFC settings, where the app can. */
export const openNfcSettings = (): void => {
  globalThis.AppWebViewNativeNfc?.openSettings?.();
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const ERROR_CODES = new Set<string>([
  'unsupported',
  'disabled',
  'busy',
  'unsupported-tag',
  'tag-lost',
  'timeout',
  'credentials-timeout',
  'aborted',
  'invalid-credentials',
  'wrong-password',
  'tag-locked',
  'invalid-url',
  'tag-too-small',
  'write-failed',
  'verification-failed',
  'password-unusable',
  'tap-again',
  'unknown',
]);

/** A code of a newer app this page does not know yet reads as `unknown`. */
const errorCodeOf = (value: unknown): NfcErrorCode =>
  typeof value === 'string' && ERROR_CODES.has(value) ? (value as NfcErrorCode) : 'unknown';

interface SessionOptions {
  /** asked to answer `credentials-needed`; a rejection aborts the session as `network` */
  onCredentialsNeeded?: (detail: NfcCredentialsNeeded) => Promise<NfcCredentialsAnswer>;
  onCredentialsSent?: () => void;
  onProgress?: (step: NfcProgressStep) => void;
  /** the texts of iOS's scan sheet */
  messages?: NfcSheetMessages;
  /** aborting it cancels the session */
  signal?: AbortSignal;
  timeoutMs?: number;
}

/**
 * Longest the page waits for the app to close a session it cancelled. The app reports the end of
 * every request once its session is closed, which takes about a second on Android; an app that
 * does not would otherwise keep every later session from starting.
 */
const NATIVE_CLOSE_WAIT_MS = 4000;

/**
 * The session each bridge is still closing, until the app reports its end. The app refuses a
 * session while another runs (`busy`), and a page that cancels one, e.g. when a sheet closes, is
 * done with it long before the app is.
 */
const closing = new WeakMap<NativeNfcBridge, Promise<void>>();

/** Waits for the app to close the bridge's last session, or for `signal` to give up on it. */
const untilClosed = async (
  previous: Promise<void>,
  signal: AbortSignal | undefined,
): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    await Promise.race([
      previous,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, NATIVE_CLOSE_WAIT_MS);
      }),
      new Promise<void>((resolve) => {
        onAbort = resolve;
        signal?.addEventListener('abort', onAbort);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (onAbort !== undefined) signal?.removeEventListener('abort', onAbort);
  }
};

/**
 * Starts one session of the native app and settles with it: resolves with the detail of its
 * `done` event, rejects with a `NativeNfcError` on `error`, on `cancelled`, on the signal and
 * after `timeoutMs`. Events of other requests are ignored. While the tag lies on the phone,
 * `credentials-needed` of this request is answered through `onCredentialsNeeded`.
 */
const runSession = async <T>(
  bridge: NativeNfcBridge,
  start: (bridge: NativeNfcBridge) => string,
  done: string,
  options: SessionOptions = {},
): Promise<T> => {
  const { onCredentialsNeeded, onCredentialsSent, onProgress, signal, timeoutMs } = options;
  // only once the app closed the last one, or it answers `busy`; at once when nothing is closing
  const previous = closing.get(bridge);
  if (previous !== undefined) await untilClosed(previous, signal);
  if (signal?.aborted === true) throw new NativeNfcError('cancelled');

  let markClosed: (() => void) | undefined;
  const closed = new Promise<void>((resolve) => {
    markClosed = resolve;
  });
  closing.set(bridge, closed);
  void closed.then(() => {
    if (closing.get(bridge) === closed) closing.delete(bridge);
  });

  return await new Promise<T>((resolve, reject) => {
    let requestId: string | undefined;
    // an event the app sends before `start` returned its id waits here
    const early: { type: string; detail: Record<string, unknown> }[] = [];
    let abortReason: NfcAbortReason | undefined;
    let settled = false;
    const types = [done, 'error', 'cancelled', 'progress', 'credentials-needed'];
    const listeners = new Map<string, (event: Event) => void>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanUp = (): void => {
      settled = true;
      for (const [type, listener] of listeners) {
        globalThis.removeEventListener(EVENT_PREFIX + type, listener);
      }
      if (timer !== undefined) clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    const fail = (error: NativeNfcError): void => {
      if (settled) return;
      cleanUp();
      reject(error);
    };

    /** Ends the session from this side; its own `cancelled` event comes too late to wait for. */
    const cancel = (code: NfcFailureCode): void => {
      if (settled) return;
      fail(new NativeNfcError(code));
      bridge.cancel();
    };
    const onAbort = (): void => cancel('cancelled');

    const answerCredentials = async (detail: NfcCredentialsNeeded): Promise<void> => {
      if (onCredentialsNeeded === undefined) return;
      let answer: NfcCredentialsAnswer;
      try {
        answer = await onCredentialsNeeded(detail);
      } catch {
        answer = { abort: 'network' };
      }
      if (settled) return;
      if ('abort' in answer) {
        abortReason = answer.abort;
        bridge.abort(detail.requestId, answer.abort);
      } else {
        bridge.submitCredentials(detail.requestId, answer);
        onCredentialsSent?.();
      }
    };

    const handle = (type: string, detail: Record<string, unknown>): void => {
      if (settled) return;
      switch (type) {
        case done: {
          cleanUp();
          resolve(detail as T);
          break;
        }
        case 'error': {
          const code = errorCodeOf(detail['code']);
          const message = typeof detail['message'] === 'string' ? detail['message'] : undefined;
          fail(new NativeNfcError(code, message, code === 'aborted' ? abortReason : undefined));
          break;
        }
        case 'cancelled': {
          fail(new NativeNfcError('cancelled'));
          break;
        }
        case 'progress': {
          onProgress?.(detail['step'] as NfcProgressStep);
          break;
        }
        case 'credentials-needed': {
          void answerCredentials(detail as unknown as NfcCredentialsNeeded);
          break;
        }
      }
    };

    for (const type of types) {
      const listener = (event: Event): void => {
        const detail: unknown = (event as CustomEvent<unknown>).detail;
        if (!isRecord(detail)) return;
        if (requestId === undefined) early.push({ type, detail });
        else if (detail['requestId'] === requestId) handle(type, detail);
      };
      listeners.set(type, listener);
      globalThis.addEventListener(EVENT_PREFIX + type, listener);
    }
    signal?.addEventListener('abort', onAbort);
    if (timeoutMs !== undefined) timer = setTimeout(() => cancel('timeout'), timeoutMs);

    // the end of the request as the app reports it, which outlives the page's interest in it
    const endTypes = [done, 'error', 'cancelled'];
    const earlyEnds: unknown[] = [];
    const ended = (): void => {
      for (const type of endTypes) globalThis.removeEventListener(EVENT_PREFIX + type, onEnd);
      clearTimeout(closeTimer);
      markClosed?.();
    };
    function onEnd(event: Event): void {
      const detail: unknown = (event as CustomEvent<unknown>).detail;
      if (!isRecord(detail)) return;
      if (requestId === undefined) earlyEnds.push(detail['requestId']);
      else if (detail['requestId'] === requestId) ended();
    }
    for (const type of endTypes) globalThis.addEventListener(EVENT_PREFIX + type, onEnd);
    // a session the app never reports the end of does not hold up the next one for good
    const closeTimer = setTimeout(
      ended,
      (timeoutMs ?? NFC_SESSION_TIMEOUT_MS) + NATIVE_CLOSE_WAIT_MS,
    );

    try {
      requestId = start(bridge);
    } catch {
      ended();
      fail(new NativeNfcError('unknown'));
      return;
    }
    if (earlyEnds.includes(requestId)) ended();
    for (const event of early) {
      if (event.detail['requestId'] === requestId) handle(event.type, event.detail);
    }
  });
};

/** Longest the page waits for the app to say whether NFC is on, which takes it milliseconds. */
const STATUS_TIMEOUT_MS = 2000;

/** Whether the phone's NFC is switched on, or undefined when the app does not say. */
export const isNfcSwitchedOn = async (): Promise<boolean | undefined> => {
  const bridge = globalThis.AppWebViewNativeNfc;
  if (bridge === undefined) return;
  return await new Promise((resolve) => {
    const requestId = bridge.getStatus();
    const settle = (enabled?: boolean): void => {
      globalThis.removeEventListener(`${EVENT_PREFIX}status`, onStatus);
      clearTimeout(timer);
      resolve(enabled);
    };
    function onStatus(event: Event): void {
      const detail: unknown = (event as CustomEvent<unknown>).detail;
      if (!isRecord(detail) || detail['requestId'] !== requestId) return;
      settle(typeof detail['enabled'] === 'boolean' ? detail['enabled'] : undefined);
    }
    // the app answers through a script of its own, never before `getStatus` returned
    globalThis.addEventListener(`${EVENT_PREFIX}status`, onStatus);
    const timer = setTimeout(() => settle(), STATUS_TIMEOUT_MS);
  });
};

/**
 * Writes the URL and the password protection to the band on the phone. The password comes from
 * `onCredentialsNeeded`, which asks the server while the band lies on the phone.
 */
export const provisionBand = async (
  options: SessionOptions & { urlTemplate?: string },
): Promise<NfcProvisioned> => {
  const bridge = globalThis.AppWebViewNativeNfc;
  if (bridge === undefined) throw new NativeNfcError('unsupported');
  const { urlTemplate = WRISTBAND_URL_TEMPLATE, ...sessionOptions } = options;
  const { messages } = sessionOptions;
  return await runSession<NfcProvisioned>(
    bridge,
    (nfc) => nfc.provision(messages === undefined ? { urlTemplate } : { urlTemplate, messages }),
    'provisioned',
    sessionOptions,
  );
};

/**
 * Reads the band on the phone without writing anything: its UID and NXP's signature, which the
 * server or the list on the phone checks. The app's own `signatureValid` is not passed on.
 */
export const identifyBand = async (
  options: Pick<SessionOptions, 'messages' | 'signal' | 'timeoutMs'> = {},
): Promise<NfcIdentified> => {
  const bridge = globalThis.AppWebViewNativeNfc;
  if (bridge === undefined) throw new NativeNfcError('unsupported');
  const { messages } = options;
  const detail = await runSession<Record<string, unknown>>(
    bridge,
    (nfc) => (messages === undefined ? nfc.identify() : nfc.identify({ messages })),
    'identified',
    options,
  );
  const signature = detail['signature'];
  return {
    ...(detail as unknown as NfcIdentified),
    signature: typeof signature === 'string' && signature !== '' ? signature : null,
  };
};
