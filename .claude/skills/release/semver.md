# Version rules

Versions follow [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH`.

## Current version

The highest `vX.Y.Z` tag in the list of released tags. Ignore tags with other names.

## Classify each commit

Commit messages here have no `feat:` or `fix:` prefixes, so judge what the change means to someone
who uses the code.

| Level | Meaning | Example | Changelog section |
|---|---|---|---|
| major | Code that worked before can break: something is removed, renamed or behaves incompatibly | `Drop support for Node 20` | Breaking changes |
| minor | Something new to use, and old code still works | `Accept a list of files in the CLI` | Added |
| patch | A bug fix | `Handle an empty config file` | Fixed |
| patch | Anything else: performance, refactor, docs, tests, tooling | `Cache the parsed config` | Changed |

The first verb does not decide. `Add a check that rejects negative numbers` breaks callers, so it is
major. Removing a helper that no user can call is patch. When a message does not say enough, read the
commit with `git show <hash>`.

## Next version

- Take the highest level among the commits and bump the current version once: major gives `X+1.0.0`,
  minor gives `X.Y+1.0`, patch gives `X.Y.Z+1`.
- While the major is `0`, a major change bumps the minor.
- With no `vX.Y.Z` tag, suggest `0.1.0`, whatever the commits are. Do not take it from `package.json`.

In the reason, name the level and the commits that set it.
