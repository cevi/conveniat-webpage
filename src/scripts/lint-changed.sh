#!/usr/bin/env bash
# Lints the files this branch changes compared to dev, uncommitted and untracked ones included.
# CI lints the whole project: a changed type can cause an error in a file that is not in the diff.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

if ! base=$(git merge-base origin/dev HEAD 2>/dev/null); then
  echo "No common commit with origin/dev, linting the whole project."
  exec pnpm lint:check
fi

changed_files() {
  # Without a second commit, git diff compares the base with the working tree.
  git diff --name-only --no-renames --diff-filter=d -z "$base" -- "$@"
  git ls-files --others --exclude-standard -z -- "$@"
}

# These decide how every file is linted.
if ! git diff --quiet "$base" -- eslint.config.mjs tsconfig.json pnpm-lock.yaml; then
  echo "The lint setup or the dependencies changed, linting the whole project."
  exec pnpm lint:check
fi

changed_files '*.ts' '*.tsx' '*.cts' '*.mts' '*.js' '*.jsx' '*.mjs' |
  xargs -0 -r pnpm exec eslint -c eslint.config.mjs --no-warn-ignored
