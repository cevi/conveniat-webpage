import type { StaticTranslationString } from '@/types/types';

/** Something in the text of a page that is ignored on it and stops it from being published. */
export interface ConceptProblem {
  message: StaticTranslationString;
  /** whether it is a source that is not whole, which a reader is told in words of its own */
  isAboutSource?: true;
}

const quoted = (value: string): string => `«${value}»`;

/** What can be wrong with the text of a page, in words for whoever writes it. */
export const conceptProblems = {
  noTitle: (topic: string): ConceptProblem => ({
    message: {
      de: `Das Thema ${quoted(topic)} beginnt nicht mit einem Titel wie «## Titel».`,
      en: `The topic ${quoted(topic)} does not start with a title like “## Title”.`,
      fr: `Le thème ${quoted(topic)} ne commence pas par un titre comme « ## Titre ».`,
    },
  }),
  badTopicKey: (key: string): ConceptProblem => ({
    message: {
      de: `Der Schlüssel ${quoted(key)} eines Themas ist ungültig: Kleinbuchstaben, Zahlen und Bindestriche.`,
      en: `The topic key ${quoted(key)} is not valid: lowercase letters, digits and hyphens.`,
      fr: `La clé de thème ${quoted(key)} n’est pas valable : minuscules, chiffres et tirets.`,
    },
  }),
  duplicateTopic: (key: string): ConceptProblem => ({
    message: {
      de: `Der Schlüssel ${quoted(key)} kommt bei zwei Themen vor.`,
      en: `Two topics have the key ${quoted(key)}.`,
      fr: `Deux thèmes ont la clé ${quoted(key)}.`,
    },
  }),
  duplicateKey: (block: string, key: string): ConceptProblem => ({
    message: {
      de: `Der Schlüssel ${quoted(`#${key}`)} kommt bei «:::${block}» zweimal vor.`,
      en: `The key ${quoted(`#${key}`)} is used by two “:::${block}” blocks.`,
      fr: `La clé ${quoted(`#${key}`)} est utilisée par deux blocs « :::${block} ».`,
    },
  }),
  noKey: (block: string): ConceptProblem => ({
    message: {
      de: `Ein Block «:::${block}» braucht einen Schlüssel, z.B. «:::${block}{#warnstufen}».`,
      en: `A “:::${block}” block needs a key, like “:::${block}{#warnstufen}”.`,
      fr: `Un bloc « :::${block} » a besoin d’une clé, p. ex. « :::${block}{#warnstufen} ».`,
    },
  }),
  noText: (block: string): ConceptProblem => ({
    message: {
      de: `Ein Block «:::${block}» ist leer.`,
      en: `A “:::${block}” block is empty.`,
      fr: `Un bloc « :::${block} » est vide.`,
    },
  }),
  unknownBlock: (block: string): ConceptProblem => ({
    message: {
      de: `Den Block «:::${block}» gibt es nicht. Es gibt bilder, frage, aufgabe, schritte, ablauf und uns.`,
      en: `There is no “:::${block}” block. There are bilder, frage, aufgabe, schritte, ablauf and uns.`,
      fr: `Le bloc « :::${block} » n’existe pas. Il y a bilder, frage, aufgabe, schritte, ablauf et uns.`,
    },
  }),
  notClosed: (block: string): ConceptProblem => ({
    message: {
      de: `Ein Block «:::${block}» ist nicht mit «:::» abgeschlossen.`,
      en: `A “:::${block}” block is not closed with “:::”.`,
      fr: `Un bloc « :::${block} » n’est pas fermé par « ::: ».`,
    },
  }),
  html: (): ConceptProblem => ({
    message: {
      de: 'HTML wird nicht angezeigt. Schreibe den Text in Markdown.',
      en: 'HTML is not shown. Write the text in Markdown.',
      fr: 'Le HTML n’est pas affiché. Écris le texte en Markdown.',
    },
  }),
  badLink: (href: string): ConceptProblem => ({
    message: {
      de: `Der Link ${quoted(href)} ist nicht erlaubt. Möglich sind https://, mailto:, / und # oder eine Telefonnummer ohne Leerzeichen wie tel:+41270000000.`,
      en: `The link ${quoted(href)} is not allowed. It may start with https://, mailto:, / or #, or be a phone number without spaces like tel:+41270000000.`,
      fr: `Le lien ${quoted(href)} n’est pas autorisé. Possible : https://, mailto:, / et #, ou un numéro de téléphone sans espaces comme tel:+41270000000.`,
    },
  }),
  sourceWithoutTitle: (): ConceptProblem => ({
    isAboutSource: true,
    message: {
      de: 'Eine Quelle hat keinen Titel. Schreibe sie so: «[Quelle: Sanitätskonzept, 10.1.3](https://…)».',
      en: 'A source has no title. Write it like this: “[Quelle: Sanitätskonzept, 10.1.3](https://…)”.',
      fr: 'Une source n’a pas de titre. Écris-la ainsi : « [Quelle: Sanitätskonzept, 10.1.3](https://…) ».',
    },
  }),
  badSourceAddress: (label: string, href: string): ConceptProblem => ({
    isAboutSource: true,
    message: {
      de: `Die Adresse ${quoted(href)} der Quelle ${quoted(label)} ist ungültig. Sie muss mit https:// beginnen und darf keine Leerzeichen haben. Ohne Adresse schreibst du «[Quelle: ${label}]».`,
      en: `The address ${quoted(href)} of the source ${quoted(label)} is not valid. It has to start with https:// and cannot have spaces. Without an address, write “[Quelle: ${label}]”.`,
      fr: `L’adresse ${quoted(href)} de la source ${quoted(label)} n’est pas valable. Elle doit commencer par https:// et ne pas contenir d’espaces. Sans adresse, écris « [Quelle: ${label}] ».`,
    },
  }),
  badPicture: (source: string): ConceptProblem => ({
    message: {
      de: `Das Bild ${quoted(source)} braucht die Form «![Beschreibung](bild:name)».`,
      en: `The picture ${quoted(source)} has to look like “![Caption](bild:name)”.`,
      fr: `L’image ${quoted(source)} doit avoir la forme « ![Légende](bild:nom) ».`,
    },
  }),
  unknownPicture: (key: string): ConceptProblem => ({
    message: {
      de: `Das Bild ${quoted(key)} ist noch nicht hochgeladen.`,
      en: `The picture ${quoted(key)} has not been uploaded yet.`,
      fr: `L’image ${quoted(key)} n’est pas encore téléversée.`,
    },
  }),
  notAPicture: (key: string): ConceptProblem => ({
    message: {
      de: `Die Datei für das Bild ${quoted(key)} ist kein PNG, JPEG, WebP oder GIF bis 15 MB. Eine Animation muss ein GIF sein. Lade sie nochmals hoch.`,
      en: `The file uploaded for ${quoted(key)} is not a PNG, JPEG, WebP or GIF of up to 15 MB. An animation has to be a GIF. Upload it again.`,
      fr: `Le fichier pour l’image ${quoted(key)} n’est pas un PNG, JPEG, WebP ou GIF de 15 Mo au plus. Une animation doit être un GIF. Téléverse-le à nouveau.`,
    },
  }),
  onlyPictures: (): ConceptProblem => ({
    message: {
      de: 'In «:::bilder» stehen nur Bilder, kein Text.',
      en: '“:::bilder” holds pictures only, no text.',
      fr: '« :::bilder » ne contient que des images, pas de texte.',
    },
  }),
  stepsShape: (): ConceptProblem => ({
    message: {
      de: 'Ein Block «:::schritte» braucht genau ein Bild und darunter eine nummerierte Liste.',
      en: 'A “:::schritte” block needs exactly one picture and a numbered list below it.',
      fr: 'Un bloc « :::schritte » a besoin d’une seule image suivie d’une liste numérotée.',
    },
  }),
  flowShape: (): ConceptProblem => ({
    message: {
      de: 'Ein Block «:::ablauf» ist eine nummerierte Liste mit mindestens zwei Schritten. Die Antworten auf eine Frage stehen als Liste darunter: «- Ja: Was dann geschieht» führt zur Seite, und genau eine ohne Doppelpunkt, «- Nein», zum nächsten Schritt. Beim letzten Schritt führt jede Antwort zur Seite.',
      en: 'A “:::ablauf” block is a numbered list of at least two steps. The answers to a question are a list below it: “- Ja: What happens then” leads to the side, and exactly one without a colon, “- Nein”, to the next step. At the last step every answer leads to the side.',
      fr: 'Un bloc « :::ablauf » est une liste numérotée d’au moins deux étapes. Les réponses à une question forment une liste en dessous : « - Ja: Ce qui se passe » mène sur le côté, et une seule sans deux-points, « - Nein », à l’étape suivante. À la dernière étape, chaque réponse mène sur le côté.',
    },
  }),
  flowBack: (step: number): ConceptProblem => ({
    message: {
      de: `«{zurück ${step}}» führt nirgends hin. Es steht hinter einer Antwort und nennt die Nummer eines früheren Schritts, der selbst keine Frage ist.`,
      en: `“{zurück ${step}}” leads nowhere. It stands behind an answer and has the number of an earlier step that is not a question itself.`,
      fr: `« {zurück ${step}} » ne mène nulle part. Il se place après une réponse et donne le numéro d’une étape précédente qui n’est pas une question.`,
    },
  }),
  badMark: (mark: string): ConceptProblem => ({
    message: {
      de: `Die Markierung ${quoted(mark)} ist ungültig. Es sind Prozente des Bilds: {links,oben} oder {links,oben,Breite,Höhe}.`,
      en: `The mark ${quoted(mark)} is not valid. It is in percent of the picture: {left,top} or {left,top,width,height}.`,
      fr: `Le repère ${quoted(mark)} n’est pas valable. Il est en pour cent de l’image : {gauche,haut} ou {gauche,haut,largeur,hauteur}.`,
    },
  }),
  tooLong: (topic: string): ConceptProblem => ({
    message: {
      de: `Das Thema ${quoted(topic)} ist zu lang. Teile es auf.`,
      en: `The topic ${quoted(topic)} is too long. Split it up.`,
      fr: `Le thème ${quoted(topic)} est trop long. Divise-le.`,
    },
  }),
  questionHasAnswers: (key: string): ConceptProblem => ({
    message: {
      de: `Zur Frage ${quoted(`#${key}`)} gibt es Antworten, sie kann nicht gelöscht werden. Archiviere sie: «:::frage{#${key} archiviert}».`,
      en: `The question ${quoted(`#${key}`)} has answers and cannot be deleted. Archive it: “:::frage{#${key} archiviert}”.`,
      fr: `La question ${quoted(`#${key}`)} a des réponses et ne peut pas être supprimée. Archive-la : « :::frage{#${key} archiviert} ».`,
    },
  }),
  numberTaken: (key: string, number: number): ConceptProblem => ({
    message: {
      de: `Die Frage ${quoted(`#${key}`)} kann nicht die Nummer ${number} haben, eine andere Frage hat sie schon.`,
      en: `The question ${quoted(`#${key}`)} cannot have number ${number}, another question already has it.`,
      fr: `La question ${quoted(`#${key}`)} ne peut pas avoir le numéro ${number}, une autre l’a déjà.`,
    },
  }),
} as const;
