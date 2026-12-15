# Snake clásico — `snake`

Individual, tablero cuadriculado 24x24, snake inicial longitud 3 centrada, dirección derecha; fondo oscuro, comida contrastada, cuerpo con esquinas redondeadas, animación discreta. Flechas/WASD y swipe o D-pad táctil. No reversa de 180°, buffer de hasta 2 giros válidos, máximo uno por tick. Pausa local botón/ESC, pausa al perder foco; no inputs durante pausa. Colisión borde o cuerpo (cola que se mueve no cuenta salvo crecimiento), game over. Comer +10, crecer una celda, nueva comida en celda libre elegida por PRNG determinista. Si llena tablero, victoria. Velocidad inicial 6 ticks/s, +1 cada 5 comidas hasta 15; renderer interpola visualmente sin alterar lógica. Score entero máximo según tablero. Reinicio limpio con seed nueva; no reusar ticket. Sonido comer/muerte y mute.

Ranked `snake:classic:v1`: motor puro integer grid y PRNG reproducible, seed ticket; inputs log compactos `{tick,direction}` normalizados, no timestamps cliente como autoridad. Replay reproduce legal turn, collision, crecimiento y food; solo score calculado terminal, validar duración/ticks y tamaño. Limitar partida puntuable a 20 min conforme ticket; terminar como time limit con score si reglas lo definen, pausa larga invalida ticket pero permite jugar. No agregar score por tiempo. Unranked usa seed local, no registro. Input log temporal solo memoria y se descarta al terminar/no clasificar/salir.

Aceptación: 10 comidas =100, crecimiento correcto, no giro reverso, food no aparece en cuerpo, cola vacante legal, colisiones borde/cuerpo, full board, reproducibilidad de seed+inputs, misma lógica Edge/cliente, mobile swipe no desplaza página dentro canvas; salir/reiniciar libera recursos. Ranking según docs/05.

## Pulido vigente

La escena añade skins, ojos orientados, fruta y un anillo al comer. El tablero y el replay clasificado conservan las mismas reglas v1.
