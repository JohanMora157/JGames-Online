# Estado de JGames Online

Corte de implementación y verificación del 14/12/2026. El registro conserva el estado inicial y los hitos posteriores.

- [x] Fase 0: inspeccionar carpeta local y TXT privadamente; proteger secretos.
- [x] Verificar remoto e inicializar Git sin pérdida.
- [x] Confirmar acceso Supabase API / DDL / Auth settings / Functions.
- [x] Fase 1: shell y build.
- [x] Fase 2: Snake clásico.
- [x] Fase 3: top10 y Supabase.
- [x] Fase 4: Traffic solo.
- [x] Fase 5: salas y transporte.
- [x] Fase 6: Pong.
- [ ] Fase 7: código y prueba de conexión listos. Falta una partida online completa en redes distintas.
- [ ] Fase 8: código y pruebas de capacidad listos. Falta una ronda online completa de Arena en redes distintas.
- [ ] Fase 9: QA local y backend verificados. Faltan dispositivo físico, redes independientes y publicación de Netlify a cargo del propietario.

## Observaciones iniciales
GitHub público se veía vacío al consultar; no es una comprobación de permisos de push. El usuario informa TXT local y ausencia de tablas, no se ha inspeccionado desde ChatGPT. No hay código de aplicación en este paquete. Dominio exacto, diseño definitivo y disponibilidad de credenciales admin no confirmados. Defaults: nombre JGames Online, UI español oscuro moderno, rankings solo modos solo verificables, online casual, sin monetización. No se han ejecutado tests de app ni deploy.

## Registro por hito (añadir sin borrar evidencia)
Fecha | fase | estado (local/remoto/bloqueado) | commit/branch | comandos y resultado | decisiones | siguiente paso. No secretos, candidatos ICE, URLs con tokens ni logs de credenciales. Registrar qué pruebas no se pudieron correr y por qué.

## Bootstrap local

- Git 2.52.0 y npm 11.6.2 disponibles. Node 25.2.1 detectado, queda fijar Node LTS para desarrollo y CI.
- El remoto autorizado respondió correctamente a ambas consultas de referencias, sin ramas ni HEAD. Se inicializó main en la carpeta solicitada.
- Se copiaron las instrucciones y skills del paquete a la raíz. El original permanece local y está ignorado.
- El TXT está excluido por nombre exacto, con acceso NTFS para el propietario, administradores y SYSTEM. Contiene una URL, una clave pública, una clave de servidor y una URI PostgreSQL. La clave pública obtuvo HTTP 200 en Auth settings. El estado de Auth anónima, los permisos DDL y Functions y el acceso a Netlify siguen pendientes de verificar. Supabase CLI y gh no están en PATH.
- No hay aplicación en este commit. Lint, tipado, tests y build se incorporan con el primer código.

## Fase 1 — catálogo y base de aplicación

- Bootstrap publicado en origin/main (06142da). Desarrollo en develop.
- React, Vite y TypeScript estricto bajo Node 24.24.0. Portadas SVG propias, filtros, rutas de juego, ranking y sala, navegación accesible y CI configurada.
- Lint, typecheck, prueba unitaria de catálogo y build superados. Playwright en Edge verificó filtros, navegación y ausencia de desbordamiento a 360, 390, 768, 1366 y 1920 px. Falta QA visual manual y en hardware móvil.
- Las rutas de ranking y salas informan que el servicio está pendiente. El catálogo no descarga Phaser.

## Fase 2 — Snake clásico local

- Snake local en Phaser con teclado, swipe y cruceta; pausa manual y al perder foco, reinicio, puntuación, sonidos y preferencia de silencio.
- Motor determinista separado, reglas de colisión y crecimiento y validación de replay terminal. Los tickets y el envío de marcas se integran en la fase de ranking.
- Node 24: lint, typecheck, 6 pruebas unitarias y build correctos. Playwright en Edge: 6 pruebas, incluida una partida completa con tacto emulado, pausa, reinicio y salida. Vite avisa que el chunk diferido de Phaser supera 500 kB minificados (416 kB gzip); el catálogo conserva un chunk independiente.

## Fase 3 — ranking preparado y verificado localmente

- Migraciones versionadas para catálogo, top 10 atómico, grants/RLS y cuotas. Ranking público sin UUID, tickets HMAC de Snake, replay de servidor y guardado opcional. La URI y la clave de servidor quedan fuera del cliente. El env local ignorado contiene solo la URL y clave pública.
- PostgreSQL embebido: se probaron 20 solicitudes en una conexión, corte por empate, idempotencia, proyección pública y denegación de lectura/escritura directa. Falta prueba de concurrencia con conexiones independientes. Deno check de rank correcto. Lint, typecheck, build, 7 pruebas Vitest y 6 Playwright correctas. Playwright desactiva la configuración de Supabase para evitar escribir en Auth real.
- Remoto: Auth settings HTTP 200. La RPC pública de ranking respondió 404. La conexión TCP al endpoint PostgreSQL del TXT (5432) falló. No se aplicaron migraciones ni se generaron registros de ranking en Supabase. No se confirmó sesión de administración, plan del proyecto ni capacidad de publicar funciones.
- Para habilitar el ranking, confirmar el proyecto Free en Dashboard, aplicar en orden los SQL de **supabase/migrations** con SQL Editor y habilitar Anonymous Sign-Ins en Auth. Con una sesión de CLI autorizada: **supabase link --project-ref <ref>**, configurar **RANK_HMAC_SECRET** aleatorio de al menos 32 caracteres y **RANK_ALLOWED_ORIGINS** con los orígenes de uso mediante Secrets, y ejecutar **supabase functions deploy rank**. Verificar RPC pública y flujo de invitado en entorno de prueba. Nunca copiar claves a Git o al chat.

## Fase 4 — Traffic Racer individual

- Carretera de tres carriles, dificultad progresiva, colisiones, pausa y controles teclado/táctil. Replay determinista y segundo tablero conectados al mismo flujo de ranking.
- Lint, typecheck, build y Deno check correctos. 9 pruebas Vitest y 7 Playwright correctas, incluida entrada táctil, pausa y salida de Traffic. Ranking remoto todavía bloqueado por la configuración Supabase de la fase 3.

## Fase 5 — salas y transporte

- RPC de salas públicas y privadas, código, búsqueda rápida, acceso por membresía, estado listo, inicios serializados, salida, revancha y recuperación de sala activa. La DB solo guarda metadatos efímeros de lobby y límites operativos.
- WebRTC con canal fiable y canal de estado, señales de Supabase Realtime privado y cierre al fallar la conexión. Fallback de hasta cinco minutos para Pong y Traffic 1v1, detrás de una variable pública de habilitación y con dos reservas concurrentes y sesenta mensuales como máximo. La estimación excluye consumo de otros servicios de Realtime.
- PostgreSQL embebido verificó privacidad, cupo, ready/start, revancha, cierre y autorización de reserva. Edge verificó dos contextos WebRTC intercambiando datos reales. Contra Supabase Free, dos sesiones anónimas en Edge crearon una privada, verificaron exclusión de la lista, se unieron y replicaron un punto de Pong. También se verificaron creación, listado y unión de una pública, con salida de ambas salas de prueba.
- Supabase Free confirmado en el Dashboard. Las seis migraciones versionadas se aplicaron en orden por SQL Editor y el acceso anónimo quedó habilitado. SQL Editor no registra versiones en el historial de la CLI. Consultar el README antes de gestionar futuras migraciones con CLI.

## Fase 6 — Pong

- Motores y escenas locales para BOT y dos jugadores, rebote por punto de contacto, cuenta atrás, marcador a siete, controles de teclado y arrastre, y simulación de red en anfitrión.
- En el proyecto Free, dos navegadores terminaron una partida de Pong y coincidieron en el ganador. El anfitrión regresó al lobby para revancha. Con fallo de WebRTC provocado, una segunda partida usó Broadcast privado y replicó un punto; Tank Battle conservó la opción local y no ofreció fallback.

## Fase 7 — Tank Battle

- Práctica contra BOT y combate 1v1. Motor de colisiones, cobertura, proyectiles, vida y rondas, más controles de dirección y disparo simultáneo. Los clientes reciben el estado del anfitrión.
- Los tests de motor verificaron paredes, cooldown, impactos y victoria de partida. En Supabase Free, dos navegadores negociaron el canal y enviaron controles en una partida real. Falta probar una partida completa de Tank Battle entre dos redes distintas.

## Fase 8 — Traffic en línea y Snake Arena

- Los cuatro modos en línea quedaron conectados al catálogo y al lobby compartido. Traffic supervivencia mantiene el mismo tráfico para cada participante. Arena tiene práctica contra BOT, masa, impulso, reaparecer, minimapa, clasificación en vivo y snapshots cuantizados para multijugador.
- En Supabase Free, Traffic terminó una carrera 1v1 con el mismo estado final en ambos navegadores. El test de capacidad conectó 4 clientes en Traffic y 6 en Arena y confirmó intercambio de snapshots. La primera corrida de capacidad descubrió que los invitados esperaban conexiones entre sí. Se corrigió para usar únicamente el enlace al anfitrión y la segunda corrida pasó.
- El escenario de seis jugadores cuantizado quedó por debajo de 8 KB en test. Las pruebas de capacidad fueron en contextos aislados de la misma máquina. Siguen pendientes pruebas de latencia en redes distintas, rendimiento en hardware móvil y rondas completas de Arena y Tank en línea.

## Verificación del ranking en Supabase Free

- Se desplegó **rank** desde el código versionado, empaquetado para el editor de Supabase. Se configuró el HMAC mediante Secrets y se conservó la validación JWT en el gateway y en la función.
- Contra el proyecto real se verificó Auth anónima, lectura de ambos tableros, emisión de ticket y validación terminal de replay elegible en Snake y Traffic Racer. No se publicaron puntuaciones sintéticas.
- PostgreSQL nativo de pruebas recibió 20 envíos concurrentes desde conexiones independientes. Conservó exactamente los 10 mayores, rechazó empate al corte y aceptó el reintento como idempotente. Salas y consultas públicas usan la base real configurada sin servicios de pago.

## Fase 9 — QA y entrega en develop

- Lint y typecheck correctos en Node 24.24.0. Build de Vite y Deno check correctos. 16 pruebas Vitest y 16 Playwright en Edge superadas. Se verificaron los cinco modos locales, lobby y WebRTC, navegación a cinco tamaños de pantalla y 20 ciclos consecutivos de montaje/salida de Snake. El chunk de Phaser sigue siendo diferido (413 KB gzip) y el catálogo no descarga los juegos.
- Se revisó visualmente el catálogo en escritorio y una partida de Snake en móvil emulado. Los controles táctiles se probaron en Edge emulado. No hubo prueba de dispositivo físico ni de WebRTC entre redes distintas.
- El fallo de WebRTC también se forzó en Traffic Racer 1v1. Se verificó la conexión limitada real en Supabase Broadcast y el intercambio de estados entre dos navegadores. El propietario se encargará de Netlify. Se prepararon la configuración Free y la guía en README. No se desplegó sitio ni se promovió la rama main. El repositorio remoto contiene los hitos en develop. Si se publica desde Netlify, añadir el origen HTTPS final a **RANK_ALLOWED_ORIGINS** en Supabase.
- El TXT y el entorno local siguen ignorados. Las pruebas de backend no guardaron puntuaciones de ejemplo. La conexión limitada queda activada en el entorno local para QA y desactivada en la plantilla pública hasta decidir habilitarla en el sitio.

## Pulido y expansión

- Auditoría inicial y criterios en [11-game-polish-v2.md](11-game-polish-v2.md). Línea base: 16 Vitest y 16 Playwright.
- Panel compartido de juego con controles ilustrados y pantalla completa. Revisado en navegador a 1366 y 390 px. En móvil el tablero queda antes del panel.

- Pong: bot con objetivo reactivo, aceleración y velocidad acotadas, pelota con incremento del 3 % y estela acotada. Vitest y prueba directa de intercambio de estados Pong pasaron. La suite de tres workers tuvo un timeout esperando el chunk de clasificaciones a 360 px. Las cinco pruebas del catálogo pasaron al repetir con un worker.

- Traffic: práctica configurable en ciudad, desierto, autopista y ruta rural, 3–5 carriles y seis vehículos. El generador evalúa el espacio de carril y cooldown y acepta filas solo si queda una ruta. Se probaron nueve combinaciones de carriles/semillas en tres rangos de velocidad y se revisó ciudad de cinco carriles en navegador móvil. Carrera puntuable y online mantienen motor v1; el manejo de cambios locales conserva la orden hasta que se libere el cooldown. Falta versionar y desplegar el nuevo tablero si se incorpora la práctica a rankings.

- Snake y Arena: skins, ojos orientados y efectos; Arena 1540 unidades de radio (+40 % en área), 92 u/s, alimento con interés espacial y bitmask de impulso. Validación de paquete de seis jugadores bajo 8 KB en test. Capturas revisadas con navegador.
- Tank: tres mapas, cinco proyectiles, recarga 2 s, ayudas, supervivencia y mejor racha. Primera implementación de top 10 mediante replay de Base militar y escritura atómica.
- Space War: juego local y cooperativo en el registro. Aplicadas migraciones 007/008 y actualizado rank en Supabase Free. Verificados los cuatro tickets, consultas de máximo diez filas, replay elegible de Space War y salas reales públicas y privadas. Dos clientes Edge compartieron una oleada por WebRTC y se verificó la salida de uno. App local con flags de Space War y Tank habilitados. Netlify queda a cargo del propietario.

### Cierre de verificación

En el hito a573084 pasaron lint, typecheck, build, 29 Vitest y GitHub Actions. La corrida global de Edge pasó 19 Playwright. Tras el ajuste final del tráfico compartido se repitieron las seis pruebas afectadas de Traffic y conexiones WebRTC. PostgreSQL nativo aceptó 20 escrituras de Tank desde conexiones independientes y mantuvo exactamente las diez marcas superiores con sus rachas. Contra Supabase Free se verificó también un replay positivo de Space War hasta elegibilidad. Las pruebas de escritura quedaron en PostgreSQL local.

Pendientes de lanzamiento: dispositivos físicos y redes distintas, partidas prolongadas de los modos documentados y una versión puntuable de Traffic con el nuevo generador. El tablero clásico sigue disponible. Netlify queda a cargo del propietario.

## 15/12/2026 — Acceso al ranking

- Traffic Racer abre con la carretera clásica clasificatoria. Las carreteras temáticas conservan la etiqueta de práctica. La solicitud inicial de ranking espera hasta cinco segundos y el panel comunica si esa partida quedó sin clasificación o terminó en cero.
- En Supabase Free se leyeron los cuatro tableros, se comprobó sesión anónima y se obtuvo una marca elegible de Traffic Racer antes del ajuste de interfaz. El guardado y la poda del top 10 pasaron en PostgreSQL embebido. No se enviaron récords de prueba al ranking público ni se jugó otra partida para comprobar el cambio de interfaz.
- Lint, typecheck, Vitest y build pasaron en el árbol con ambos ajustes del 15/12. Falta comprobar el envío de un récord real desde el sitio final cuando se configure el origen HTTPS en Supabase.

## 15/12/2026 — Sugerencias

- Se añadió la ruta `/suggestions` y el enlace del menú. La migración 009 crea `suggestions` con acceso privado, tres envíos por sesión anónima en 24 horas y reintento idempotente. La función Edge `suggestion-email` y el SQL de programación procesan la cola con Resend Free.
- PostgreSQL embebido verificó validación, permisos, duplicados, cuota y reintento del correo. Edge a 360 px verificó navegación, validación, fallo, reintento y confirmación con la API simulada. Pasaron las cinco pruebas de catálogo, los 30 casos Vitest y Deno check. La llamada de correo se comprobó con Resend simulado y el SQL del programador con extensiones simuladas.
- Activación remota pendiente. La configuración local tiene una clave pública operativa y carece de una contraseña administrativa PostgreSQL utilizable y de un token de administración de Supabase. También falta la clave de envío de Resend y el remitente verificado. Aplicar la migración, configurar los secretos, desplegar la función y programarla según el README, luego confirmar el envío con una sugerencia real.

### Activación en Supabase Free

- Migración 009 aplicada desde el SQL Editor autorizado. Se verificó que una sesión anónima puede guardar sugerencias, que los visitantes carecen de acceso directo y que solo el rol de servicio puede reclamar notificaciones.
- `suggestion-email` desplegada con verificación de JWT y un token privado para el programador. Los secretos del programador quedaron en Vault y el trabajo de Cron está activo. Una sugerencia de prueba se guardó y se comprobó que Cron llega a la función.
- Las pruebas de lint, typecheck, los 30 casos Vitest y Deno check pasaron tras ajustar la activación. El primer intento falló en la validación de la clave de Resend.
- Se reemplazó la clave y se cotejó su huella con la guardada en Supabase. La función tomó la sugerencia y Resend rechazó el envío con HTTP 403 por la restricción de su dominio de pruebas: el destinatario difiere del correo de la cuenta conectada. El proyecto de Resend carece de un dominio verificado. La sugerencia se conserva y la entrega sigue pendiente de configurar un remitente compatible.

### Entrega de sugerencias confirmada

- Resend verificó `avisos.johanmora.online`. Hostinger publica los tres registros de envío del subdominio y se confirmó su respuesta mediante DNS público. Los registros web existentes de `johanmora.online` y `www.johanmora.online` siguen apuntando a Netlify.
- Se configuró en Supabase el remitente `juegos@avisos.johanmora.online`. Se reintentó la misma sugerencia de prueba en la cola. La función respondió HTTP 200 con un envío confirmado, Supabase guardó `email_sent_at` y Resend mostró el estado **Delivered** para el buzón indicado. La tarea Cron sigue activa cada minuto.
- Se revocó la clave de Resend anterior y se comprobó que la clave de reemplazo de solo envío sigue presente. No se guardaron claves ni direcciones privadas en el repositorio.

## Publicación en Netlify

- Se creó el proyecto independiente `jgames-online-johan` en el equipo Free del propietario, con GitHub, rama `main`, directorio `dist` y las variables públicas de Supabase. La revisión promovida 1084a28 pasó lint, typecheck, build, 30 Vitest y 19 Playwright.
- El primer despliegue falló durante la instalación de Node porque `.nvmrc` llevaba una marca BOM UTF-8. Se retiró la marca y se conservó Node 24. La migración del dominio se realizará después de validar el nuevo despliegue.

## 18/12/2026 · Casino 0 · develop

- main dca6aa7 publicado. HTTPS de johanmora.online y www responde con JGames. Dominio transferido del portafolio al proyecto independiente. Se conservaron los registros de correo. Preflight de rank 204.
- Revisadas capturas locales de portada y Snake desde navegación interna en Edge. Acceso directo a /games/snake da 404 en producción. Retirada la marca BOM de public/_redirects en develop, pendiente comprobar tras publicar.
- npm run lint, typecheck, test (30), build y test:e2e -- --workers=1 (19) correctos en la referencia. Mapa en docs/casino/README.md. Docker detenido. Cron existente para sugerencias. Siguiente prueba en PGlite con sesiones y Dados. No aplicar cambios remotos sin verificar capacidad.

### Casino 1–2 · núcleo SQL en develop

- Tras 13cad39, migración 20261218000100 y programador separado. npm run lint, typecheck, test (31) y build correctos. dist/_redirects comienza por /* sin BOM.
- PGlite con roles verificó los 36 pares de Dados, reintentos, revisión, identidad, cierre vencido y poda. Sin concurrencia nativa aún. Panel Supabase Free verificado en OPERATIONS. No se aplicó SQL remoto. Siguiente paso, recorrido de Dados en Edge.

### Casino 1–2 · primera sesión jugable

- develop sobre 4d63308. Ruta diferida por VITE_CASINO, apodo, sesión, Dados, cierre y clasificaciones. npm run lint, typecheck, test (31), build, test:e2e (19) y recorrido Edge aislado (1) correctos. Capturas y límites en docs/casino/QA.md. Se precisó el selector del botón de cierre tras una coincidencia doble.
- Sin despliegue ni escrituras remotas de Casino. Siguiente hito, enumerar premios de rodillos y Plinko.

### Casino 3 · develop sobre 92c6149

- Ampliada migración aún sin aplicar. PGlite enumeró 216 ternas (6 triples, 90 parejas y 120 distintas) y 256 rutas de Plinko, ambas con suma ponderada exacta. Lint, tipos, 31 Vitest, build y recorrido Edge pasaron. Revisadas capturas con tres lunas en la línea central y ocho pasos a la derecha en la ranura 8. Siguiente prueba, reservas privadas en Minas.

### Casino 4 · develop sobre bbeadea

- Minas reserva una vez, oculta posiciones y permite recuperar tras recargar. PGlite comprobó 1.250 y 1.578, duplicado, casilla inválida, expiración con aciertos y ausencia de hidden en la proyección. Edge a 360 px recuperó la ronda y cobró 1.578. Revisado resultado, el panel de nueva apuesta requiere scroll. Lint, tipos, 31 Vitest, build y recorrido de Casino correctos. Siguiente paso, membresía y ruleta compartida. Sigue sin aplicar en remoto.

### Casino 5–6 · develop sobre 5a8d9a5

- Mesas públicas y privadas, búsqueda rápida, invitación y salida diferida. Ruleta europea con reserva compartida de 20 s desde la primera apuesta. SQL local verificó privacidad, dos asientos, 7 con apuesta combinada, cero y liquidación común. Dos contextos Edge independientes con apodo repetido y Auth simulado confirmaron rojo, recargaron y recibieron 1 y 50.100 cada uno. Se adelantó el plazo en la base de prueba. Falta validar Realtime remoto, concurrencia nativa, revancha y ajuste de altura de rueda.
- Pasaron lint, typecheck, 31 Vitest, build y dos Playwright de Casino. Siguiente, motor de cartas y blackjack.

### Casino 7 · develop sobre 8e3391c

- Blackjack individual y de mesa con baraja privada, doble, división y crupier. PGlite verificó ases, natural, empate, doble tras división y vista con una sola carta del crupier. Edge con dos contextos jugó turnos sucesivos, recarga y cierre con saldo 49.100 para ambos. Se corrigió selector ambiguo de Repartir. Pasaron lint, tipos, 31 Vitest, build y pruebas de Casino en ejecuciones separadas. Pendiente póker, QA extendida y despliegue.

### Casino 8 · develop sobre 63b289c

- Motor Hold’em con ciegas, turnos, baraja, cartas comunitarias, siete cartas, all-in y botes laterales. SQL de seis asientos conservó 21.000 fichas sin reservas. Edge aislado recorrió las cuatro calles con dos jugadores y comenzó nueva mano con el botón rotado. Se ajustó la prueba para el turno consecutivo de la ciega grande al pasar al flop.
- Pasaron lint, tipos, 31 Vitest y build. PostgreSQL nativo inicializado con UTF-8 confirmó en 20 conexiones un saldo inicial, una liquidación, un cierre y el top 10 exacto. Pendientes arte, pruebas extendidas, operación y verificación remota. No modificar main.

### Casino 9 · activación SQL y operación

- Supabase Free vinculado verificado con SQL Editor, UTF-8, Cron y realtime.send disponibles. Se ensayó BEGIN/ROLLBACK y luego se aplicó 20261218000100_casino.sql junto con operations/casino_realtime.sql y operations/casino_cron.sql en una transacción. No repetir como si fuera migración de CLI. Se verificaron ocho tableros, RLS en seis tablas privadas, cero sesiones y cero récords de prueba. El programador jgames-casino-expiry registró succeeded. Roles sin acceso al esquema, lectura pública casino_top y casino_tables HTTP 200, casino_command sin autenticar HTTP 401.
- Repetidas pruebas PGlite y nativa con RLS y proyección permitida. VITE_CASINO=true solo en entorno local ignorado. Plantilla apagada. Netlify sin cambios. Siguiente, QA visual y consumo. Automatización de mesa contra Realtime de Supabase pendiente.

### QA · develop sobre bcbae9c

- Siete portadas originales revisadas en Edge. Se ajustaron controles móviles y se fijó la rotación en el origen SVG. La prueba por matrices de pantalla verificó los 37 sectores, 6 símbolos en cada rodillo y las 9 ranuras. En Plinko, 60 intervalos requestAnimationFrame con mediana y percentil 95 de 4,2 ms en el último recorrido, sin extrapolar a otros equipos.
- Playwright de Casino confirmó tres recorridos, dos pestañas con saldo compartido, las siete modalidades principales, veinte navegaciones y dos clientes de mesa aislados. PGlite y PostgreSQL nativo ampliados, incluida competición por la última plaza. Lint, typecheck, 31 Vitest y build con bandera local pasaron. Faltan comprobación final de regresión de Arcade y avisos Realtime con cuentas de prueba aisladas del proyecto real.
