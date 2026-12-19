# Operación

El 18/12/2026 el panel de la organización vinculada indicó Free, base de datos 0,035/0,5 GB, Realtime 723/2.000.000 mensajes y pico 6/200, funciones 57/500.000. Lectura puntual, compartida con Arcade.

1. Ejecutar npm ci y npm run test. Revisar el esquema remoto por separado, ya que las nueve migraciones anteriores se instalaron mediante SQL Editor.
2. Aplicar solo las migraciones nuevas de Casino en orden después de QA local. Las RPC usan auth.uid() y privilegios mínimos. El esquema casino debe permanecer fuera de Data API y publicaciones. No se necesitan secretos nuevos.
3. Verificar pg_cron y permisos antes de ejecutar supabase/operations/casino_cron.sql. Inspeccionar cron.job y cron.job_run_details por jobid. Sin Cron, el cierre lógico se calcula al consultar y se retrasa la limpieza sin clientes.
4. VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY son las variables públicas existentes. VITE_CASINO=true habilita la interfaz. Dejar apagado hasta verificar la versión.
5. Para retirar el módulo, desactivar enabled en casino.boards (general controla nuevas sesiones). Mantener consultas y cierre hasta que no haya exposición ni sesiones abiertas. Después desactivar la bandera. Conservar casino.scores.

Cada jugada instantánea usa una RPC de PostgreSQL con bloqueo por identidad y sesión. Los comandos llevan clave, sesión y revisión. Los inicios usan un ticket opaco de diez minutos con rotación al abrir. La purga elimina recibos y resúmenes tras 24 horas. El cierre al consultar no depende del reloj del navegador.

Tras migrar y comprobar realtime.send y realtime.messages en Supabase, aplicar supabase/operations/casino_realtime.sql. El canal privado casino por UUID solo emite invalidación. Los cambios de miembros rotan el tema. Sin Realtime el cliente cuenta con resincronización manual, al vencimiento y cada 15 segundos con mesa activa.
