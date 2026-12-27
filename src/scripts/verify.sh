#!/usr/bin/env bash
# Runs the local checks. All worktrees of a clone share one lock, so only one of them verifies at
# a time: each run takes several cores and gigabytes of memory.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

# macOS ships no flock; the checks run without the lock there.
if command -v flock >/dev/null; then
  exec 9>"$(git rev-parse --git-common-dir)/verify.lock"
  if ! flock --nonblock 9; then
    echo "Waiting for pnpm verify in another worktree to finish."
    flock 9
  fi
fi

pnpm prettier:changed
pnpm typecheck
pnpm lint:changed
pnpm test:changed
