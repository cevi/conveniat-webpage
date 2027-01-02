import { hasAdminOrWebAccess } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { parseSmtpResultsHook } from '@/features/payload-cms/payload-cms/hooks/parse-smtp-results';
import {
  EMAIL_SENDER_ADDRESS,
  EMAIL_SENDER_DOMAIN,
} from '@/features/payload-cms/payload-cms/utils/email-sender';
import type { Field, FieldAccess } from 'payload';

/**
 * Anyone may create a submission, so a value sent along with it is not taken at its word: the
 * mail results, the workflow results, the job links and the approval token are the server's to
 * write, through the local API. Payload applies field access in its beforeValidate step, before
 * the collection's beforeChange hooks run, so `linkJobSubmission` still links the job picked in
 * the form. On update a denied field keeps its stored value, so an editor's save cannot overwrite
 * them either.
 */
const serverWrittenAccess: { create: FieldAccess; update: FieldAccess } = {
  create: (): boolean => false,
  update: (): boolean => false,
};

/**
 * What the mail server answered to each mail sent for the submission.
 */
export const smtpResultsField: Field = {
  name: 'smtpResults',
  type: 'json',
  access: serverWrittenAccess,
  hooks: {
    afterRead: [parseSmtpResultsHook],
  },
  admin: {
    readOnly: true,
    position: 'sidebar',
    components: {
      Field: {
        path: '@/features/payload-cms/payload-cms/components/smtp-results/smtp-results-field',
        clientProps: {
          smtpDomain: EMAIL_SENDER_DOMAIN,
          systemEmails: [EMAIL_SENDER_ADDRESS],
        },
      },

      Cell: {
        path: '@/features/payload-cms/payload-cms/components/smtp-results/smtp-results-cell',
        clientProps: { systemEmails: [EMAIL_SENDER_ADDRESS] },
      },
    },
  },
};

/**
 * The state of each workflow the submission triggered.
 */
export const workflowResultsField: Field = {
  name: 'workflowResults',
  type: 'json',
  access: serverWrittenAccess,
  admin: {
    readOnly: true,
    position: 'sidebar',
    components: {
      Field: {
        path: '@/features/payload-cms/payload-cms/components/workflow-results/workflow-results-field',
      },
      Cell: '@/features/payload-cms/payload-cms/components/workflow-results/workflow-results-cell',
    },
  },
};

/**
 * The helper jobs picked in the form. They count against each job's quota.
 */
export const helperJobsField: Field = {
  name: 'helper-jobs',
  type: 'relationship',
  relationTo: 'helper-jobs',
  hasMany: true,
  access: serverWrittenAccess,
  admin: {
    readOnly: true,
    position: 'sidebar',
  },
};

/**
 * The token of the approval link. It approves the submission, so it is the server's to set, see
 * `ensureApprovalToken`, and only the reviewers read it: whoever could choose it or read it could
 * approve the submission.
 */
export const approvalTokenField: Field = {
  name: 'approvalToken',
  type: 'text',
  index: true,
  access: { ...serverWrittenAccess, read: hasAdminOrWebAccess },
  admin: {
    position: 'sidebar',
    readOnly: true,
    description: {
      en: 'Pre-signed token for approving this submission',
      de: 'Pre-Signed Token zur Freigabe dieser Formular-Antwort',
      fr: 'Jeton pré-signé pour approuver cette soumission',
    },
  },
};
