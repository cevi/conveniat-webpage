/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type React from 'react';

let formFields: Record<string, { value: unknown }> = {};

jest.mock('@payloadcms/ui', () => ({
  Collapsible: ({
    header,
    children,
  }: {
    header: React.ReactNode;
    children: React.ReactNode;
  }): React.ReactNode => (
    <div>
      {header}
      {children}
    </div>
  ),
  CopyToClipboard: (): undefined => undefined,
  useConfig: (): unknown => ({
    config: { serverURL: 'https://cms.example', routes: { api: '/api' } },
  }),
  useFormFields: (selector: (context: [typeof formFields]) => unknown): unknown =>
    selector([formFields]),
  useTranslation: (): unknown => ({ i18n: { language: 'de' } }),
}));

import McpConnectorInstructions from '@/features/payload-cms/payload-cms/components/mcp-connector/mcp-connector-instructions';

describe('McpConnectorInstructions', () => {
  it('names the connector URL of this deployment and the tools the key offers', () => {
    formFields = {
      enableAPIKey: { value: true },
      'genericPage.update': { value: true },
      'genericPage.create': { value: false },
      'helperJobs.find': { value: true },
      'payload-mcp-tool.setPublishingStatus': { value: true },
    };
    render(<McpConnectorInstructions />);

    expect(screen.getByText('https://cms.example/api/mcp')).toBeInTheDocument();
    expect(
      screen.getByText('findHelperJobs, setPublishingStatus, updateGenericPage'),
    ).toBeInTheDocument();
  });

  it('says so while no capability is ticked', () => {
    formFields = { 'genericPage.update': { value: false } };
    render(<McpConnectorInstructions />);

    expect(screen.getByText('Keine. Hake mindestens eine Berechtigung an.')).toBeInTheDocument();
  });
});
