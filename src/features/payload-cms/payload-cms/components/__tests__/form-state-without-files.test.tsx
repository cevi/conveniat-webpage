import { withoutFiles } from '@/features/payload-cms/payload-cms/components/form-state-without-files';
import type { ServerFunctionClient } from 'payload';

jest.mock('@payloadcms/ui', () => ({}));

const photo = new File(['a photo'], 'zelt.jpg', { type: 'image/jpeg' });

describe('withoutFiles', () => {
  it('keeps the file in the browser and in the state the form goes on with', async () => {
    const send = jest.fn<Promise<unknown>, Parameters<ServerFunctionClient>>(() =>
      Promise.resolve({
        state: { alt_de: { value: 'Zelt', valid: true }, file: { value: { name: 'zelt.jpg' } } },
      }),
    );
    const formState = {
      alt_de: { value: 'Zelt' },
      file: { value: photo, initialValue: photo, valid: true },
    };

    const result = await withoutFiles(send as ServerFunctionClient)({
      name: 'form-state',
      args: { collectionSlug: 'images', formState },
    });

    expect(send.mock.calls[0]?.[0].args).toEqual({
      collectionSlug: 'images',
      formState: { alt_de: { value: 'Zelt' }, file: { value: { name: 'zelt.jpg' }, valid: true } },
    });
    expect(result).toEqual({
      state: {
        alt_de: { value: 'Zelt', valid: true },
        file: { value: photo, initialValue: photo },
      },
    });
    expect((result as { state: { file: { value: unknown } } }).state.file.value).toBe(photo);
    // the form still holds its own file
    expect(formState.file.value).toBe(photo);
  });

  it('passes a failed request on', async () => {
    const send = (() => Promise.resolve({ state: null })) as unknown as ServerFunctionClient;
    const args = { formState: { file: { value: photo } } };
    await expect(withoutFiles(send)({ name: 'form-state', args })).resolves.toEqual({
      state: null,
    });
  });

  it('leaves every other request alone', async () => {
    const send = jest.fn(() => Promise.resolve('ok'));
    const request = { name: 'table-state', args: { collectionSlug: 'images' } };
    await withoutFiles(send)(request);
    expect(send).toHaveBeenCalledWith(request);
  });
});
