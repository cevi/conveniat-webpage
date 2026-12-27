/**
 * @jest-environment jsdom
 */
import { CardGrid } from '@/features/payload-cms/components/content-blocks/card-grid';
import type { Image } from '@/features/payload-cms/payload-types';
import { render, screen } from '@testing-library/react';

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));

const renderCard = (customImage: Image | string | null): HTMLElement => {
  const { container } = render(
    <CardGrid
      locale="de"
      cards={[
        {
          iconType: 'image',
          icon: 'tent',
          customImage,
          title: 'Mitmachen',
          description: 'Als Abteilung',
        },
      ]}
    />,
  );
  return container;
};

describe('a card set to show an image', () => {
  it('shows its icon while no image is picked, as in a draft', () => {
    const container = renderCard(null);

    expect(screen.getByText('Mitmachen')).toBeInTheDocument();
    expect(container.querySelector('svg.lucide-tent')).toBeInTheDocument();
  });

  it('shows its icon when the image was deleted and only its id is left', () => {
    const container = renderCard('6a0000000000000000000001');

    expect(container.querySelector('svg.lucide-tent')).toBeInTheDocument();
  });

  it('shows the image once there is one', () => {
    const container = renderCard({ url: '/api/images/file/zelt.png', alt_de: 'Ein Zelt' } as Image);

    expect(screen.getByAltText('Ein Zelt')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeInTheDocument();
  });
});
