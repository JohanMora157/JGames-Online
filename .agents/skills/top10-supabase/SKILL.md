---
name: top10-supabase
description: Implement and audit Supabase RLS, anonymous sessions, verified score tickets and atomic top-ten-only leaderboard persistence.
---
# top10-supabase

Follow root AGENTS.md. Read `docs/05-leaderboards.md` from repository root before work; it is the normative detailed specification.

1. Read docs/06-supabase.md too; inspect schema/permissions, migrate locally first. No history or persistent candidates.
2. Build signed start/qualify/submit and deterministic shared replay; validate JWT/signature/owner/version/expiry/size and rate. Server calculates score.
3. Lock board row transactionally, recheck strict cutoff, insert/purge in same transaction. Revoke public writes/RPC, expose only safe top10 projection.
4. Test 20 concurrent submits, ties, retries, RLS, forged tickets and replay; verify count <=10. UI prompts name only eligible. If live blocked, disclose; never weaken RLS.
