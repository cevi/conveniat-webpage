'use client';

import { ReportDownloadCard } from '@/features/payload-cms/payload-cms/components/shared/report-download-card';
import type React from 'react';

/** Downloads the regional registration report (PDF) the weekly mail attaches. */
export const RegionReportDownloadButton: React.FC = () => (
  <ReportDownloadCard
    url="/api/confidential/billing/region-report-pdf"
    fallbackFilename="anmeldestand-regionen.pdf"
    title={{
      de: 'Bericht nach Regionen jetzt erstellen',
      en: 'Generate the report by region now',
      fr: 'Générer le rapport par région maintenant',
    }}
    description={{
      de: 'Erstellt denselben Anmeldestand nach Regionen (PDF), den der Wochenbericht per E-Mail verschickt — mit den Anmeldungen, der Teilnahmeprognose und der Standortbestimmung von jetzt. Der Bericht wird nur heruntergeladen.',
      en: 'Builds the same registration report by region (PDF) the weekly mail attaches, from the registrations, the forecast and the survey as they stand right now. It is only downloaded.',
      fr: "Génère le même rapport d'inscriptions par région (PDF) que celui joint à l'e-mail hebdomadaire, à partir des inscriptions, de l'estimation de participation et du sondage actuels. Il est uniquement téléchargé.",
    }}
    downloadLabel={{
      de: 'Bericht als PDF herunterladen',
      en: 'Download the report as PDF',
      fr: 'Télécharger le rapport en PDF',
    }}
    generatingLabel={{
      de: 'Bericht wird erstellt...',
      en: 'Generating the report...',
      fr: 'Génération du rapport...',
    }}
    errorMessage={{
      de: 'Der Bericht konnte nicht erstellt werden.',
      en: 'The report could not be generated.',
      fr: "Le rapport n'a pas pu être généré.",
    }}
  />
);

export default RegionReportDownloadButton;
