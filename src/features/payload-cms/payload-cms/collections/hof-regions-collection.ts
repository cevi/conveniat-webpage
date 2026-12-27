import { REGION_KEYS, REGION_NAMES } from '@/config/regions';
import { hasBillingOrAdminOrWebAccess } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import type { CollectionConfig } from 'payload';

/**
 * Which regions a Hof is in, one row per Hof. The region managers see the Höfe of their region,
 * and the report by region counts a Hof in each of its own.
 *
 * Kept by hand and apart from the Höfe, which the sync owns. The sync only adds the row of a Hof
 * that has none, see `addMissingHofRegions`.
 */
export const HofRegionsCollection: CollectionConfig = {
  slug: 'hof-regions',
  typescript: { interface: 'HofRegion' },
  labels: {
    singular: { en: 'Regions of a Hof', de: 'Regionen eines Hofs', fr: "Régions d'un Hof" },
    plural: { en: 'Regions of the Hofs', de: 'Regionen der Höfe', fr: 'Régions des Hofs' },
  },
  admin: {
    useAsTitle: 'hofName',
    group: AdminPanelDashboardGroups.BackofficeHoefeAndMaterial.label,
    defaultColumns: ['hof', 'regions'],
    pagination: { defaultLimit: 100 },
    description: {
      en: 'Which regions each Hof is in. Region managers see the Hofs of their region on the Hof dashboard, and the report by region counts a Hof in each of its regions. "Load events from Cevi.DB" adds new Hofs with the region of their Cevi.DB group and leaves existing rows alone.',
      de: 'In welchen Regionen jeder Hof ist. Regionsverantwortliche sehen die Höfe ihrer Region auf dem Hof-Dashboard, und der Bericht nach Regionen zählt einen Hof in jeder seiner Regionen. "Anlässe automatisch aus Cevi.DB laden" ergänzt neue Höfe mit der Region ihrer Cevi.DB-Gruppe und lässt bestehende Einträge stehen.',
      fr: 'Les régions de chaque Hof. Les responsables de région voient les Hofs de leur région sur le tableau de bord, et le rapport par région compte un Hof dans chacune de ses régions. Le chargement des événements depuis Cevi.DB ajoute les nouveaux Hofs avec la région de leur groupe Cevi.DB et ne modifie pas les entrées existantes.',
    },
  },
  defaultSort: 'hofName',
  access: {
    read: hasBillingOrAdminOrWebAccess,
    create: hasBillingOrAdminOrWebAccess,
    update: hasBillingOrAdminOrWebAccess,
    // the next sync adds the row again, with the region of the Cevi.DB group
    delete: hasBillingOrAdminOrWebAccess,
  },
  fields: [
    {
      name: 'hof',
      type: 'relationship',
      relationTo: 'hoefe',
      required: true,
      unique: true,
      label: { en: 'Hof', de: 'Hof', fr: 'Hof' },
    },
    {
      name: 'regions',
      type: 'select',
      hasMany: true,
      options: REGION_KEYS.map((key) => ({ value: key, label: REGION_NAMES[key] })),
      label: { en: 'Regions', de: 'Regionen', fr: 'Régions' },
      admin: {
        description: {
          en: 'One or several. A Hof without a region is in no region view, and the report counts it in the region of its largest Abteilung.',
          de: 'Eine oder mehrere. Ein Hof ohne Region steht in keiner Regionsansicht, und der Bericht zählt ihn in der Region seiner grössten Abteilung.',
          fr: "Une ou plusieurs. Un Hof sans région n'apparaît dans aucune vue régionale, et le rapport le compte dans la région de son plus grand groupe local.",
        },
      },
    },
    {
      // the title of a row, which a relationship cannot be
      name: 'hofName',
      type: 'text',
      virtual: 'hof.name',
      label: { en: 'Hof', de: 'Hof', fr: 'Hof' },
      admin: { hidden: true },
    },
  ],
};
