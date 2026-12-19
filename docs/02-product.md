# Producto — JGames Online

Objetivo: web arcade inmediata, compartible con amigos, sin cuentas visibles. Prioridad experiencia de juego y coste cero, no un SaaS administrativo. Nombre provisional JGames Online por el repo; dominio exacto aún no informado. Español inicial, arquitectura i18n simple, sin obligación de traducir todo ahora. Sin publicidad, compras, perfiles, chat, sistema social ni panel admin en MVP.

## Flujos
- Inicio: encabezado compacto, acceso directo a catálogo dinámico de Arcade y acceso independiente a /casino bajo bandera, tarjetas con arte propio y modos, filtros simples (Todos, Individual, Online), sección de rankings. Clic abre página del juego, no login. Offline/local jugable si backend falla (después de cargar assets).
- Juego: título, modos disponibles, instrucciones breves, Jugar/Reiniciar, pausa cuando local, sonido silenciable, salida. Área de juego prioritaria; ranking al lado o debajo. Controles táctiles reales. No overlay que tape partida sin razón.
- Online: partida rápida (buscar sala pública o crear), lista pública con plazas, crear pública/privada, unirse por código o enlace `/room/:code`; alias generado y editable opcionalmente, sin formulario obligatorio. No publicar nickname técnico ni UUID de auth. Sala con ready, anfitrión, contador, estado y compartir. Privadas no listadas, pero requieren validar código/membership.
- Fin individual puntuable: score local inmediato, consultar cutoff actual al terminar (usar caché antes como pista, no autoridad). Si no entra top 10: no pedir nombre, no persistir score. Si entra: ofrecer nombre y Guardar u Omitir. Volver a jugar siempre disponible. Si cambia cutoff al confirmar, mostrar mensaje amigable sin guardar. Ranking muestra hasta diez; sin filas ficticias ni relleno.
- Fin online: ganador/score de sesión, revancha y volver a sala. Resultados casuales no se guardan como récord permanente. Snake Arena ranking de sala en vivo. Online no disponible por red/cuota: explicar y ofrecer modo local/bots, no fingir conexión.

## Catálogo
| slug | modos | ranking persistente |
|---|---|---|
| snake | clásico individual | score clásico |
| pong | vs bot, local 2 jugadores, online 1v1 | no (partida gana/pierde) |
| traffic-racer | individual, online supervivencia 2-4 | distancia individual |
| tank-battle | vs bot, online 2 inicialmente; 4 experimental tras pruebas | no |
| snake-arena | práctica bots, online FFA 2-6 reales | no; ranking en vivo |

Defaults de alcance: dos rankings globales, por ahora sin diarios/semanales ni historial; permitir nombres repetidos porque no hay cuenta pública. Se puede habilitar un tablero de práctica adicional más adelante sin modificar arquitectura si se especifica y valida. Nunca mezclar puntuaciones de reglas distintas. Las partidas online son casuales y no verificables competitivamente sin servidor dedicado. No ofrecer un ranking de victorias falso. Bot opcional, identificado siempre como BOT; una sala privada no incorpora bots automáticamente.

## Criterios globales
Acceso a jugar sin cuenta; juegos de Arcade con reglas completas; salas reutilizables reales; ranking de máximo 10 transaccional; sin secretos; cero pago; navegación y tacto funcional; estados de error y desconexión reales. No prometer escalabilidad ilimitada. Si se bloquea una integración, señalizar estado y documentar.
