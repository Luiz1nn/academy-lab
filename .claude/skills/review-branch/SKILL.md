---
name: review-branch
description: Fetches origin/main, then has the reviewer agent review the current branch against it. Use when asked to review a branch before a commit or a pull request.
context: fork
agent: reviewer
background: false
allowed-tools: Bash(git fetch origin +refs/heads/main:refs/remotes/origin/main)
---

Review the current branch, including its uncommitted and untracked files, and reply with your report.

`origin/main` was fetched just before you started, so the base is current. Git's output:

!`git fetch origin +refs/heads/main:refs/remotes/origin/main`
