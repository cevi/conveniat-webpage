// Tags a merged release pull request, then opens or updates the next one.
import { GitHub, Manifest } from 'release-please';
import { registerUniqueChangelog } from './unique-changelog.mjs';

registerUniqueChangelog();

const [owner, repo] = process.env.GITHUB_REPOSITORY.split('/');
const github = await GitHub.create({ owner, repo, token: process.env.RELEASE_PLEASE_TOKEN });
const loadManifest = () =>
  Manifest.fromManifest(
    github,
    github.repository.defaultBranch,
    'release-please-config.json',
    '.release-please-manifest.json',
  );

const releases = await (await loadManifest()).createReleases();
console.log(
  'Releases:',
  releases.filter(Boolean).map(({ tagName }) => tagName),
);

const pullRequests = await (await loadManifest()).createPullRequests();
console.log(
  'Pull requests:',
  pullRequests.filter(Boolean).map(({ number }) => number),
);
