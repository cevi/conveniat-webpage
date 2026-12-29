/**
 * @jest-environment jsdom
 */
import type { BillingAdminDocumentKey } from '@/features/billing/admin-documents';
import { BillingPipelineStep } from '@/features/billing/components/billing-pipeline-step';
import type { BillingJobView } from '@/features/billing/hooks/use-billing-jobs';
import { fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@payloadcms/ui', () => ({
  Button: ({ children }: { children: React.ReactNode }): React.ReactElement => (
    <button type="button">{children}</button>
  ),
  Pill: ({ children }: { children: React.ReactNode }): React.ReactElement => (
    <span>{children}</span>
  ),
}));

const job = {
  id: 'job',
  status: 'completed',
  updatedAt: '2026-12-29T08:00:00.000Z',
  summary: { errors: ['Sitzung abgelaufen'], relatedDocuments: ['registrationManagement'] },
} as unknown as BillingJobView;

const renderWithOpenErrors = (availableDocuments: BillingAdminDocumentKey[]): void => {
  render(
    <BillingPipelineStep
      actionLabel="Versenden"
      availableDocuments={availableDocuments}
      blockedReason={undefined}
      counterLabels={[]}
      hint=""
      Icon={() => <svg />}
      isBusy={false}
      isCancelling={false}
      isPending={false}
      isStarting={false}
      job={job}
      locale="de"
      onCancel={jest.fn()}
      onStart={jest.fn()}
      retryLabel="Erneut versenden"
      stepNumber={3}
      title="Mails"
    />,
  );
  fireEvent.click(screen.getByText(/Fehler ansehen/));
};

describe('BillingPipelineStep', () => {
  it('links a settings page neither on the step nor in the errors when it cannot be opened', () => {
    renderWithOpenErrors(['billSettings', 'hoefe']);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText('Cevi.DB-Sitzung öffnen')).not.toBeInTheDocument();
  });

  it('links it in both places when it can be opened', () => {
    renderWithOpenErrors(['registrationManagement']);
    expect(screen.getAllByText('Cevi.DB-Sitzung öffnen')).toHaveLength(2);
  });
});
