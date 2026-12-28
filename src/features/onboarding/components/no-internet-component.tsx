import { Button } from '@/components/ui/buttons/button';
import type { Locale, StaticTranslationString } from '@/types/types';
import { CloudOff, WifiOff, type LucideIcon } from 'lucide-react';
import type React from 'react';

const noInternetTitle: StaticTranslationString = {
  de: 'Keine Internetverbindung',
  en: 'No Internet Connection',
  fr: 'Pas de connexion Internet',
};

const noInternetDescription: StaticTranslationString = {
  de: 'Du bist offline und hast noch keine Inhalte heruntergeladen. Bitte stelle eine Verbindung zum Internet her, um fortzufahren.',
  en: "You are offline and haven't downloaded any content yet. Please connect to the internet to proceed.",
  fr: 'Tu es hors ligne et tu n’as pas encore téléchargé de contenu. Connecte-toi à Internet pour continuer.',
};

const tryAgainButton: StaticTranslationString = {
  de: 'Seite neu laden',
  en: 'Reload Page',
  fr: 'Recharger la page',
};

const serverUnreachableTitle: StaticTranslationString = {
  de: 'Server nicht erreichbar',
  en: 'Server not reachable',
  fr: 'Serveur injoignable',
};

const serverUnreachableDescription: StaticTranslationString = {
  de: 'Der Server antwortet gerade nicht. Die App versucht es von selbst weiter, du musst nichts tun.',
  en: 'The server is not answering right now. The app keeps trying on its own, you do not have to do anything.',
  fr: 'Le serveur ne répond pas pour le moment. L’app réessaie toute seule, tu n’as rien à faire.',
};

const askAgainButton: StaticTranslationString = {
  de: 'Jetzt nochmals versuchen',
  en: 'Try again now',
  fr: 'Réessayer maintenant',
};

interface ConnectionProblemProperties {
  icon: LucideIcon;
  title: string;
  description: string;
  action: string;
  isBusy?: boolean;
  onAction: () => void;
}

const ConnectionProblem: React.FC<ConnectionProblemProperties> = ({
  icon: Icon,
  title,
  description,
  action,
  isBusy = false,
  onAction,
}) => (
  <div className="flex flex-col items-center gap-6 p-4 text-center">
    <div className="bg-quiet flex h-20 w-20 items-center justify-center rounded-full">
      <Icon className="h-10 w-10 text-green-500" aria-hidden="true" />
    </div>

    <div className="space-y-2">
      <h2 className="font-heading text-heading text-[17px] leading-snug font-bold">{title}</h2>
      <p className="text-[15px] leading-normal text-balance text-green-700">{description}</p>
    </div>

    <Button variant="primary" size="touch" className="w-full" onClick={onAction} disabled={isBusy}>
      {action}
    </Button>
  </div>
);

export const NoInternetComponent: React.FC<{ locale: Locale }> = ({ locale }) => (
  <ConnectionProblem
    icon={WifiOff}
    title={noInternetTitle[locale]}
    description={noInternetDescription[locale]}
    action={tryAgainButton[locale]}
    onAction={() => globalThis.location.reload()}
  />
);

/** The device is online but our server does not say who is logged in. */
export const ServerUnreachableComponent: React.FC<{
  locale: Locale;
  isAsking: boolean;
  onAskAgain: () => void;
}> = ({ locale, isAsking, onAskAgain }) => (
  <ConnectionProblem
    icon={CloudOff}
    title={serverUnreachableTitle[locale]}
    description={serverUnreachableDescription[locale]}
    action={askAgainButton[locale]}
    isBusy={isAsking}
    onAction={onAskAgain}
  />
);
