---
name: release-notes
description: Drafts release notes in the chat from the commits since the last tag, without changing files. Use when the user asks to prepare a release, draft release notes, or list what changed since the last release.
allowed-tools: Bash(git log *) Bash(git tag --merged *)
---

## Tags already released (newest first, empty if there are none)

!`git tag --merged HEAD --sort=-creatordate`

## Commits not in any tag

!`git log --no-merges --format='%h %s' HEAD --not --tags`

## Instructions

Draft the release notes from the commits above and show the draft in the chat.
Do not create or edit any file, and do not create a tag.

- Use only the commits listed above. Every bullet ends with the hashes it comes from.
- Put each commit in exactly one bullet. Related commits may share a bullet.

## Output format

Reply with this and nothing else. `<since>` is the first tag in the list, or
`the first commit` if the list is empty. Omit a section that has no bullets.

```markdown
## Release notes: changes since <since>

### Added
- <change> (<hash>)

### Changed
- <change> (<hash>)

### Fixed
- <change> (<hash>)
```

If no commits are listed, reply with exactly this sentence:

`No commits since the last tag, so there is nothing to release.`
