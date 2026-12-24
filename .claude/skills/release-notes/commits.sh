#!/bin/sh
# Prints the tags in HEAD's history, then the commits that none of them contains.
# Takes no arguments, so allowing this exact command cannot be used to write a file.
set -eu
refs=$(git for-each-ref --merged HEAD --sort=-creatordate --format='%(refname)' refs/tags)

echo "## Tags already released (newest first, empty if there are none)"
echo
echo "$refs" | sed 's#^refs/tags/##'
echo
echo "## Commits not in any of those tags"
echo
# Unquoted on purpose: one argument per tag, and ref names hold no spaces or globs.
git log --no-merges --format='%h %s' HEAD --not $refs --
