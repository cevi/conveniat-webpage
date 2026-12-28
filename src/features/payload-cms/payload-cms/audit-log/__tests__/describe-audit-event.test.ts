jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

import { describeAuditEvent } from '@/features/payload-cms/payload-cms/audit-log/describe-audit-event';
import type { AuditEvent } from '@/lib/prisma/client';

const context = {
  entities: [
    { type: 'collections' as const, slug: 'camp-map-annotations', label: 'Lagerplatzkarte' },
    { type: 'collections' as const, slug: 'users', label: 'Benutzer' },
  ],
  userNames: new Map([['u2', 'Kim Beispiel']]),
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
  entity: 'collections/access-grants',
  targetId: '4087',
  targetName: 'Infrastruktur',
  details: {},
  ...more,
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
