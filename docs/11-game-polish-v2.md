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

## Entrega de la segunda fase

- Los seis juegos comparten panel, guías de teclado, navegación hacia el tablero y pantalla completa. Los botones táctiles quedan junto al tablero, y el volumen se guarda localmente.
- Pong mantiene los modos BOT, dos personas en el mismo equipo y online. El BOT decide cada 135 ms y su movimiento integra a 60 ticks/s con aceleración y velocidad máximas. El rebote incrementa la velocidad un 3 % con tope configurable.
- Traffic abre en práctica temática con 3–5 carriles. El generador proyecta posiciones, longitud de vehículos y cooldown. La carrera clásica v1 conserva su repetición y su tablero. Las salas negocian snapshots compactos con tráfico compartido, y mantienen el formato anterior para clientes que no anuncian la revisión. En supervivencia online el anfitrión valida la misma fila para todos.
- Snake clásico incorpora skins locales, cabeza orientada, fruta y efecto de consumo. Arena amplía el área en un 40 %, ajusta la velocidad base de 105 a 92, mantiene la frecuencia de simulación y sincroniza el impulso con una máscara de bits. En Node, 6.000 ticks de práctica tomaron 3.004 ms en una corrida con otras pruebas activas. La medición excluye render y red.
- Tank incorpora tres mapas de 1080×720, recorrido entre apariciones probado, munición limitada y una recarga de dos segundos por unidad. El TOP de supervivencia valida el replay en Base militar y guarda puntuación y mejor racha. La selección de mapa online pertenece al anfitrión.
- Space War ofrece práctica y cooperativo, oleadas con jefe cada cuatro, seis ayudas y top 10 individual. La partida continúa cuando un compañero queda fuera. Los límites de entidades mantienen snapshots acotados.
- Supabase Free recibió 007 y 008 y la actualización de rank. Se verificaron los cuatro tickets, lecturas de máximo diez filas, replay positivo de Space War y salas públicas y privadas. En una sala privada real, dos contextos Edge negociaron WebRTC, compartieron la primera oleada y verificaron la salida del compañero. El despliegue del cliente puede activar las nuevas modalidades con los dos flags del README.
- Pendiente: llevar la generación justa a una versión puntuable de Traffic, medir en hardware móvil y redes distintas, y completar rondas prolongadas de Arena, Tank y Space War. La prueba del tablero Tank cubre replay y escritura SQL local; la sesión remota verificó el ticket y la consulta. Se mantiene la publicación web a cargo del propietario.
