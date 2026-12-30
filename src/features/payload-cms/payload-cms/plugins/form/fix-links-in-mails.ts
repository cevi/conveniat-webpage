import { environmentVariables } from '@/config/environment-variables';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { DEFAULT_EMAIL_SUBJECT } from '@/features/payload-cms/payload-cms/plugins/form/default-email-subject';
import { dropUnansweredLines } from '@/features/payload-cms/payload-cms/plugins/form/drop-unanswered-lines';
import {
  type EmailSendCondition,
  matchesEmailSendCondition,
} from '@/features/payload-cms/payload-cms/plugins/form/email-send-condition';
import { getFormFieldNames } from '@/features/payload-cms/payload-cms/plugins/form/form-block-names';
import { isUploadedBySender } from '@/features/payload-cms/payload-cms/plugins/form/form-file-uploader';
import { findEmailReferencedIds } from '@/features/payload-cms/payload-cms/plugins/form/hooks/extract-email-links';
import { getMailDisplayValues } from '@/features/payload-cms/payload-cms/plugins/form/mail-display-values';
import {
  createFormEmailRecord,
  sendFormEmail,
} from '@/features/payload-cms/payload-cms/utils/email-outbox';
import {
  type CustomAutoLinkNode,
  escapeHTML,
} from '@/features/payload-cms/payload-cms/utils/html-utils';
import { mailErrorForLog } from '@/features/payload-cms/payload-cms/utils/mail-error-for-log';
import { phoneLinkHTMLConverters } from '@/features/payload-cms/payload-cms/utils/phone-link-html-converter';
import type { GenericPage } from '@/features/payload-cms/payload-types';
import { getVisitDayMailAnswers } from '@/features/visit-day/payload-cms/visit-day-mail-answers';
import { FORM_FILE_BUCKET_NAME, s3Client } from '@/lib/s3';
import { i18nConfig, type Locale } from '@/types/types';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import config from '@payload-config';
import type { BeforeEmail, FormattedEmail } from '@payloadcms/plugin-form-builder/types';
import {
  convertLexicalToHTML,
  defaultHTMLConverters,
  type HTMLConverter,
} from '@payloadcms/richtext-lexical/html';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { getPayload, type PaginatedDocs, type PayloadRequest, type Where } from 'payload';

// Submitted text keeps these in place of its braces until the mail is finished, so no pass that
// fills in `{{approval-link}}` or `{{*}}` can read a submitter's braces as a placeholder. They
// become HTML entities only at the end, because Lexical escapes an entity in a text node. They are
// private-use characters: one typed by a submitter also ends up as a brace entity, which is inert.
const SUBMITTED_OPENING_BRACE = '\uE000';
const SUBMITTED_CLOSING_BRACE = '\uE001';

const neutralisePlaceholderSyntax = (submittedText: string): string =>
  submittedText.replaceAll('{', SUBMITTED_OPENING_BRACE).replaceAll('}', SUBMITTED_CLOSING_BRACE);

const restoreSubmittedBraces = (html: string): string =>
  html.replaceAll(SUBMITTED_OPENING_BRACE, '&#123;').replaceAll(SUBMITTED_CLOSING_BRACE, '&#125;');

const isEnabledLocale = (locale: string | undefined): locale is Locale =>
  locale !== undefined && i18nConfig.locales.includes(locale);

interface EmailConfig {
  subject?: string | null;
  message?: unknown;
  attachFiles?: boolean;
  sendCondition?: EmailSendCondition | null;
}

const emailConfigsOf = (form: Record<string, unknown> | undefined): EmailConfig[] =>
  Array.isArray(form?.['emails']) ? (form['emails'] as EmailConfig[]) : [];

export const beforeEmailChangeHook: BeforeEmail = async (
  emailsToSend,
  beforeChangeParameters: unknown,
): Promise<FormattedEmail[]> => {
  const payload = await getPayload({ config });

  const formSubmissionDocument = (
    beforeChangeParameters as { doc: { id: string; form?: string | { id?: string } } }
  ).doc;
  const formSubmissionId = formSubmissionDocument.id;
  const formIdRaw = formSubmissionDocument.form;
  const formId = typeof formIdRaw === 'object' ? formIdRaw.id : formIdRaw;

  const request = (beforeChangeParameters as { req?: PayloadRequest }).req;
  // The language the person filled the form in
  const locale = isEnabledLocale(request?.locale) ? request.locale : LOCALE.DE;

  // Resolve links once for all emails
  const urlMap: Record<string, string> = {};
  // In the person's language with German filling the gaps, and in German alone
  let formDocument_: Record<string, unknown> | undefined;
  let germanForm: Record<string, unknown> | undefined;

  if (typeof formId === 'string' && formId.length > 0) {
    try {
      const readForm = async (formLocale: Locale): Promise<Record<string, unknown>> =>
        (await payload.findByID({
          collection: 'forms',
          id: formId,
          depth: 0,
          // without req: the local API would switch the request to these locales
          locale: formLocale,
          fallbackLocale: LOCALE.DE,
        })) as unknown as Record<string, unknown>;
      germanForm = await readForm(LOCALE.DE);
      formDocument_ = locale === LOCALE.DE ? germanForm : await readForm(locale);
    } catch {
      // ignore
    }

    // Read from the messages that go out: `emailReferencedIds` holds the links of the language
    // saved last.
    const uuids = findEmailReferencedIds(formDocument_?.['emails']);

    if (uuids.length > 0) {
      const findPages = (pageLocale: Locale): Promise<PaginatedDocs<GenericPage>> =>
        payload.find({
          collection: 'generic-page',
          where: { id: { in: uuids } },
          depth: 0,
          pagination: false,
          locale: pageLocale,
        });
      const [germanPages, translatedPages, mapAnnotations] = await Promise.all([
        findPages(LOCALE.DE),
        locale === LOCALE.DE ? undefined : findPages(locale),
        environmentVariables.FEATURE_ENABLE_APP_FEATURE
          ? payload.find({
              collection: 'camp-map-annotations',
              where: { id: { in: uuids } },
              depth: 0,
              pagination: false,
            })
          : { docs: [] as { id: string }[] },
      ]);

      const addPageUrl = (page: GenericPage, pageLocale: Locale): void => {
        urlMap[page.id] =
          `${environmentVariables.APP_HOST_URL}/${pageLocale}/${page.seo.urlSlug}`.replaceAll(
            /([^:]\/)\/+/g,
            '$1',
          );
      };
      for (const page of germanPages.docs) addPageUrl(page, LOCALE.DE);
      // A page not published in the language keeps its German link
      for (const page of translatedPages?.docs ?? []) {
        const status = page._localized_status as { published?: boolean } | undefined;
        if (status?.published === true) addPageUrl(page, locale);
      }
      for (const document_ of mapAnnotations.docs as { id: string }[]) {
        if (typeof document_.id === 'string') {
          urlMap[document_.id] =
            `${environmentVariables.APP_HOST_URL}/app/map?locationId=${document_.id}`;
        }
      }
    }
  }

  // --- Attachments start ---
  interface EmailAttachment {
    filename: string;
    content: Buffer;
    contentType: string;
  }

  const submissionAttachments: EmailAttachment[] = [];
  const formEmailsArray = Array.isArray(formDocument_?.['emails'])
    ? (formDocument_['emails'] as Array<{ attachFiles?: boolean }>)
    : [];
  const hasAnyEmailAttachments =
    formEmailsArray.length === 0 ||
    formEmailsArray.some((emailConfig) => emailConfig.attachFiles === true);

  if (typeof formSubmissionId === 'string' && formSubmissionId.length > 0) {
    try {
      const submissionDataArrayForFiles =
        (formSubmissionDocument as { submissionData?: unknown[] }).submissionData ?? [];
      const potentialFileIds = new Set<string>();

      for (const item of submissionDataArrayForFiles) {
        if (item !== null && typeof item === 'object' && 'value' in item) {
          let valString = '';
          if (typeof item.value === 'string') {
            valString = item.value;
          } else if (typeof item.value === 'number' || typeof item.value === 'boolean') {
            valString = String(item.value);
          }
          if (valString.length > 0) {
            const parts = valString.split(',').map((p) => p.trim());
            for (const part of parts) {
              if (/^[0-9a-fA-F]{24}$/.test(part)) {
                potentialFileIds.add(part);
              }
            }
          }
        }
      }

      const whereConditions: Where[] = [{ formSubmission: { equals: formSubmissionId } }];
      if (potentialFileIds.size > 0) {
        whereConditions.push({ id: { in: [...potentialFileIds] } });
      }

      const formFiles = await payload.find({
        collection: 'form_collection',
        where: {
          or: whereConditions,
        },
        limit: 50,
        depth: 0,
      });

      for (const fileDocument of formFiles.docs) {
        let fileFormId: string | undefined;
        if (typeof fileDocument.form === 'string') {
          fileFormId = fileDocument.form;
        } else if (typeof fileDocument.form === 'object' && fileDocument.form !== null) {
          fileFormId = (fileDocument.form as { id: string }).id;
        }

        // Verify that the file belongs to this form to prevent cross-form file claiming
        if (fileFormId !== undefined && formId !== undefined && fileFormId !== formId) {
          continue;
        }

        const fileSubmissionRaw = fileDocument.formSubmission;
        let fileSubmissionId: string | undefined;
        if (typeof fileSubmissionRaw === 'string') {
          fileSubmissionId = fileSubmissionRaw;
        } else if (typeof fileSubmissionRaw === 'object' && fileSubmissionRaw !== null) {
          fileSubmissionId = (fileSubmissionRaw as { id: string }).id;
        }

        // A temporary file goes only with the submission of the person who uploaded it: its
        // id is all an answer names, and the ids of other people's uploads can be guessed.
        const senderRequest = (beforeChangeParameters as { req?: PayloadRequest }).req ?? {};
        if (fileDocument.isTemporary && !isUploadedBySender(fileDocument, senderRequest)) {
          continue;
        }

        // If file already belongs to another non-temporary submission, skip it
        if (
          !fileDocument.isTemporary &&
          fileSubmissionId !== undefined &&
          fileSubmissionId !== formSubmissionId
        ) {
          continue;
        }

        if (fileDocument.isTemporary || fileSubmissionId !== formSubmissionId) {
          void payload
            .update({
              collection: 'form_collection',
              id: fileDocument.id,
              data: {
                isTemporary: false,
                formSubmission: formSubmissionId,
              },
            })
            .catch(() => {});
        }

        if (typeof fileDocument.filename === 'string' && fileDocument.filename.length > 0) {
          try {
            const getCommand = new GetObjectCommand({
              Bucket: FORM_FILE_BUCKET_NAME,
              Key: fileDocument.filename,
            });
            const s3Response = await s3Client.send(getCommand);
            const fileByteArray = await s3Response.Body?.transformToByteArray();
            if (fileByteArray !== undefined) {
              const buffer = Buffer.from(fileByteArray);
              const attachmentFilename =
                typeof fileDocument.originalFilename === 'string' &&
                fileDocument.originalFilename.length > 0
                  ? fileDocument.originalFilename
                  : fileDocument.filename;
              submissionAttachments.push({
                filename: attachmentFilename,
                content: buffer,
                contentType:
                  typeof fileDocument.mimeType === 'string' && fileDocument.mimeType.length > 0
                    ? fileDocument.mimeType
                    : 'application/octet-stream',
              });
            }
          } catch (s3Error) {
            payload.logger.error(
              `Failed to fetch attachment ${fileDocument.filename} from S3: ${String(s3Error)}`,
            );
          }
        }
      }
    } catch (findError) {
      payload.logger.error(
        `Failed to find uploaded form files for submission ${formSubmissionId}: ${String(findError)}`,
      );
    }
  }
  // --- Attachments end ---

  // --- Lexical Re-generation start ---
  const typedSubmissionDocument = formSubmissionDocument as {
    id: string;
    form?: string | { id?: string };
    approvalToken?: string;
  };
  let approvalToken = typedSubmissionDocument.approvalToken;
  // The document here is read with the sender's access, which does not include the token, so
  // for a public submission it is read again before a new one would replace it.
  if (
    (typeof approvalToken !== 'string' || approvalToken.length === 0) &&
    typeof formSubmissionId === 'string' &&
    formSubmissionId.length > 0
  ) {
    try {
      const stored = await payload.findByID({
        collection: 'form-submissions',
        id: formSubmissionId,
        depth: 0,
        select: { approvalToken: true },
        overrideAccess: true,
        ...(request === undefined ? {} : { req: request }),
      });
      approvalToken = stored.approvalToken ?? undefined;
    } catch {
      // not found: a new token below
    }
  }
  if (typeof approvalToken !== 'string' || approvalToken.length === 0) {
    approvalToken = randomUUID();
    if (typeof formSubmissionId === 'string' && formSubmissionId.length > 0) {
      try {
        await payload.update({
          collection: 'form-submissions',
          id: formSubmissionId,
          data: { approvalToken },
          ...(request === undefined ? {} : { req: request }),
        });
      } catch {
        // ignore fallback update error
      }
    }
  }

  const approvalUrl = `${environmentVariables.APP_HOST_URL}/api/form-submissions/approve?token=${approvalToken}`;

  const submissionDataArray =
    (formSubmissionDocument as { submissionData?: unknown[] }).submissionData ?? [];
  // Filled in after the answers: an answer named like one of these must not replace the link
  // the approver clicks.
  const reservedPlaceholders: Record<string, string> = {
    formSubmissionID: String(formSubmissionId),
    approvalLink: approvalUrl,
    approvalUrl: approvalUrl,
    'approval-link': approvalUrl,
  };
  // The answers as submitted, which the send conditions compare against
  const submissionDict: Record<string, string> = {};
  // The answers as text a message can hold
  const submittedValues: Record<string, string> = {};

  const extractStringValue = (val: unknown): string => {
    if (typeof val === 'string') return val;
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    return '';
  };

  let wildcardHtmlText = '';
  let wildcardHtmlTable =
    '<table border="1" cellpadding="5" cellspacing="0" style="border-collapse: collapse; width: 100%;">';

  for (const item of submissionDataArray) {
    if (
      item !== null &&
      typeof item === 'object' &&
      'field' in item &&
      typeof item.field === 'string' &&
      'value' in item
    ) {
      const stringValue = extractStringValue(item.value);
      submissionDict[item.field] = stringValue;
      const submittedValue = neutralisePlaceholderSyntax(stringValue);
      submittedValues[item.field] = submittedValue;

      // The field names are submitted too, and a form does not reject one it does not have
      const fieldName = escapeHTML(neutralisePlaceholderSyntax(item.field));
      const fieldValue = escapeHTML(submittedValue).replaceAll('\n', '<br />');
      wildcardHtmlText += `<strong>${fieldName}</strong>: ${fieldValue}<br />\n`;
      wildcardHtmlTable += `<tr><td><strong>${fieldName}</strong></td><td>${fieldValue}</td></tr>\n`;
    }
  }
  wildcardHtmlTable += '</table>';
  // A question of the form nobody answered shows as nothing rather than as `{{name}}`
  const formSections = Array.isArray(formDocument_?.['sections'])
    ? (formDocument_['sections'] as { formSection?: { fields?: unknown[] | null } | null }[])
    : [];
  const unansweredFields = new Set(
    formSections
      .flatMap((section) => getFormFieldNames(section.formSection?.fields))
      .filter((name) => (submissionDict[name] ?? '') === ''),
  );

  /** What a `{{fieldName}}` becomes in a message written in the given language. */
  const placeholderValuesIn = (mailLocale: Locale): Record<string, string> => {
    const displayValues = {
      ...getMailDisplayValues(
        mailLocale === LOCALE.DE ? germanForm : formDocument_,
        submissionDict,
        mailLocale,
      ),
      ...getVisitDayMailAnswers(request, mailLocale),
    };
    const values = { ...submittedValues };
    for (const [field, displayValue] of Object.entries(displayValues)) {
      values[field] = neutralisePlaceholderSyntax(displayValue);
    }
    for (const name of unansweredFields) values[name] = '';
    return Object.assign(values, reservedPlaceholders);
  };

  interface MinimalLexicalNode {
    type: string;
    text?: string;
    version?: number;
    children?: MinimalLexicalNode[];
  }

  const replaceVariables = (
    node: MinimalLexicalNode,
    placeholderValues: Record<string, string>,
  ): void => {
    if (!Array.isArray(node.children)) return;
    node.children = node.children.flatMap((child): MinimalLexicalNode[] => {
      if (child.type !== 'text' || typeof child.text !== 'string') {
        replaceVariables(child, placeholderValues);
        return [child];
      }
      const text = child.text.replaceAll(/\{\{([^}]+)\}\}/g, (match: string, p1: string) => {
        const key = p1.trim();
        return placeholderValues[key] ?? match;
      });
      // An answer of several lines, like a textarea or a list of date slots, keeps its lines
      return text
        .split(/\r?\n/)
        .flatMap((line, index) => [
          ...(index === 0 ? [] : [{ type: 'linebreak', version: 1 }]),
          { ...child, text: line },
        ]);
    });
  };
  // --- Lexical Re-generation end ---

  const emailConfigs = emailConfigsOf(formDocument_);
  const germanEmailConfigs = emailConfigsOf(germanForm);

  // The plugin formats one email per configured entry, in order, so the position is what pairs
  // an email with its config. Pair first, then drop the emails whose send condition fails.
  const emailsToFormat = emailsToSend
    .map((email, index) => ({
      email,
      originalEmailConfig: emailConfigs[index],
      germanEmailConfig: germanEmailConfigs[index],
    }))
    .filter(({ originalEmailConfig }, index) => {
      const shouldSend = matchesEmailSendCondition(
        originalEmailConfig?.sendCondition,
        submissionDict,
      );
      if (!shouldSend) {
        payload.logger.debug(
          `Skipping email ${index + 1} of submission ${String(formSubmissionId)}: send condition not met`,
        );
      }
      return shouldSend;
    });

  const finalEmails = emailsToFormat.map(({ email, originalEmailConfig, germanEmailConfig }) => {
    let updatedHtml = email.html;
    // A mail whose message nobody translated goes out in German as a whole
    const mailLocale = isDeepStrictEqual(originalEmailConfig?.message, germanEmailConfig?.message)
      ? LOCALE.DE
      : locale;
    const translatedSubject = email.subject as string | undefined;
    const hasTranslatedSubject =
      translatedSubject !== undefined &&
      translatedSubject !== '' &&
      translatedSubject !== DEFAULT_EMAIL_SUBJECT;
    // The form builder filled in the subject of the person's language
    const subject =
      locale === LOCALE.DE || (mailLocale === locale && hasTranslatedSubject)
        ? email.subject
        : (germanEmailConfig?.subject ?? translatedSubject ?? '').replaceAll(
            /\{\{(.+?)\}\}/g,
            (_match, name: string) => submissionDict[name.trim()] ?? name,
          );

    // 1. Rebuild HTML if it was Lexical
    if (
      originalEmailConfig !== undefined &&
      originalEmailConfig.message !== null &&
      typeof originalEmailConfig.message === 'object' &&
      !Array.isArray(originalEmailConfig.message) &&
      'root' in originalEmailConfig.message
    ) {
      const lexicalData = structuredClone(originalEmailConfig.message) as MinimalLexicalNode & {
        root?: MinimalLexicalNode;
      };
      if (lexicalData.root) {
        dropUnansweredLines(lexicalData.root, (name) => unansweredFields.has(name));
        replaceVariables(lexicalData.root, placeholderValuesIn(mailLocale));
      }

      updatedHtml = `<div>${convertLexicalToHTML({
        converters: {
          ...defaultHTMLConverters,
          ...phoneLinkHTMLConverters,
          autolink: (({
            node,
            nodesToHTML,
            converters,
            parent,
          }: Parameters<Exclude<HTMLConverter<CustomAutoLinkNode>, string>>[0]) => {
            const childrenText = nodesToHTML({
              converters,
              nodes: node.children ?? [],
              parent: { ...node, parent },
            }).join('');
            return `<a href="${escapeHTML(node.fields?.url ?? '')}">${childrenText}</a>`;
          }) as HTMLConverter<CustomAutoLinkNode>,
        },
        data: lexicalData as unknown as Parameters<typeof convertLexicalToHTML>[0]['data'],
      })}</div>`;
    }

    if (Object.keys(urlMap).length > 0) {
      // Replace all pre-fetched UUIDs
      for (const [id, url] of Object.entries(urlMap)) {
        const idRegex = new RegExp(`href=["']${id}["']|href=["']about:blank#${id}["']`, 'gi');
        updatedHtml = updatedHtml.replace(idRegex, `href="${url}"`);
      }
    }

    // Replace payloads wildcard variables
    updatedHtml = updatedHtml.replaceAll('{{*}}', () => wildcardHtmlText);
    updatedHtml = updatedHtml.replaceAll('{{*:table}}', () => wildcardHtmlTable);

    // Replace hrefs targeting approval-link
    const hrefApprovalLinkRegex =
      /href=["'](?:about:blank#)?\{\{\s*approval-link\s*(?:::\s*|:\s*)?(.*?)\s*\}\}["']/gi;
    updatedHtml = updatedHtml.replaceAll(hrefApprovalLinkRegex, () => `href="${approvalUrl}"`);

    // Replace inline {{approval-link :: Label}} placeholders with pre-signed approval links
    const approvalLinkRegex = /\{\{\s*approval-link\s*(?:::\s*|:\s*)?(.*?)\s*\}\}/gi;
    updatedHtml = updatedHtml.replaceAll(approvalLinkRegex, (_match, labelGroup) => {
      const rawLabel = typeof labelGroup === 'string' ? labelGroup.trim() : '';
      const label = rawLabel.length > 0 ? rawLabel : 'Bestätigen';
      return `<a href="${approvalUrl}">${escapeHTML(label)}</a>`;
    });

    // Last, once no placeholder is filled in any more
    updatedHtml = restoreSubmittedBraces(updatedHtml);

    const shouldAttachFiles =
      originalEmailConfig === undefined
        ? hasAnyEmailAttachments
        : originalEmailConfig.attachFiles === true;

    return {
      ...email,
      subject,
      html: updatedHtml,
      ...(shouldAttachFiles && submissionAttachments.length > 0
        ? { attachments: submissionAttachments }
        : {}),
    };
  });

  if (typeof formSubmissionId !== 'string' || formSubmissionId.length === 0) {
    throw new Error('formSubmissionId is required to send emails but was not provided.');
  }

  // 1. Write the outgoing-emails records before answering, so a send that is cut off later
  // leaves a row the mail queue can send from.
  const emailsWithIds: { email: FormattedEmail; outgoingEmailId: string | undefined }[] = [];
  for (const email of finalEmails) {
    try {
      const outgoingEmailId = await createFormEmailRecord(payload, email, formSubmissionId);
      emailsWithIds.push({ email, outgoingEmailId });
    } catch (error: unknown) {
      payload.logger.error({
        'form_submission.id': formSubmissionId,
        err: mailErrorForLog(error),
        msg: 'Failed to create outgoing-email record synchronously',
      });
      // Queue the email for delivery anyway to avoid silent drop!
      emailsWithIds.push({ email, outgoingEmailId: undefined });
    }
  }

  // 2. Process the actual email sending and tracking updates in a sequential background task
  // to prevent race conditions while instantly returning the confirmation response.
  void (async (): Promise<void> => {
    for (const item of emailsWithIds) {
      try {
        await sendFormEmail(payload, item.email, formSubmissionId, item.outgoingEmailId);
      } catch (error: unknown) {
        payload.logger.error({
          'outgoing_email.id': item.outgoingEmailId,
          'form_submission.id': formSubmissionId,
          err: mailErrorForLog(error),
          msg: 'Asynchronous sendFormEmail failed',
        });
      }
    }
  })();

  // Return empty array so the plugin doesn't send duplicate emails
  return [];
};
