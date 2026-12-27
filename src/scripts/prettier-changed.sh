#!/usr/bin/env bash
# Checks the format of the files this branch changes compared to dev.
set -euo pipefail
source "$(dirname "$0")/changed-files.sh"

# Prettier's cache does not notice a new plugin version or Tailwind config, so this runs without it.
if needs_full_check .prettierrc.json .prettierignore src/app/tailwind.config.ts pnpm-lock.yaml; then
  exec pnpm exec prettier --config .prettierrc.json --check .
fi

# Prettier refuses a symbolic link that is named explicitly.
changed_files | while IFS= read -r -d '' file; do
  [ -L "$file" ] || printf '%s\0' "$file"
done | xargs -0 -r pnpm exec prettier --config .prettierrc.json --check --ignore-unknown
