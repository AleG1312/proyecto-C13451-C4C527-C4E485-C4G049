import { actualizarPuertas } from "./puertas.js";
import { actualizarDash } from "./dash.js";
import { actualizarDisparo } from "./disparo.js";
import { actualizarMovimiento } from "./movimiento.js";
import { evaluarFinDeRonda } from "./rondas.js";

/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

/**
 * Avanza la partida un cuadro: mecánicas, reloj y fin de ronda.
 * No toca el DOM, así que la usan tanto el servidor como game.html.
 * Las entradas se leen de `estado.entradas`; quien llama las llena antes.
 * @param {EstadoPartida} estado
 * @param {number} deltaMs - Tiempo transcurrido desde el cuadro anterior.
 * @returns {"fin-ronda"|"fin-partida"|null} Resultado si la ronda terminó.
 */
export function avanzarPartida(estado, deltaMs) {
  if (estado.fase !== "jugando") {
    return null;
  }

  // El reloj de la ronda se detiene en pausa y reinicia en cada ronda.
  const ahoraMs = estado.tiempo.transcurridoMs;
  actualizarPuertas(estado, ahoraMs);
  actualizarDash(estado, ahoraMs, deltaMs);
  actualizarDisparo(estado, ahoraMs);
  actualizarMovimiento(estado, deltaMs);

  estado.tiempo.transcurridoMs += deltaMs;
  estado.tiempo.restanteMs = Math.max(0, estado.tiempo.restanteMs - deltaMs);

  return evaluarFinDeRonda(estado);
}
