import type { FeatureFlagName } from '@/lib/feature-flags';
import type { StaticTranslationString } from '@/types/types';

/** How the admin panel shows one feature flag. */
export interface FeatureFlagSwitch {
  name: FeatureFlagName;
  label: StaticTranslationString;
  /** what the app does while the switch is off; the confirmation repeats it */
  whenOff: StaticTranslationString;
  hint?: StaticTranslationString;
  /** the stored flag hides something, so the switch shows its opposite: on means visible */
  isInverted?: true;
  /** refines this flag and is shown only while it is on */
  parent?: FeatureFlagName;
  /** the section of the guide `feature-flags`, as the address names it behind `#thema-` */
  guide: string;
}

const ONLY_THE_MENU_ENTRY: StaticTranslationString = {
  de: 'Nur der Menüeintrag fehlt. Wer den Link kennt, öffnet die Seite weiterhin.',
  en: 'Only the menu entry is gone. Whoever knows the link can still open the page.',
  fr: 'Seule l’entrée du menu disparaît. Qui connaît le lien peut toujours ouvrir la page.',
};

const MISSING_IN_CONTACTS: StaticTranslationString = {
  de: 'Sie fehlen in der Kontaktliste.',
  en: 'They are missing from the contact list.',
  fr: 'Elles n’apparaissent pas dans la liste de contacts.',
};

/**
 * The flags without a switch. No page of the app belongs to `reservationsEnabled`. Every other
 * flag needs a switch in `FEATURE_FLAG_GROUPS`, or the tests fail.
 */
export const FEATURE_FLAGS_WITHOUT_SWITCH: readonly FeatureFlagName[] = ['reservationsEnabled'];

/** The switches of `/admin/globals/app-feature-flags`, in the order the page lists them. */
export const FEATURE_FLAG_GROUPS: {
  title: StaticTranslationString;
  switches: FeatureFlagSwitch[];
}[] = [
  {
    title: { de: 'Chat', en: 'Chat', fr: 'Chat' },
    switches: [
      {
        name: 'globalMessagingEnabled',
        label: { de: 'Nachrichten senden', en: 'Send messages', fr: 'Envoyer des messages' },
        whenOff: {
          de: 'Niemand kann im Chat schreiben, ausser im Chat eines Notfalls. Neue Beiträge und Kommentare im Forum gehen nicht mehr.',
          en: 'Nobody can write in a chat, except in the chat of an emergency. New forum posts and comments are refused.',
          fr: 'Personne ne peut écrire dans un chat, sauf dans celui d’une urgence. Les nouvelles publications et les commentaires du forum sont refusés.',
        },
        guide: 'chat--nachrichten-senden',
      },
      {
        name: 'createChatsEnabled',
        label: { de: 'Neue Chats eröffnen', en: 'Start new chats', fr: 'Ouvrir de nouveaux chats' },
        whenOff: {
          de: 'Der Knopf «Neuer Chat» fehlt. Der Chat eines Notfalls entsteht weiterhin.',
          en: 'The button for a new chat is gone. The chat of an emergency is still created.',
          fr: 'Le bouton pour un nouveau chat disparaît. Le chat d’une urgence est toujours créé.',
        },
        guide: 'chat--neue-chats-eroeffnen',
      },
      {
        name: 'restrictContactList',
        label: {
          de: 'Kontaktliste einschränken',
          en: 'Restrict the contact list',
          fr: 'Restreindre la liste de contacts',
        },
        whenOff: {
          de: 'Wer einen neuen Chat eröffnet, findet alle Personen.',
          en: 'Whoever starts a new chat finds everyone.',
          fr: 'Qui ouvre un nouveau chat trouve tout le monde.',
        },
        hint: {
          de: 'An: Man findet nur Personen aus dem eigenen Adressbuch und die Gruppen darunter. Der Helferpool sieht zusätzlich alle, die für einen Schichteinsatz angemeldet sind. Aus bestehenden Chats wird niemand entfernt.',
          en: 'On: one finds only the people in the own address book and the groups below. The Helferpool also sees everyone enrolled in a Schichteinsatz. Nobody is removed from an existing chat.',
          fr: 'Activé : on ne trouve que les personnes de son carnet d’adresses et les groupes ci-dessous. Le Helferpool voit aussi toutes les personnes inscrites à un Schichteinsatz. Personne n’est retiré d’un chat existant.',
        },
        guide: 'chat--kontaktliste-einschraenken',
      },
      {
        name: 'contactListIncludesHof',
        label: {
          de: 'Personen aus dem eigenen Hof',
          en: 'People from the own Hof',
          fr: 'Personnes du même Hof',
        },
        whenOff: MISSING_IN_CONTACTS,
        parent: 'restrictContactList',
        guide: 'chat--personen-aus-dem-eigenen-hof',
      },
      {
        name: 'contactListIncludesFunktionen',
        label: {
          de: 'Personen mit einer Funktion im Lager',
          en: 'People with a function in the camp',
          fr: 'Personnes avec une fonction au camp',
        },
        whenOff: MISSING_IN_CONTACTS,
        hint: {
          de: 'Alle mit einer Funktion aus «Funktionen und Adressbuch», zum Beispiel im Kernteam oder in einem Ressort.',
          en: 'Everyone with a function from “Funktionen und Adressbuch”, for example in the Kernteam or a Ressort.',
          fr: 'Toutes les personnes avec une fonction de « Funktionen und Adressbuch », par exemple au Kernteam ou dans un Ressort.',
        },
        parent: 'restrictContactList',
        guide: 'chat--personen-mit-einer-funktion-im-lager',
      },
      {
        name: 'contactListIncludesAvp',
        label: { de: 'AVP aller Höfe', en: 'AVP of every Hof', fr: 'AVP de tous les Höfe' },
        whenOff: {
          de: 'Die AVP anderer Höfe fehlen in der Kontaktliste.',
          en: 'The AVP of other Höfe are missing from the contact list.',
          fr: 'Les AVP des autres Höfe n’apparaissent pas dans la liste de contacts.',
        },
        parent: 'restrictContactList',
        guide: 'chat--avp-aller-hoefe',
      },
      {
        name: 'voiceCallsEnabled',
        label: {
          de: 'Anrufe in Einzelchats',
          en: 'Calls in one-to-one chats',
          fr: 'Appels dans les chats à deux',
        },
        whenOff: {
          de: 'Der Telefonhörer im Einzelchat fehlt.',
          en: 'The phone icon in a one-to-one chat is gone.',
          fr: 'L’icône de téléphone disparaît du chat à deux.',
        },
        hint: {
          de: 'Ein Prototyp. Der einzelne Chat braucht zusätzlich «Anrufe» in der Chat-Berechtigungsverwaltung.',
          en: 'A prototype. The single chat also needs “Calls” in the chat capability management.',
          fr: 'Un prototype. Le chat lui-même a aussi besoin de « Appels » dans la gestion des capacités de chat.',
        },
        guide: 'anrufe',
      },
    ],
  },
  {
    title: { de: 'Forum', en: 'Forum', fr: 'Forum' },
    switches: [
      {
        name: 'forumEnabled',
        label: { de: 'Forum', en: 'Forum', fr: 'Forum' },
        whenOff: {
          de: 'Es fehlt im Menü und auf der Karte. Neue Beiträge werden abgelehnt.',
          en: 'It is gone from the menu and the map. New posts are refused.',
          fr: 'Il disparaît du menu et de la carte. Les nouvelles publications sont refusées.',
        },
        guide: 'forum--forum',
      },
      {
        name: 'forumModerationRequired',
        label: {
          de: 'Neue Beiträge zuerst freigeben',
          en: 'Approve new posts first',
          fr: 'Approuver d’abord les publications',
        },
        whenOff: {
          de: 'Ein neuer Beitrag ist sofort für alle sichtbar, ausser sein Thema verlangt selbst eine Freigabe.',
          en: 'Everyone sees a new post at once, unless its topic asks for approval itself.',
          fr: 'Tout le monde voit tout de suite une nouvelle publication, sauf si son thème exige lui-même une approbation.',
        },
        hint: {
          de: 'An: Einen neuen Beitrag sehen nur die Person, die ihn geschrieben hat, das Kernteam des Themas und das Piket im Dienst, bis jemand ihn freigibt. Gilt für alle Themen. Kommentare und Beiträge des Kernteams gehen direkt hinaus.',
          en: 'On: until someone approves it, a new post is seen only by its author, the Kernteam of its topic and the piket on duty. Applies to every topic. Comments and posts by the Kernteam go out directly.',
          fr: 'Activé : jusqu’à son approbation, une nouvelle publication n’est visible que pour son auteur, le Kernteam du thème et le piquet de service. Vaut pour tous les thèmes. Les commentaires et les publications du Kernteam partent directement.',
        },
        guide: 'forum--neue-beitraege-zuerst-freigeben',
      },
    ],
  },
  {
    title: { de: 'Helfen und Bilder', en: 'Helping and photos', fr: 'Aide et photos' },
    switches: [
      {
        name: 'helperShiftsEnabled',
        label: { de: 'Schichteinsätze', en: 'Schichteinsätze', fr: 'Schichteinsätze' },
        whenOff: ONLY_THE_MENU_ENTRY,
        guide: 'menue--schichteinsaetze',
      },
      {
        name: 'hideFullHelperShifts',
        label: {
          de: 'Ausgebuchte Schichteinsätze zeigen',
          en: 'Show full Schichteinsätze',
          fr: 'Montrer les Schichteinsätze complets',
        },
        whenOff: {
          de: 'Nur wer angemeldet ist, sieht einen vollen Schichteinsatz.',
          en: 'Only those enrolled see a full Schichteinsatz.',
          fr: 'Seules les personnes inscrites voient un Schichteinsatz complet.',
        },
        isInverted: true,
        guide: 'menue--ausgebuchte-schichteinsaetze',
      },
      {
        name: 'imageUploadEnabled',
        label: { de: 'Bilder hochladen', en: 'Upload photos', fr: 'Envoyer des photos' },
        whenOff: ONLY_THE_MENU_ENTRY,
        guide: 'menue--bilder-hochladen',
      },
      {
        name: 'photoContestEnabled',
        label: { de: 'Foto-Wettbewerb', en: 'Photo contest', fr: 'Concours photo' },
        whenOff: ONLY_THE_MENU_ENTRY,
        guide: 'menue--foto-wettbewerb',
      },
    ],
  },
  {
    title: { de: 'Ganze App', en: 'Whole app', fr: 'Toute l’app' },
    switches: [
      {
        name: 'hideHofAndQuartier',
        label: {
          de: 'Hof und Quartier zeigen',
          en: 'Show Hof and Quartier',
          fr: 'Montrer le Hof et le Quartier',
        },
        whenOff: {
          de: 'Beides fehlt in Einstellungen, Kontaktliste, Programmfilter und Materialdepot.',
          en: 'Both are gone from the settings, the contact list, the programme filter and the material depot.',
          fr: 'Les deux disparaissent des réglages, de la liste de contacts, du filtre du programme et du dépôt de matériel.',
        },
        isInverted: true,
        guide: 'menue--hof-und-quartier',
      },
    ],
  },
  {
    title: { de: 'Notfall', en: 'Emergency', fr: 'Urgence' },
    switches: [
      {
        name: 'elsWebhookEnabled',
        label: {
          de: 'Alarme an das Einsatzleitsystem (ELS) senden',
          en: 'Send alarms to the Einsatzleitsystem (ELS)',
          fr: 'Envoyer les alertes au système de conduite des interventions (ELS)',
        },
        whenOff: {
          de: 'Die Einsatzzentrale erfährt von einem Alarm nur durch den Anruf und den Alarm in der App. Das ELS erhält keine Alarme und kein Lebenszeichen.',
          en: 'The Einsatzzentrale learns of an alarm only from the call and the alarm in the app. The ELS gets no alarms and no sign of life.',
          fr: 'La centrale d’intervention n’apprend une alerte que par l’appel et l’alerte dans l’app. L’ELS ne reçoit ni alertes ni signe de vie.',
        },
        hint: {
          de: 'Wirkt nur, wenn für diese Installation Adresse und Token des ELS hinterlegt sind.',
          en: 'Works only where this deployment has the address and the token of the ELS.',
          fr: 'N’agit que si l’adresse et le jeton de l’ELS sont configurés pour cette installation.',
        },
        guide: 'notfall--alarme-an-das-els',
      },
    ],
  },
];

const SWITCHES: ReadonlyMap<string, FeatureFlagSwitch> = new Map(
  FEATURE_FLAG_GROUPS.flatMap(({ switches }) => switches).map((entry) => [entry.name, entry]),
);

/** The switch of a flag; undefined for one the page does not show. */
export const findFeatureFlagSwitch = (name: string): FeatureFlagSwitch | undefined =>
  SWITCHES.get(name);

/** Turns a stored value into the state the switch shows, and back. */
export const toSwitchState = (name: FeatureFlagName, value: boolean): boolean =>
  SWITCHES.get(name)?.isInverted === true ? !value : value;
