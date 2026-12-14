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
