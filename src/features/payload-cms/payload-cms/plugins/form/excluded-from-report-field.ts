import { hasAdminOrWebAccess } from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  FORECAST_FIELD,
  SURVEY_FIELD,
} from '@/features/payload-cms/payload-cms/plugins/form/registration-report-forms';
import type { CheckboxField } from 'payload';

/**
 * Keeps a test or a mistaken answer out of the Anmeldestand report by region without deleting
 * it. No form asks for it, and only the answers that report reads show it in the admin panel.
 */
export const excludedFromReportField: CheckboxField = {
  name: 'excludedFromReport',
  type: 'checkbox',
  defaultValue: false,
  label: {
    en: 'Leave out of the registration report',
    de: 'Im Anmeldestand-Bericht ignorieren',
    fr: "Ignorer dans le rapport d'inscriptions",
  },
  // anyone may hand in a form, so an answer must not decide itself whether it counts
  access: { create: hasAdminOrWebAccess, update: hasAdminOrWebAccess },
  admin: {
    position: 'sidebar',
    condition: (data): boolean =>
      ((data['submissionData'] ?? []) as { field?: string }[]).some(
        ({ field }) => field === FORECAST_FIELD || field === SURVEY_FIELD,
      ),
    description: {
      en: 'For test answers: the answer is kept, but the weekly report by region does not count it.',
      de: 'Für Test-Antworten: Die Antwort bleibt erhalten, der wöchentliche Bericht nach Regionen zählt sie aber nicht.',
      fr: 'Pour les réponses de test : la réponse est conservée, mais le rapport hebdomadaire par région ne la compte pas.',
    },
  },
};
