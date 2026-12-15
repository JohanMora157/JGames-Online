# Arcade · Pulido y expansión

Base: develop, 8c0496b, árbol limpio y remoto autorizado confirmado. Se revisaron los cinco motores, las escenas, el registro diferido, los tableros, las RPC de salas, WebRTC y su respaldo. La autoridad permanece en el anfitrión para partidas casuales. Los récords solo se publican tras revisión de la repetición en el servidor y se limitan mediante la RPC transaccional.

## Diagnóstico

- Pong actualiza el objetivo del BOT cada 135 ms y lo limita a 31 px desde la paleta. La paleta puede agotar ese recorrido antes de la próxima decisión. El incremento por choque era 6,5 %.
- Traffic valida el número de coches al generar, sin una prueba explícita de los estados alcanzables de carril y enfriamiento. Los snapshots incluyen coches por participante. Las reglas del tablero v1 deben mantenerse reproducibles.
- Snake clásico y Traffic tienen paneles propios. Pong, Tank y Arena reparten los controles antes y después del tablero. El tablero de Traffic se limita a 400 px en escritorio y a 274 px en la prueba móvil.
- Tank utiliza un mapa común y enfriamiento sin un contador de munición. Arena comparte reglas y protocolo entre host e invitados, así que cualquier incremento de entidades debe medirse con snapshots reales.
- Navegador base: cinco juegos montados a 1366 y 390 px sin desbordamiento. Phaser puede tener dos canvas durante el montaje transitorio de Strict Mode. Se confirmó que queda uno por tablero una vez estabilizado.

## Orden y aceptación

1. Layout compartido en los cinco juegos. Panel contextual y teclas reales, canvas primero en móvil, fullscreen si el navegador lo admite y navegación mediante teclado.
2. Pong. Objetivos del BOT con reacción humana y velocidad acotada, aceleración del 3 % con tope y reinicio en saque. Validar choques, partidas y montaje.
3. Traffic. Comprobar carril y cooldown por tick con varias semillas y velocidades. Versionar las reglas de nuevas modalidades puntuables, preservar la repetición v1 y probar el inicio sincronizado.
4. Snake y Arena. Mejoras de presentación. Conservar reglas del tablero clásico. Medir coste del mundo ampliado, tamaño de snapshots e impulso.
5. Tank. Mapas transitables, aparición simétrica, munición 5/2 s, variantes de juego y supervivencia. El nuevo tablero requiere replay verificable.
6. Online. Dos clientes aislados, ciclo de sala, revancha, desconexión y fallback dentro de cuota. Distinguir entorno emulado de redes y equipos físicos.
7. Space War. Motor modular, solo y cooperativo, oleadas, ayudas y puntuación individual con replay. Integrar después de estabilizar los juegos existentes.
8. Verificación global. Lint, TS, tests, build, escritorio y móvil. Registrar pruebas remotas y pendientes antes de promover una versión.
