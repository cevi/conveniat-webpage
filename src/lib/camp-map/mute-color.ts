/**
 * A paler version of a colour, for a place that is only the ground behind another one.
 * @param hexColor `#rrggbb`
 * @param keep `saturation` is the part of its colour it keeps, down to 0 for its grey, and
 * `lightness` how far it goes towards white, up to 1
 */
export const muteColor = (
  hexColor: string,
  { saturation, lightness }: { saturation: number; lightness: number },
): string => {
  const value = Number.parseInt(hexColor.slice(1), 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  const [red = 0, green = 0, blue = 0] = channels;
  const grey = 0.299 * red + 0.587 * green + 0.114 * blue;
  return `#${channels
    .map((channel) => grey + (channel - grey) * saturation)
    .map((channel) => Math.round(channel + (255 - channel) * lightness))
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
};
