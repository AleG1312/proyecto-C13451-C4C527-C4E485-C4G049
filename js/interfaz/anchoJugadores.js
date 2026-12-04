/**
 * Ajusta las medidas de la partida que CSS solo no puede calcular:
 * - --alto-area: el alto libre del área del juego, del que game.css saca el
 *   ancho del mapa (16:9) para que quepa completo en la ventana.
 * - --ancho-mapa: el ancho de la caja del mapa, que se copia a la sección de
 *   jugadores (su hermana) para que las tarjetas midan lo mismo.
 * Ambas se actualizan cada vez que cambia el tamaño del elemento observado.
 */
export function igualarAnchoJugadores() {
  const area = document.querySelector(".area-juego");
  const mapa = document.querySelector(".canvas-contenedor");
  const jugadores = document.querySelector(".jugadores");

  if (!(area instanceof HTMLElement) ||
      !(mapa instanceof HTMLElement) ||
      !(jugadores instanceof HTMLElement)) {
    return;
  }

  const observadorArea = new ResizeObserver(() => {
    area.style.setProperty(
      "--alto-area",
      `${area.getBoundingClientRect().height}px`,
    );
  });

  const observadorMapa = new ResizeObserver(() => {
    jugadores.style.setProperty(
      "--ancho-mapa",
      `${mapa.getBoundingClientRect().width}px`,
    );
  });

  observadorArea.observe(area);
  observadorMapa.observe(mapa);
}
