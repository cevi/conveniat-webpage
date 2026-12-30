import type { DateField } from 'payload';

/**
 * When a block or a Schichteinsatz was cancelled; empty while it takes place. Only the endpoint
 * behind "Absagen" writes it, so that saving a form opened earlier, or a request to the REST API,
 * cannot cancel an entry or take that back past the question whom to tell.
 */
export const entryCancelledAtField: DateField = {
  name: 'cancelledAt',
  label: { en: 'Cancelled', de: 'Abgesagt', fr: 'Annulé' },
  type: 'date',
  access: {
    create: () => false,
    update: () => false,
  },
  hooks: {
    // a copy is a new entry, which takes place
    beforeDuplicate: [(): null => null],
  },
  admin: {
    components: {
      Field:
        '@/features/payload-cms/payload-cms/components/entry-cancellation#EntryCancellationField',
      Cell: '@/features/payload-cms/payload-cms/components/entry-cancelled-cell#EntryCancelledCell',
    },
  },
};
