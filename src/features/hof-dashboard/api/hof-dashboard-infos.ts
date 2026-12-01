import type { HofDashboardDocument } from '@/features/hof-dashboard/api/hof-dashboard-data';
import type { HofDashboardArea, HofDashboardAreaInfo } from '@/features/hof-dashboard/constants';
import type { Document, HofDashboardSetting } from '@/features/payload-cms/payload-types';
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical';

/** Something the Höfe should know, with nothing to hand in. */
export interface HofDashboardInfo {
  id: string;
  area: HofDashboardArea;
  title: string;
  /** Read without opening the info. */
  summary: string | undefined;
  body: SerializedEditorState | undefined;
  documents: HofDashboardDocument[];
}

/** A document to download; none without a file behind it, which has nothing to download. */
export const toDashboardDocument = (
  document: string | Document | null | undefined,
  area: HofDashboardArea | null | undefined,
): HofDashboardDocument[] =>
  typeof document !== 'object' || document === null || typeof document.url !== 'string'
    ? []
    : [
        {
          id: document.id,
          title: document.title ?? document.filename ?? document.id,
          url: document.url,
          filesize: document.filesize ?? undefined,
          area: area ?? undefined,
          filename: document.filename ?? undefined,
          mimeType: document.mimeType ?? undefined,
          updatedAt: document.updatedAt,
          pdfThumbnailUrl: document.pdfThumbnailUrl ?? undefined,
        },
      ];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The text with every page it links to cut down to what its address is made of: Payload fills
 * in the whole page, and a Hof gets no content of pages it only has a link to.
 */
const withBareLinks = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((entry) => withBareLinks(entry));
  if (!isRecord(value)) return value;
  if (typeof value['relationTo'] === 'string' && isRecord(value['value'])) {
    const { id, url, seo } = value['value'];
    return {
      relationTo: value['relationTo'],
      value: {
        id,
        ...(typeof url === 'string' ? { url } : {}),
        ...(isRecord(seo) ? { seo: { urlSlug: seo['urlSlug'] } } : {}),
      },
    };
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, nested]) => [key, withBareLinks(nested)]),
  );
};

/** Whether a node of a text, or one inside it, says anything. */
const saysSomething = (node: unknown): boolean =>
  isRecord(node) &&
  ((typeof node['text'] === 'string' && node['text'].trim() !== '') ||
    (Array.isArray(node['children']) && node['children'].some((child) => saysSomething(child))));

/** The text of an info; an editor who empties the field leaves an empty paragraph behind. */
const bodyOf = (body: unknown): SerializedEditorState | undefined =>
  isRecord(body) && saysSomething(body['root'])
    ? (withBareLinks(body) as SerializedEditorState)
    : undefined;

/** The infos tab by tab, within one in the editors' order. */
export const toDashboardInfos = (
  infos: HofDashboardSetting['infos'],
  areas: readonly HofDashboardAreaInfo[],
): HofDashboardInfo[] =>
  areas.flatMap(({ id: area }) =>
    (infos ?? [])
      .filter((info) => info.area === area)
      .map((info) => ({
        id: info.id ?? info.title,
        area,
        title: info.title,
        summary:
          typeof info.summary === 'string' && info.summary.trim() !== '' ? info.summary : undefined,
        body: bodyOf(info.body),
        documents: (info.documents ?? []).flatMap((document) =>
          toDashboardDocument(document, area),
        ),
      })),
  );

/** The documents of the settings, and after them those only an info has. */
export const withInfoDocuments = (
  documents: readonly HofDashboardDocument[],
  infos: readonly HofDashboardInfo[],
): HofDashboardDocument[] => {
  const byId = new Map(documents.map((document) => [document.id, document]));
  for (const document of infos.flatMap((info) => info.documents)) {
    if (!byId.has(document.id)) byId.set(document.id, document);
  }
  return [...byId.values()];
};
