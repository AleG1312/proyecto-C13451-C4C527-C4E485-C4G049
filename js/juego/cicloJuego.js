// El servidor es quien simula la partida; este ciclo solo dibuja en cada
// cuadro el último estado que llegó por la red.

/**
 * Inicia el ciclo de dibujo: en cada cuadro se vuelve a pintar el estado
 * actual, sin actualizarlo.
 * @param {() => void} renderizar - Función que dibuja el estado en el canvas.
 */
export function iniciarBucleDibujo(renderizar) {
  /**
   * Dibuja el estado actual y pide el siguiente cuadro.
   */
  function ejecutarCuadro() {
    renderizar();
    window.requestAnimationFrame(ejecutarCuadro);
  }

  window.requestAnimationFrame(ejecutarCuadro);
}
