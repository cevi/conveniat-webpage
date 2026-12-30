import { toGridPixel, toLv95, zoomOf } from '@/features/map/picture/swiss-grid';

it('finds the Swiss coordinates of the camp to about a meter', () => {
  const [east, north] = toLv95([8.301_55, 46.501_69]);
  // what the REFRAME service of swisstopo answers
  expect(Math.abs(east - 2_666_238.34)).toBeLessThan(1);
  expect(Math.abs(north - 1_150_405.85)).toBeLessThan(1);
});

it('counts the pixels from the top left corner of the grid', () => {
  const near = toGridPixel([8.301_55, 46.501_69], 0.5);
  const far = toGridPixel([8.301_55, 46.501_69], 5);
  expect(near.x / far.x).toBeCloseTo(10);
  expect(near.y / 512).toBeGreaterThan(0);
  // further north is further up
  expect(toGridPixel([8.301_55, 46.51], 5).y).toBeLessThan(far.y);
});

it('shows a place as large as the app at the same zoom level', () => {
  // MapLibre has 78271.5 m per pixel at zoom level 0 on the equator
  expect(zoomOf(1, 0)).toBeCloseTo(Math.log2(78_271.517));
  expect(zoomOf(0.5, 46.5)).toBeCloseTo(zoomOf(1, 46.5) + 1);
});
