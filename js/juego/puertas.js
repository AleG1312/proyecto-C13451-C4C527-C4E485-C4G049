import { obtenerRectangulo, seSolapan } from "./colisiones.js";

/** @typedef {import("../estado/tipos.js").Rectangulo} Rectangulo */
/** @typedef {import("../estado/tipos.js").Puerta} Puerta */
/** @typedef {import("../estado/tipos.js").Jugador} Jugador */
/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

// Margen alrededor de la puerta que cuenta como "un jugador cerca".
// Debe ser mayor que cero para que la puerta se abra antes de que el
// jugador choque con la puerta cerrada.
const UMBRAL_CERCANIA_PX = 8;

// Tiempo que la puerta permanece abierta después de que el último
// jugador se aleja, antes de volver a cerrarse.
const DEMORA_CIERRE_MS = 500;

/**
 * Devuelve el área de detección de la puerta ampliada por el umbral de cercanía.
 * @param {Puerta} puerta
 * @returns {Rectangulo}
 */
function obtenerAreaCercana(puerta) {
  return {
    x: puerta.x - UMBRAL_CERCANIA_PX,
    y: puerta.y - UMBRAL_CERCANIA_PX,
    ancho: puerta.ancho + UMBRAL_CERCANIA_PX * 2,
    alto: puerta.alto + UMBRAL_CERCANIA_PX * 2,
  };
}

/**
 * Indica si algún jugador está lo bastante cerca de la puerta como para abrirla.
 * @param {Puerta} puerta
 * @param {Jugador[]} jugadores
 * @returns {boolean}
 */
function hayJugadorCerca(puerta, jugadores) {
  const areaCercana = obtenerAreaCercana(puerta);
  return jugadores.some((jugador) =>
    seSolapan(obtenerRectangulo(jugador), areaCercana)
  );
}

/**
 * Programa el cierre de la puerta una vez transcurrida la demora.
 * @param {Puerta} puerta
 * @param {number} ahoraMs
 */
function programarCierre(puerta, ahoraMs) {
  if (puerta.cierraEnMs === null) {
    puerta.cierraEnMs = ahoraMs + DEMORA_CIERRE_MS;
  }
}

/**
 * Cierra la puerta cuando vence el contador de demora.
 * @param {Puerta} puerta
 * @param {number} ahoraMs
 */
function cerrarSiVence(puerta, ahoraMs) {
  if (puerta.cierraEnMs !== null && ahoraMs >= puerta.cierraEnMs) {
    puerta.abierta = false;
    puerta.cierraEnMs = null;
  }
}

/**
 * Deja todas las puertas cerradas y sin contadores, como al iniciar la ronda.
 * @param {Mapa} mapa
 */
export function reiniciarPuertas(mapa) {
  mapa.puertas.forEach((puerta) => {
    puerta.abierta = false;
    puerta.cierraEnMs = null;
  });
}

/**
 * Actualiza las puertas del mapa: una puerta se abre cuando un jugador está
 * cerca; cuando el último jugador se aleja, espera DEMORA_CIERRE_MS antes de
 * volver a cerrarse, y el contador se reinicia si alguien regresa antes.
 * Cerrada bloquea a ambos jugadores (también el dash) y también las balas.
 * @param {EstadoPartida} estado
 * @param {number} ahoraMs
 */
export function actualizarPuertas(estado, ahoraMs) {
  const jugadores = Object.values(estado.jugadores);

  for (const puerta of estado.mapa.puertas) {
    if (hayJugadorCerca(puerta, jugadores)) {
      puerta.abierta = true;
      puerta.cierraEnMs = null;
    } else if (puerta.abierta) {
      programarCierre(puerta, ahoraMs);
      cerrarSiVence(puerta, ahoraMs);
    }
  }
}
