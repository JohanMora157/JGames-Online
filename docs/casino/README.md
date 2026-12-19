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

## Juegos y mesas

- /casino/jugar/slots usa tres símbolos independientes, línea central, parejas con devolución y tabla de seis premios. /casino/jugar/plinko reproduce ocho pasos y multiplica en centésimas. /casino/jugar/mines admite 3, 5 u 8 minas y cobra tras ocho aciertos. El servidor redondea el retorno hacia abajo al peso virtual.
- /casino/jugar/roulette y /casino/jugar/blackjack abren la modalidad individual. Para compartir usa /casino/mesas/roulette, /casino/mesas/blackjack o /casino/mesas/poker. El primer jugador crea una privada y copia el enlace. El segundo lo abre en otro perfil o navegador, escribe el apodo y pulsa Unirme. Dos pestañas normales comparten identidad. La persona que crea la mesa no decide el resultado.
- Ruleta acepta combinaciones hasta 10.000 por giro. El primer compromiso abre 20 segundos. Blackjack acepta cuatro asientos y entrada máxima de 2.500, división única, doble y natural 3 a 2. Contra crupier, 20 segundos por decisión. Póker usa entre dos y seis plazas, entrada 1.000–10.000, ciegas 50/100 y 25 segundos por turno. Las mesas privadas no impiden la coordinación entre jugadores. Sus récords son recreativos.
- En Casino los saldos y resultados solo existen en PostgreSQL. La navegación no finaliza la sesión. Tras 30 minutos de inactividad o cierre, /casino/resumen presenta el último resumen privado retenido durante 24 horas. Los récords positivos por juego pueden sobrevivir a una sesión perdida. No existe canje ni transferencia.

El código de la interfaz vive en src/features/casino. Casino.tsx gestiona rutas y recuperación, Solo.tsx los cuatro tableros individuales, Tables.tsx los asientos y BlackJack (Blackjack.tsx), Poker.tsx y Roulette.tsx las mesas. Los mandatos se validan en public.casino_command y los motores son funciones de casino en la migración 20261218000100. Pruebas reproducibles en QA.md.
