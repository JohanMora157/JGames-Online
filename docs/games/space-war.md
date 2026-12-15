# Space War

Arcade vertical 2D con movimiento en ocho direcciones, enemigos de tres patrones, nave insignia cada cuatro oleadas, formación y disparos deterministas a 30 ticks por segundo. Cada nave comienza con tres vidas. Las ayudas son disparo doble y triple, escudo, reparación, misiles y disparo rápido.

- WASD o flechas para mover. Espacio para disparar, F para misil. En táctil se arrastra la nave y se mantiene pulsado Disparar.
- En cooperación, dos naves comparten oleada y puntuación. El anfitrión simula enemigos, proyectiles, ayudas y vidas. La derrota de una nave permite continuar a la otra. Un compañero desconectado deja de participar. La ronda termina al quedarse sin pilotos o al llegar al límite de simulación.
- El modo individual puede publicar en `space-war:solo:v1`. Edge repite cambios de dirección y botones a partir de un ticket firmado. Co-op muestra la puntuación dentro de la partida.
- El cliente conserva hasta 12 enemigos, 60 disparos y 4 ayudas en el estado compartido. La fase de espera entre oleadas y los snapshots reutilizan el transporte de juego.
- Para publicar, aplicar la migración 007, desplegar la función de ranking y habilitar `VITE_SPACE_BACKEND`. La aplicación permite jugar solo mientras se verifican los servicios remotos.
