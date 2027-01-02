import { AdminPanelDashboardGroups } from '@/features/payload-cms/payload-cms/admin-panel-dashboard-groups';
import {
  refuseDeletingEntryWithPeople,
  refuseTrashingEntryWithPeople,
} from '@/features/payload-cms/payload-cms/hooks/refuse-deleting-entry-with-people';
import { minimalEditorFeatures } from '@/features/payload-cms/payload-cms/plugins/lexical-editor';
import { youtubeEmbedBlock } from '@/features/payload-cms/payload-cms/shared-blocks/youtube-embed-block';
import { entryCancelledAtField } from '@/features/payload-cms/payload-cms/shared-fields/entry-cancelled-at-field';
import {
  confirmationStatusField,
  keepEntryConfirmation,
  lastConfirmationFields,
} from '@/features/payload-cms/payload-cms/shared-fields/entry-confirmation-fields';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import {
  flushPageCacheOnChange,
  flushPageCacheOnDelete,
} from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import { patchRichTextLinkHook } from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import {
  BlocksFeature,
  defaultEditorLexicalConfig,
  HeadingFeature,
  lexicalEditor,
  UnorderedListFeature,
} from '@payloadcms/richtext-lexical';
import type { CollectionAfterReadHook, CollectionConfig, TextFieldSingleValidation } from 'payload';

import { getGrantedLevel } from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  getUserGroups,
  hasAdminOrWebAccess,
  isEditor,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import { campScheduleOrganiserExportHandler } from '@/features/payload-cms/payload-cms/endpoints/course-organiser-export';
import { courseParticipantsExportHandler } from '@/features/payload-cms/payload-cms/endpoints/course-participants-export';
import { handleParticipantMutation } from '@/features/payload-cms/payload-cms/endpoints/course-participants-manager';
import { entryCancellationEndpoints } from '@/features/payload-cms/payload-cms/endpoints/entry-cancellation';
import { entryConfirmationEndpoints } from '@/features/payload-cms/payload-cms/endpoints/entry-confirmation';
import { entryMoveEndpoints } from '@/features/payload-cms/payload-cms/endpoints/entry-move';
import { reachesLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import { syncCourseChatOnChange } from '@/features/payload-cms/payload-cms/utils/sync-course-chat';

/**
 * The description of a block can hold a YouTube video, such as the introduction to a
 * Geländespiel. The detail page plays it inline and in full screen.
 */
const scheduleDescriptionLexicalEditorSettings = lexicalEditor({
  features: [
    ...minimalEditorFeatures,
    HeadingFeature({ enabledHeadingSizes: ['h3'] }),
    UnorderedListFeature(),
    BlocksFeature({ blocks: [youtubeEmbedBlock] }),
  ],
  lexical: defaultEditorLexicalConfig,
});

/** What the organisers can write in the app, lists included, has to open here as well. */
const targetGroupLexicalEditorSettings = lexicalEditor({
  features: [
    ...minimalEditorFeatures,
    HeadingFeature({ enabledHeadingSizes: ['h3'] }),
    UnorderedListFeature(),
  ],
  lexical: defaultEditorLexicalConfig,
});

/**
 * Set on a request that may read the part of a block written for Leitende. The schedule's
 * `getLeaderNotes` and `getLeaderNotesList` queries set it after they have checked who is asking.
 */
export const LEADER_NOTES_CONTEXT = 'scheduleLeaderNotes';

/**
 * Material, safety notes and attachments are for the people running a block. The app reads
 * blocks through the local API, which skips field access, so the list, the map and every other
 * reader would hand them to all participants. Removing them here keeps each of those readers
 * safe without knowing about it; editors still get them, or saving in the admin panel would
 * empty the fields. Who confirmed a block goes with them, for the same reason: the app says that
 * a block is provisional, and names nobody.
 *
 * On the collection, not on the `leaders` group: Payload reads the fields of a group after the
 * group's own `afterRead` hook and fills the group back in, so a hook there removes nothing.
 */
export const hideLeaderNotes: CollectionAfterReadHook<CampScheduleEntry> = ({ doc, req }) => {
  if (req.context[LEADER_NOTES_CONTEXT] === true) return doc;
  if (req.user !== null && hasAdminOrWebAccess({ req })) return doc;
  const groupIds = getUserGroups(req.user).map((group) => group.id);
  if (reachesLevel(getGrantedLevel(groupIds, 'collections/camp-schedule-entry'), 'edit')) {
    return doc;
  }

  const publicPart: CampScheduleEntry & { hasLeaderSection?: boolean } = { ...doc };
  // Whether there is a part for Leitende at all, so a block can say when its notes are missing.
  // Only a yes or no, so everybody may have it, and the cached list stays the same for all.
  // A read that did not select the notes cannot tell, so it says nothing.
  if ('leaders' in doc) publicPart.hasLeaderSection = hasLeaderNotes(doc.leaders);
  delete publicPart.leaders;
  delete publicPart.confirmedBy;
  return publicPart;
};

const hasText = (value: string | null | undefined): boolean =>
  typeof value === 'string' && value.trim() !== '';

/**
 * Whether a block has anything written for Leitende: material, attachments, or a note on
 * safety, PSA or bad weather, i.e. whether its page shows them a leader tab.
 */
export const hasLeaderNotes = (leaders: CampScheduleEntry['leaders'] | null): boolean =>
  leaders !== null &&
  leaders !== undefined &&
  ((leaders.materials ?? []).length > 0 ||
    (leaders.attachments ?? []).length > 0 ||
    hasText(leaders.safety) ||
    hasText(leaders.safeguarding) ||
    hasText(leaders.badWeather));

export const CampScheduleEntryCollection: CollectionConfig = {
  slug: 'camp-schedule-entry',
  trash: true,
  hooks: {
    afterChange: [flushPageCacheOnChange, syncCourseChatOnChange],
    afterDelete: [flushPageCacheOnDelete],
    beforeChange: [refuseTrashingEntryWithPeople, keepEntryConfirmation],
    beforeDelete: [refuseDeletingEntryWithPeople],
    afterRead: [hideLeaderNotes],
  },
  endpoints: [
    ...entryMoveEndpoints,
    ...entryCancellationEndpoints,
    ...entryConfirmationEndpoints,
    {
      path: '/organiser-export',
      method: 'get',
      handler: campScheduleOrganiserExportHandler,
    },
    {
      path: '/:id/participants-export',
      method: 'get',
      handler: courseParticipantsExportHandler,
    },
    {
      path: '/:id/participants',
      method: 'post',
      handler: handleParticipantMutation,
    },
    {
      path: '/:id/participants',
      method: 'delete',
      handler: handleParticipantMutation,
    },
  ],

  labels: {
    singular: {
      en: 'Camp Schedule Entry',
      de: 'Lager-Programmblock',
      fr: 'Entrée du programme du camp',
    },
    plural: {
      en: 'Camp Schedule Entries',
      de: 'Lager-Programmblöcke',
      fr: 'Entrées du programme du camp',
    },
  },
  admin: {
    useAsTitle: 'title',
    group: AdminPanelDashboardGroups.AppCampsite.label,
    groupBy: true,
    disableCopyToLocale: true,
    defaultColumns: [
      'title',
      'timeslotSummary',
      'confirmationStatus',
      'cancelledAt',
      'quartiere',
      'location',
      'participants_max',
      'enrolledStatus',
    ],
    components: {
      edit: {
        beforeDocumentControls: [
          '@/features/payload-cms/payload-cms/components/entry-confirmation/entry-confirmation#ConfirmationControls',
        ],
        SaveButton:
          '@/features/payload-cms/payload-cms/components/entry-move-save-button#EntryMoveSaveButton',
        editMenuItems: [
          '@/features/payload-cms/payload-cms/components/entry-cancellation#EntryCancellationMenuItem',
        ],
      },
      beforeListTable: [
        '@/features/payload-cms/payload-cms/components/entry-confirmation/confirmation-panel#ConfirmationPanel',
        '@/features/payload-cms/payload-cms/components/camp-schedule-organiser-export#CampScheduleOrganiserExport',
      ],
    },
  },
  access: {
    // reference data the story points at, which every editor reads, as the Quartiere; the app
    // reads it server-side for everybody
    read: isEditor,
    create: hasAdminOrWebAccess,
    update: hasAdminOrWebAccess,
    delete: hasAdminOrWebAccess,
  },
  fields: [
    entryCancelledAtField,
    confirmationStatusField,
    {
      type: 'tabs',
      tabs: [
        {
          label: {
            en: 'Details',
            de: 'Details',
            fr: 'Détails',
          },
          fields: [
            {
              name: 'title',
              label: {
                en: 'Title',
                de: 'Titel',
                fr: 'Titre',
              },
              type: 'text',
              required: true,
              localized: true,
              admin: {
                description: {
                  en: 'The title of the entry.',
                  de: 'Der Titel des Eintrags.',
                  fr: "Le titre de l'entrée.",
                },
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'kind',
                  label: { en: 'Kind', de: 'Art', fr: 'Type' },
                  type: 'select',
                  required: true,
                  defaultValue: 'program',
                  options: [
                    {
                      value: 'program',
                      label: {
                        en: 'Programme block',
                        de: 'Programmblock',
                        fr: 'Bloc de programme',
                      },
                    },
                    {
                      value: 'fixpoint',
                      label: { en: 'Fixed point', de: 'Fixpunkt', fr: 'Point fixe' },
                    },
                    { value: 'meal', label: { en: 'Meal', de: 'Essen', fr: 'Repas' } },
                    {
                      value: 'transfer',
                      label: { en: 'Transfer', de: 'Verschiebung', fr: 'Déplacement' },
                    },
                  ],
                  admin: {
                    description: {
                      en: 'Only programme blocks get a card and a detail page. Fixed points (e.g. Tagwache, Nachtruhe), meals and transfers show as a single compact line.',
                      de: 'Nur Programmblöcke erhalten eine Karte und eine Detailseite. Fixpunkte (z.B. Tagwache, Nachtruhe), Essen und Verschiebungen erscheinen als einzelne kompakte Zeile.',
                      fr: "Seuls les blocs de programme ont une carte et une page de détail. Les points fixes (p. ex. Tagwache, Nachtruhe), les repas et les déplacements s'affichent sur une seule ligne compacte.",
                    },
                  },
                },
                {
                  name: 'form',
                  label: { en: 'Form', de: 'Form', fr: 'Forme' },
                  type: 'select',
                  options: [
                    {
                      value: 'rp',
                      label: {
                        en: 'RP (Ressortprogramm)',
                        de: 'RP (Ressortprogramm)',
                        fr: 'RP (Ressortprogramm)',
                      },
                    },
                    {
                      value: 'hp',
                      label: {
                        en: 'HP (Hofprogramm)',
                        de: 'HP (Hofprogramm)',
                        fr: 'HP (Hofprogramm)',
                      },
                    },
                    {
                      value: 'hpStar',
                      label: {
                        en: 'HP* (written by the Ressort, run by the Hof)',
                        de: 'HP* (vom Ressort geschrieben, vom Hof durchgeführt)',
                        fr: 'HP* (écrit par le Ressort, réalisé par le Hof)',
                      },
                    },
                  ],
                  admin: {
                    condition: (data) => (data['kind'] ?? 'program') === 'program',
                    description: {
                      en: 'Who plans and runs the block. Shown next to the category.',
                      de: 'Wer den Block plant und durchführt. Wird neben der Kategorie angezeigt.',
                      fr: 'Qui planifie et réalise le bloc. Affiché à côté de la catégorie.',
                    },
                  },
                },
              ],
            },
            {
              name: 'description',
              label: {
                en: 'Description',
                de: 'Beschreibung',
                fr: 'Description',
              },
              type: 'richText',
              required: true,
              localized: true,
              admin: {
                description: {
                  en: 'The description of the entry',
                  de: 'Die Beschreibung des Eintrags',
                  fr: "La description de l'entrée",
                },
              },
              editor: scheduleDescriptionLexicalEditorSettings,
              hooks: patchRichTextLinkHook,
            },
            {
              name: 'timeslot',
              label: {
                en: 'Time Slot',
                de: 'Zeitfenster',
                fr: 'Créneau horaire',
              },
              type: 'group',
              admin: {
                description: {
                  en: 'Time slots for the schedule entry',
                  de: 'Zeitfenster für den Programmeintrag',
                  fr: 'Créneaux horaires pour l’entrée du programme',
                },
              },
              required: true,
              fields: [
                {
                  name: 'date',
                  label: {
                    en: 'Date',
                    de: 'Datum',
                    fr: 'Date',
                  },
                  type: 'date',
                  required: true,
                  admin: {
                    date: {
                      pickerAppearance: 'dayOnly',
                      displayFormat: 'yyyy-MM-dd',
                    },
                  },
                },
                {
                  name: 'time',
                  label: {
                    en: 'Time',
                    de: 'Zeit',
                    fr: 'Heure',
                  },
                  type: 'text',
                  required: true,
                  admin: {
                    description: {
                      en: 'Time slots in HH:mm format (e.g., 08:00 - 18:00)',
                      de: 'Zeitfenster im HH:mm-Format (z.B. 08:00 - 18:00)',
                      fr: 'Créneaux horaires au format HH:mm (ex : 08:00 - 18:00)',
                    },
                  },
                  validate: ((
                    value: string | string[] | undefined | null,
                    options: Parameters<TextFieldSingleValidation>[1],
                  ): true | string => {
                    const localeString = options.req.i18n.language;
                    const errorMessage = getValidationMessage(localeString, {
                      en: 'Invalid time format. Use HH:mm - HH:mm.',
                      de: 'Ungültiges Zeitformat. Bitte HH:mm - HH:mm verwenden.',
                      fr: 'Format de temps invalide. Utilisez HH:mm - HH:mm.',
                    });
                    if (typeof value !== 'string') {
                      return errorMessage;
                    }
                    const timePattern = /^([01]\d|2[0-3]):([0-5]\d) - ([01]\d|2[0-3]):([0-5]\d)$/;
                    return timePattern.test(value) || errorMessage;
                  }) as TextFieldSingleValidation,
                },
              ],
            },
            {
              name: 'target_group',
              label: {
                en: 'Target Group',
                de: 'Zielgruppe',
                fr: 'Groupe cible',
              },
              type: 'richText',
              localized: true,
              editor: targetGroupLexicalEditorSettings,
            },
          ],
        },
        {
          label: { en: 'Schedule of the block', de: 'Ablauf', fr: 'Déroulement' },
          fields: [
            {
              name: 'bring',
              label: { en: 'What to bring', de: 'Mitnehmen', fr: 'À emporter' },
              labels: {
                singular: { en: 'Item', de: 'Gegenstand', fr: 'Objet' },
                plural: { en: 'Items', de: 'Gegenstände', fr: 'Objets' },
              },
              type: 'array',
              localized: true,
              admin: {
                description: {
                  en: 'What participants bring to the block, one item per row, e.g. "Trinkflasche".',
                  de: 'Was die Teilnehmenden zum Block mitnehmen, ein Gegenstand pro Zeile, z.B. "Trinkflasche".',
                  fr: 'Ce que les participants emportent au bloc, un objet par ligne, p. ex. « Trinkflasche ».',
                },
              },
              fields: [
                {
                  name: 'item',
                  label: { en: 'Item', de: 'Gegenstand', fr: 'Objet' },
                  type: 'text',
                  required: true,
                },
              ],
            },
            {
              name: 'steps',
              label: { en: 'Steps', de: 'Ablauf', fr: 'Déroulement' },
              labels: {
                singular: { en: 'Step', de: 'Schritt', fr: 'Étape' },
                plural: { en: 'Steps', de: 'Schritte', fr: 'Étapes' },
              },
              type: 'array',
              localized: true,
              admin: {
                description: {
                  en: 'The steps of the block in order. The app works out the clock times from the start of the block and the durations, so one description fits every Quartier.',
                  de: 'Die Schritte des Blocks in ihrer Reihenfolge. Die App berechnet die Uhrzeiten aus dem Beginn des Blocks und den Dauern, so passt ein Beschrieb für jedes Quartier.',
                  fr: "Les étapes du bloc dans l'ordre. L'app calcule les heures à partir du début du bloc et des durées, ainsi une description convient à chaque Quartier.",
                },
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'phase',
                      label: { en: 'Part', de: 'Teil', fr: 'Partie' },
                      type: 'select',
                      required: true,
                      defaultValue: 'main',
                      options: [
                        {
                          value: 'intro',
                          label: { en: 'Introduction', de: 'Einstieg', fr: 'Introduction' },
                        },
                        {
                          value: 'main',
                          label: { en: 'Main part', de: 'Hauptteil', fr: 'Partie principale' },
                        },
                        { value: 'end', label: { en: 'Ending', de: 'Schluss', fr: 'Conclusion' } },
                      ],
                    },
                    {
                      name: 'duration',
                      label: {
                        en: 'Duration (minutes)',
                        de: 'Dauer (Minuten)',
                        fr: 'Durée (minutes)',
                      },
                      type: 'number',
                      required: true,
                      min: 1,
                    },
                  ],
                },
                {
                  name: 'title',
                  label: { en: 'Title', de: 'Titel', fr: 'Titre' },
                  type: 'text',
                  required: true,
                },
                {
                  name: 'text',
                  label: { en: 'Description', de: 'Beschreibung', fr: 'Description' },
                  type: 'textarea',
                },
              ],
            },
          ],
        },
        {
          label: { en: 'For Leitende', de: 'Für Leitende', fr: 'Pour les Leitende' },
          description: {
            en: 'Only Leitende and Helfende see this part in the app, participants do not.',
            de: 'Diesen Teil sehen in der App nur Leitende und Helfende, Teilnehmende nicht.',
            fr: "Seuls les Leitende et les Helfende voient cette partie dans l'app, pas les participants.",
          },
          fields: [
            {
              name: 'leaders',
              label: false,
              type: 'group',
              fields: [
                {
                  name: 'materials',
                  label: { en: 'Material list', de: 'Material-Liste', fr: 'Liste de matériel' },
                  labels: {
                    singular: { en: 'Material', de: 'Material', fr: 'Matériel' },
                    plural: { en: 'Materials', de: 'Materialien', fr: 'Matériel' },
                  },
                  type: 'array',
                  localized: true,
                  fields: [
                    {
                      type: 'row',
                      fields: [
                        {
                          name: 'amount',
                          label: { en: 'Amount', de: 'Anzahl', fr: 'Quantité' },
                          type: 'text',
                          admin: { width: '20%' },
                        },
                        {
                          name: 'item',
                          label: { en: 'What', de: 'Was', fr: 'Quoi' },
                          type: 'text',
                          required: true,
                          admin: { width: '50%' },
                        },
                        {
                          name: 'responsible',
                          label: { en: 'Who', de: 'Wer', fr: 'Qui' },
                          type: 'text',
                          admin: {
                            width: '30%',
                            description: {
                              en: 'Who provides it, e.g. "Hof" or "MAT".',
                              de: 'Wer es bereitstellt, z.B. "Hof" oder "MAT".',
                              fr: 'Qui le fournit, p. ex. « Hof » ou « MAT ».',
                            },
                          },
                        },
                      ],
                    },
                  ],
                },
                {
                  name: 'safety',
                  label: {
                    en: 'Safety considerations',
                    de: 'Sicherheitsüberlegungen',
                    fr: 'Réflexions sur la sécurité',
                  },
                  type: 'textarea',
                  localized: true,
                },
                {
                  name: 'safeguarding',
                  label: {
                    en: 'Prevention of sexual exploitation (PSA)',
                    de: 'Prävention sexueller Ausbeutung (PSA)',
                    fr: "Prévention de l'exploitation sexuelle (PSA)",
                  },
                  type: 'textarea',
                  localized: true,
                },
                {
                  name: 'badWeather',
                  label: { en: 'Bad weather', de: 'Schlechtwetter', fr: 'Mauvais temps' },
                  type: 'textarea',
                  localized: true,
                },
                {
                  name: 'attachments',
                  label: { en: 'Attachments', de: 'Beilagen', fr: 'Annexes' },
                  type: 'relationship',
                  relationTo: 'documents',
                  hasMany: true,
                  admin: {
                    description: {
                      en: 'Only the link is hidden from participants. Who may open the file itself is decided by the permission set on the document.',
                      de: 'Vor Teilnehmenden wird nur der Link verborgen. Wer die Datei selbst öffnen darf, bestimmt die Berechtigung auf dem Dokument.',
                      fr: 'Seul le lien est caché aux participants. Qui peut ouvrir le fichier lui-même dépend de la permission définie sur le document.',
                    },
                  },
                },
              ],
            },
          ],
        },
        {
          label: {
            en: 'Participants',
            de: 'Teilnehmende',
            fr: 'Participants',
          },
          fields: [
            {
              name: 'participantsList',
              type: 'ui',
              admin: {
                components: {
                  Field:
                    '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-admin-ui#ParticipantsAdminUI',
                },
              },
            },
          ],
        },
        {
          label: {
            en: 'Enrollment',
            de: 'Anmeldung',
            fr: 'Inscription',
          },
          fields: [
            {
              name: 'enable_enrolment',
              label: {
                en: 'Allow User Enrolment',
                de: 'Benutzeranmeldung erlauben',
                fr: "Autoriser l'inscription des utilisateurs",
              },
              type: 'checkbox',
              defaultValue: false,
            },
            {
              name: 'hide_participant_list',
              label: {
                en: 'Hide Participant List',
                de: 'Teilnehmerliste ausblenden',
                fr: 'Masquer la liste des participants',
              },
              type: 'checkbox',
              defaultValue: false,
              admin: {
                condition: (data) => Boolean(data['enable_enrolment']),
              },
            },
            {
              name: 'participants_min',
              label: {
                en: 'Minimum Participants',
                de: 'Minimale Teilnehmer',
                fr: 'Participants minimum',
              },
              required: false,
              type: 'number',
              admin: {
                condition: (data) => Boolean(data['enable_enrolment']),
              },
            },
            {
              name: 'participants_max',
              label: {
                en: 'Maximum Participants',
                de: 'Maximale Teilnehmer',
                fr: 'Participants maximum',
              },
              required: false,
              type: 'number',
              admin: {
                condition: (data) => Boolean(data['enable_enrolment']),
              },
            },
            {
              name: 'group_chat',
              label: { en: 'Group chat', de: 'Gruppenchat', fr: 'Chat de groupe' },
              type: 'radio',
              defaultValue: 'none',
              options: [
                {
                  value: 'none',
                  label: {
                    en: 'No group chat',
                    de: 'Kein Gruppenchat',
                    fr: 'Pas de chat de groupe',
                  },
                },
                {
                  value: 'organisers',
                  label: {
                    en: 'Only the organisers write',
                    de: 'Nur die Organisatoren schreiben',
                    fr: 'Seuls les organisateurs écrivent',
                  },
                },
                {
                  value: 'everyone',
                  label: {
                    en: 'Everybody writes',
                    de: 'Alle schreiben',
                    fr: 'Tout le monde écrit',
                  },
                },
              ],
              validate: (value, { siblingData, req }): string | true => {
                const entry = siblingData as Partial<CampScheduleEntry>;
                if ((value ?? 'none') === 'none' || entry.hide_participant_list !== true)
                  return true;
                return getValidationMessage(req.i18n.language, {
                  en: 'The participant list is hidden, and a chat would show it. Turn off "Hide Participant List" under "Allow User Enrolment" first.',
                  de: 'Die Teilnehmerliste ist ausgeblendet, und ein Chat würde sie zeigen. Schalte unter «Benutzeranmeldung erlauben» zuerst «Teilnehmerliste ausblenden» aus.',
                  fr: 'La liste des participants est masquée, et un chat la montrerait. Désactive d’abord « Masquer la liste des participants » sous « Autoriser l’inscription des utilisateurs ».',
                });
              },
              admin: {
                description: {
                  en: 'The app opens the chat as soon as the block has an organiser, and adds whoever enrols. "No group chat" closes an existing chat; nothing in it is lost.',
                  de: 'Die App eröffnet den Chat, sobald der Block einen Organisator hat, und fügt alle Angemeldeten hinzu. «Kein Gruppenchat» schliesst einen bestehenden Chat, sein Inhalt bleibt erhalten.',
                  fr: 'L’app ouvre le chat dès que le bloc a un organisateur et y ajoute les personnes inscrites. « Pas de chat de groupe » ferme un chat existant, son contenu est conservé.',
                },
              },
            },
            {
              name: 'group_chat_members_visible',
              label: {
                en: 'Enrolled people see each other',
                de: 'Angemeldete sehen einander',
                fr: 'Les personnes inscrites se voient',
              },
              type: 'checkbox',
              defaultValue: false,
              admin: {
                // where everybody writes, everybody is seen
                condition: (data) => data['group_chat'] === 'organisers',
                description: {
                  en: 'Off: only the organisers see who else is in the chat. Nobody can react to messages, and turning it off removes the reactions and the notes about who joined.',
                  de: 'Aus: Nur die Organisatoren sehen, wer sonst im Chat ist. Reaktionen auf Nachrichten gibt es dann nicht, und beim Ausschalten verschwinden die bisherigen Reaktionen und die Hinweise, wer beigetreten ist.',
                  fr: 'Désactivé : seuls les organisateurs voient qui d’autre est dans le chat. Personne ne peut réagir aux messages, et la désactivation supprime les réactions et les mentions des arrivées.',
                },
              },
            },
          ],
        },
      ],
    },
    // Sidebar and hidden fields
    {
      name: 'location',
      label: {
        en: 'Location',
        de: 'Ort',
        fr: 'Emplacement',
      },
      type: 'relationship',
      relationTo: 'camp-map-annotations',
      hasMany: false,
      filterOptions: ({
        relationTo,
      }):
        | boolean
        | {
            or: { annotationType?: { equals: string }; isInteractive?: { not_equals: boolean } }[];
          } => {
        if (relationTo === 'camp-map-annotations') {
          return {
            or: [
              {
                annotationType: {
                  equals: 'marker',
                },
              },
              {
                isInteractive: {
                  not_equals: false,
                },
              },
            ],
          };
        }
        return true;
      },
      required: true,
      admin: {
        description: {
          en: 'Location of the Schedule Entry',
          de: 'Ort des Programmeintrags',
          fr: "Emplacement de l'entrée du programme",
        },
        position: 'sidebar',
      },
    },
    {
      name: 'quartiere',
      label: { en: 'Quartiere', de: 'Quartiere', fr: 'Quartiers' },
      type: 'relationship',
      relationTo: 'quartiere',
      hasMany: true,
      admin: {
        position: 'sidebar',
        description: {
          en: 'The Quartiere this entry is for. Leave empty for the whole camp. A Hof sees the entries of its Quartier.',
          de: 'Die Quartiere, für die dieser Eintrag gilt. Leer lassen für das Gesamtlager. Ein Hof sieht die Einträge seines Quartiers.',
          fr: 'Les Quartiers concernés par cette entrée. Laisser vide pour tout le camp. Un Hof voit les entrées de son Quartier.',
        },
      },
    },
    {
      name: 'organiser',
      label: {
        en: 'Organiser',
        de: 'Organisator',
        fr: 'Organisateur',
      },
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      required: false,
      admin: {
        description: {
          en: 'Organiser',
          de: 'Organisator',
          fr: 'Organisateur',
        },
        position: 'sidebar',
      },
    },

    {
      name: 'category',
      label: {
        en: 'Category',
        de: 'Kategorie',
        fr: 'Catégorie',
      },
      type: 'relationship',
      relationTo: 'camp-categories',
      hasMany: false,
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'story',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: {
          Field: '@/features/story/payload-cms/components/story-links-field#StoryLinksField',
        },
      },
    },
    {
      name: 'furtherPage',
      label: {
        en: 'Further page',
        de: 'Weiterführende Seite',
        fr: 'Page complémentaire',
      },
      type: 'relationship',
      relationTo: 'generic-page',
      admin: {
        position: 'sidebar',
        description: {
          en: 'A page of the website the block links to, e.g. the course of an opening ceremony. For the story, link the block from the Story-Board instead.',
          de: 'Eine Seite der Webseite, auf die der Block verlinkt, z.B. «Ablauf Eröffnungsfeier». Für die Story den Block stattdessen im Story-Board verknüpfen.',
          fr: 'Une page du site vers laquelle le bloc renvoie. Pour l’histoire, relier le bloc depuis le Story-Board.',
        },
      },
    },
    {
      name: 'furtherPageLabel',
      label: {
        en: 'Label of the link',
        de: 'Beschriftung des Links',
        fr: 'Libellé du lien',
      },
      type: 'text',
      localized: true,
      admin: {
        position: 'sidebar',
        placeholder: 'Mehr dazu',
        condition: (data) => Boolean(data['furtherPage']),
      },
    },
    ...lastConfirmationFields,
    LastEditedByUserField,
    {
      name: 'timeslotSummary',
      type: 'ui',
      label: {
        en: 'Time slot',
        de: 'Zeitfenster',
        fr: 'Créneau horaire',
      },
      admin: {
        components: {
          Cell: '@/features/payload-cms/payload-cms/components/timeslot-cell',
        },
      },
    },
    {
      name: 'enrolledStatus',
      type: 'ui',
      admin: {
        components: {
          Cell: '@/features/payload-cms/payload-cms/components/filled-status/filled-status-cell',
        },
      },
    },
  ],
};
