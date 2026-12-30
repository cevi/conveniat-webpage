/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

let formFields: Record<string, { value: unknown }> = {};
let mockDocumentId: string | undefined;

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
  TextInput: ({
    label,
    value,
    onChange,
  }: {
    label: string;
    value: string;
    onChange: React.ChangeEventHandler<HTMLInputElement>;
  }): React.ReactNode => <input aria-label={label} value={value} onChange={onChange} />,
  useDocumentInfo: (): unknown => ({ id: mockDocumentId }),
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

  it('fills a freshly generated key into the header value and what the clients need to copy', () => {
    mockDocumentId = undefined;
    formFields = { apiKey: { value: 'new-key' } };
    render(<McpConnectorInstructions />);

    expect(screen.getByText('Bearer new-key')).toBeInTheDocument();
    expect(
      screen.getByText(
        'claude mcp add --transport http cms https://cms.example/api/mcp --header "Authorization: Bearer new-key"',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/^\[mcp_servers\.cms\]/, { selector: 'code' }).textContent).toBe(
      '[mcp_servers.cms]\nurl = "https://cms.example/api/mcp"\nhttp_headers = { Authorization = "Bearer new-key" }',
    );
    expect(screen.queryByLabelText('API-Schlüssel einsetzen')).not.toBeInTheDocument();
  });

  it('fills in the key pasted on a saved document, where Payload masks it', () => {
    mockDocumentId = 'saved';
    formFields = {};
    render(<McpConnectorInstructions />);
    expect(screen.getByText('Bearer <API-Key>')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('API-Schlüssel einsetzen'), {
      target: { value: ' pasted-key\n' },
    });

    expect(screen.getByText('Bearer pasted-key')).toBeInTheDocument();
  });
});
