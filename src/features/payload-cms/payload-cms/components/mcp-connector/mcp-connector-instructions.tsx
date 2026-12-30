'use client';

import { getAdminLocale } from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import type { StaticTranslationString } from '@/types/types';
import {
  Collapsible,
  CopyToClipboard,
  TextInput,
  useConfig,
  useDocumentInfo,
  useFormFields,
  useTranslation,
} from '@payloadcms/ui';
import type React from 'react';
import { useState } from 'react';

/** Stands in for the key wherever it is not known. */
const KEY_PLACEHOLDER = '<API-Key>';

const OPERATION_PATH = /^(\w+)\.(find|create|update|delete)$/;
const TOOL_PATH = /^payload-mcp-tool\.(\w+)$/;

const titleText: StaticTranslationString = {
  de: 'Client verbinden',
  en: 'Connect a client',
  fr: 'Connecter un client',
};
const prepareText: StaticTranslationString = {
  de: 'Hake die Berechtigungen an, die der Client braucht, generiere oben einen API-Schlüssel, kopiere unten, was dein Client braucht, und speichere erst dann: Danach ist der Schlüssel nicht mehr sichtbar. Gib ihn nicht weiter: Wer ihn hat, handelt im Namen der Person, der er gehört.',
  en: 'Tick the capabilities the client needs, generate an API key above, copy what your client needs below and only then save: after that the key is no longer visible. Do not pass it on: whoever has it acts as the user it belongs to.',
  fr: 'Cochez les capacités dont le client a besoin, générez une clé API ci-dessus, copiez ci-dessous ce dont votre client a besoin et n’enregistrez qu’ensuite : la clé n’est alors plus visible. Ne la transmettez pas : qui la possède agit au nom de la personne à qui elle appartient.',
};
const urlLabel: StaticTranslationString = {
  de: 'Konnektor-URL',
  en: 'Connector URL',
  fr: 'URL du connecteur',
};
const headerLabel: StaticTranslationString = {
  de: 'Authorization-Header',
  en: 'Authorization header',
  fr: 'En-tête Authorization',
};
const toolsLabel: StaticTranslationString = { de: 'Tools', en: 'Tools', fr: 'Outils' };
const pasteLabel: StaticTranslationString = {
  de: 'API-Schlüssel einsetzen',
  en: 'Fill in the API key',
  fr: 'Insérer la clé API',
};
const pasteDescription: StaticTranslationString = {
  de: 'Ein gespeicherter Schlüssel ist nicht mehr sichtbar. Füge ihn hier ein, um Header und Befehl vollständig zu kopieren. Er wird nicht gespeichert.',
  en: 'A saved key is no longer visible. Paste it here to copy the header and the command in full. It is not saved.',
  fr: 'Une clé enregistrée n’est plus visible. Collez-la ici pour copier l’en-tête et la commande complets. Elle n’est pas enregistrée.',
};
const noToolsText: StaticTranslationString = {
  de: 'Keine. Hake mindestens eine Berechtigung an.',
  en: 'None. Tick at least one capability.',
  fr: 'Aucun. Cochez au moins une capacité.',
};
const reconnectText: StaticTranslationString = {
  de: 'Der Client liest die Tools beim Verbinden ein. Verbinde ihn neu, wenn du die Berechtigungen änderst.',
  en: 'The client reads the tools when it connects. Reconnect it after you change the capabilities.',
  fr: 'Le client lit les outils à la connexion. Reconnectez-le après avoir modifié les capacités.',
};

const examplesTitle: StaticTranslationString = {
  de: 'Beispiele: So schreibst du im Chat',
  en: 'Examples: what to write in the chat',
  fr: 'Exemples : comment écrire dans le chat',
};
const examplesNote: StaticTranslationString = {
  de: 'Seiten, Formulare und Helfende Jobs bleiben Entwürfe, bis jemand sie veröffentlicht. Auf der Lagerplatzkarte gilt jede Änderung sofort. Personendaten sieht der Client nicht.',
  en: 'Pages, forms and helper jobs stay drafts until somebody publishes them. On the camp map every change is live at once. The client sees no personal data.',
  fr: 'Les pages, les formulaires et les jobs de bénévoles restent des brouillons jusqu’à ce que quelqu’un les publie. Sur la carte du camp, chaque modification est visible tout de suite. Le client ne voit aucune donnée personnelle.',
};

const examples: { goal: StaticTranslationString; prompt: StaticTranslationString }[] = [
  {
    goal: { de: 'Prüfen, ob es klappt', en: 'Check that it works', fr: 'Vérifier que ça marche' },
    prompt: {
      de: '«Welche Helfenden Jobs gibt es? Ändere nichts.»',
      en: '“Which helper jobs are there? Do not change anything.”',
      fr: '« Quels jobs de bénévoles existe-t-il ? Ne change rien. »',
    },
  },
  {
    goal: { de: 'Neu anlegen', en: 'Create something', fr: 'Créer' },
    prompt: {
      de: '«Erstelle einen Helfenden-Job für den Aufbau, 12. bis 16. Juli, höchstens 10 Personen. Frag nach, wenn etwas fehlt.»',
      en: '“Create a helper job for the set-up, 12 to 16 July, at most 10 people. Ask me if something is missing.”',
      fr: '« Crée un job de bénévoles pour le montage, du 12 au 16 juillet, 10 personnes au maximum. Demande-moi s’il manque quelque chose. »',
    },
  },
  {
    goal: { de: 'Übersetzen', en: 'Translate', fr: 'Traduire' },
    prompt: {
      de: '«Übersetze den Job Küche: Zmorge vorbereiten auf Französisch. Lass es als Entwurf.»',
      en: '“Translate the job Kitchen: preparing breakfast into French. Leave it as a draft.”',
      fr: '« Traduis le job Cuisine : préparer le petit-déjeuner en allemand. Laisse-le en brouillon. »',
    },
  },
  {
    goal: { de: 'Karte ändern', en: 'Change the map', fr: 'Modifier la carte' },
    prompt: {
      de: '«Trinkwasser 3 steht 60 Meter weiter östlich. Zeig es mir zuerst auf der Karte.»',
      en: '“Drinking water 3 is 60 metres further east. Show it to me on the map first.”',
      fr: '« Eau potable 3 se trouve 60 mètres plus à l’est. Montre-le-moi d’abord sur la carte. »',
    },
  },
];

interface ClientInstructions {
  name: string;
  steps: Record<keyof StaticTranslationString, string[]>;
  /** what the client needs as text to copy, below the steps */
  snippet?: (url: string, headerValue: string) => string;
  isOpen?: boolean;
}

const clients: ClientInstructions[] = [
  {
    name: 'Claude',
    isOpen: true,
    steps: {
      de: [
        'Öffne claude.ai/customize/connectors, klicke auf «+ Add» und «Add custom connector».',
        'Trage die Konnektor-URL ein und klicke auf «Continue».',
        'Wähle bei «Sign-in method» «API key», füge den Schlüssel ein und wähle bei «Send as» «Authorization: Bearer».',
        'Klicke auf «Add». Schalte den Konnektor im Chat unter «+» und «Connectors» ein.',
      ],
      en: [
        'Open claude.ai/customize/connectors, click “+ Add” and “Add custom connector”.',
        'Enter the connector URL and click “Continue”.',
        'Choose “API key” as the “Sign-in method”, paste the key and choose “Authorization: Bearer” under “Send as”.',
        'Click “Add”. Switch the connector on in the chat under “+” and “Connectors”.',
      ],
      fr: [
        'Ouvrez claude.ai/customize/connectors, cliquez sur « + Add » puis « Add custom connector ».',
        'Saisissez l’URL du connecteur et cliquez sur « Continue ».',
        'Sous « Sign-in method », choisissez « API key », collez la clé et choisissez « Authorization: Bearer » sous « Send as ».',
        'Cliquez sur « Add ». Activez le connecteur dans le chat sous « + » et « Connectors ».',
      ],
    },
  },
  {
    name: 'ChatGPT',
    steps: {
      de: [
        'Das geht nur in der ChatGPT-App am Computer: Im Browser und auf dem Handy nimmt ChatGPT keinen API-Schlüssel an.',
        'Öffne die Datei .codex/config.toml in deinem Benutzerordner mit einem Texteditor, oder erstelle sie, und füge am Ende den Text unten ein. Der Schlüssel steht danach lesbar in dieser Datei.',
        'Starte die App neu. Im Chat zeigt /mcp, ob «cms» verbunden ist.',
      ],
      en: [
        'This only works in the ChatGPT app on a computer: in the browser and on the phone, ChatGPT takes no API key.',
        'Open the file .codex/config.toml in your user folder with a text editor, or create it, and paste the text below at the end. The key can then be read in that file.',
        'Restart the app. In the chat, /mcp shows whether “cms” is connected.',
      ],
      fr: [
        'Cela ne marche que dans l’app ChatGPT sur ordinateur : dans le navigateur et sur le téléphone, ChatGPT n’accepte pas de clé API.',
        'Ouvrez le fichier .codex/config.toml de votre dossier utilisateur avec un éditeur de texte, ou créez-le, et collez le texte ci-dessous à la fin. La clé est ensuite lisible dans ce fichier.',
        'Redémarrez l’app. Dans le chat, /mcp indique si « cms » est connecté.',
      ],
    },
    snippet: (url, headerValue) =>
      `[mcp_servers.cms]\nurl = "${url}"\nhttp_headers = { Authorization = "${headerValue}" }`,
  },
  {
    name: 'Gemini',
    steps: {
      de: [
        'Die Gemini-App nimmt in der Schweiz keine eigenen Server an. Installiere Antigravity, Googles Programm für den Computer (antigravity.google).',
        'Klicke unter «Plugins» > «Installed» bei «MCP Servers» auf «+» und «+ Custom». Fehlt der Abschnitt, stelle unter «Settings» > «General» das «Interface Layout» auf «Software Engineering».',
        'Trage die Konnektor-URL ein und klicke auf «Continue».',
        'Klicke unter «Other options» auf «+ Add extra header», trage den Header Authorization mit dem Wert von oben ein und klicke auf «Add».',
      ],
      en: [
        'The Gemini app takes no custom servers in Switzerland. Install Antigravity, Google’s program for the computer (antigravity.google).',
        'Under “Plugins” > “Installed”, click “+” and “+ Custom” at “MCP Servers”. If that section is missing, set the “Interface Layout” to “Software Engineering” under “Settings” > “General”.',
        'Enter the connector URL and click “Continue”.',
        'Under “Other options”, click “+ Add extra header”, enter the header Authorization with the value from above and click “Add”.',
      ],
      fr: [
        'L’app Gemini n’accepte pas de serveurs personnalisés en Suisse. Installez Antigravity, le programme de Google pour ordinateur (antigravity.google).',
        'Sous « Plugins » > « Installed », cliquez sur « + » puis « + Custom » à côté de « MCP Servers ». Si cette section manque, réglez « Interface Layout » sur « Software Engineering » sous « Settings » > « General ».',
        'Saisissez l’URL du connecteur et cliquez sur « Continue ».',
        'Sous « Other options », cliquez sur « + Add extra header », saisissez l’en-tête Authorization avec la valeur ci-dessus et cliquez sur « Add ».',
      ],
    },
  },
  {
    name: 'Claude Code',
    steps: {
      de: ['Kopiere diesen Befehl und führe ihn im Terminal aus:'],
      en: ['Copy this command and run it in a terminal:'],
      fr: ['Copiez cette commande et exécutez-la dans un terminal :'],
    },
    snippet: (url, headerValue) =>
      `claude mcp add --transport http cms ${url} --header "Authorization: ${headerValue}"`,
  },
];

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * The names of the tools a client gets with the ticked capabilities, as the MCP plugin builds
 * them: `genericPage.update` is the tool `updateGenericPage`.
 */
const toToolName = (path: string): string | undefined => {
  const operation = OPERATION_PATH.exec(path);
  if (operation) return `${operation[2] ?? ''}${capitalize(operation[1] ?? '')}`;
  return TOOL_PATH.exec(path)?.[1];
};

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <>
    <dt className="text-(--theme-elevation-500)">{label}</dt>
    <dd className="m-0 mb-2 min-w-0 break-words sm:mb-0">{children}</dd>
  </>
);

const Copyable: React.FC<{ value: string }> = ({ value }) => (
  <span className="flex items-start gap-2">
    <code className="min-w-0 break-all whitespace-pre-wrap">{value}</code>
    <CopyToClipboard value={value} />
  </span>
);

/**
 * Explains on an MCP API key how to enter it in each client and what to write in the chat, with the
 * connector URL of this deployment, the key as long as it is known, and the tools it currently offers.
 */
const McpConnectorInstructions: React.FC = () => {
  const { i18n } = useTranslation();
  const locale = getAdminLocale(i18n);
  const { config } = useConfig();
  const url = `${config.serverURL}${config.routes.api}/mcp`;
  // a string, so that the panel only renders again when the tools change
  const tools = useFormFields(([fields]) =>
    Object.entries(fields)
      .filter(([, field]) => field.value === true)
      .map(([path]) => toToolName(path))
      .filter((name) => name !== undefined)
      .toSorted((a, b) => a.localeCompare(b))
      .join(', '),
  );
  // the form holds the key only until it is first saved, afterwards Payload masks it
  const generatedKey = useFormFields(([fields]) => fields['apiKey']?.value);
  const { id } = useDocumentInfo();
  const [pastedKey, setPastedKey] = useState('');
  const knownKey =
    typeof generatedKey === 'string' && generatedKey !== '' ? generatedKey : pastedKey.trim();
  const headerValue = `Bearer ${knownKey === '' ? KEY_PLACEHOLDER : knownKey}`;

  return (
    <section className="field-type mt-8 mb-8">
      <h3 className="m-0 mb-2">{titleText[locale]}</h3>
      <p className="m-0 mb-4">{prepareText[locale]}</p>
      {id !== undefined && (
        <div className="mb-4">
          <TextInput
            path="mcpConnectorKey"
            label={pasteLabel[locale]}
            description={pasteDescription[locale]}
            value={pastedKey}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              setPastedKey(event.target.value);
            }}
            onKeyDown={(event) => {
              // the panel sits inside the document form, where Enter would save
              if (event.key === 'Enter') event.preventDefault();
            }}
          />
        </div>
      )}
      <dl className="m-0 mb-2 grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
        <Row label={urlLabel[locale]}>
          <Copyable value={url} />
        </Row>
        <Row label={headerLabel[locale]}>
          <Copyable value={headerValue} />
        </Row>
        <Row label={toolsLabel[locale]}>{tools === '' ? noToolsText[locale] : tools}</Row>
      </dl>
      <p className="m-0 mb-4 text-(--theme-elevation-500)">{reconnectText[locale]}</p>
      <div className="flex flex-col gap-3">
        <Collapsible header={examplesTitle[locale]}>
          <dl className="m-0 mb-2 grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
            {examples.map(({ goal, prompt }) => (
              <Row key={goal.en} label={goal[locale]}>
                {prompt[locale]}
              </Row>
            ))}
          </dl>
          <p className="m-0 text-(--theme-elevation-500)">{examplesNote[locale]}</p>
        </Collapsible>
        {clients.map(({ name, steps, snippet, isOpen }) => (
          <Collapsible key={name} header={name} initCollapsed={isOpen !== true}>
            <ol className="m-0 list-decimal pl-6">
              {steps[locale].map((step) => (
                <li key={step} className="mb-2">
                  {step}
                </li>
              ))}
            </ol>
            {snippet !== undefined && <Copyable value={snippet(url, headerValue)} />}
          </Collapsible>
        ))}
      </div>
    </section>
  );
};

export default McpConnectorInstructions;
