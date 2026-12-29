'use client';
import { useAdminChatManagement } from '@/features/chat/hooks/use-admin-chat-management';
import { DashboardStatCard } from '@/features/payload-cms/payload-cms/widgets/dashboard-stat-card';
import { TRPCProvider } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { useLocale } from '@payloadcms/ui';
import { ArrowRight } from 'lucide-react';

const title: StaticTranslationString = {
  en: 'Emergency Alerts',
  de: 'Notfall Alarme',
  fr: "Alertes d'urgence",
};

const actionButton: StaticTranslationString = {
  en: 'View',
  de: 'Ansehen',
  fr: 'Voir',
};

function OpenAlertCount(): React.ReactElement {
  const { code: locale } = useLocale();

  const { chats } = useAdminChatManagement({
    canHandle: false,
    showClosed: false,
    debouncedSearch: '',
    selectedChatId: undefined,
    locale,
  });

  const hasOpenAlerts = chats.length > 0;

  return (
    <DashboardStatCard
      title={title[locale as Locale]}
      stats={[{ value: chats.length, isAlert: hasOpenAlerts }]}
      isAlert={hasOpenAlerts}
      href="/admin/globals/alert-management"
      footer={
        // The whole card is the link now; the label stays as the hint of where it leads.
        <span className="inline-flex items-center gap-1 text-(--theme-elevation-600)">
          {actionButton[locale as Locale]}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </span>
      }
    />
  );
}

/** How many alerts are open, for the dashboard. */
export function EmergencyCounter(): React.ReactElement {
  return (
    <TRPCProvider>
      <OpenAlertCount />
    </TRPCProvider>
  );
}
