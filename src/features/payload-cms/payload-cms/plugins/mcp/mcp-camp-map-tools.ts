import type {
  CampMapPicture,
  CampMapPictureOptions,
  ProposedPlace,
} from '@/features/map/api/render-camp-map';
import type { LocaleCode } from '@/features/payload-cms/payload-cms/locales';
import { enabledLocales, LOCALE } from '@/features/payload-cms/payload-cms/locales';
import {
  keyContextOf,
  keyMay,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import type { PayloadRequest } from 'payload';
// the zod the MCP plugin is built on, see `createPublishingTool`
import { z } from 'zod-v3';

/** The names the plugin derives the checkboxes on the key from. */
export const DELETE_PLACE_TOOL_NAME = 'deleteCampMapPlace';
export const RENDER_MAP_TOOL_NAME = 'renderCampMap';

const COLLECTION = 'camp-map-annotations';

/** Most places a picture may be asked for, and most changes it may propose. */
const MAX_PLACES = 50;
/** Most places the text next to the picture lists. */
const MAX_LISTED = 100;

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

interface ToolResponse {
  // the plugin types its answers as text only; the MCP SDK behind it takes images as well
  content: { type: 'text'; text: string }[];
}

interface McpTool {
  name: string;
  description: string;
  parameters: z.ZodRawShape;
  handler: (args: Record<string, unknown>, request: PayloadRequest) => Promise<ToolResponse>;
}

const reply = (...content: Content[]): ToolResponse => ({ content }) as ToolResponse;
const replyText = (text: string): ToolResponse => reply({ type: 'text', text });
const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const deleteParameters = {
  id: z.string().describe('ID of the place, as the find tool returns it.'),
};

/**
 * The MCP tool that deletes one place of the camp map, by moving it to the trash like the admin
 * panel does, where an editor can restore it.
 *
 * The plugin's own delete tool stays off: it deletes for good, all versions included, and takes a
 * `where` that can match the whole map. The key's user needs the right to delete places.
 */
export const deletePlaceTool: McpTool = {
  name: DELETE_PLACE_TOOL_NAME,
  description:
    'Delete one place or area from the camp map. It leaves the map in the app at once and goes ' +
    'to the trash of the admin panel, where an editor can restore it. Programme blocks, ' +
    'shifts and links that point to it lose their place; to only take it off the main map, set ' +
    '`hiddenOnDefaultMap` instead. Ask the user before every deletion.',
  parameters: deleteParameters,
  handler: async (args, request) => {
    const parsed = z.object(deleteParameters).safeParse(args);
    if (!parsed.success) return replyText(`Error: ${parsed.error.message}`);
    const { id } = parsed.data;
    const { payload, user } = request;

    try {
      // a local operation of its own: an MCP request may not write `deletedAt`
      const { title } = await payload.update({
        collection: COLLECTION,
        id,
        data: { deletedAt: new Date().toISOString() },
        depth: 0,
        user,
        overrideAccess: false,
        context: keyContextOf(request),
      });
      return replyText(`Moved "${title}" (${id}) to the trash. It is off the camp map now.`);
    } catch (error) {
      return replyText(`Error: ${id} was not deleted. ${messageOf(error)}`);
    }
  },
};

const position = z.object({
  longitude: z.number().min(-180).max(180),
  latitude: z.number().min(-85).max(85),
});

const renderParameters = {
  locale: z
    .enum(enabledLocales as [LocaleCode, ...LocaleCode[]])
    .default(LOCALE.DE)
    .describe('Language of the names.'),
  placeIds: z
    .array(z.string())
    .max(MAX_PLACES)
    .default([])
    .describe(
      'Fits the picture to these places. A place hidden on the main map is drawn when it is named here.',
    ),
  center: position
    .optional()
    .describe('Middle of the picture, instead of fitting it to places. Default: the whole camp.'),
  zoom: z
    .number()
    .min(8)
    .max(19)
    .optional()
    .describe('15 shows the whole camp, 17 single places, 19 single tents.'),
  background: z
    .enum(['map', 'aerial'])
    .default('map')
    .describe('The national map, or the aerial photo to line places up with the ground.'),
  proposed: z
    .array(
      z.object({
        id: z.string().optional().describe('The place to change; leave out for a new one.'),
        title: z.string().optional(),
        annotationType: z.enum(['marker', 'polygon']).optional(),
        geometry: position.optional().describe('Position of a marker.'),
        polygonCoordinates: z.array(position).max(500).optional().describe('Corners of an area.'),
        color: z
          .string()
          .regex(/^#?[\da-f]{6}$/i)
          .optional(),
        icon: z.string().optional(),
        importance: z.enum(['high', 'medium', 'low']).optional(),
      }),
    )
    .max(MAX_PLACES)
    .default([])
    .describe(
      'Changes to try out: drawn with a dashed line and not saved. Same fields as the create and ' +
        'update tools; what you leave out stays as it is.',
    ),
};

type RenderArguments = z.infer<z.ZodObject<typeof renderParameters>>;

const toProposedPlace = ({
  geometry,
  polygonCoordinates,
  ...place
}: RenderArguments['proposed'][number]): ProposedPlace => {
  const positions = place.annotationType === 'marker' ? undefined : polygonCoordinates;
  const corners = positions ?? (geometry === undefined ? undefined : [geometry]);
  return {
    ...place,
    positions: corners?.map(({ longitude, latitude }) => [longitude, latitude]),
    // corners make an area, whether or not the client says so
    annotationType: place.annotationType ?? (positions === undefined ? undefined : 'polygon'),
  };
};

const toPictureOptions = (args: RenderArguments): CampMapPictureOptions => ({
  locale: args.locale,
  background: args.background,
  placeIds: args.placeIds,
  proposed: args.proposed.map((place) => toProposedPlace(place)),
  centre: args.center === undefined ? undefined : [args.center.longitude, args.center.latitude],
  zoom: args.zoom,
});

const describePicture = ({
  centre: [longitude, latitude],
  zoom,
  width,
  height,
  places,
  missingTiles,
}: CampMapPicture): string =>
  [
    `Camp map, ${width}x${height} pixels, north up, centre ${longitude.toFixed(6)}, ` +
      `${latitude.toFixed(6)} (longitude, latitude), zoom ${zoom.toFixed(1)}. Every place is ` +
      'drawn; the app leaves out less important ones until the user zooms in. A name without ' +
      'room is missing in the picture. Background: swisstopo.',
    ...(missingTiles > 0
      ? [`${missingTiles} tiles of the background did not load and are grey.`]
      : []),
    `${places.length} places in the picture, with their position in pixels:`,
    ...places
      .toSorted((one, other) => Number(other.isProposed) - Number(one.isProposed))
      .slice(0, MAX_LISTED)
      .map(
        ({ id, title, isArea, isProposed, at }) =>
          `- ${isProposed ? 'NOT SAVED ' : ''}${isArea ? 'area' : 'marker'} "${title}" (${id}) at ${at.x},${at.y}`,
      ),
    ...(places.length > MAX_LISTED ? [`- and ${places.length - MAX_LISTED} more`] : []),
  ].join('\n');

/**
 * The MCP tool that shows the camp map as a picture, with changes nobody has saved yet. The camp
 * map has no drafts, so this is how a client sees a change before it is live.
 *
 * It reads what the key can find anyway, so the key needs `find` on the camp map as well.
 */
export const renderMapTool: McpTool = {
  name: RENDER_MAP_TOOL_NAME,
  description:
    'Get a picture of the camp map with its places, areas, icons, colours and names. Pass ' +
    '`proposed` to see a change before you save it, and call it again after saving to check the ' +
    'result. Close to what the app shows, though the app has its own background and is turned.',
  parameters: renderParameters,
  handler: async (args, request) => {
    const parsed = z.object(renderParameters).safeParse(args);
    if (!parsed.success) return replyText(`Error: ${parsed.error.message}`);
    if (!keyMay(request, 'find', COLLECTION)) {
      return replyText(`Error: this key may not read ${COLLECTION}.`);
    }
    const { payload, user } = request;
    try {
      // the picture itself is drawn from what the app shows everybody
      await payload.count({ collection: COLLECTION, user, overrideAccess: false });
      // loaded on use: the Payload config is read by scripts that never draw a map
      const { renderCampMap } = await import('@/features/map/api/render-camp-map');
      const picture = await renderCampMap(payload, toPictureOptions(parsed.data));
      return reply(
        { type: 'image', data: picture.jpeg.toString('base64'), mimeType: 'image/jpeg' },
        { type: 'text', text: describePicture(picture) },
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'UnknownPlaceError') {
        return replyText(`Error: there is no place ${error.message} on the camp map.`);
      }
      payload.logger.error({ err: error }, '[mcp] could not render the camp map');
      return replyText(`Error: ${messageOf(error)}`);
    }
  },
};
