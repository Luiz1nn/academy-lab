#!/bin/sh
# Prints the release tags in HEAD's history, then the commits that none of them contains.
# A release tag is vX.Y.Z: pre-releases (v1.3.0-rc1) and other names do not count.
# Takes no arguments, so allowing this exact command cannot be used to write a file.
set -eu
tags=$(git for-each-ref --merged HEAD --sort=-v:refname --format='%(refname)' refs/tags)
refs=$(printf '%s\n' "$tags" | grep -E '^refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$' || true)

echo "## Release tags (highest version first, empty if there are none)"
echo
echo "$refs" | sed 's#^refs/tags/##'
echo
echo "## Commits not in any of those tags"
echo
# Unquoted on purpose: one argument per tag, and ref names hold no spaces or globs.
git log --no-merges --format='%h %s' HEAD --not $refs --
