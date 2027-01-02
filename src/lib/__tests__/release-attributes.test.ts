import { releaseAttributes } from '@/lib/release-attributes';

describe('releaseAttributes', () => {
  it('names the release, the commit and the ref under the standard keys', () => {
    expect(
      releaseAttributes({ version: '1.86.0', git: { branch: 'v1.86.0', hash: '15de2aee' } }),
    ).toStrictEqual({
      'service.version': '1.86.0',
      'vcs.ref.head.revision': '15de2aee',
      'vcs.ref.head.name': 'v1.86.0',
    });
  });

  it('leaves the ref off for a build from a detached checkout', () => {
    expect(
      releaseAttributes({ version: '1.86.0', git: { branch: 'detached', hash: '15de2aee' } }),
    ).toStrictEqual({ 'service.version': '1.86.0', 'vcs.ref.head.revision': '15de2aee' });
  });

  it('sends only the version when the build knew no commit', () => {
    expect(
      releaseAttributes({ version: '1.86.0', git: { branch: 'unknown', hash: 'unknown' } }),
    ).toStrictEqual({ 'service.version': '1.86.0' });
  });
});
