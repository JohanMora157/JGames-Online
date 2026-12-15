# Tank Battle — `tank-battle`

Arcade 2D top-down, arena lógica 960x640 con obstáculos rectangulares originales, dos tanques de colores contrastados, HUD vida/rondas. Modos práctica vs bot y online 1v1; 4 jugadores solo tras pruebas, no bloquea lanzamiento. Spawn opuesto con espacio libre, no disparos durante cuenta atrás 3s. Movimiento 180 px/s, dirección apuntado separada, vida 3, proyectiles 360 px/s, cooldown 450ms, alcance/TTL 1.5s, paredes destruyen proyectil, sin daño propio. Colisión tanque/pared/tanque, no atravesar límites. Un impacto quita 1 vida, jugador con 0 pierde ronda. Mejor de 3 rondas (primero a 2), 90s por ronda, timeout gana mayor vida, empate reinicia ronda con límite de 5 rondas/empate match. Reiniciar proyectiles/vida/posiciones entre rondas. Evitar disparos imposibles desde spawn; obstáculos permiten rutas. Bot básico busca línea de visión, esquiva, cooldown y velocidad idénticos; no atraviesa paredes.

PC WASD movimiento, mouse apuntar, clic/space disparar (fallback teclado flechas apuntado); mobile joystick izquierda + apuntar/joystick derecha y botón disparo, multitouch y reset blur. No requerir teclado en celular. Audio disparo/impacto/fin silenciable. Partículas limitadas, sin gráficos violentos realistas. Pause local, no online.

Host simula física, HP, proyectiles, RNG, rondas y ganador. Inputs normalizados move x/y, angle, fire, seq; clamp vector, cooldown server/host, ignorar comandos imposibles. Snapshot players x/y/angle/hp, bullets acotados, round/score; reliable fin y eventos clave. No fallback Realtime inicial; si ICE falla, ofrecer bot. No persistir victoria. Disconnected guest pierde tras gracia; host desconecta finaliza sin resultado oficial.

Aceptación: colisión paredes, cooldown y velocidad, 3 hits, best of 3, empate, bot, touch move+fire, online dos peers ven mismo HP/ronda/ganador, no disparo/HP spoof, cleanup. Probar 4 solo si recursos y protocolo soportan FFA explícito; no anunciar modalidad no implementada.

## Pulido vigente

Tres arenas de 1080×720, con cobertura simétrica y aparición despejada, bloquean movimiento y proyectiles. La decoración queda fuera de la colisión. Cada tanque lleva cinco proyectiles, repone uno cada dos segundos y conserva un enfriamiento de 450 ms. El anfitrión selecciona el mapa online y sincroniza la munición y los efectos de cohete, escudo, reparación, velocidad y recarga.

La supervivencia clasificatoria usa Base militar. El score equivale a 100 por enemigo más 25 por mejor racha, con un límite de 36.000 ticks. Se guardan diez marcas como máximo y la mejor racha se muestra junto al score. Las partidas de duelo online permanecen casuales.
