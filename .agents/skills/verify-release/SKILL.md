---
name: verify-release
description: Run project tests, inspect secrets and diffs, check responsive gameplay and free-tier deployment readiness, then commit verified milestones.
---
# verify-release

Follow root AGENTS.md. Read `docs/09-testing-release.md` from repository root before work; it is the normative detailed specification.

1. Run lint/typecheck/unit/build and relevant SQL/E2E; distinguish real network vs mocks and hardware vs emulation.
2. Inspect game lifecycle, touch, errors, top10 invariants, rooms/cleanup. Check asset licenses and free-tier budgets.
3. Review staged paths and secret scan without printing secrets. Commit conventional small change and push develop per milestone; main only stable release.
4. Update STATUS with results, commit, blockers and next phase. No fake completion or deploy URL; follow release gate.
