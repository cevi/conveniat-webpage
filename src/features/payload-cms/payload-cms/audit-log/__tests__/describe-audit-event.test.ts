jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

import { describeAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import type { AuditEvent } from '@/lib/prisma/client';

const context = {
  entities: [
    { type: 'collections' as const, slug: 'camp-map-annotations', label: 'Lagerplatzkarte' },
    { type: 'collections' as const, slug: 'users', label: 'Benutzer' },
    { type: 'globals' as const, slug: 'app-feature-flags', label: 'Feature-Flags' },
  ],
  userNames: new Map([['u2', 'Kim Beispiel']]),
  auditAddresses: new Map([['login-1', '85.214.132.117']]),
  adminRoute: '/admin',
  locale: 'de' as const,
};

const event = (more: Partial<AuditEvent>): AuditEvent => ({
  id: 'e1',
  createdAt: new Date('2026-12-27T12:00:00Z'),
  area: 'access',
  action: 'right-given',
  outcome: 'done',
  actorId: 'u1',
  actorName: 'Lea Muster',
  actorRoles: ['full-admin'],
  channel: 'admin',
  traceId: null,
  entity: 'collections/access-grants',
  targetId: '4087',
  targetName: 'Infrastruktur',
  details: {},
  ...more,
});

const mcpRequest = (operation: string, about: string): AuditEvent =>
  event({
    area: 'mcp',
    action: 'mcp-request',
    channel: 'mcp',
    entity: about,
    details: { operation, mcpKey: 'k1', mcpRequest: 'r1' },
  });

const loginEvent = (id: string): AuditEvent =>
  event({
    id,
    area: 'login',
    action: 'login',
    channel: 'login',
    entity: 'sessions',
    targetId: 's1',
    details: { login: { browser: 'Firefox', os: 'Windows', network: '85.214.132.0/24' } },
  });

describe('an entry in words', () => {
  it('says which right changed from what to what, and links to the group', () => {
    const details = { right: 'collections/camp-map-annotations', from: 'view', to: 'manage' };
    expect(describeAuditEvent(event({ details }), context)).toMatchObject({
      action: 'Recht vergeben',
      summary: 'Lagerplatzkarte: Ansehen → Verwalten',
      target: 'Infrastruktur',
      roles: 'Admin',
      href: '/admin/access-overview?tab=groups&group=4087',
    });
  });

  it('names the person an entry holds the id of', () => {
    const merged = event({
      action: 'users-merged',
      entity: 'collections/users',
      targetId: 'u2',
      targetName: null,
      details: { mergedUser: 'u9' },
    });
    expect(describeAuditEvent(merged, context)).toMatchObject({
      entity: 'Benutzer',
      target: 'Kim Beispiel',
      details: ['Aufgelöster Benutzer: u9'],
    });
  });

  it('names the feature flag that was switched, and links to the page', () => {
    const switched = event({
      area: 'content',
      action: 'switched-off',
      entity: 'globals/app-feature-flags',
      targetId: 'globalMessagingEnabled',
      targetName: null,
    });
    expect(describeAuditEvent(switched, context)).toMatchObject({
      action: 'Ausgeschaltet',
      entity: 'Feature-Flags',
      target: 'Nachrichten senden',
      href: '/admin/globals/app-feature-flags',
    });
  });

  it('says how many MCP requests had no valid key, and names nobody', () => {
    const refused = event({
      area: 'mcp',
      action: 'mcp-refused',
      actorId: null,
      actorName: '',
      actorRoles: [],
      channel: 'mcp',
      entity: 'mcp',
      targetId: null,
      targetName: null,
      details: { refused: { missing: 12, wrong: 300 } },
    });
    expect(describeAuditEvent(refused, context)).toMatchObject({
      person: '',
      channel: '',
      action: 'MCP-Anfragen abgelehnt',
      summary: '312 Anfragen',
      details: ['Mit falschem Schlüssel: 300', 'Ohne Schlüssel: 12'],
      entity: 'MCP-Server',
    });
  });

  it('says why a private chat was opened', () => {
    const opened = event({
      area: 'chat',
      action: 'private-chat-opened',
      entity: 'chats',
      targetId: 'c1',
      targetName: 'Anna Muster, Beat Beispiel',
      details: { reason: 'report', note: 'Beleidigung gemeldet' },
    });
    const described = describeAuditEvent(opened, context);
    expect(described).toMatchObject({
      area: 'Chats',
      action: 'Privater Chat geöffnet',
      entity: 'Chat',
      target: 'Anna Muster, Beat Beispiel',
      details: ['Grund: Meldung eines Mitglieds', 'Begründung: Beleidigung gemeldet'],
    });
    expect(described.href).toBeUndefined();
  });

  it.each([
    ['de', 'MCP-Anfrage', 'Werkzeuge aufgelistet', 'MCP-Server', 'MCP-Schlüssel: k1'],
    ['en', 'MCP request', 'Tools listed', 'MCP server', 'MCP key: k1'],
    ['fr', 'Requête MCP', 'Outils listés', 'Serveur MCP', 'Clé MCP: k1'],
  ] as const)('says in %s what an MCP client asked for', (locale, action, summary, entity, key) => {
    const listed = describeAuditEvent(mcpRequest('tools/list', 'mcp'), { ...context, locale });
    expect(listed).toMatchObject({ action, summary, entity, details: [key, `${action}: r1`] });
    const found = mcpRequest('findCampMapAnnotations', 'collections/camp-map-annotations');
    expect(describeAuditEvent(found, { ...context, locale })).toMatchObject({
      summary: 'findCampMapAnnotations',
      entity: 'Lagerplatzkarte',
    });
  });

  it('shows the full IP address of a login while it is kept, and the network after', () => {
    expect(describeAuditEvent(loginEvent('login-1'), context).details).toContain(
      'IP-Adresse: 85.214.132.117',
    );
    expect(describeAuditEvent(loginEvent('login-2'), context).details).toContain(
      'Netz der IP-Adresse: 85.214.132.0/24',
    );
  });

  it('says that the rules refused, how often, and where the request came from', () => {
    const refused = event({
      area: 'access',
      action: 'listed',
      outcome: 'denied',
      entity: 'collections/users',
      targetId: null,
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      details: {
        error: 'FORBIDDEN',
        attempts: 10,
        origin: { network: '203.0.113.0/24', userAgent: 'curl/8.0' },
      },
    });
    expect(describeAuditEvent(refused, context)).toMatchObject({
      action: 'Liste geöffnet (abgelehnt)',
      hasFailed: false,
      details: [
        'Fehler: FORBIDDEN',
        'Versuche in der Stunde: 10',
        'Netz der IP-Adresse: 203.0.113.0/24',
        'Browserkennung: curl/8.0',
        'Trace: 4bf92f3577b34da6a3ce929d0e0e4736',
      ],
    });
  });

  it('says how many people a list showed, of how many, and how it was filtered', () => {
    const listed = event({
      area: 'access',
      action: 'listed',
      entity: 'collections/users',
      targetId: null,
      details: {
        count: 2,
        total: 4000,
        ids: ['u2', 'u3'],
        fields: ['fullName'],
        filter: { fullName: { like: '#0123456789abcdef' } },
        page: 1,
        limit: 2,
      },
    });
    expect(describeAuditEvent(listed, context)).toMatchObject({
      summary: '2 Einträge',
      details: [
        'Gefiltert nach: fullName',
        'IDs: u2, u3',
        'Treffer insgesamt: 4000',
        'Filter: {"fullName":{"like":"#0123456789abcdef"}}',
        'Seite: 1',
        'Pro Seite: 2',
      ],
    });
  });

  it('names an admin page and counts one person in the singular', () => {
    const shown = event({
      area: 'login',
      action: 'listed',
      entity: 'admin/sessions',
      targetId: null,
      details: { count: 1, ids: ['u2'] },
    });
    expect(describeAuditEvent(shown, context)).toMatchObject({
      entity: 'Offene Admin-Logins',
      summary: '1 Eintrag',
    });
  });

  it('shows what it does not know as it is stored', () => {
    const unknown = event({ area: 'x', action: 'y', channel: 'z', entity: 'collections/gone' });
    expect(describeAuditEvent(unknown, context)).toMatchObject({
      area: 'x',
      action: 'y',
      channel: 'z',
      entity: 'collections/gone',
    });
  });
});
