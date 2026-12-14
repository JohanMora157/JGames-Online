---
name: bootstrap-git
description: Inspect local workspace and Supabase credentials safely; initialize or integrate Git, apply migrations with permissions, and commit/push milestones without leaking secrets.
---
# bootstrap-git

Follow root AGENTS.md. Read `docs/01-bootstrap-git.md` from repository root before work; it is the normative detailed specification.

1. Inventory filenames and tool/auth availability; classify secrets privately, never print values. Create exact ignore rules and verify before staging.
2. Inspect git root, remote and branches via ls-remote; handle empty vs nonempty separately, no destructive operations. Verify Git identity.
3. Check Supabase permissions separately (API, DDL, settings, functions); use reviewed migrations/dry-run or precise manual steps if blocked.
4. Create selective commit and push authorized branch; record results and blockers in STATUS. Never upload TXT, env, or logs.
