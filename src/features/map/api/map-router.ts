import { loadMapAnnotations } from '@/features/map/api/load-map-annotations';
import { createTRPCRouter, publicProcedure } from '@/trpc/init';
import { formatHexColor } from '@/utils/format-hex-color';
import config from '@payload-config';
import { getPayload } from 'payload';
import { z } from 'zod';

/**
 * TRPC router for map-related operations.
 *
 * Public: the camp map is for guests too, the same as the schedule it links to. A login-only
 * procedure answered a guest with a 401, which the client handles by sending them back to
 * `/entrypoint`, so opening the map, a schedule entry's mini map, or the offline download threw
 * a guest out of the app.
 */
export const mapRouter = createTRPCRouter({
  /**
   * The areas the camp map shows, without its markers and hidden areas.
   * Used by the mini map to show what is around a place. Takes the locale as input
   * rather than from the cookie, so the persisted query cache keeps one answer per language.
   */
  getAnnotations: publicProcedure
    .input(z.object({ locale: z.enum(['en', 'de', 'fr']) }))
    .query(async ({ input }) => {
      const payload = await getPayload({ config });

      const annotations = await payload.find({
        collection: 'camp-map-annotations',
        // filtered by the database, so markers and hidden areas take no place of the limit
        where: {
          annotationType: { equals: 'polygon' },
          hiddenOnDefaultMap: { not_equals: true },
        },
        limit: 1000,
        depth: 1,
        locale: input.locale,
        // an area nobody has translated yet keeps its German name, see `loadMapAnnotations`
        fallbackLocale: 'de',
      });

      // Transform to simplified frontend format
      const polygons = annotations.docs.map((document_) => {
        interface CoordinateObject {
          longitude?: number;
          latitude?: number;
          lng?: number;
          lat?: number;
        }

        const rawCoords = document_.polygonCoordinates as unknown as CoordinateObject[] | undefined;

        return {
          id: document_.id,
          title: document_.title,
          color: formatHexColor(document_.color) ?? '#47564c',
          coordinates:
            rawCoords
              ?.map((coord) => {
                const lng = coord.longitude ?? coord.lng;
                const lat = coord.latitude ?? coord.lat;
                return typeof lng === 'number' && typeof lat === 'number'
                  ? ([lng, lat] as [number, number])
                  : undefined;
              })
              .filter((c): c is [number, number] => c !== undefined) ?? [],
        };
      });

      return { polygons };
    }),

  /**
   * The places of the camp map, its markers and areas. The map reads them from this query
   * only, so the persisted copy shows them offline and the background refresh keeps them current.
   */
  getMapAnnotations: publicProcedure
    .input(
      z.object({
        locale: z.enum(['en', 'de', 'fr']),
      }),
    )
    .query(async ({ input }) => {
      const payload = await getPayload({ config });
      return loadMapAnnotations(payload, input.locale);
    }),
});
