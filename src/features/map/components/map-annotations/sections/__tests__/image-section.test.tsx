/**
 * @jest-environment jsdom
 */

import { AnnotationImagesSection } from '@/features/map/components/map-annotations/sections/image-section';
import type { Image } from '@/features/payload-cms/payload-types';
import { fireEvent, render, screen, within } from '@testing-library/react';

const image: Image = {
  id: 'image-1',
  alt_de: 'Hauptbühne',
  alt_en: 'Main stage',
  alt_fr: 'Scène principale',
  url: '/api/images/file/stage.jpg',
  width: 1600,
  height: 900,
  updatedAt: '2027-07-24T08:00:00.000Z',
  createdAt: '2027-07-24T08:00:00.000Z',
};

const preview = (): HTMLElement => screen.getByRole('button', { name: 'Bild öffnen: Hauptbühne' });
const picture = (container: HTMLElement): HTMLImageElement | null => container.querySelector('img');
const failedIcon = (container: HTMLElement): Element | null =>
  container.querySelector('svg.lucide-image-off');

describe('AnnotationImagesSection', () => {
  it('shows an icon in place of a preview that cannot be loaded', () => {
    render(<AnnotationImagesSection images={[image]} locale="de" />);
    expect(failedIcon(preview())).toBeNull();

    fireEvent.error(picture(preview()) as HTMLImageElement);

    expect(picture(preview())).toBeNull();
    expect(failedIcon(preview())).not.toBeNull();
  });

  it('never requests an image without a URL', () => {
    render(<AnnotationImagesSection images={[{ ...image, url: null }]} locale="de" />);
    expect(picture(preview())).toBeNull();
    expect(failedIcon(preview())).not.toBeNull();

    fireEvent.click(preview());

    const dialog = screen.getByRole('dialog', { name: 'Hauptbühne' });
    expect(picture(dialog)).toBeNull();
    expect(failedIcon(dialog)).not.toBeNull();
  });

  it.each([
    ['a tap', (dialog: HTMLElement): boolean => fireEvent.click(dialog)],
    [
      'the close button',
      (dialog: HTMLElement): boolean =>
        fireEvent.click(within(dialog).getByRole('button', { name: 'Bild schliessen' })),
    ],
    ['Escape', (dialog: HTMLElement): boolean => fireEvent.keyDown(dialog, { key: 'Escape' })],
  ])(
    'closes a full-screen image that failed with %s, and tries again when reopened',
    (_, close) => {
      render(<AnnotationImagesSection images={[image]} locale="de" />);
      fireEvent.click(preview());
      const dialog = screen.getByRole('dialog', { name: 'Hauptbühne' });
      fireEvent.error(picture(dialog) as HTMLImageElement);
      expect(failedIcon(dialog)).not.toBeNull();

      close(dialog);
      expect(screen.queryByRole('dialog')).toBeNull();

      fireEvent.click(preview());
      expect(picture(screen.getByRole('dialog'))).not.toBeNull();
    },
  );
});
