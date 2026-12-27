import { buildVisitorRows } from '@/features/visit-day/api/visit-day-export';

const answersOf = (values: Record<string, string>): { field: string; value: unknown }[] =>
  Object.entries(values).map(([field, value]) => ({ field, value }));

describe('buildVisitorRows', () => {
  it('gives every visitor the shared answers and only their own numbered ones', () => {
    const submissions = new Map([
      [
        'submission-1',
        {
          createdAt: '2026-11-02T08:00:00.000Z',
          answers: [
            { field: 'vorname', value: 'Lea' },
            { field: 'essen_1', value: 'Vegi' },
            { field: 'essen_2', value: 'Fleisch' },
            { field: 'allergien_2', value: 'Nüsse' },
          ],
        },
      ],
    ]);
    const visitors = [1, 2].map((personNumber) => ({
      id: `visitor-${personNumber}`,
      registrationNumber: '5321-B007',
      submissionId: 'submission-1',
      personNumber,
      hofId: 'hof-uster',
      date: '2027-07-28',
    }));

    const { columns, rows } = buildVisitorRows(
      visitors,
      submissions,
      new Map([['hof-uster', 'Cevi Uster']]),
    );

    expect(columns).toEqual([
      'Anmeldenummer',
      'Person',
      'Besucher-ID',
      'Besuchstag',
      'Hof',
      'Angemeldet am',
      'Formular-Eintrag',
      'vorname',
      'essen',
      'allergien',
    ]);
    expect(rows[0]).toMatchObject({
      Anmeldenummer: '5321-B007',
      Hof: 'Cevi Uster',
      Person: 1,
      vorname: 'Lea',
      essen: 'Vegi',
    });
    expect(rows[0]).not.toHaveProperty('allergien');
    expect(rows[1]).toMatchObject({
      'Besucher-ID': 'visitor-2',
      vorname: 'Lea',
      essen: 'Fleisch',
      allergien: 'Nüsse',
    });
  });

  it('names the Hof of a visitor without one', () => {
    const { rows } = buildVisitorRows(
      [
        {
          id: 'visitor-1',
          registrationNumber: 'EXT-B001',
          submissionId: 'submission-1',
          personNumber: 1,
          hofId: null,
          date: '2027-07-29',
        },
      ],
      new Map(),
      new Map(),
    );

    expect(rows[0]).toMatchObject({ Hof: 'Ohne Bezug zu einem Hof' });
  });

  it('lists registrations from before and after the children in the same columns', () => {
    const { columns, rows } = buildVisitorRows(
      [
        ['before', 1],
        ['before', 2],
        ['after', 1],
        ['after', 2],
      ].map(([submissionId, personNumber]) => ({
        id: `${String(submissionId)}-${String(personNumber)}`,
        registrationNumber: String(submissionId),
        submissionId: String(submissionId),
        personNumber: Number(personNumber),
        hofId: null,
        date: '2027-07-28',
      })),
      new Map([
        [
          'before',
          {
            createdAt: '2026-11-20T10:00:00.000Z',
            answers: answersOf({
              oev_abo_1: 'ga',
              essen_1: 'fleisch',
              anzahl_personen: '2',
              oev_abo_2: 'kein_abo',
              essen_2: 'vegi',
            }),
          },
        ],
        [
          'after',
          {
            createdAt: '2026-12-20T10:00:00.000Z',
            answers: answersOf({
              anzahl_personen: '1',
              anzahl_kinder: '1',
              oev_abo_1: 'goms',
              oev_abo_2: 'unter_6',
              essen_1: 'vegi',
              essen_2: 'fleisch',
            }),
          },
        ],
      ]),
      new Map(),
    );

    expect(columns.slice(7)).toEqual(['oev_abo', 'essen', 'anzahl_personen', 'anzahl_kinder']);
    expect(rows.map((row) => [row['oev_abo'], row['essen']])).toEqual([
      ['ga', 'fleisch'],
      ['kein_abo', 'vegi'],
      ['goms', 'vegi'],
      ['unter_6', 'fleisch'],
    ]);
  });
});
