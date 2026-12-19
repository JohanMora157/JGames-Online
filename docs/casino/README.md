# Casino · fase 0

Integración en develop. Arcade conserva sus seis juegos. Casino usa fichas ficticias sin valor real.

| Función | Archivo | Uso | Prueba |
|---|---|---|---|
| Catálogo | src/main.tsx y src/games/registry.ts | Ruta diferida fuera del registro | catalog.spec.ts |
| Identidad | src/services/supabase.ts | guestToken y bloqueo entre pestañas | dos pestañas |
| Sonido y teclado | src/games/core/useArcadeAudio.ts y GameLayout.tsx | tono y silencio compartidos, botones HTML | snake.spec.ts y QA táctil |
| Alias y récords | src/features/leaderboard/RecordForm.tsx y migración 001 | validar al inicio, bloqueo por tablero propio | SQL local |
| Salas | src/features/lobby/Lobby.tsx y rooms.ts | conservar enlaces y separar autoridad del anfitrión | dos clientes |
| Supabase | migraciones 001–009 | conservar las RPC de Arcade, añadir esquema privado con RPC transaccional | PGlite con roles |

Las migraciones previas abarcan récords, cuotas, salas, Realtime, fallback, recuperación de sala, Space War, Tank y sugerencias. El historial del SQL Editor no equivale al de la CLI.
