---
name: game-module
description: Implement or extend a Phaser game from its Markdown specification using shared lifecycle, deterministic logic and input adapters.
---
# game-module

Follow root AGENTS.md. Read `docs/03-architecture.md` from repository root before work; it is the normative detailed specification.

1. Read relevant docs/games/<slug>.md and contracts. Write rules tests before UI integration, isolate deterministic engine from render.
2. Create game adapter, lazy registry metadata, original assets, input for keyboard and touch, audio/mute, game over, restart and dispose.
3. Use shared ranked rules/replay only for specified boards, multiplayer engine/transport for online modes. No per-game auth/room/score duplication.
4. Play full round, test lifecycle and boundaries, run typecheck/build/e2e, document actual behavior and commit.
