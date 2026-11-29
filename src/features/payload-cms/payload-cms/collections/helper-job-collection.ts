import { getJobSelectableDays } from '@/features/payload-cms/components/form/utils/job-period';
import { RESSORT_OPTIONS } from '@/features/payload-cms/constants/ressort-options';
import {
  canReadHelperJobs,
  hasAdminOrWebAccess,
  hasEditorialAccess,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import { helperAvailabilityExportHandler } from '@/features/payload-cms/payload-cms/endpoints/helper-availability-export';
import { helperJobsPdfReportHandler } from '@/features/payload-cms/payload-cms/endpoints/helper-jobs-pdf-report';
import { helperReportFormsHandler } from '@/features/payload-cms/payload-cms/endpoints/helper-report-forms';
import { asLocalizedCollection } from '@/features/payload-cms/payload-cms/utils/localized-collection';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { CollectionConfig, DateFieldValidation, NumberFieldSingleValidation } from 'payload';

const EndAfterStartDateValidation: DateFieldValidation = (value, { siblingData, req }) => {
  const localeString = req.i18n.language;
  const startDateRaw = (siblingData as { startDate?: string }).startDate;
  if (startDateRaw === undefined || startDateRaw === '') {
    return getValidationMessage(localeString, {
      en: 'Start date is required.',
      de: 'Startdatum ist erforderlich.',
      fr: 'La date de début est requise.',
    });
  }
  const startDate = new Date(startDateRaw);
  const endDate = new Date(value as unknown as string);
  if (endDate <= startDate) {
    return getValidationMessage(localeString, {
      en: 'End date must be later than start date.',
      de: 'Enddatum muss nach dem Startdatum liegen.',
      fr: 'La date de fin doit être postérieure à la date de début.',
    });
  }
  return true;
};

/** A minimum longer than the date range would leave helpers nothing to pick. */
const MinimumFitsDateRangeValidation: NumberFieldSingleValidation = (
  value,
  { siblingData, req },
) => {
  if (typeof value !== 'number') return true;
  const { dateRange } = siblingData as {
    dateRange?: { startDate?: string | null; endDate?: string | null } | null;
  };
  if (getJobSelectableDays({ dateRange: dateRange ?? null, minDays: value }) !== undefined) {
    return true;
  }
  return getValidationMessage(req.i18n.language, {
    en: 'The minimum duration must fit into the date range.',
    de: 'Die Mindestdauer muss in den Zeitraum passen.',
    fr: 'La durée minimale doit tenir dans la période.',
  });
};

export const JobCollection: CollectionConfig = asLocalizedCollection({
  slug: 'helper-jobs',

  labels: {
    singular: {
      de: 'Helfer-Job',
      en: 'Helper Job',
      fr: "Job d'assistant",
    },
    plural: {
      de: 'Helfende Jobs',
      en: 'Helper Jobs',
      fr: "Jobs d'assistant",
    },
  },
  admin: {
    useAsTitle: 'title',
    group: AdminPanelDashboardGroups.AppHelpers.label,
    defaultColumns: ['title', 'category', 'dateRangeCategory', 'maxQuota'],
    components: {
      beforeListTable: ['@/features/payload-cms/payload-cms/components/pdf-report-generator-ui'],
    },
  },
  endpoints: [
    {
      path: '/report/forms',
      method: 'get',
      handler: helperReportFormsHandler,
    },
    {
      path: '/report/pdf',
      method: 'get',
      handler: helperJobsPdfReportHandler,
    },
    {
      path: '/report/availability',
      method: 'get',
      handler: helperAvailabilityExportHandler,
    },
  ],
  access: {
    read: canReadHelperJobs,
    create: hasAdminOrWebAccess,
    update: hasEditorialAccess,
    delete: hasAdminOrWebAccess,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      localized: true,
      label: {
        en: 'Helper Job Title',
        de: 'Helfendenfunktion Job Titel',
        fr: "Titre du poste d'assistant",
      },
    },
    {
      name: 'description',
      type: 'textarea',
      required: true,
      localized: true,
      label: {
        en: 'Job Description',
        de: 'Job-Beschreibung',
        fr: 'Description du poste',
      },
    },
    {
      name: 'category',
      type: 'select',
      required: true,
      options: RESSORT_OPTIONS,
      label: {
        en: 'Ressort',
        de: 'Ressort',
        fr: 'Ressort',
      },
    },

    {
      name: 'maxQuota',
      type: 'number',
      label: {
        en: 'Max Helper Quota',
        de: 'Maximale Anzahl Helfenden',
        fr: "Quota maximum d'assistants",
      },
      admin: {
        description: {
          en: 'Maximum number of helpers allowed for this job (Empty = Unlimited).',
          de: 'Maximale Anzahl der erlaubten Helfenden für diesen Job (Leer = Unbegrenzt).',
          fr: "Nombre maximum d'assistants autorisés pour ce poste (Vide = Illimité).",
        },
      },
    },
    {
      name: 'dateRange',
      type: 'group',
      label: {
        en: 'Date Range',
        de: 'Zeitraum',
        fr: 'Période',
      },
      fields: [
        {
          name: 'startDate',
          type: 'date',
          required: true,
          label: {
            en: 'Start Date',
            de: 'Startdatum',
            fr: 'Date de début',
          },
          admin: {
            description: {
              en: 'Start date of the job.',
              de: 'Startdatum des Jobs.',
              fr: 'Date de début du poste.',
            },
          },
        },
        {
          name: 'endDate',
          type: 'date',
          required: true,
          label: {
            en: 'End Date',
            de: 'Enddatum',
            fr: 'Date de fin',
          },
          admin: {
            description: {
              en: 'End date of the job.',
              de: 'Enddatum des Jobs.',
              fr: 'Date de fin du poste.',
            },
          },
          validate: EndAfterStartDateValidation,
        },
      ],
    },
    {
      name: 'minDays',
      type: 'number',
      min: 1,
      validate: MinimumFitsDateRangeValidation,
      label: {
        en: 'Minimum duration (days)',
        de: 'Mindestdauer (Tage)',
        fr: 'Durée minimale (jours)',
      },
      admin: {
        description: {
          en: 'Empty = the job lasts the whole date range. Filled in = helpers pick their own consecutive days within the date range, at least this many.',
          de: 'Leer = der Job dauert den ganzen Zeitraum. Ausgefüllt = Helfende wählen ihre eigenen Tage am Stück innerhalb des Zeitraums, mindestens so viele.',
          fr: 'Vide = le job dure toute la période. Rempli = les bénévoles choisissent leurs propres jours consécutifs dans la période, au moins autant.',
        },
      },
    },
    {
      name: 'dateRangeCategory',
      type: 'select',
      required: true,
      options: [
        { label: 'Aufbaulager Infrastruktur', value: 'setup' },
        { label: 'Hauptlager', value: 'main' },
        { label: 'Abbaulager Infrastruktur', value: 'teardown' },
      ],
      label: {
        en: 'Date Range Category',
        de: 'Zeitraum Kategorie',
        fr: 'Catégorie de période',
      },
    },
    {
      name: 'prerequisites',
      type: 'text',
      localized: true,
      label: {
        en: 'Prerequisites',
        de: 'Voraussetzungen',
        fr: 'Prérequis',
      },
      admin: {
        description: {
          en: 'Prerequisites for the job (e.g. Minimum age, specific skills, etc.).',
          de: 'Voraussetzungen für den Job (z.B. Mindestalter, spezielle Fähigkeiten, etc.).',
          fr: 'Prérequis pour le poste (par exemple, âge minimum, compétences spécifiques, etc.).',
        },
      },
    },
    {
      name: 'submissions',
      type: 'join',
      collection: 'form-submissions',
      on: 'helper-jobs',
      // The sign-ups are personal data, and the MCP server exposes the jobs but not who
      // signed up for them. Without this a `depth` on a find would populate them anyway.
      access: {
        read: ({ req }): boolean => req.payloadAPI !== 'MCP',
      },
      admin: {
        allowCreate: false,
      },
      label: {
        en: 'Submissions',
        de: 'Einreichungen',
        fr: 'Soumissions',
      },
    },
  ],
});
