'use client';

import { COPY_LOCALE_FUNCTION } from '@/features/payload-cms/payload-cms/utils/copy-locale-function';
import { ServerFunctionsProvider, useServerFunctions } from '@payloadcms/ui';
import type { ServerFunctionClient } from 'payload';
import type React from 'react';
import { useCallback } from 'react';

/** What the server answers when it did not copy, with the text for the editor. */
export interface RefusedCopy {
  refusal: string;
}

/**
 * Throws the refusal of "copy from another language" in the browser, where Payload shows the
 * message of an error as a toast. Thrown on the server, Next.js would replace the message.
 *
 * @param send - Payload's server function
 * @returns the same server function
 */
export const withRefusedCopy =
  (send: ServerFunctionClient): ServerFunctionClient =>
  async (request) => {
    const result = await send(request);
    if (request.name === COPY_LOCALE_FUNCTION) {
      const refusal = (result as Partial<RefusedCopy> | undefined)?.refusal;
      if (refusal !== undefined) throw new Error(refusal);
    }
    return result;
  };

/**
 * Wraps the admin panel so a refused "copy from another language" says why.
 *
 * @param props - the admin panel
 * @returns the children, with Payload's server functions replaced
 */
export const RefusedLocaleCopy: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { serverFunction } = useServerFunctions();
  // stable, because Payload's hooks depend on its identity
  const send = useCallback<ServerFunctionClient>(
    (request) => withRefusedCopy(serverFunction)(request),
    [serverFunction],
  );
  return <ServerFunctionsProvider serverFunction={send}>{children}</ServerFunctionsProvider>;
};
