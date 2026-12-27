# Sourced by the scripts that check only what this branch changes compared to dev, uncommitted and
# untracked files included. Defines `base`, empty without a common commit, and the functions below.
cd "$(git rev-parse --show-toplevel)"
base=$(git merge-base origin/dev HEAD 2>/dev/null) || base=""

# Prints the changed files that match the given pathspecs, separated by NUL.
changed_files() {
  # Without a second commit, git diff compares the base with the working tree.
  git diff --name-only --no-renames --diff-filter=d -z "$base" -- "$@"
  git ls-files --others --exclude-standard -z -- "$@"
}

# Succeeds when everything has to be checked: without a base, or when one of the given files, which
# decide the result for all others, changed.
needs_full_check() {
  if [ -z "$base" ]; then
    echo "No common commit with origin/dev, checking the whole project."
  elif ! git diff --quiet "$base" -- "$@"; then
    echo "The setup or the dependencies changed, checking the whole project."
  else
    return 1
  fi
}
