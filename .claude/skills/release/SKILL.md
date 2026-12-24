---
name: release
description: Suggests the next semantic version and writes CHANGELOG.md from the commits since the last release tag.
disable-model-invocation: true
arguments: version
argument-hint: "[version]"
allowed-tools: Bash("${CLAUDE_SKILL_DIR}/scripts/check.sh") Bash("${CLAUDE_SKILL_DIR}/../release-notes/commits.sh")
---

## Release check

!`"${CLAUDE_SKILL_DIR}/scripts/check.sh"`

## Commits

!`"${CLAUDE_SKILL_DIR}/../release-notes/commits.sh"`

## Steps

1. Continue only if the release check above says `check passed`. Otherwise report it and stop.
2. Use only the commits listed above. If none are listed, say there is nothing to release and stop.
3. Read [semver.md](semver.md) and choose the version with its rules. It says how to classify a commit
   message without prefixes, and which version to suggest when there is no tag.
   Requested version: "$version". If it is not empty, use it instead and say whether the rules give a
   different one. Stop if it is not `X.Y.Z` or not higher than the current version.
4. Read [changelog-template.md](changelog-template.md) and write `CHANGELOG.md` at the repository root
   in that format. If the file exists, add the new section above the older ones and keep them as they are.
5. Reply with the version and the reason for it. Do not commit, tag or push: the user decides that.
