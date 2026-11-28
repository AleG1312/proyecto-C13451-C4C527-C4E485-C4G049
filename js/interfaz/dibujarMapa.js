/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").Rectangulo} Rectangulo */
/** @typedef {import("../estado/tipos.js").Puerta} Puerta */

// Colores de los bloques del escenario sobre el fondo oscuro del canvas.
const COLOR_FONDO = "#0d1f42";
const COLOR_PARED = "#8b5e34";
const COLOR_PLATAFORMA = "#d9a441";
// Las puertas usan colores distintos según su estado: rojo cuando bloquean
// el paso y verde cuando dejan pasar (además de la forma: relleno vs. borde).
const COLOR_PUERTA_CERRADA = "#d71920";
const COLOR_PUERTA_ABIERTA = "#43c465";

/**
 * Rellena un rectángulo con un color sólido.
 * @param {CanvasRenderingContext2D} contexto
 * @param {Rectangulo} rectangulo
 * @param {string} color
 */
function rellenarRectangulo(contexto, rectangulo, color) {
  contexto.fillStyle = color;
  contexto.fillRect(
    rectangulo.x,
    rectangulo.y,
    rectangulo.ancho,
    rectangulo.alto,
  );
}

/**
 * Dibuja una puerta según su estado: rellena de rojo si está cerrada
 * (bloquea el paso) y solo el borde verde si está abierta (deja pasar).
 * @param {CanvasRenderingContext2D} contexto
 * @param {Puerta} puerta
 */
function dibujarPuerta(contexto, puerta) {
  if (puerta.abierta) {
    contexto.strokeStyle = COLOR_PUERTA_ABIERTA;
    contexto.strokeRect(puerta.x, puerta.y, puerta.ancho, puerta.alto);
  } else {
    contexto.fillStyle = COLOR_PUERTA_CERRADA;
    contexto.fillRect(puerta.x, puerta.y, puerta.ancho, puerta.alto);
  }
}

/**
 * Dibuja el fondo y los elementos del mapa como bloques de color sólido.
 * @param {CanvasRenderingContext2D} contexto
 * @param {Mapa} mapa
 */
export function dibujarMapa(contexto, mapa) {
  rellenarRectangulo(
    contexto,
    { x: 0, y: 0, ancho: mapa.ancho, alto: mapa.alto },
    COLOR_FONDO,
  );

  mapa.paredes.forEach((pared) => rellenarRectangulo(contexto, pared, COLOR_PARED));
  mapa.plataformas.forEach((plataforma) =>
    rellenarRectangulo(contexto, plataforma, COLOR_PLATAFORMA)
  );
  mapa.puertas.forEach((puerta) => dibujarPuerta(contexto, puerta));
}
