import type { Payload } from 'payload';

/**
 * Adds what became of a mail to the results on its form submission.
 *
 * Appended by the database in one write, because two mails of a submission may be sent at the
 * same moment and each has to keep the result of the other. Like every write of the server to a
 * submission it runs no hooks; those are for editors reviewing it.
 */
export const appendSubmissionResults = async (
  payload: Payload,
  submissionId: string,
  results: Record<string, unknown>[],
): Promise<void> => {
  await payload.db.updateOne({
    collection: 'form-submissions',
    id: submissionId,
    data: { $push: { smtpResults: { $each: results } } },
  });
};
