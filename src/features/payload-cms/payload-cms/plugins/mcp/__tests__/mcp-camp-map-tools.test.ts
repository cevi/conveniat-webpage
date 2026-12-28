const renderCampMap = jest.fn();
jest.mock('@/features/map/api/render-camp-map', () => ({
  renderCampMap: (...input: unknown[]): unknown => renderCampMap(...input) as unknown,
}));

import {
  deletePlaceTool,
  renderMapTool,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-camp-map-tools';
import {
  mcpKeyIdOf,
  rememberKeyAccessSettings,
} from '@/features/payload-cms/payload-cms/plugins/mcp/mcp-key-context';
import type { MCPAccessSettings } from '@payloadcms/plugin-mcp';
import type { PayloadRequest } from 'payload';

const user = { id: 'u1' };
const update = jest.fn();
const count = jest.fn();

const requestWith = async (toggles: object = {}): Promise<PayloadRequest> => {
  const request = {
    user,
    context: {},
    payload: { update, count, logger: { error: jest.fn() } },
  } as unknown as PayloadRequest;
  await rememberKeyAccessSettings(request, () =>
    Promise.resolve({ id: 'key-1', user, ...toggles } as unknown as MCPAccessSettings),
  );
  return request;
};

const MAY_FIND = { campMapAnnotations: { find: true } };

beforeEach(() => {
  jest.clearAllMocks();
  count.mockResolvedValue({ totalDocs: 1 });
});

describe('deleteCampMapPlace', () => {
  it('moves the place to the trash with the rights of the key user, and names the key', async () => {
    update.mockResolvedValue({ title: 'Hauptbühne' });
    const answer = await deletePlaceTool.handler({ id: 'p1' }, await requestWith());

    expect(answer.content[0]?.text).toContain('Moved "Hauptbühne" (p1) to the trash');
    const [options] = update.mock.calls[0] as [{ context: PayloadRequest['context'] }];
    expect(options).toMatchObject({
      collection: 'camp-map-annotations',
      id: 'p1',
      data: { deletedAt: expect.any(String) as string },
      user,
      overrideAccess: false,
    });
    expect(mcpKeyIdOf(options)).toBe('key-1');
  });

  it('says so when the user may not delete it', async () => {
    update.mockRejectedValue(new Error('Forbidden'));
    const answer = await deletePlaceTool.handler({ id: 'p1' }, await requestWith());
    expect(answer.content[0]?.text).toBe('Error: p1 was not deleted. Forbidden');
  });

  it('takes one id and nothing broader', async () => {
    await deletePlaceTool.handler({ where: '{}' }, await requestWith());
    expect(update).not.toHaveBeenCalled();
  });
});

describe('renderCampMap', () => {
  it('answers with the picture and what is on it', async () => {
    renderCampMap.mockResolvedValue({
      jpeg: Buffer.from('jpeg'),
      width: 1024,
      height: 768,
      centre: [8.3, 46.5],
      zoom: 15,
      bearing: 53,
      missingFiles: 0,
      places: [
        {
          id: 'p1',
          title: 'WC',
          isArea: false,
          isProposed: false,
          isDrawn: false,
          at: { x: 1, y: 2 },
        },
        {
          id: 'new-1',
          title: 'Zelt',
          isArea: false,
          isProposed: true,
          isDrawn: true,
          at: { x: 3, y: 4 },
        },
      ],
    });
    const corners = [
      { longitude: 8.3, latitude: 46.5 },
      { longitude: 8.31, latitude: 46.5 },
      { longitude: 8.31, latitude: 46.51 },
    ];
    const { content } = await renderMapTool.handler(
      { proposed: [{ title: 'Wiese', polygonCoordinates: corners }] },
      await requestWith(MAY_FIND),
    );

    expect(content[0]).toStrictEqual({
      type: 'image',
      data: Buffer.from('jpeg').toString('base64'),
      mimeType: 'image/jpeg',
    });
    const text = content[1]?.text ?? '';
    expect(text.indexOf('NOT SAVED marker "Zelt" (new-1) at 3,4')).toBeLessThan(
      text.indexOf('marker "WC" (p1) at 1,2, not drawn'),
    );
    const [, options] = renderCampMap.mock.calls[0] as [unknown, { proposed: unknown[] }];
    expect(options.proposed).toStrictEqual([
      {
        title: 'Wiese',
        annotationType: 'polygon',
        positions: [
          [8.3, 46.5],
          [8.31, 46.5],
          [8.31, 46.51],
        ],
      },
    ]);
  });

  it('needs the key to be allowed to find places, and its user to read them', async () => {
    const refused = await renderMapTool.handler({}, await requestWith());
    expect(refused.content[0]?.text).toBe('Error: this key may not read camp-map-annotations.');

    count.mockRejectedValue(new Error('Forbidden'));
    const forbidden = await renderMapTool.handler({}, await requestWith(MAY_FIND));
    expect(forbidden.content[0]?.text).toBe('Error: Forbidden');
    expect(renderCampMap).not.toHaveBeenCalled();
  });
});
