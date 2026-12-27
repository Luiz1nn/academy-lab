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
3. Choose the version with the version rules below. They say how to classify a commit message without
   prefixes, and which version to suggest when there is no tag.
   Requested version: "$version". If it is not empty, use it instead and say whether the rules give a
   different one. Stop if it is not `X.Y.Z` or not higher than the current version.
4. Write `CHANGELOG.md` at the repository root in the CHANGELOG.md format below. If the file exists, add the new section above the older ones and keep them as they are.
5. Reply with the version and the reason for it. Do not commit, tag or push: the user decides that.

## Version rules

Versions follow [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH`.

### Current version

The first tag in the list of release tags.

### Classify each commit

Judge what the change means to someone who uses the code. A `feat:` or `fix:` prefix is only a hint,
and many repositories have none.

| Level | Meaning | Example | Changelog section |
|---|---|---|---|
| major | Code that worked before can break: something is removed, renamed or behaves incompatibly | `Drop support for Node 20` | Breaking changes |
| minor | Something new to use, and old code still works | `Accept a list of files in the CLI` | Added |
| patch | A bug fix | `Handle an empty config file` | Fixed |
| patch | Anything else: performance, refactor, docs, tests, tooling | `Cache the parsed config` | Changed |

The first verb does not decide. `Add a check that rejects negative numbers` breaks callers, so it is
major. Removing a helper that no user can call is patch. When a message does not say enough, read the
commit with `git show <hash>`.

### Next version

- Take the highest level among the commits and bump the current version once: major gives `X+1.0.0`,
  minor gives `X.Y+1.0`, patch gives `X.Y.Z+1`.
- While the major is `0`, a major change bumps the minor.
- With no release tag, suggest `0.1.0`, whatever the commits are. Do not take it from `package.json`.

In the reason, name the level and the commits that set it.

## CHANGELOG.md format

```markdown
# Changelog

## <version> - <YYYY-MM-DD>

### Breaking changes

- <change> (<hash>)

### Added

- <change> (<hash>)

### Changed

- <change> (<hash>)

### Fixed

- <change> (<hash>)
```

- One bullet per commit, so each hash appears exactly once.
- The table in [Version rules](#version-rules) gives the section of each commit.
- Omit a section with no bullets.
- `# Changelog` appears only once, at the top of the file.
