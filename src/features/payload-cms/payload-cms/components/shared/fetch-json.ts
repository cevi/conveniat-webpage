/**
 * Asks one of our endpoints below `/api` and reads its JSON answer.
 *
 * @throws an error with the first message Payload answered with, which is in the language of the
 * admin panel and names the field when a document is refused; its `message` is empty when the
 * answer carries none
 */
export const fetchJson = async <Answer>(
  url: string,
  method: 'GET' | 'POST' | 'PATCH',
  body?: unknown,
): Promise<Answer> => {
  const response = await fetch(url, {
    method,
    credentials: 'include',
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (response.ok) return (await response.json()) as Answer;
  const refusal = (await response.json().catch(() => ({}))) as { errors?: { message?: string }[] };
  throw new Error(refusal.errors?.[0]?.message ?? '');
};
