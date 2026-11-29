import { obtenerRectangulo, seSolapan } from "./colisiones.js";
import { notificar } from "../estado/realimentacion.js";

/** @typedef {import("../estado/tipos.js").Puerta} Puerta */
/** @typedef {import("../estado/tipos.js").Jugador} Jugador */
/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

// Tiempo que el corredor debe permanecer encima y tiempo que dura cerrada.
const PERMANENCIA_PARA_CERRAR_MS = 2000;
const DURACION_CERRADA_MS = 4000;

/**
 * Reabre la puerta cuando vence su tiempo cerrada.
 * @param {Puerta} puerta
 * @param {number} ahoraMs
 */
function reabrirSiCorresponde(puerta, ahoraMs) {
  if (puerta.abreEnMs === null || ahoraMs < puerta.abreEnMs) {
    return;
  }

  puerta.abierta = true;
  puerta.abreEnMs = null;
}

/**
 * Saca a un jugador hacia el lado más cercano para que no quede atrapado
 * dentro de la puerta cerrada.
 * @param {Puerta} puerta
 * @param {Jugador} jugador
 */
function expulsarJugador(puerta, jugador) {
  const centroPuerta = puerta.x + puerta.ancho / 2;
  const centroJugador = jugador.posicion.x + jugador.ancho / 2;

  jugador.posicion.x = centroJugador < centroPuerta
    ? puerta.x - jugador.ancho
    : puerta.x + puerta.ancho;
}

/**
 * Cierra la puerta, saca a quien esté dentro y programa su reapertura.
 * @param {Puerta} puerta
 * @param {Jugador[]} jugadores
 * @param {number} ahoraMs
 */
function cerrarPuerta(puerta, jugadores, ahoraMs) {
  puerta.abierta = false;
  puerta.cierraEnMs = null;
  puerta.abreEnMs = ahoraMs + DURACION_CERRADA_MS;

  jugadores
    .filter((jugador) => seSolapan(obtenerRectangulo(jugador), puerta))
    .forEach((jugador) => expulsarJugador(puerta, jugador));
}

/**
 * Cuenta cuánto lleva el corredor sobre la puerta.
 * @param {Puerta} puerta
 * @param {Jugador} corredor
 * @param {number} ahoraMs
 * @returns {boolean} Indica si ya cumplió el tiempo para cerrarla.
 */
function cumplioPermanencia(puerta, corredor, ahoraMs) {
  if (!seSolapan(obtenerRectangulo(corredor), puerta)) {
    puerta.cierraEnMs = null;
    return false;
  }

  if (puerta.cierraEnMs === null) {
    puerta.cierraEnMs = ahoraMs + PERMANENCIA_PARA_CERRAR_MS;
    return false;
  }

  return ahoraMs >= puerta.cierraEnMs;
}

/**
 * Deja todas las puertas abiertas y sin contadores, como al iniciar ronda.
 * @param {Mapa} mapa
 */
export function reiniciarPuertas(mapa) {
  mapa.puertas.forEach((puerta) => {
    puerta.abierta = true;
    puerta.cierraEnMs = null;
    puerta.abreEnMs = null;
  });
}

/**
 * Actualiza las puertas: el corredor cierra una puerta quedándose encima
 * un par de segundos, y la puerta se vuelve a abrir sola tras un tiempo.
 * Cerrada bloquea a ambos jugadores (también el dash), pero no las balas.
 * @param {EstadoPartida} estado
 * @param {number} ahoraMs
 */
export function actualizarPuertas(estado, ahoraMs) {
  const corredor = estado.jugadores.corredor;
  const jugadores = Object.values(estado.jugadores);

  for (const puerta of estado.mapa.puertas) {
    if (!puerta.abierta) {
      reabrirSiCorresponde(puerta, ahoraMs);
    } else if (cumplioPermanencia(puerta, corredor, ahoraMs)) {
      cerrarPuerta(puerta, jugadores, ahoraMs);
      notificar(estado, "puerta-cerrada");
    }
  }
}
