# Estado inicial — pendiente de ejecución por Codex

Fecha de preparación: 14/12/2026. Este archivo debe mantenerse con evidencia real, no es una lista de trabajos completados.

- [ ] Fase 0: inspeccionar carpeta local y TXT privadamente; proteger secretos.
- [ ] Verificar remoto e inicializar Git sin pérdida.
- [ ] Confirmar acceso Supabase API / DDL / Auth settings / Functions.
- [ ] Fase 1: shell y build.
- [ ] Fase 2: Snake clásico.
- [ ] Fase 3: top10 y Supabase.
- [ ] Fase 4: Traffic solo.
- [ ] Fase 5: salas y transporte.
- [ ] Fase 6: Pong.
- [ ] Fase 7: Tanks.
- [ ] Fase 8: Traffic online y Snake Arena.
- [ ] Fase 9: QA, release y Netlify.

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
