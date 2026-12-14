# Arquitectura y contrato de módulos

SPA estática React + TypeScript + Vite servida por Netlify, Phaser cargado por juego. Supabase PostgreSQL/Auth anónimo/Edge Functions/Realtime; WebRTC entre peers con anfitrión de simulación. Monorepo simple de un package npm, sin backend Node persistente ni microservicios pagados. Elegir Node LTS y dependencias compatibles con documentación oficial y lockfile. React Router para rutas, CSS tokens + Tailwind si integración estable. Estado local React/context; no Redux por defecto.

## Árbol objetivo (Codex lo crea)
```
src/
  app/                  router, providers, shell, error boundaries
  components/           UI compartida y accesibilidad
  features/
    catalog/            tarjetas y filtros
    leaderboard/        consulta, cutoff, diálogo record
    guest-session/      auth anónima diferida, singleton
    lobby/              sala, lista, enlaces, ready
  games/
    core/               GameDefinition, GameMount, Phaser bridge, lifecycle
    registry.ts         metadata y lazy loaders
    snake/              adapter, renderer, input, scenes
    pong/
    traffic-racer/
    tank-battle/
    snake-arena/
  multiplayer/          room service, transport, protocol, host simulation, interpolation
  services/             Supabase singleton, ranking client, environment
  styles/               tokens, responsive, global
  i18n/                 strings ES centralizadas
shared/
  rules/                TS puro determinista, snake y traffic replay
  protocol/             tipos/schema runtime y versionado
supabase/
  migrations/           SQL versionado
  functions/            rank-start, rank-qualify, rank-submit (o router equivalente)
  config.toml
  seed.sql              solo catálogo base / local fixtures separados
public/assets/          arte propio y licencias
 tests/                 unit, integration, e2e
```
La lógica pura que comparten navegador y Deno debe ser importable sin Phaser, DOM, Node APIs o alias no resueltos. Colocar dentro de `supabase/functions/_shared/` si bundler de Edge no acepta ruta externa, y consumir desde Vite sin duplicar; probar ambos runtimes. No usar floating point no determinista para replay; ticks y enteros.

## Contratos
GameDefinition: slug estable, titleKey, descriptionKey, cover, modes, min/maxPlayers, rankedBoard opcional, lazy loader. GameMount: root HTMLElement, mode, session config, input config, callbacks `onReady`, `onGameOver(result)`, `onExit`, `onError`; dispose idempotente. React controla shell; Phaser controla canvas, no setState por frame. `GameResult` incluye mode, score entero opcional, winner opcional, duration, run context; ranking service solo acepta board permitido. `MatchEngine` procesa input validado por peer/tick, step fijo, snapshot y terminal result. `Transport` conecta, sendReliable, sendState, onMessage, close, status; WebRTC, Broadcast fallback y mock exclusivamente test; no acoplar juego a Supabase.

Cada modo tiene descriptor de controles, reglas versionadas y assets. Input abstrae teclado, mouse, touch; ignorar input fuera del foco; limpiar teclas al blur. Phaser SCALE FIT/CENTER_BOTH o canvas adaptativo según juego; resize observador, pixel ratio limitado, no recrear instancia en render. Lazy imports con chunks independientes; catalog no descarga Phaser ni todas texturas. Eliminar listeners, workers/timers/channels, peer connections y audio en dispose. Evitar listeners duplicados al remontar bajo React StrictMode.

## Flujos de datos
Local: UI → adapter → engine/render → resultado → leaderboard service si puntuable. Supabase nunca recibe cada frame. Inicio puntuable solicita run ticket en background y no impide jugar si falla; modo offline no elegible salvo ticket válido. Online: room RPC → canal privado señalización → WebRTC → anfitrión simula → peers interpolan → fin efímero. Persistir solo sala y membership temporales, top10 y metadatos mínimos de seguridad. No perfiles, historial ni eventos masivos.

## Extender con nuevo juego
Crear `docs/games/<slug>.md`, lógica pura, adapter, assets originales, metadata registry; definir modo/board y versión de reglas; tests y pruebas manuales. Reutilizar shell, ranking, guest session, lobby y transport. No duplicar servicios ni introducir infraestructura nueva sin aprobación.
