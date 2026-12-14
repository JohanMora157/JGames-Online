# Infraestructura Free y operación

Referencias comprobadas 14/12/2026; los planes pueden cambiar y cuentas antiguas pueden tener otros límites. Supabase Free muestra 2M mensajes Realtime/mes, 200 conexiones simultáneas peak, 500k invocaciones Edge Functions; docs Realtime límites por segundo consultar antes de load test. Netlify plan Free basado en créditos: 300 créditos/mes límite duro, deploy producción 15 créditos, también consumen recursos otras categorías. No asumir cuota disponible completa ni que previews no consumen tráfico. Confirmar dashboard del propietario; no habilitar upgrades ni add-ons.

URLs de referencia:
- https://supabase.com/pricing
- https://supabase.com/docs/guides/realtime/limits
- https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages
- https://supabase.com/docs/guides/realtime/authorization
- https://supabase.com/docs/guides/auth/auth-anonymous
- https://supabase.com/docs/guides/auth/rate-limits
- https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels
- https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols
- https://developers.openai.com/blog/skills-agents-sdk

## Netlify
Crear `netlify.toml` con build `npm run build`, publish `dist`, versión Node compatible, rewrite SPA `/* /index.html 200` después de reglas específicas; assets versionados cache immutable, HTML no cache largo. HTTPS, encabezados razonables (CSP según hosts Supabase/WebSocket/ICE y Phaser, no romper ejecución; no `unsafe-eval` por comodidad), referrer policy, nosniff. No Functions Netlify para game loop. Supabase Functions para ranking. Configurar env públicas por UI/CLI autenticada. No service role/HMAC en build. Verificar site correcto y plan Free, enlazar GitHub. Si no hay acceso, dejar instrucciones exactas y no inventar deploy URL. Usar develop + previews/manual local; main producción solo releases verificadas. No push por cada corrección de UI a rama productiva; 15 créditos por deploy en plan actual. Evitar auto deploys adicionales si no necesarios. No publicar app rota para cumplir push.

## Dominio
Dominio Hostinger exacto no suministrado. No asumir nombre ni tocar DNS aún. Cuando propietario lo proporcione y autorice, agregar custom domain en Netlify, seguir registros específicos que indique sitio, preservar MX/TXT de correo, comprobar HTTPS y redirección canonical. No mover nameservers sin motivo. README con pasos de configuración y rollback.

## Coste y degradación
Juego local sin API por frame, lazy chunks, assets originales comprimidos, audio ligero, no CDN de pago, no analytics externos obligatorios, no polling masivo. Cache ranking 30–60s, list rooms solo al entrar/reload o intervalo 15–30s mientras visible (detener oculto). Presence limitada a sala, signaling ephemeral. AbortController/timeouts y retries con backoff/jitter. Si Supabase pausado/inaccesible, juegos local siguen; online/records muestran no disponible. Si Netlify agota créditos puede parar site; no prometer disponibilidad 24/7. Config flags desactivar fallback/online por juego sin recompra. Verificar dashboard uso de mensajes, auth, egress, functions, DB y créditos antes de release y periódicamente por propietario. No scripts de carga grandes contra Free remoto; test intensivo local. No fake users, scores ni partidas en producción.
