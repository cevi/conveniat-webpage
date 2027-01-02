jest.mock('@/lib/s3', () => ({ s3Client: { send: jest.fn() } }));
jest.mock('@/features/payload-cms/payload-cms/utils/email-sender', () => ({
  EMAIL_SENDER_ADDRESS: 'lager@example.com',
}));
jest.mock('@/features/payload-cms/payload-cms/utils/phone-link-html-converter', () => ({
  phoneLinkHTMLConverters: {},
}));
// `@payloadcms/richtext-lexical` ships ESM only, which Jest cannot require
jest.mock('@payloadcms/richtext-lexical/html', () => ({
  defaultHTMLConverters: {},
  convertLexicalToHTML: (): string => '',
}));
const mockDeliverFormEmails = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/email-outbox', () => ({
  deliverFormEmails: (...args: unknown[]): unknown => mockDeliverFormEmails(...args),
}));

import { sendApprovalEmail } from '@/features/payload-cms/payload-cms/plugins/form/hooks/send-approval-email';

const save = async (approved: boolean, wasApproved: boolean): Promise<void> => {
  await sendApprovalEmail({
    doc: { id: 'submission-1', form: 'form-1', approved, submissionData: [] },
    previousDoc: { approved: wasApproved },
    req: {
      payload: {
        // the confirmation the person got when handing in the form
        find: () => Promise.resolve({ docs: [{ id: 'confirmation' }], totalDocs: 1 }),
        findByID: () =>
          Promise.resolve({ id: 'form-1', approvalEmails: [{ emailTo: 'uster@example.com' }] }),
        logger: { info: jest.fn(), error: jest.fn() },
      },
    },
  } as unknown as Parameters<typeof sendApprovalEmail>[0]);
};

describe('the mail a submission triggers when it is approved', () => {
  beforeEach(() => {
    mockDeliverFormEmails.mockReset().mockResolvedValue({});
  });

  it('goes out although the submission already had a confirmation mail', async () => {
    await save(true, false);

    expect(mockDeliverFormEmails).toHaveBeenCalledWith(
      expect.anything(),
      [expect.objectContaining({ to: 'uster@example.com' })],
      'submission-1',
    );
  });

  it('does not go out again when an approved submission is saved', async () => {
    await save(true, true);

    expect(mockDeliverFormEmails).not.toHaveBeenCalled();
  });
});
