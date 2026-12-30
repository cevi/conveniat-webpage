import { tiledArea, tileRange } from '@/features/map/api/camp-map-tiles';
import type { Resolution } from '@/features/map/picture/swiss-grid';
import { GRID_ORIGIN, gridSize, RESOLUTIONS, TILE_SIZE } from '@/features/map/picture/swiss-grid';
import type { Locale, StaticTranslationString } from '@/types/types';

/** Where the WMTS of the camp map is. */
export const WMTS_PATH = '/api/map/wmts';

/** The name of the layer in an address like `layers=WMTS|<url>|<name>` of map.geo.admin.ch. */
export const WMTS_LAYER = 'ch.conveniat27.lagerplatz';

const MATRIX_SET = 'ch.swisstopo.2056';
/** Meters per pixel to the scale of a map, with the pixel of 0.28 mm the standard counts with. */
const PIXEL_METERS = 0.000_28;

export const layerTitle: StaticTranslationString = {
  de: 'conveniat27 Lagerplatz',
  fr: 'Terrain de camp conveniat27',
  en: 'conveniat27 campsite',
};

export const layerAbstract: StaticTranslationString = {
  de: 'Die Orte und Bereiche auf dem Lagerplatz des conveniat27.',
  fr: 'Les lieux et les zones sur le terrain de camp de conveniat27.',
  en: 'The places and areas on the conveniat27 campsite.',
};

/** Stands for the version in the path of a tile: whatever the map shows now. */
export const LATEST = 'latest';

/** The path of a tile. */
export const tilePath = (
  locale: Locale,
  version: string,
  tile: { matrix: string; column: string; row: string },
): string => `${WMTS_PATH}/${locale}/${version}/${tile.matrix}/${tile.column}/${tile.row}.png`;

/** The zoom level with a name, if there is one. It is called after its meters per pixel. */
export const resolutionOf = (matrix: string): Resolution | undefined =>
  RESOLUTIONS.find((resolution) => String(resolution) === matrix);

const matrixLimits = (resolution: Resolution): string => {
  const { firstColumn, lastColumn, firstRow, lastRow } = tileRange(resolution);
  return `
          <TileMatrixLimits>
            <TileMatrix>${String(resolution)}</TileMatrix>
            <MinTileRow>${firstRow}</MinTileRow>
            <MaxTileRow>${lastRow}</MaxTileRow>
            <MinTileCol>${firstColumn}</MinTileCol>
            <MaxTileCol>${lastColumn}</MaxTileCol>
          </TileMatrixLimits>`;
};

const tileMatrix = (resolution: Resolution): string => {
  const { columns, rows } = gridSize(resolution);
  return `
      <TileMatrix>
        <ows:Identifier>${String(resolution)}</ows:Identifier>
        <ScaleDenominator>${resolution / PIXEL_METERS}</ScaleDenominator>
        <TopLeftCorner>${GRID_ORIGIN.join(' ')}</TopLeftCorner>
        <TileWidth>${TILE_SIZE}</TileWidth>
        <TileHeight>${TILE_SIZE}</TileHeight>
        <MatrixWidth>${columns}</MatrixWidth>
        <MatrixHeight>${rows}</MatrixHeight>
      </TileMatrix>`;
};

/** Describes the WMTS to a map that wants to show it. */
export const wmtsCapabilities = ({
  host,
  locale,
  version,
}: {
  /** the address of this deployment */
  host: string;
  locale: Locale;
  version: string;
}): string => {
  const { origin } = new URL(host);
  const { southWest, northEast } = tiledArea();
  const template = tilePath(locale, version, {
    matrix: '{TileMatrix}',
    column: '{TileCol}',
    row: '{TileRow}',
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.0.0">
  <ows:ServiceIdentification>
    <ows:Title>${layerTitle[locale]}</ows:Title>
    <ows:ServiceType>OGC WMTS</ows:ServiceType>
    <ows:ServiceTypeVersion>1.0.0</ows:ServiceTypeVersion>
  </ows:ServiceIdentification>
  <ows:ServiceProvider>
    <ows:ProviderName>conveniat27</ows:ProviderName>
    <ows:ProviderSite xlink:href="${origin}"/>
    <ows:ServiceContact/>
  </ows:ServiceProvider>
  <Contents>
    <Layer>
      <ows:Title>${layerTitle[locale]}</ows:Title>
      <ows:Abstract>${layerAbstract[locale]}</ows:Abstract>
      <ows:WGS84BoundingBox>
        <ows:LowerCorner>${southWest.join(' ')}</ows:LowerCorner>
        <ows:UpperCorner>${northEast.join(' ')}</ows:UpperCorner>
      </ows:WGS84BoundingBox>
      <ows:Identifier>${WMTS_LAYER}</ows:Identifier>
      <Style isDefault="true">
        <ows:Identifier>default</ows:Identifier>
      </Style>
      <Format>image/png</Format>
      <TileMatrixSetLink>
        <TileMatrixSet>${MATRIX_SET}</TileMatrixSet>
        <TileMatrixSetLimits>${RESOLUTIONS.map((resolution) => matrixLimits(resolution)).join('')}
        </TileMatrixSetLimits>
      </TileMatrixSetLink>
      <ResourceURL format="image/png" resourceType="tile" template="${origin}${template}"/>
    </Layer>
    <TileMatrixSet>
      <ows:Identifier>${MATRIX_SET}</ows:Identifier>
      <ows:SupportedCRS>urn:ogc:def:crs:EPSG::2056</ows:SupportedCRS>${RESOLUTIONS.map((resolution) => tileMatrix(resolution)).join('')}
    </TileMatrixSet>
  </Contents>
</Capabilities>
`;
};
