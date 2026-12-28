import { annotationIconSvg } from '@/features/map/utils/annotation-icon-svg';

it.each([
  'Tent',
  'Utensils',
  'Flag',
  'HelpCircle',
  'Recycle',
  'GlassWater',
  'Toilet',
  'Stage',
  'BriefcaseMedical',
])('draws the icon %s with its own shapes', (icon) => {
  expect(annotationIconSvg(icon)).toMatch(/^<(path|circle|rect|line) \w+="/);
  if (icon !== 'Flag') expect(annotationIconSvg(icon)).not.toBe(annotationIconSvg('Flag'));
});
