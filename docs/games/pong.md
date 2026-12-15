# Ping Pong — `pong`

Arcade 2D, cancha 960x540 lógica, paletas verticales en lados opuestos, pelota y línea central, contraste visual, marcador grande. Modos vs bot, 2 jugadores mismo teclado y online 1v1 (público/privado). Primer jugador a 7 puntos gana (sin diferencia de 2); cuenta atrás 3s al inicio y 1s después de punto. Paletas limitadas a cancha, velocidad 420 px/s inicial, pelota 320 px/s aumenta tras rebote hasta 680; rebote según offset de impacto y ángulo limitado para evitar trayectorias casi verticales. Colisión continua/swept o substeps para no atravesar paleta. Pared superior/inferior rebota, cruzar línea de gol suma rival, reset pelota al centro y saque con RNG host/seed. No puntos dobles. Bot con tiempo de reacción y velocidad limitada, dificultad normal; no movimiento perfecto instantáneo.

PC: W/S y arriba/abajo local, online solo paleta propia (W/S o flechas); táctil drag vertical en zona propia, controles local 2 jugadores táctiles opcionales si se implementan claramente. Orientación flexible; canvas visible. Pausa local, no online. Online host simula ambos paddles, pelota, colisiones, score; guest manda eje -1/0/1 o objetivo clampado, jamás score/posiciones. Snapshots incluyen ball/paddles/score/round state; guest interpola, terminal fiable. Fallback Broadcast 2 jugadores 5Hz máximo por actor, interpolar y señalar modo conexión limitada. No persistir récord de victoria.

Aceptación: partido completo bot/local/online, ambos ven 7 y ganador igual, rebotes correctos a alta velocidad, bot alcanzable, dos redes si disponibles, partida privada por código, quick match, ready, revancha, host sale, guest abandona, no doble score, no entrada rival fuera de su paleta, cleanup. Online no se declara probado solo por mocks.

## Pulido vigente

La cancha conserva los tres modos. El saque comienza a 300 px/s en el eje horizontal y los rebotes aumentan la rapidez un 3 % hasta el tope configurable de 680. La decisión del BOT conserva los 135 ms de reacción y su movimiento se integra en cada tick con aceleración y velocidad máximas. La estela reutiliza siete posiciones y respeta la preferencia de movimiento reducido.
