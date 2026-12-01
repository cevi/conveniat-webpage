import type { HofDashboardData } from '@/features/hof-dashboard/api/hof-dashboard-data';
import {
  AreaIcon,
  EntryStanding,
  SectionHeading,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { DocumentLinks } from '@/features/hof-dashboard/components/document-links';
import { FileRow } from '@/features/hof-dashboard/components/entry-answers';
import { translate } from '@/features/hof-dashboard/texts';
import type { SubmissionProgress } from '@/features/hof-dashboard/utils/submission-progress';
import type { Locale } from '@/types/types';
import type React from 'react';

/**
 * The documents to download, and the files the Hof handed in, by form: of a form of versions
 * those of the newest version, of one of entries those of every entry.
 */
export const DocumentsView: React.FC<{
  data: HofDashboardData;
  progress: Record<string, SubmissionProgress>;
  locale: Locale;
}> = ({ data, progress, locale }) => {
  const handedIn = data.forms.flatMap((form) => {
    const entries = form.mode === 'versions' ? form.entries.slice(0, 1) : form.entries;
    const files = entries.flatMap((entry) =>
      entry.answers.flatMap((answer) => (answer.kind === 'files' ? answer.files : [])),
    );
    const formProgress = progress[form.id];
    return files.length === 0 || formProgress === undefined
      ? []
      : [{ form, files, progress: formProgress }];
  });

  const groups = [
    ...data.areas.map((area) => ({
      id: area.id,
      icon: area.icon,
      label: area.label[locale],
      documents: data.documents.filter((document) => document.area === area.id),
    })),
    {
      id: 'other',
      icon: undefined,
      label: translate('otherDocuments', locale),
      documents: data.documents.filter(
        (document) => !data.areas.some((area) => area.id === document.area),
      ),
    },
  ].filter(({ documents }) => documents.length > 0);

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="sr-only">{translate('tabDocuments', locale)}</h2>
      {data.documents.length === 0 && (
        <p className="text-base text-green-700">{translate('noOfficialDocuments', locale)}</p>
      )}
      {groups.map(({ id, icon, label, documents }) => (
        <section key={id} className="space-y-2">
          <SectionHeading className="flex items-center gap-2">
            {icon !== undefined && <AreaIcon icon={icon} />}
            {label}
          </SectionHeading>
          <DocumentLinks documents={documents} locale={locale} />
        </section>
      ))}

      {handedIn.length > 0 && (
        <h2 className="font-heading text-heading pt-4 text-2xl font-extrabold">
          {translate('submittedDocuments', locale)}
        </h2>
      )}
      {handedIn.map(({ form, files, progress: formProgress }) => (
        <section key={form.id} className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SectionHeading>{form.title}</SectionHeading>
            {formProgress.status !== undefined && (
              <EntryStanding status={formProgress.status} locale={locale} />
            )}
          </div>
          <ul className="grid grid-cols-1 gap-2 @2xl:grid-cols-2">
            {files.map((file) => (
              <FileRow key={file.id} file={file} locale={locale} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
