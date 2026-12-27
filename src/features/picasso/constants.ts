import type {
  BlockCategory,
  BlockStatus,
  CampDay,
  CampPhase,
  LocationCoordinates,
  PicassoBlock,
} from '@/features/picasso/types';

export const PHASE_META: Record<
  CampPhase,
  {
    label: string;
    shortLabel: string;
    color: string;
    badgeBg: string;
    badgeText: string;
    headerBg: string;
  }
> = {
  aufbau: {
    label: 'Aufbaulager',
    shortLabel: 'Aufbau',
    color: '#47564c',
    badgeBg: '#e1e6e2',
    badgeText: '#333c36',
    headerBg: '#47564c',
  },
  lager: {
    label: 'Hauptlager',
    shortLabel: 'Lager',
    color: '#c41333',
    badgeBg: '#ffe4e4',
    badgeText: '#9f1230',
    headerBg: '#c41333',
  },
  abbau: {
    label: 'Abbaulager',
    shortLabel: 'Abbau',
    color: '#323394',
    badgeBg: '#e1eafe',
    badgeText: '#1d1d49',
    headerBg: '#323394',
  },
};

export const CATEGORY_META: Record<BlockCategory, { label: string; defaultColor: string }> = {
  bau: { label: 'Bau & Infrastruktur', defaultColor: '#47564c' },
  programm: { label: 'Programm & Aktivität', defaultColor: '#c41333' },
  logistik: { label: 'Logistik & Transport', defaultColor: '#323394' },
  verpflegung: { label: 'Küche & Verpflegung', defaultColor: '#d97706' },
  sicherheit: { label: 'Sicherheit & Sanität', defaultColor: '#0284c7' },
  leitung: { label: 'Leitung & Briefing', defaultColor: '#6d28d9' },
  abbau: { label: 'Abbau & Rückbau', defaultColor: '#595961' },
  reserve: { label: 'Reserve / Schlechtwetter', defaultColor: '#0f766e' },
};

export const STATUS_META: Record<BlockStatus, { label: string; bg: string; text: string }> = {
  geplant: { label: 'Geplant', bg: '#e6e6e7', text: '#434347' },
  bestaetigt: { label: 'Bestätigt', bg: '#e1e6e2', text: '#333c36' },
  kritisch: { label: 'Kritisch / Offen', bg: '#ffe4e4', text: '#9f1230' },
  erledigt: { label: 'Erledigt', bg: '#e1eafe', text: '#323394' },
};

export const COLOR_SWATCHES: { name: string; hex: string }[] = [
  { name: 'conveniat Grün', hex: '#47564c' },
  { name: 'Cevi Rot', hex: '#c41333' },
  { name: 'Cevi Blau', hex: '#323394' },
  { name: 'Waldgrün', hex: '#5d6f63' },
  { name: 'Ocker / Küche', hex: '#d97706' },
  { name: 'Himmelblau', hex: '#0284c7' },
  { name: 'Violett', hex: '#6d28d9' },
  { name: 'Petrol', hex: '#0f766e' },
  { name: 'Schiefergrau', hex: '#595961' },
  { name: 'Bordeaux', hex: '#881330' },
];

export const COMMON_UNITS = [
  'Stk.',
  'Set',
  'm',
  'm²',
  'kg',
  'Liter',
  'Rolle',
  'Kiste',
  'Palette',
  'Fahrzeug',
  'Stunden',
];

/** Default Ulrichen / Ehemaliger Flugplatz / Obergoms (VS) coordinates matching conveniat27. */
export const ULRICHEN_CENTER: LocationCoordinates = {
  latitude: 46.5015,
  longitude: 8.3035,
};

/** Bounding box [west, south, east, north] for the Ulrichen / Obergoms valley. */
export const ULRICHEN_MAX_BOUNDS: [[number, number], [number, number]] = [
  [8.272, 46.484],
  [8.338, 46.519],
];

export type SwisstopoLayerKey = 'pixelkarte' | 'luftbild';

export const SWISSTOPO_TILE_URLS: Record<SwisstopoLayerKey, string> = {
  pixelkarte:
    'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
  luftbild:
    'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
};

export interface SamplePlanInput {
  name: string;
  location: string;
  description: string;
  startHour: number;
  endHour: number;
  defaultStaffPerBlock: number;
  days: CampDay[];
  blocks: Omit<PicassoBlock, 'id'>[];
}

export const createSamplePlanInput = (): SamplePlanInput => {
  const days: CampDay[] = [
    {
      id: 'day-aufbau-1',
      date: '2027-07-12',
      label: 'Aufbau Tag 1',
      phase: 'aufbau',
      notes: 'Anreise Kernteam & Vermessung',
    },
    {
      id: 'day-aufbau-2',
      date: '2027-07-13',
      label: 'Aufbau Tag 2',
      phase: 'aufbau',
      notes: 'Grosszelte & Infrastruktur',
    },
    {
      id: 'day-aufbau-3',
      date: '2027-07-14',
      label: 'Aufbau Tag 3',
      phase: 'aufbau',
      notes: 'Feinschliff & Sicherheitsabnahme',
    },
    {
      id: 'day-lager-1',
      date: '2027-07-24',
      label: 'Lager Tag 1',
      phase: 'lager',
      notes: 'Anreise Höfe & Eröffnung',
    },
    {
      id: 'day-lager-2',
      date: '2027-07-25',
      label: 'Lager Tag 2',
      phase: 'lager',
      notes: 'Hauptprogramm',
    },
    {
      id: 'day-abbau-1',
      date: '2027-08-04',
      label: 'Abbau Tag 1',
      phase: 'abbau',
      notes: 'Rückbau & Materialverlad',
    },
  ];

  const blocks: Omit<PicassoBlock, 'id'>[] = [
    {
      dayId: 'day-aufbau-1',
      title: 'Bezug Lagerplatz & Vermessung',
      description:
        'Ausstecken der Quartiere, Zeltplätze und Hauptachsen auf dem Flugplatz Ulrichen.',
      startTime: '08:00',
      endTime: '11:30',
      phase: 'aufbau',
      category: 'bau',
      color: '#47564c',
      requiredStaff: 8,
      responsiblePerson: 'Lukas Meier',
      location: 'Flugplatz Mitte / Sektor A',
      locationCoordinates: { latitude: 46.5021, longitude: 8.3038 },
      materials: [
        { id: 'm-1', name: 'Absperrband', quantity: 6, unit: 'Rolle' },
        { id: 'm-2', name: 'Holzpflöcke', quantity: 60, unit: 'Stk.' },
        { id: 'm-3', name: 'Messband 50m', quantity: 3, unit: 'Stk.' },
      ],
      status: 'bestaetigt',
    },
    {
      dayId: 'day-aufbau-1',
      title: 'Materialanlieferung & Depot einrichten',
      description: 'Entladen der LKWs, Einrichten Materiallager und Werkzeugausgabe.',
      startTime: '10:00',
      endTime: '13:00',
      phase: 'aufbau',
      category: 'logistik',
      color: '#323394',
      requiredStaff: 6,
      responsiblePerson: 'Fabian Keller',
      location: 'Nordisches Zentrum / Depot',
      locationCoordinates: { latitude: 46.5046, longitude: 8.3065 },
      materials: [
        { id: 'm-4', name: 'Palettenrolli', quantity: 2, unit: 'Stk.' },
        { id: 'm-5', name: 'Festbankgarnituren', quantity: 12, unit: 'Set' },
      ],
      status: 'bestaetigt',
    },
    {
      dayId: 'day-aufbau-1',
      title: 'Mittagessen Aufbauteam',
      description: 'Verpflegung für alle Helferinnen und Helfer auf dem Platz.',
      startTime: '12:00',
      endTime: '13:30',
      phase: 'aufbau',
      category: 'verpflegung',
      color: '#d97706',
      requiredStaff: 4,
      responsiblePerson: 'Sarah Brunner',
      location: 'Küchenzelt Ost',
      locationCoordinates: { latitude: 46.5008, longitude: 8.3079 },
      materials: [{ id: 'm-6', name: 'Gasbrenner & Pfannen', quantity: 2, unit: 'Set' }],
      status: 'bestaetigt',
    },
    {
      dayId: 'day-aufbau-1',
      title: 'Wasser- & Stromverteilung ziehen',
      description: 'Hauptleitungen zu Küche, Sanitäranlagen und Quartier-Verteilern verlegen.',
      startTime: '13:30',
      endTime: '17:30',
      phase: 'aufbau',
      category: 'bau',
      color: '#47564c',
      requiredStaff: 10,
      responsiblePerson: 'Marc Hofer',
      location: 'Gesamtes Lagerareal',
      locationCoordinates: { latitude: 46.5015, longitude: 8.3022 },
      materials: [
        { id: 'm-7', name: 'Kabelbrücke schwer', quantity: 18, unit: 'Stk.' },
        { id: 'm-8', name: 'CEE-Kabel 32A (25m)', quantity: 10, unit: 'Stk.' },
        { id: 'm-9', name: 'Trinkwasserschlauch', quantity: 200, unit: 'm' },
      ],
      status: 'kritisch',
      notes: 'Abnahme durch Elektriker am Folgetag um 09:00!',
    },
    {
      dayId: 'day-aufbau-2',
      title: 'Aufbau Grosszelt / Arena',
      description: 'Stellen des Hauptzelts inkl. Verankerung und Bühnenpodest.',
      startTime: '08:00',
      endTime: '12:00',
      phase: 'aufbau',
      category: 'bau',
      color: '#47564c',
      requiredStaff: 16,
      responsiblePerson: 'Lukas Meier',
      location: 'Flugplatz Piste Nord',
      locationCoordinates: { latitude: 46.5034, longitude: 8.3049 },
      materials: [
        { id: 'm-10', name: 'Grosszelt 15x30m', quantity: 1, unit: 'Set' },
        { id: 'm-11', name: 'Vorschlaghammer', quantity: 8, unit: 'Stk.' },
        { id: 'm-12', name: 'Spanngurten 5t', quantity: 24, unit: 'Stk.' },
      ],
      status: 'geplant',
    },
    {
      dayId: 'day-aufbau-2',
      title: 'Aufbau Sanitätsposten & Funkzentrale',
      description: 'Einrichten Sanitätszelt, Notfallzufahrt markieren, Funkkanäle testen.',
      startTime: '13:30',
      endTime: '16:30',
      phase: 'aufbau',
      category: 'sicherheit',
      color: '#0284c7',
      requiredStaff: 5,
      responsiblePerson: 'Nina Schmid',
      location: 'Zufahrt Ulrichen Dorf',
      locationCoordinates: { latitude: 46.5055, longitude: 8.3082 },
      materials: [
        { id: 'm-13', name: 'Funkgeräte inkl. Ladestation', quantity: 20, unit: 'Stk.' },
        { id: 'm-14', name: 'Sanitätskoffer komplett', quantity: 4, unit: 'Kiste' },
      ],
      status: 'bestaetigt',
    },
    {
      dayId: 'day-aufbau-3',
      title: 'Sicherheitsabnahme & Ressort-Briefing',
      description: 'Begehung mit Feuerwehr/Gemeinde und finales Briefing aller Ressortleitungen.',
      startTime: '09:00',
      endTime: '11:30',
      phase: 'aufbau',
      category: 'leitung',
      color: '#6d28d9',
      requiredStaff: 6,
      responsiblePerson: 'Anna Frei',
      location: 'Kommandozelt / Nordisches Zentrum',
      locationCoordinates: { latitude: 46.5041, longitude: 8.3059 },
      materials: [{ id: 'm-15', name: 'Checklisten & Lagepläne A1', quantity: 15, unit: 'Stk.' }],
      status: 'bestaetigt',
    },
    {
      dayId: 'day-lager-1',
      title: 'Anreise Höfe & Empfang Bahnhof Ulrichen',
      description: 'Lotsendienst ab Bahnhof Ulrichen, Gepäckshuttle und Zuweisung der Hofplätze.',
      startTime: '09:30',
      endTime: '14:00',
      phase: 'lager',
      category: 'logistik',
      color: '#323394',
      requiredStaff: 14,
      responsiblePerson: 'Fabian Keller',
      location: 'Bahnhof Ulrichen & Lagerzufahrt',
      locationCoordinates: { latitude: 46.5066, longitude: 8.3095 },
      materials: [
        { id: 'm-16', name: 'Leuchtwesten', quantity: 20, unit: 'Stk.' },
        { id: 'm-17', name: 'Lieferwagen Shuttle', quantity: 2, unit: 'Fahrzeug' },
      ],
      status: 'bestaetigt',
    },
    {
      dayId: 'day-lager-1',
      title: 'Eröffnungsfeier conveniat27',
      description: 'Gemeinsamer Lagerstart aller Abteilungen auf der Hauptbühne.',
      startTime: '19:30',
      endTime: '21:30',
      phase: 'lager',
      category: 'programm',
      color: '#c41333',
      requiredStaff: 12,
      responsiblePerson: 'Anna Frei',
      location: 'Hauptarena Flugplatz',
      locationCoordinates: { latitude: 46.5028, longitude: 8.3042 },
      materials: [
        { id: 'm-18', name: 'PA-Anlage & Funkmikrofone', quantity: 1, unit: 'Set' },
        { id: 'm-19', name: 'Scheinwerfer-Set', quantity: 2, unit: 'Set' },
      ],
      status: 'bestaetigt',
    },
    {
      dayId: 'day-lager-2',
      title: 'Goms-Geländespiel',
      description: 'Grosses Geländespiel über das ganze Flugplatzareal mit 12 Posten.',
      startTime: '09:00',
      endTime: '12:00',
      phase: 'lager',
      category: 'programm',
      color: '#c41333',
      requiredStaff: 20,
      responsiblePerson: 'Timo Weber',
      location: 'Flugplatz Süd / Rotten',
      locationCoordinates: { latitude: 46.4986, longitude: 8.2994 },
      materials: [
        { id: 'm-20', name: 'Postenkisten Spielmaterial', quantity: 12, unit: 'Kiste' },
        { id: 'm-21', name: 'Absperrband', quantity: 4, unit: 'Rolle' },
      ],
      status: 'geplant',
    },
    {
      dayId: 'day-abbau-1',
      title: 'Rückbau Zelte & Infrastruktur',
      description: 'Abbau Grosszelte, Aufrollen der Leitungen, Reinigung und Materialrückgabe.',
      startTime: '08:00',
      endTime: '15:30',
      phase: 'abbau',
      category: 'abbau',
      color: '#595961',
      requiredStaff: 18,
      responsiblePerson: 'Lukas Meier',
      location: 'Gesamtes Lagerareal Ulrichen',
      locationCoordinates: { latitude: 46.5019, longitude: 8.3036 },
      materials: [
        { id: 'm-22', name: 'Palettenrolli', quantity: 2, unit: 'Stk.' },
        { id: 'm-23', name: 'Kabeltrommel leer', quantity: 12, unit: 'Stk.' },
      ],
      status: 'geplant',
    },
  ];

  return {
    name: 'conveniat27 – Aufbau, Lager & Abbau',
    location: 'Ulrichen / Obergoms (VS)',
    description:
      'Ressort- und Einsatzplanung (Picasso) inkl. Personalbedarf, Material und Lagerkarte.',
    startHour: 7,
    endHour: 22,
    defaultStaffPerBlock: 4,
    days,
    blocks,
  };
};
