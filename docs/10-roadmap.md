# Plan de implementación incremental

Trabajar de forma autónoma, por vertical slices y pruebas. Cada fase produce un estado coherente, commit, STATUS y push de hito si permisos. No gastar todo el contexto en planificación ni generar cinco juegos en un único cambio. Si una dependencia externa bloquea, dejar interfaz real y error controlado y continuar fases independientes; volver al bloqueo antes de release. Los nombres de commits son sugeridos, subdividir según necesidad.

| Fase | Trabajo | Criterio de salida | Commit sugerido |
|---|---|---|---|
| 0 | inventario, TXT, Git, permisos, docs, gitignore | secreto ignorado, remoto verificado, main bootstrap | chore: bootstrap repository safely |
| 1 | Vite/React/TS, rutas, design tokens, catálogo, shell, CI | home responsive, build/test, lazy registry | feat: create arcade platform shell |
| 2 | core, Snake clásico, replay puro, controles | jugar/reiniciar/exit PC/touch, tests deterministas | feat: implement classic snake |
| 3 | Supabase migrations, anon guest, top10 Edge/RPC, UI | ranking real si acceso, 10 filas concurrency, no login | feat: implement atomic top ten leaderboard |
| 4 | Traffic Racer solo y segundo board | distancia/replay verificables, controles | feat: add traffic racer solo |
| 5 | rooms, RLS, transport WebRTC, lobby | dos clientes y sala privada/pública, errores y cleanup | feat: add multiplayer room infrastructure |
| 6 | Pong vs bot/local/online, fallback 1v1 | partido completo, revancha, desconexión | feat: add pong multiplayer |
| 7 | Tank Battle bots/online 1v1 | combate, rondas, controles táctiles | feat: add tank battle |
| 8 | Traffic online y Snake Arena bots/online | supervivencia 2-4, arena 2-6 objetivo, métricas | feat: add traffic multiplayer and snake arena |
| 9 | hardening, mobile QA, tests, docs, deploy Free | checklist release y push main si listo | test: harden arcade for release |

Fases 5–8: si WebRTC no funciona en todas redes sin TURN, fallback acotado según specs, mensaje claro y test negativo; no cambiar a servicio pago. Priorizar Pong online como primera validación de arquitectura antes de arena. Si 6 humanos no soportado, bajar cap y documentar valor probado; no afirmar 6 sin evidencia. Tanks 4 opcional posterior a 1v1. No crear nuevos juegos hasta completar los cinco. Si todas las fases no caben en una sesión, no declarar completado: checkpoint y reanudar desde STATUS.

## Definición de done por juego
Reglas y estados completos, controles PC/touch, arte propio, sonidos/mute, pausa local, reinicio y salida, sin errores, lifecycle, tests, ranking o modo online según spec, README y capturas de QA sin secretos. No reemplazar con vídeo, screenshot o animación sin control.
