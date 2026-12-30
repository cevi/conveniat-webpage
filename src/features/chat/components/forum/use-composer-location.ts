import { useState } from 'react';

export interface PickedLocation {
  longitude: number;
  latitude: number;
  annotationId?: string;
  label?: string;
}

/** The place the map handed over in the URL, see the map's `composerHrefFor`. */
const locationFromParameters = (parameters: URLSearchParams): PickedLocation | undefined => {
  const longitude = Number(parameters.get('lng'));
  const latitude = Number(parameters.get('lat'));
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || parameters.get('lng') === null) {
    return undefined;
  }
  const annotationId = parameters.get('annotation') ?? undefined;
  const label = parameters.get('label') ?? undefined;
  return {
    longitude,
    latitude,
    ...(annotationId === undefined ? {} : { annotationId }),
    ...(label === undefined ? {} : { label }),
  };
};

/**
 * The spot of the post that is being written: the one the address names, until it is changed.
 *
 * The composer stays mounted while the map is open to pick a spot, so the spot the picker hands
 * back in the address arrives as a change, not as a new page, and is taken then.
 */
export const useComposerLocation = (
  parameters: URLSearchParams,
): [PickedLocation | undefined, (location: PickedLocation | undefined) => void] => {
  const [location, setLocation] = useState(() => locationFromParameters(parameters));
  const spotParameters = ['lng', 'lat', 'annotation', 'label']
    .map((name) => parameters.get(name) ?? '')
    .join('|');
  const [handledSpot, setHandledSpot] = useState(spotParameters);
  if (handledSpot !== spotParameters) {
    setHandledSpot(spotParameters);
    const handedBack = locationFromParameters(parameters);
    if (handedBack !== undefined) setLocation(handedBack);
  }
  return [location, setLocation];
};

/** The location as `createForumPost` takes it, without the name shown on this page. */
export const toPostLocation = ({
  longitude,
  latitude,
  annotationId,
}: PickedLocation): Omit<PickedLocation, 'label'> => ({
  longitude,
  latitude,
  ...(annotationId === undefined ? {} : { annotationId }),
});
