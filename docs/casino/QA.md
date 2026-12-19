# Casino · verificación

Ejecutar npm run lint, npm run typecheck, npm run test, npm run build y npm run test:e2e -- --workers=1. Para el recorrido aislado usar npx playwright test -c playwright.casino.config.ts --workers=1. Las capturas se generan en test-results/ref, fuera de Git.

PGlite cubre B01, B02, B04 por revisión, expiración al consultar, aislamiento, permisos y corte de diez. El recorrido de Edge usa Auth y HTTP simulados, servidor SQL embebido y dos doses fijados solo en pruebas. Saldo 50.000 → 51.400, recarga, cierre y rankings 1.400 y 51.400 comprobados. Sin desbordamiento a cinco tamaños y revisión visual 360 y 1366. No equivale a dispositivo físico ni Supabase remoto.

Matriz de referencia. Todo criterio sin evidencia explícita queda pendiente, incluidos consumo, redes independientes y concurrencia nativa.

| ID | Caso | Resultado que debe demostrarse |
|---|---|---|
| S01 | Iniciar dos veces desde pestañas del mismo visitante | Una sesión abierta y un único saldo de 50.000 |
| S02 | Entrar desde una invitación sin sesión y escribir apodo | Regreso a la mesa solicitada sin pasar por registro |
| S03 | Cambiar de juego y refrescar | Mismo saldo y apodo, sin perder reservas |
| S04 | 29 min 59 s frente a 30 min sin actividad | La primera sesión sigue activa. La segunda no acepta nuevas jugadas, incluso si Cron se retrasó |
| S05 | Solo heartbeats y mensajes de otros jugadores | No extienden la sesión |
| S06 | Fin voluntario repetido y tarea automática concurrente | Un único resumen y un único candidato general |
| S07 | Saldo disponible cero y apuesta viva | Esperar liquidación. Si hay devolución suficiente, puede seguir |
| S08 | Nueva sesión después de cerrar | Apodo solicitado otra vez, 50.000 iniciales, estadísticas limpias |
| S09 | Cerrar pestaña durante una ronda y volver | Recuperar el estado confirmado o el resumen si venció |
| B01 | Enviar dos veces el mismo comando | Una sola reserva, resultado idéntico y una liquidación |
| B02 | Reusar la misma clave con datos distintos | Conflicto sin mutación |
| B03 | Respuesta perdida después del commit | Reintento obtiene el recibo y sincroniza el saldo actual |
| B04 | Dos comandos diferentes para gastar los mismos fondos | Bloqueo por revisión o por saldo insuficiente, jamás saldo negativo |
| B05 | Reiniciar la interfaz o saltar una animación | Sin segundo cobro, premio o récord |
| B06 | Sesión abandonada en cada uno de los siete juegos | Cierre consistente con la política de resolución y reservas a cero |
| R01 | Saldos finales 49.999, 50.000 y 50.001 en tablero vacío | Solo 50.001 entra al general |
| R02 | Un tablero con 9 entradas y una candidata válida | Se ocupan las diez plazas sin eliminar una válida anterior |
| R03 | Con diez entradas, presentar un empate con la décima | Se conserva la anterior |
| R04 | Con diez entradas, superar por una unidad la décima | Nueva entrada y eliminación física de la desplazada |
| R05 | Veinte candidatos concurrentes desde conexiones independientes | Top 10 correcto por valor y desempate, sin exceder diez filas confirmadas |
| R06 | Récord de juego y cierre sin saldo | El récord individual permanece y no hay entrada general |
| R07 | Apodos repetidos y dos ganadores de la misma ronda | Registros distintos sin colisión por nombre ni por ID de mesa |
| R08 | Purgar sesiones y recibos vencidos | Récords vigentes intactos y ninguna vía de ejecutar otra vez una orden vieja |
| M01 | Dos navegadores con identidades distintas compiten por la última silla | Solo uno se sienta |
| M02 | Cliente sin membresía y participante que ya salió | No reciben datos privados de la sala ni pueden actuar sobre ella |
| M03 | Revisar tráfico HTTP y Realtime de cada jugador | No aparecen cartas rivales ocultas, mazo restante o posiciones de minas |
| M04 | Cliente pierde un evento, reconecta y llegan revisiones desordenadas | Ambas vistas convergen al estado vigente |
| M05 | Sale el creador o todos cierran el navegador | No hay bloqueo indefinido ni duplicación de fondos |
| M06 | Multijugador de cada juego de mesa | Al menos dos participantes independientes terminan una ronda y pueden jugar otra |
| U01 | Navegación con teclado, lector y tacto | Foco y nombres comprensibles, decisiones legales accesibles y sin desbordamiento |
| U02 | 360×800, 390×844, 768×1024, 1366×768 y 1920×1080 | Juego, saldo y acciones visibles sin botones perdidos |
| U03 | Movimiento reducido, silencio y cambio de pestaña | Resultado idéntico y ausencia de audio duplicado |
| U04 | Entrar y salir 20 veces | Sin acumulación de canvas, timers, audio ni canales |
| A01 | Abrir Arcade después de Casino y viceversa | Mismos juegos, enlaces, salas y clasificaciones anteriores |
| A02 | Casino desactivado por configuración | Arcade inicia normalmente y no se crean sesiones de Casino |

Para R05, S01, B01 y S06 instalar en la carpeta aislada con npm install --prefix test-results/pg-polish embedded-postgres@18.7.0-beta.19 y ejecutar node tests/casino/native.mjs. El script inicia un clúster nuevo con UTF-8, usa 20 conexiones simultáneas y lo detiene. No toma la URL de Supabase. La prueba conserva los datos de ensayo en test-results excluido de Git.

## Ampliación del 18/12/2026

- S01, S02, S03, S08, S09 y B05. En Edge dos pestañas de un contexto compartieron 50.000 y 51.400. Apodo repetido en dos contextos, invitación privada, recarga de Minas, cierre, sesión nueva y recuperación de turnos. La prueba de recuperación usa el mismo PostgreSQL embebido con dos valores distintos de auth.uid().
- R01–R08. SQL aislado con duplicados y alias repetido, empate en décima plaza, mejora por una unidad, borrado de recibos y expiración. La competición de 20 conexiones se ejecutó en PostgreSQL nativo. Queda por simular el caso específico de pérdida completa tras una marca.
- M01 y M02. El script native.mjs reservó cinco plazas y obtuvo un solo ganador entre quince conexiones por la sexta. Las otras catorce recibieron TABLE_FULL sin acceso a la mesa. Cron y los lectores concurrentes liquidaron una ronda una vez.
- M03–M06. El modelo de pruebas no usa WebSockets reales. Los clientes de ruleta compartieron número, los de blackjack alternaron decisiones contra un solo crupier y los de póker completaron preflop, flop, turn, river y una nueva mano con botón rotado. Se verificaron las categorías de cinco cartas, rueda, bote lateral, ficha impar y conservación tras seis all-in por 21.000. Las pruebas de recarga y los avisos reales requieren comprobaciones distintas.
- U01–U04 y A01–A02. Capturas locales de catálogo y juegos en test-results/ref. Veinte navegaciones por Arcade y Casino en Edge. Tacto, viewport y movimiento reducido son emulados. Faltan lector de pantalla físico, hardware móvil, redes externas y sesión prolongada.

### Consumo en PostgreSQL nativo

Medición aislada de una ronda de ruleta tras sentarse, sin tiempos de espera. El script incluye lectura antes de actuar, comando individual por persona y una lectura posterior para cada asiento compartido. El tiempo acumulado incluye la comunicación local con PostgreSQL. Los bytes JSON excluyen cabeceras HTTP, Auth y Realtime. Las variaciones de dígitos de premios y fechas cambian el tamaño.

| Participantes | RPC medidas | JSON de respuesta | Tiempo acumulado | Recibos añadidos |
|---|---:|---:|---:|---:|
| 1 | 2 | 1.316 B | 7,3 ms | 496 B |
| 2 | 6 | 5.578 B | 15,9 ms | 704 B |
| 6 | 18 | 21.964 B | 53,2 ms | 2.112 B |

Un comando individual resuelve sin Edge Functions. A mil rondas del escenario de seis serían unos 22 MB de respuestas mínimas más tráfico de sincronización y 2,1 MB de recibos antes de purga, sin contar índices ni páginas. Se usa un canal privado por participante activo. Para 20 segundos con seis plazas y siete cambios, estimar siete emisiones y hasta 42 recepciones, más altas, rotaciones, confirmaciones y consultas. A mil rondas son unas 49.000 unidades de envío y recepción estimadas. El fallback de 15 segundos añade cuatro consultas por minuto y cliente visible. No son mediciones de facturación ni de capacidad. Medir duración y mensajes reales en el panel por separado y reservar margen para Arcade antes de un lanzamiento.
