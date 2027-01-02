'use client';

import type { SmtpResult } from '@/features/payload-cms/payload-cms/components/smtp-results/types';
import { useSmtpTranslation } from '@/features/payload-cms/payload-cms/components/smtp-results/use-smtp-translation';
import type { StaticTranslationString } from '@/types/types';
import { toast, useAuth, useDocumentInfo, useFormFields, useTranslation } from '@payloadcms/ui';
import { RefreshCw } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const resendLabel: StaticTranslationString = {
  en: 'Send again',
  de: 'Erneut senden',
  fr: 'Renvoyer',
};
const resendingLabel: StaticTranslationString = {
  en: 'Sending…',
  de: 'Wird gesendet…',
  fr: 'Envoi…',
};

const queuedMessage: StaticTranslationString = {
  en: 'The mail server is not accepting mail right now. The email is queued and will be sent automatically.',
  de: 'Der Mailserver nimmt gerade keine E-Mails an. Die E-Mail ist in der Warteschlange und wird automatisch versendet.',
  fr: "Le serveur de messagerie n'accepte pas d'e-mails pour le moment. L'e-mail est en file d'attente et sera envoyé automatiquement.",
};

export interface ResendEmailButtonProperties {
  fullAdminGroupIds?: number[];
}

export const ResendEmailButton: React.FC<ResendEmailButtonProperties> = ({ fullAdminGroupIds }) => {
  const { id } = useDocumentInfo();
  const { user } = useAuth();
  const [isResending, setIsResending] = useState(false);
  const { t } = useTranslation();
  const { lang } = useSmtpTranslation();

  const { value: smtpResults } = useFormFields(
    ([fields]) => fields['smtpResults'] ?? { value: [] },
  ) as unknown as { value: SmtpResult[] | undefined };

  // Determine if we can resend based on the last SMTP result
  const lastResult =
    Array.isArray(smtpResults) && smtpResults.length > 0 ? smtpResults.at(-1) : undefined;

  // We only allow resend if it's a direct SMTP error (not a bounce report DSN)
  const canResend = lastResult?.success === false && lastResult.bounceReport !== true;

  // The resend endpoint only answers full admins. The billing team reads bill mails too, and
  // must not get a button that can only fail.
  const userGroups = user?.['groups'] as { id: number }[] | undefined;
  const userGroupIds = Array.isArray(userGroups) ? userGroups.map((g) => g.id) : [];
  const isFullAdmin =
    Array.isArray(fullAdminGroupIds) &&
    fullAdminGroupIds.some((groupId) => userGroupIds.includes(groupId));

  if (canResend !== true || !isFullAdmin) {
    return;
  }

  const handleResend = async (): Promise<void> => {
    if (id === undefined || id === '') return;

    try {
      setIsResending(true);
      const response = await fetch(`/api/outgoing-emails/${String(id)}/resend`, {
        method: 'POST',
      });

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        queued?: boolean;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? 'Failed to resend email');
      }

      if (data.success === true) {
        const successMessage = t('general:updatedSuccessfully');
        toast.success(
          typeof successMessage === 'string' && successMessage.length > 0
            ? successMessage
            : 'Email resent successfully',
        );
        // Reload page to show new status
        globalThis.location.reload();
      } else if (data.queued === true) {
        toast.info(queuedMessage[lang]);
      } else {
        toast.error(data.error ?? 'Failed to resend email');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unknown error occurred');
    } finally {
      setIsResending(false);
    }
  };

  const onClick = (): void => {
    void handleResend();
  };

  return (
    <div style={{ marginBottom: '1rem' }}>
      <button
        type="button"
        onClick={onClick}
        disabled={isResending}
        className="btn btn--style-primary btn--icon-style-without-border btn--size-small"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          width: '100%',
          justifyContent: 'center',
        }}
      >
        <RefreshCw size={16} className={isResending ? 'animate-spin' : ''} />
        {isResending ? resendingLabel[lang] : resendLabel[lang]}
      </button>
    </div>
  );
};
