#!/bin/sh
# Publish only the files produced by the build. No branch switch or force push.
set -eu
remote=${1:?Укажи имя git remote форка}
git remote get-url "$remote"
deno task build
deno task check

source=$(git rev-parse --short HEAD)
parent=$(git ls-remote --heads "$remote" refs/heads/gh-pages)
if [ -n "$parent" ]; then
  git fetch "$remote" refs/heads/gh-pages
  parent=$(git rev-parse FETCH_HEAD)
fi

# Use a private index so local edits and the staging area remain intact.
index=$(mktemp -d)
trap 'if [ -f "$index/build" ]; then unlink "$index/build"; fi; rmdir "$index"' EXIT
export GIT_DIR="$(git rev-parse --absolute-git-dir)"
export GIT_INDEX_FILE="$index/build"
export GIT_WORK_TREE="$PWD/dist"
cd dist
git read-tree --empty
git --literal-pathspecs add -f --pathspec-from-file=.files
tree=$(git write-tree)
if [ -n "$parent" ] && [ "$tree" = "$(git rev-parse "$parent^{tree}")" ]; then
  echo 'Эта сборка уже опубликована'
  exit 0
fi
set --
if [ -n "$parent" ]; then set -- -p "$parent"; fi
commit=$(git commit-tree "$tree" "$@" -m "Publish Rayon from $source")
git push "$remote" "$commit:refs/heads/gh-pages"
