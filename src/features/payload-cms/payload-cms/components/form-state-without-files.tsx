'use client';

import { ServerFunctionsProvider, useServerFunctions } from '@payloadcms/ui';
import type { FormState, ServerFunctionClient } from 'payload';
import type React from 'react';
import { useCallback } from 'react';

/**
 * Sends the form state to the server without the file in it, and puts the file back into the
 * answer. Payload's "edit all" in a bulk upload sends every file whole once a save was refused,
 * although the server only checks the fields next to it, and would run into the body limit of
 * server actions, see `bodySizeLimit` in next.config.ts.
 *
 * @param send - Payload's server function
 * @returns the same server function, for requests that never carry a file
 */
export const withoutFiles =
  (send: ServerFunctionClient): ServerFunctionClient =>
  async (request) => {
    const formState = request.args['formState'] as FormState | undefined;
    const field = formState?.['file'];
    if (request.name !== 'form-state' || !(field?.value instanceof File)) return send(request);

    // the field holds the file twice, once as its initial value
    const { value: file, initialValue, ...rest } = field;
    const result = (await send({
      ...request,
      args: {
        ...request.args,
        formState: { ...formState, file: { ...rest, value: { name: file.name } } },
      },
    })) as { state?: FormState | null } | undefined;
    if (!result?.state) return result;

    // without the file the next save would have nothing to upload
    return {
      ...result,
      state: { ...result.state, file: { ...result.state['file'], value: file, initialValue } },
    };
  };

/**
 * Wraps the admin panel so no form state request carries a file.
 *
 * @param props - the admin panel
 * @returns the children, with Payload's server functions replaced
 */
export const FormStateWithoutFiles: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { serverFunction } = useServerFunctions();
  // stable, because Payload's hooks depend on its identity
  const send = useCallback<ServerFunctionClient>(
    (request) => withoutFiles(serverFunction)(request),
    [serverFunction],
  );
  return <ServerFunctionsProvider serverFunction={send}>{children}</ServerFunctionsProvider>;
};
