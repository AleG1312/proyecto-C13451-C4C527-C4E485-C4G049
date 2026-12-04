/**
 * Mantiene las tarjetas de los jugadores con el mismo ancho que la caja del
 * mapa. El ancho del mapa sale del alto libre de la ventana (game.css), así
 * que CSS solo no puede pasárselo a la sección de jugadores, que es su
 * hermana: se copia aquí en la variable --ancho-mapa cada vez que cambia.
 */
export function igualarAnchoJugadores() {
  const mapa = document.querySelector(".canvas-contenedor");
  const jugadores = document.querySelector(".jugadores");

  if (!(mapa instanceof HTMLElement) || !(jugadores instanceof HTMLElement)) {
    return;
  }

  const observador = new ResizeObserver(() => {
    jugadores.style.setProperty(
      "--ancho-mapa",
      `${mapa.getBoundingClientRect().width}px`,
    );
  });

  observador.observe(mapa);
}
