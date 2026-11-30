import { canManageHelperShifts } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { getFormFieldNames } from '@/features/payload-cms/payload-cms/plugins/form/form-block-names';
import { getHelperFormBlocks } from '@/features/payload-cms/payload-cms/utils/helper-availability';
import type { PayloadHandler } from 'payload';

/** A form the helper report can be built from. */
export interface HelperReportForm {
  id: string;
  title: string;
  /** The names of the answers it asks for. */
  answerFields: string[];
}

/**
 * Lists the helper forms, those with a day or a job selection, with the names of the answers they
 * ask for. The helper registration in use comes first.
 *
 * The Helferpool exports the helpers without reading the forms, which hold every other form as
 * well, so the report dialog asks here for the little it needs of them.
 *
 * Exposed on the `helper-jobs` collection as `GET /api/helper-jobs/report/forms`.
 */
export const helperReportFormsHandler: PayloadHandler = async (request) => {
  try {
    if (!canManageHelperShifts({ req: request })) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const forms = await request.payload.find({
      collection: 'forms',
      pagination: false,
      depth: 0,
      // The dialog preselects the first: the published form, and not a copy someone made of it.
      sort: ['-_status', 'createdAt'],
      // in the locale of the admin panel
      req: request,
      select: { title: true, sections: true },
    });
    const helperForms = forms.docs.filter((form) => {
      const { dateSlotFields, jobFieldsByPhase } = getHelperFormBlocks(form.sections);
      return dateSlotFields.length > 0 || jobFieldsByPhase.size > 0;
    });

    const reportForms = helperForms.map((form): HelperReportForm => ({
      id: form.id,
      // a draft skips validation and can lack its title
      title: form.title || form.id,
      answerFields: [
        ...new Set(
          form.sections.flatMap(({ formSection }) => getFormFieldNames(formSection.fields)),
        ),
      ],
    }));

    return Response.json({ forms: reportForms });
  } catch (error) {
    request.payload.logger.error({ err: error }, 'Failed to list the forms of the helper report');
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};
