#!/usr/bin/env bash
# Runs the tests that import a file this branch changes compared to dev, directly or through other
# files. CI runs the whole suite.
set -euo pipefail
source "$(dirname "$0")/changed-files.sh"

# The Prisma client is generated from the schema and is not in git.
if needs_full_check jest.config.ts jest.setup.ts pnpm-lock.yaml prisma/schema; then
  exec pnpm test
fi

# A test can still mock a file that is gone, and no import leads from that file to the test.
if [ -n "$(git diff --name-only --no-renames --diff-filter=D "$base" -- src)" ]; then
  echo "A source file was deleted or moved, running every test."
  exec pnpm test
fi

# Tests that read the disk depend on files they do not import, so they run whenever a test does.
{
  changed_files
  git grep -lzE "from '(node:)?fs(/promises)?'" -- 'src/*.test.ts' 'src/*.test.tsx'
} | xargs -0 pnpm exec jest --findRelatedTests
