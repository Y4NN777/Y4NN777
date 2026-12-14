#!/usr/bin/env bash
set -euo pipefail
: "${WIDGET_OUTPUT:?WIDGET_OUTPUT is required}"
if git ls-remote --exit-code --heads origin refs/heads/profile-widgets > /dev/null; then
  git fetch --depth=1 origin refs/heads/profile-widgets
  git worktree add -b profile-widgets "$WIDGET_OUTPUT" FETCH_HEAD
else
  status=$?
  if [ "$status" -ne 2 ]; then exit "$status"; fi
  git worktree add --detach "$WIDGET_OUTPUT"
  git -C "$WIDGET_OUTPUT" switch --orphan profile-widgets
fi
