import { tiledArea } from '@/features/map/api/camp-map-tiles';
import { layerAbstract, layerTitle, WMTS_LAYER } from '@/features/map/api/wmts-capabilities';
import { toLv95 } from '@/features/map/picture/swiss-grid';
import type { Locale } from '@/types/types';

/** Where the WMS of the camp map is. */
export const WMS_PATH = '/api/map/wms';

/** The name of its layer, the same as in the WMTS. */
export const WMS_LAYER = WMTS_LAYER;

/** The largest picture, in pixels to a side. A screen with 4K needs 3840. */
export const MAX_PICTURE_SIDE = 4096;

/** Describes the WMS to a map that wants to show it, in version 1.3.0. */
export const wmsCapabilities = ({
  host,
  locale,
}: {
  /** the address of this deployment */
  host: string;
  locale: Locale;
}): string => {
  const { origin } = new URL(host);
  const { southWest, northEast } = tiledArea();
  const [west, south] = toLv95(southWest).map((meters) => Math.floor(meters));
  const [east, north] = toLv95(northEast).map((meters) => Math.ceil(meters));
  const address = `<DCPType><HTTP><Get><OnlineResource xlink:type="simple" xlink:href="${origin}${WMS_PATH}?"/></Get></HTTP></DCPType>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<WMS_Capabilities xmlns="http://www.opengis.net/wms" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.3.0">
  <Service>
    <Name>WMS</Name>
    <Title>${layerTitle[locale]}</Title>
    <Abstract>${layerAbstract[locale]}</Abstract>
    <OnlineResource xlink:type="simple" xlink:href="${origin}"/>
    <MaxWidth>${MAX_PICTURE_SIDE}</MaxWidth>
    <MaxHeight>${MAX_PICTURE_SIDE}</MaxHeight>
  </Service>
  <Capability>
    <Request>
      <GetCapabilities><Format>text/xml</Format>${address}</GetCapabilities>
      <GetMap><Format>image/png</Format>${address}</GetMap>
      <GetFeatureInfo><Format>application/json</Format>${address}</GetFeatureInfo>
    </Request>
    <Exception><Format>XML</Format></Exception>
    <Layer queryable="1">
      <Name>${WMS_LAYER}</Name>
      <Title>${layerTitle[locale]}</Title>
      <Abstract>${layerAbstract[locale]}</Abstract>
      <CRS>EPSG:2056</CRS>
      <EX_GeographicBoundingBox>
        <westBoundLongitude>${southWest[0]}</westBoundLongitude>
        <eastBoundLongitude>${northEast[0]}</eastBoundLongitude>
        <southBoundLatitude>${southWest[1]}</southBoundLatitude>
        <northBoundLatitude>${northEast[1]}</northBoundLatitude>
      </EX_GeographicBoundingBox>
      <BoundingBox CRS="EPSG:2056" minx="${west}" miny="${south}" maxx="${east}" maxy="${north}"/>
      <Attribution>
        <Title>conveniat27</Title>
        <OnlineResource xlink:type="simple" xlink:href="${origin}"/>
      </Attribution>
    </Layer>
  </Capability>
</WMS_Capabilities>
`;
};
