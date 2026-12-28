import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { EmergencyCard } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import { convertMarkdownToLexical } from '@/utils/markdown-to-lexical';
import type { Payload } from 'payload';

type LocalizedText = Record<Locale, string>;

interface EmergencyCardSeed extends Pick<EmergencyCard, 'section' | 'order' | 'icon'> {
  title: LocalizedText;
  description: LocalizedText;
  text: LocalizedText;
  phoneNumbers?: { number: string; label?: LocalizedText }[];
}

/** One card per kind of row: a single number, several numbers, and text in each other section. */
const EMERGENCY_CARDS: EmergencyCardSeed[] = [
  {
    section: 'call',
    order: 10,
    icon: 'HeartHandshake',
    title: { de: 'Offenes Ohr', en: 'Someone to talk to', fr: 'Une oreille attentive' },
    description: {
      de: 'Wenn du mit jemandem reden möchtest.',
      en: 'When you would like to talk to someone.',
      fr: 'Quand tu aimerais parler à quelqu’un.',
    },
    text: {
      de: 'Beispieltext: Hier steht, wer abnimmt und wann.',
      en: 'Example text: this says who answers and when.',
      fr: 'Texte d’exemple : ici figure qui répond et quand.',
    },
    phoneNumbers: [{ number: '044 123 45 68' }],
  },
  {
    section: 'call',
    order: 20,
    icon: 'Phone',
    title: { de: 'Weitere Nummern', en: 'More numbers', fr: 'Autres numéros' },
    description: { de: '144, 118, 117', en: '144, 118, 117', fr: '144, 118, 117' },
    text: {
      de: 'Beispieltext: Hier steht, wann man diese Nummern wählt.',
      en: 'Example text: this says when to call these numbers.',
      fr: 'Texte d’exemple : ici figure quand appeler ces numéros.',
    },
    phoneNumbers: [
      { number: '144', label: { de: 'Sanität', en: 'Ambulance', fr: 'Ambulance' } },
      { number: '118', label: { de: 'Feuerwehr', en: 'Fire brigade', fr: 'Pompiers' } },
      { number: '117', label: { de: 'Polizei', en: 'Police', fr: 'Police' } },
    ],
  },
  {
    section: 'guide',
    order: 10,
    icon: 'BriefcaseMedical',
    title: { de: 'Kleine Verletzung', en: 'Minor injury', fr: 'Petite blessure' },
    description: {
      de: 'Pflaster und Apotheke',
      en: 'Plasters and pharmacy',
      fr: 'Pansements et pharmacie',
    },
    text: {
      de: 'Beispieltext: Hier steht, was zu tun ist.',
      en: 'Example text: this says what to do.',
      fr: 'Texte d’exemple : ici figure ce qu’il faut faire.',
    },
  },
  {
    section: 'info',
    order: 10,
    icon: 'ScrollText',
    title: { de: 'Regeln', en: 'Rules', fr: 'Règles' },
    description: {
      de: 'Das Wichtigste in Kürze',
      en: 'The main points',
      fr: 'L’essentiel en bref',
    },
    text: {
      de: 'Beispieltext: Hier stehen die Regeln.',
      en: 'Example text: the rules go here.',
      fr: 'Texte d’exemple : ici figurent les règles.',
    },
  },
];

/** Fills the emergency page with plain examples, published in every locale. */
export const seedEmergencyCards = async (payload: Payload): Promise<void> => {
  for (const { title, description, text, phoneNumbers = [], ...card } of EMERGENCY_CARDS) {
    const localized = (
      locale: Locale,
      rowIds: (string | null | undefined)[] = [],
    ): Omit<EmergencyCard, 'id' | 'createdAt' | 'updatedAt'> => ({
      ...card,
      title: title[locale],
      description: description[locale],
      procedure: convertMarkdownToLexical(text[locale]) as EmergencyCard['procedure'],
      phoneNumbers: phoneNumbers.map(({ number, label }, index) => ({
        // Payload matches the rows of the other locales by their id
        id: rowIds[index] ?? null,
        number,
        label: label?.[locale] ?? null,
      })),
      _status: 'published',
      _locale: locale,
      _localized_status: { published: true },
    });

    const { id, phoneNumbers: rows } = await payload.create({
      collection: 'emergency-cards',
      locale: LOCALE.DE,
      data: localized(LOCALE.DE),
    });
    const rowIds = (rows ?? []).map((row) => row.id);
    for (const locale of [LOCALE.EN, LOCALE.FR]) {
      await payload.update({
        collection: 'emergency-cards',
        id,
        locale,
        data: localized(locale, rowIds),
      });
    }
  }
};
