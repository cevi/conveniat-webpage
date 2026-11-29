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

interface ClientInstructions {
  name: string;
  steps: Record<keyof StaticTranslationString, string[]>;
}

const clients: ClientInstructions[] = [
  {
    name: 'ChatGPT',
    steps: {
      de: [
        'Öffne chatgpt.com/plugins, klicke auf das Plus und füge einen benutzerdefinierten MCP-Server hinzu.',
        'Gib dem Konnektor einen Namen und trage die Konnektor-URL ein.',
        'Wähle bei der Authentifizierung den API-Schlüssel als Bearer-Token und füge ihn ein. Fehlt diese Option in deinem Konto, richte den Server in der ChatGPT-Desktop-App unter Einstellungen > MCP-Server als «Streamable HTTP» ein.',
        'Bestätige den Risikohinweis, erstelle das Plugin und füge es hinzu. Sobald «Verbunden» steht, müssen dort dieselben Tools wie hier erscheinen.',
        'Tippe im Chat @ und wähle den Konnektor aus.',
      ],
      en: [
        'Open chatgpt.com/plugins, click the plus and add a custom MCP server.',
        'Give the connector a name and enter the connector URL.',
        'For authentication, choose the API key as a bearer token and paste the key. If your account does not offer this, set the server up in the ChatGPT desktop app under Settings > MCP servers as “Streamable HTTP”.',
        'Confirm the risk warning, create the plugin and install it. Once it says connected, it must list the same tools as here.',
        'Type @ in the chat and select the connector.',
      ],
      fr: [
        'Ouvrez chatgpt.com/plugins, cliquez sur le plus et ajoutez un serveur MCP personnalisé.',
        'Donnez un nom au connecteur et saisissez l’URL du connecteur.',
        'Pour l’authentification, choisissez la clé API comme jeton Bearer et collez la clé. Si votre compte ne le propose pas, configurez le serveur dans l’app de bureau ChatGPT sous Paramètres > Serveurs MCP en « Streamable HTTP ».',
        'Confirmez l’avertissement, créez le plugin et ajoutez-le. Une fois connecté, il doit afficher les mêmes outils qu’ici.',
        'Tapez @ dans le chat et sélectionnez le connecteur.',
      ],
    },
  },
  {
    name: 'Claude',
    steps: {
      de: [
        'Öffne claude.ai/customize/connectors und füge einen benutzerdefinierten Connector hinzu.',
        'Gib ihm einen Namen und trage die Konnektor-URL ein.',
        'Wähle «Keine Anmeldung» und füge unter «Request-Header» den Header authorization mit dem Wert von oben hinzu. Fehlt dieser Abschnitt, ist er für dein Konto noch nicht freigeschaltet; nimm dann Claude Code.',
      ],
      en: [
        'Open claude.ai/customize/connectors and add a custom connector.',
        'Give it a name and enter the connector URL.',
        'Choose “No sign-in” and, under “Request headers”, add the header authorization with the value from above. If that section is missing, your account does not have it yet; use Claude Code instead.',
      ],
      fr: [
        'Ouvrez claude.ai/customize/connectors et ajoutez un connecteur personnalisé.',
        'Donnez-lui un nom et saisissez l’URL du connecteur.',
        'Choisissez « Pas de connexion » et ajoutez sous « En-têtes de requête » l’en-tête authorization avec la valeur ci-dessus. Si cette section manque, votre compte n’y a pas encore accès ; utilisez alors Claude Code.',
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
    <code className="min-w-0 break-all">{value}</code>
    <CopyToClipboard value={value} />
  </span>
);

/**
 * Explains on an MCP API key how to enter it in ChatGPT, Claude and Claude Code, with the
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
  const command = `claude mcp add --transport http cms ${url} --header "Authorization: ${headerValue}"`;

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
        {clients.map(({ name, steps }) => (
          <Collapsible key={name} header={name} initCollapsed>
            <ol className="m-0 list-decimal pl-6">
              {steps[locale].map((step) => (
                <li key={step} className="mb-2">
                  {step}
                </li>
              ))}
            </ol>
            {name === 'Claude Code' && <Copyable value={command} />}
          </Collapsible>
        ))}
      </div>
    </section>
  );
};

export default McpConnectorInstructions;
