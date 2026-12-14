# JGames Online — instrucciones obligatorias para Codex

## Antes de editar
- Lee `docs/00-index.md`, `docs/01-bootstrap-git.md`, `docs/02-product.md` y `docs/10-roadmap.md`. Lee los documentos especializados de la fase, no cargues indiscriminadamente todos los archivos en cada iteración. Usa las skills de `.agents/skills/` cuando correspondan.
- El usuario abrió una carpeta local no clonada; contiene un TXT de Supabase. Inspecciona nombres de archivos, Git, herramientas y permisos. Nunca imprimas ni copies el contenido secreto a chat, logs, diffs, commits o documentación. Protege el TXT antes de cualquier staging. No borres archivos del usuario.
- Remoto autorizado: `https://github.com/JohanMora157/JGames-Online.git`. Verifica remoto e historial en vivo. Inicializa o integra sin perder archivos; no force push, no reset --hard, no clean destructivo. Consulta `01-bootstrap-git.md`.
- El usuario solicita construir y subir al repo, con commits incrementales. No te limites a proponer un plan: implementa, prueba, corrige y avanza por fases mientras haya contexto y permisos. Si falta acceso externo, continúa todo lo local y documenta el bloqueo exacto; no inventes éxito.

## Contrato de producto
- Cero costo recurrente: Netlify Free + Supabase Free + GitHub; dominio Hostinger existente. Nada de VPS, servicios de pago, pruebas con tarjeta, upgrades ni autoscaling facturable. Verifica límites reales antes de activar una función.
- Abrir, elegir, jugar. Sin registro, login, correo, contraseña, perfil público ni onboarding obligatorio. Identidad técnica anónima bajo demanda para ranking y salas, reutiliza sesión. Nick opcional online y solo solicitar nombre para publicar récord elegible.
- Cinco juegos: Snake clásico; Pong; Traffic Racer; Tank Battle; Snake Arena (inspiración Slither.io, sin copiar marca ni assets). Juegos reales, responsive, teclado y tacto, con modos locales y online según especificaciones.
- Ranking persistente: máximo diez filas por tablero. No guardar resultados fuera del top 10, historial de partidas ni replay permanente. Revalidar y podar transaccionalmente. No clasificaciones online permanentes hasta disponer de mecanismo confiable; ranking en vivo de arena es efímero.
- Online casual: WebRTC host-authoritative entre navegadores, Supabase para señalización/rooms, fallback Realtime limitado, nunca almacenar frames en DB. No prometer conectividad universal ni antitrampas absoluta.

## Ingeniería
- React + TypeScript estricto + Vite + Phaser, CSS/Tailwind según `04-ui-ux.md`; Supabase JS, migraciones SQL y Edge Functions; Vitest y Playwright. Versiones estables compatibles verificadas, lockfile, Node LTS. Evita paquetes innecesarios.
- Separar lógica pura de render, UI de servicios, transporte de protocolo. Carga lazy de juegos, contrato común, liberar escenas/timers/input/audio/canales al salir. No duplicar ranking ni salas por juego.
- Claves públicas únicamente en cliente; secret/service_role/DB password/access token y HMAC server-only. RLS y GRANT mínimos; funciones sensibles verifican JWT, inputs y membership. No logging sensible. No modificar seguridad para hacer pasar pruebas.
- No placeholders como producto, botones muertos, bots que se hagan pasar por humanos, screenshots ajenos como portadas finales, ni funciones que devuelvan mock en producción. Mocks solo tests explícitos. Si algo no está disponible, mostrarlo y registrar bloqueo.
- Respeta diseño y estructura existente al cambiar una función; no refactor masivo injustificado. Nombres consistentes, componentes pequeños, sin `any` salvo justificación. Código/commits en inglés; UI español por defecto, preparada para i18n.

## Entrega y continuidad
- Por fase ejecuta lint, typecheck, test, build y pruebas específicas; inspecciona diffs y secretos antes de `git add` selectivo. Commits pequeños convencionales y push de ramas autorizadas; nunca un push por cada despliegue de producción. Consulta `09-testing-release.md`.
- Actualiza `docs/STATUS.md` en cada hito con estado, comandos/resultados, evidencia sin secretos, decisiones, archivos y siguiente acción. Distingue probado local, remoto, manual y pendiente.
- No marcar una tarea completa si falta su criterio de aceptación. No afirmar que Supabase, GitHub o Netlify están configurados si no hay verificación real. No pidas al usuario decisiones menores que ya tienen defaults; sí reporta acciones irreversibles, accesos faltantes o conflictos.
