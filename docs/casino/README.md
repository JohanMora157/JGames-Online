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

## Arranque local

Usar Node 24, npm ci y npm run dev. Para ver Casino configurar VITE_CASINO=true con las variables públicas de una instancia de ensayo con migraciones aplicadas. Abrir /casino o /casino/jugar/dice. Sin una instancia, reproducir la sesión aislada con npx playwright test -c playwright.casino.config.ts --workers=1 en Edge instalado. El adaptador de prueba simula Auth y PostgREST y ejecuta el SQL real en PGlite.

En Dados se elige bajo (2–6), siete o alto (8–12). Bajo y alto devuelven 12/5 y siete devuelve 6 veces la apuesta. Los récords de /casino/clasificaciones usan el neto positivo y al cerrar, el saldo final superior a 50.000.
