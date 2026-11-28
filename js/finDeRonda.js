import { estadoPartida } from "./estado/estadoPartida.js";
import {
  eliminarEstadoPartida,
  restaurarEstadoPartida,
} from "./estado/persistencia.js";

/** @typedef {import("./estado/tipos.js").EstadoPartida} EstadoPartida */

const NOMBRES_ROL = Object.freeze({
  corredor: "Corredor",
  atrapador: "Atrapador",
});

const tituloResumen = document.querySelector("#titulo-resumen");
const nombreCorredor = document.querySelector("#nombre-corredor");
const nombreAtrapador = document.querySelector("#nombre-atrapador");
const puntajeCorredor = document.querySelector("#puntaje-corredor");
const puntajeAtrapador = document.querySelector("#puntaje-atrapador");
const ganadorRonda = document.querySelector("#ganador-ronda");
const etiquetaGanador = document.querySelector("#etiqueta-ganador");
const motivoRonda = document.querySelector("#motivo-ronda");
const accionFinRonda = document.querySelector("#accion-fin-ronda");

if (!(tituloResumen instanceof HTMLLegendElement) ||
    !(nombreCorredor instanceof HTMLHeadingElement) ||
    !(nombreAtrapador instanceof HTMLHeadingElement) ||
    !(puntajeCorredor instanceof HTMLSpanElement) ||
    !(puntajeAtrapador instanceof HTMLSpanElement) ||
    !(ganadorRonda instanceof HTMLSpanElement) ||
    !(etiquetaGanador instanceof HTMLElement) ||
    !(motivoRonda instanceof HTMLParagraphElement) ||
    !(accionFinRonda instanceof HTMLAnchorElement)) {
  throw new Error("No se encontraron los datos del resultado de la ronda.");
}

/**
 * Describe a un jugador por su rol y su nombre, por ejemplo
 * "Atrapador (Filibustero)".
 * @param {EstadoPartida} estado
 * @param {"corredor"|"atrapador"} rol
 * @returns {string}
 */
function describirJugador(estado, rol) {
  return `${NOMBRES_ROL[rol]} (${estado.jugadores[rol].nombre})`;
}

/**
 * Muestra qué ronda terminó, los nombres y los puntajes acumulados.
 * @param {EstadoPartida} estado
 */
function mostrarMarcador(estado) {
  tituloResumen.textContent =
    `Resumen de la ronda ${estado.ronda.actual} de ${estado.ronda.total}`;
  nombreCorredor.textContent = estado.jugadores.corredor.nombre;
  nombreAtrapador.textContent = estado.jugadores.atrapador.nombre;
  puntajeCorredor.textContent = String(estado.puntajes.corredor);
  puntajeAtrapador.textContent = String(estado.puntajes.atrapador);
}

/**
 * Muestra quién ganó la ronda.
 * @param {EstadoPartida} estado
 */
function mostrarGanadorRonda(estado) {
  const { ganador } = estado.ronda;

  if (ganador !== null) {
    ganadorRonda.textContent = describirJugador(estado, ganador);
  }
}

/**
 * Muestra el resultado final cuando la partida se terminó desde la pausa.
 * @param {EstadoPartida} estado
 */
function mostrarFinalizacionManual(estado) {
  etiquetaGanador.textContent = "Resultado de la partida:";
  ganadorRonda.textContent = estado.ganadorPartida === null
    ? "Empate"
    : describirJugador(estado, estado.ganadorPartida);
  motivoRonda.textContent = "La partida se terminó desde el menú de pausa.";
  accionFinRonda.textContent = "Menú principal";
  accionFinRonda.href = "index.html";
  eliminarEstadoPartida();
}

// Recupera los datos guardados al terminar la ronda en game.html.
if (restaurarEstadoPartida(estadoPartida)) {
  mostrarMarcador(estadoPartida);

  if (estadoPartida.finalizacionManual) {
    mostrarFinalizacionManual(estadoPartida);
  } else {
    mostrarGanadorRonda(estadoPartida);
  }
}
