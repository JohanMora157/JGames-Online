# JGames Online

Arcade web en español. Incluye Snake clásico, Pong, Traffic Racer, Tank Battle y Snake Arena. Las partidas locales se juegan sin cuenta. El ranking y las salas usan una sesión técnica anónima de Supabase.

## Desarrollo local

Usa Node 24 LTS. Desde la raíz, ejecuta:

```sh
npm ci
npm run dev
```

Para verificar el código:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Playwright usa Microsoft Edge. Las pruebas de navegador arrancan Vite con Supabase deshabilitado. El test WebRTC intercambia señales con Playwright y abre conexiones de datos reales entre dos contextos. Las pruebas SQL usan PostgreSQL embebido con roles locales. Los resultados y límites de cada verificación se registran en [STATUS](docs/STATUS.md).

## Supabase Free

1. Comprueba que el proyecto sea el correcto y que esté en el plan Free. Aplica las migraciones de `supabase/migrations/` por orden de nombre a través de SQL Editor o con una sesión de CLI autorizada y `supabase db push --dry-run`.
2. Habilita el acceso anónimo en Auth y los canales privados de Realtime. La aplicación crea la sesión cuando se necesita un ticket de ranking o se entra a una sala.
3. En Secrets de Edge Functions, configura `RANK_HMAC_SECRET` con al menos 32 caracteres aleatorios y `RANK_ALLOWED_ORIGINS` con una lista de orígenes separados por comas. Despliega `rank` con la CLI. La función verifica el JWT con Supabase Auth y las puntuaciones con replay de servidor.
4. Copia `.env.example` a `.env.local` y asigna únicamente la URL pública y la clave publishable del proyecto. El STUN público gratuito de Cloudflare se usa por defecto y se puede ajustar con VITE_WEBRTC_STUN_URL. [Documentación de Cloudflare](https://developers.cloudflare.com/realtime/turn/faq/). La conexión limitada de Pong y Traffic Racer 1v1 queda desactivada por defecto y usa reservas con cupo y caducidad cuando se habilita.
5. Verifica clasificación, sesión invitada y salas con dos cuentas anónimas de prueba. Evita sembrar puntuaciones ficticias en el proyecto público.

Los modos en línea dependen de que la red permita WebRTC o del cupo de conexión limitada habilitado. Los resultados multijugador se mantienen en la sesión. Las clasificaciones persistentes corresponden a Snake clásico y Traffic Racer individual.

El proyecto verificado recibió las migraciones desde SQL Editor. La CLI puede requerir registrar esas versiones como aplicadas antes de un futuro push. Enlaza el proyecto correcto, compara el esquema y el historial, y solo después repara las versiones ya ejecutadas con `supabase migration repair <versiones> --status applied --remote`. No reapliques los archivos a un esquema que ya los contiene. [Referencia de migraciones](https://supabase.com/docs/reference/cli/supabase-migration-repair).

## Netlify Free

El archivo `netlify.toml` define Node 24, el comando de build y el directorio `dist`. `public/_redirects` habilita acceso directo a rutas SPA. Configura las variables públicas en el sitio Free y conecta `main` para producción después de completar la aceptación. Usa `develop` como rama de integración. Las credenciales administrativas y el secreto HMAC se administran en Supabase. Añade la URL HTTPS final a RANK_ALLOWED_ORIGINS en Edge Functions para habilitar el ranking desde ese origen.

La documentación de arquitectura, reglas, permisos y aceptación está en [docs/00-index.md](docs/00-index.md).

## Sugerencias y correo

1. Aplica `20261215000100_suggestions.sql` en el proyecto Supabase. Con la URL pública y la clave publishable del mismo proyecto, el enlace **Sugerencias** ya puede guardar mensajes. Usa la sesión anónima existente, admite hasta tres mensajes cada 24 horas por invitado y mantiene el contenido privado.
2. Para recibir un correo por cada sugerencia, usa [Resend Free](https://resend.com/pricing). Verifica un dominio remitente propio y crea una clave de solo envío. En **Edge Functions → Secrets** configura `RESEND_API_KEY`, `SUGGESTION_EMAIL_FROM`, `SUGGESTION_EMAIL_TO` con el buzón del propietario y `SUGGESTION_EMAIL_WORKER_TOKEN` con un valor aleatorio de al menos 32 caracteres. Deja estas variables fuera de Netlify.
3. Despliega `suggestion-email` con `supabase functions deploy suggestion-email`. En [Supabase Vault](https://supabase.com/docs/guides/database/vault), guarda la URL del proyecto como `suggestion_project_url`, su JWT público legacy con rol `anon` como `suggestion_project_anon_jwt` y el token privado como `suggestion_email_worker_token`. La pasarela valida el JWT y la función verifica el token privado del programador. Ejecuta [el SQL de programación](supabase/operations/schedule-suggestion-email.sql) como administrador. Cada minuto se revisa la cola y se llama a la función solo si hay envíos listos.
4. Envía una sugerencia real, confirma el mensaje de éxito, revisa la fila en `suggestions` y comprueba el correo. `email_sent_at` confirma que Resend aceptó el envío. Si falla temporalmente, la sugerencia queda guardada y se reintenta después de diez minutos. Si la cuenta Free supera su cuota de 100 correos diarios o 3.000 al mes, la cola espera a que el proveedor acepte más envíos.

## Modos del pulido y activación

Snake clásico y Traffic Racer conservan sus replays v1. Las carreteras temáticas son de práctica. La supervivencia clasificatoria de Tank Battle se juega en Base militar y puntúa 100 por enemigo más 25 por la mejor racha. Space War valida el individual con una semilla firmada y una repetición de controles.

En una instancia con las seis migraciones iniciales, aplica 007 y 008 en orden y despliega la función Edge rank actualizada. Comprueba un ticket anónimo y una sala Space War con dos clientes antes de habilitar VITE_SPACE_BACKEND y VITE_TANK_RANKED en el despliegue del cliente. El resultado cooperativo vive en la sala.
