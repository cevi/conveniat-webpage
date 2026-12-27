#!/usr/bin/env bash
# Lints the files this branch changes compared to dev.
# CI lints the whole project: a changed type can cause an error in a file that is not in the diff.
set -euo pipefail
source "$(dirname "$0")/changed-files.sh"

if needs_full_check eslint.config.mjs tsconfig.json pnpm-lock.yaml; then
  exec pnpm lint:check
fi

changed_files '*.ts' '*.tsx' '*.cts' '*.mts' '*.js' '*.jsx' '*.mjs' |
  xargs -0 -r pnpm exec eslint -c eslint.config.mjs --no-warn-ignored
