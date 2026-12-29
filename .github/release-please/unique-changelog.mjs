import { registerChangelogNotes } from 'release-please';
import { DefaultChangelogNotes } from 'release-please/build/src/changelog-notes/default.js';

/**
 * Keeps one commit per message. GitHub writes the title of a pull request into its merge commit,
 * so a pull request whose title is also the title of its commit would be listed twice. Commits come
 * newest first, so the one that stays is the commit itself, not the merge commit.
 */
export const uniqueCommits = (commits) => [
  ...new Map(commits.map((commit) => [commit.message, commit])).values(),
];

/** Makes every changelog release-please writes list a message only once. */
export const registerUniqueChangelog = () => {
  registerChangelogNotes('default', (options) => {
    const notes = new DefaultChangelogNotes(options);
    return {
      buildNotes: (commits, buildOptions) => notes.buildNotes(uniqueCommits(commits), buildOptions),
    };
  });
};
