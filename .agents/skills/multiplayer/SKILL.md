---
name: multiplayer
description: Implement reusable public/private multiplayer rooms, WebRTC host simulation, signaling, bounded Realtime fallback and network failure handling.
---
# multiplayer

Follow root AGENTS.md. Read `docs/07-multiplayer.md` from repository root before work; it is the normative detailed specification.

1. Read docs/06-supabase.md and game spec. Implement atomic membership and authorization before signaling.
2. Use private channel, peer/epoch validation, star WebRTC, two channels, bounded handshake and cleanup. Host simulates from validated inputs; no DB frames.
3. Add interpolated snapshots, ready/start, reconnect timeout/revancha. Fallback only supported 1v1 modes with quotas; no paid TURN; no competitive ranking.
4. Test two independent real clients, private access, full rooms, disconnect, forced ICE fail, metrics, and multi-peer arena as applicable. Mark untested networks/caps honestly.
