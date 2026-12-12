#!/usr/bin/env bash
# SessionStart hook: hand a fresh Claude session the project's current state.
# Stdout becomes session context. Must stay fast and never fail the session.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" 2>/dev/null || exit 0

echo "=== Suito project state (from .claude/hooks/session-context.sh) ==="
echo
if [ -f docs/agents/current-state.md ]; then
  cat docs/agents/current-state.md
else
  echo "(docs/agents/current-state.md missing)"
fi

echo
echo "## Live git state"
echo "Branch: $(git branch --show-current 2>/dev/null)"
dirty=$(git status --short 2>/dev/null | head -15)
if [ -n "$dirty" ]; then
  echo "Uncommitted changes:"
  echo "$dirty"
else
  echo "Working tree clean."
fi
echo
echo "Recent commits on main:"
git log --oneline -8 main 2>/dev/null

if command -v gh >/dev/null 2>&1; then
  prs=$(timeout 5 gh pr list --state open --limit 5 \
    --json number,title,headRefName \
    --jq '.[] | "#\(.number) \(.title) [\(.headRefName)]"' 2>/dev/null)
  echo
  if [ -n "$prs" ]; then echo "Open PRs:"; echo "$prs"; else echo "Open PRs: none (or gh unavailable)"; fi
fi

echo
echo "If this session ships a release, lands a decision, or closes an open item, update docs/agents/current-state.md (and add an ADR for durable decisions)."
exit 0
