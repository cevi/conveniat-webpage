import { isEditor } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { CollectionConfig, OptionObject } from 'payload';

/**
 * Picasso plans and blocks are internal planning documents for editors (FullAdmin, WebCoreTeam,
 * TranslationTeam, ProgramTeam). Every operation is declared explicitly so camp participants
 * logged in via Cevi.DB can never read or modify internal planning data.
 */
export const picassoAccess: NonNullable<CollectionConfig['access']> = {
  read: isEditor,
  create: isEditor,
  update: isEditor,
  delete: isEditor,
};

export const picassoAdminGroup = AdminPanelDashboardGroups.AppCampsite.label;

export const PICASSO_PHASE_OPTIONS: OptionObject[] = [
  { label: { de: 'Aufbaulager', en: 'Setup camp', fr: 'Camp de montage' }, value: 'aufbau' },
  { label: { de: 'Hauptlager', en: 'Main camp', fr: 'Camp principal' }, value: 'lager' },
  { label: { de: 'Abbaulager', en: 'Teardown camp', fr: 'Camp de démontage' }, value: 'abbau' },
];

export const PICASSO_CATEGORY_OPTIONS: OptionObject[] = [
  {
    label: {
      de: 'Bau & Infrastruktur',
      en: 'Build & Infrastructure',
      fr: 'Construction et infrastructure',
    },
    value: 'bau',
  },
  {
    label: { de: 'Programm & Aktivität', en: 'Programme & Activity', fr: 'Programme et activité' },
    value: 'programm',
  },
  {
    label: {
      de: 'Logistik & Transport',
      en: 'Logistics & Transport',
      fr: 'Logistique et transport',
    },
    value: 'logistik',
  },
  {
    label: { de: 'Küche & Verpflegung', en: 'Kitchen & Catering', fr: 'Cuisine et ravitaillement' },
    value: 'verpflegung',
  },
  {
    label: {
      de: 'Sicherheit & Sanität',
      en: 'Safety & First Aid',
      fr: 'Sécurité et premiers secours',
    },
    value: 'sicherheit',
  },
  {
    label: { de: 'Leitung & Briefing', en: 'Leadership & Briefing', fr: 'Direction et briefing' },
    value: 'leitung',
  },
  { label: { de: 'Abbau & Rückbau', en: 'Teardown', fr: 'Démontage' }, value: 'abbau' },
  {
    label: {
      de: 'Reserve / Schlechtwetter',
      en: 'Reserve / Bad weather',
      fr: 'Réserve / Mauvais temps',
    },
    value: 'reserve',
  },
];

export const PICASSO_STATUS_OPTIONS: OptionObject[] = [
  { label: { de: 'Geplant', en: 'Planned', fr: 'Planifié' }, value: 'geplant' },
  { label: { de: 'Bestätigt', en: 'Confirmed', fr: 'Confirmé' }, value: 'bestaetigt' },
  {
    label: { de: 'Kritisch / Offen', en: 'Critical / Open', fr: 'Critique / Ouvert' },
    value: 'kritisch',
  },
  { label: { de: 'Erledigt', en: 'Done', fr: 'Terminé' }, value: 'erledigt' },
];
