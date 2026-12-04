import { obtenerSesion } from "./estado/almacenamiento.js";
import { alRecibir, conectar } from "./red/conexion.js";
import {
  ESPERA_ENTRE_RONDAS_MS,
  EVENTOS_SERVIDOR,
  FASES,
} from "./red/protocolo.js";

const tituloResumen = document.querySelector("#titulo-resumen");
const nombreCorredor = document.querySelector("#nombre-corredor");
const nombreAtrapador = document.querySelector("#nombre-atrapador");
const puntajeCorredor = document.querySelector("#puntaje-corredor");
const puntajeAtrapador = document.querySelector("#puntaje-atrapador");
const ganadorRonda = document.querySelector("#ganador-ronda");
const etiquetaGanador = document.querySelector("#etiqueta-ganador");
const motivoRonda = document.querySelector("#motivo-ronda");
const accionFinRonda = document.querySelector("#accion-fin-ronda");
const cuentaRegresiva = document.querySelector("#cuenta-regresiva");

if (!(tituloResumen instanceof HTMLLegendElement) ||
    !(nombreCorredor instanceof HTMLHeadingElement) ||
    !(nombreAtrapador instanceof HTMLHeadingElement) ||
    !(puntajeCorredor instanceof HTMLSpanElement) ||
    !(puntajeAtrapador instanceof HTMLSpanElement) ||
    !(ganadorRonda instanceof HTMLElement) ||
    !(etiquetaGanador instanceof HTMLElement) ||
    !(motivoRonda instanceof HTMLParagraphElement) ||
    !(accionFinRonda instanceof HTMLAnchorElement) ||
    !(cuentaRegresiva instanceof HTMLElement)) {
  throw new Error("No se encontraron los datos del resultado de la ronda.");
}

// Sin sesión no hay sala a la cual volver: se entra desde el inicio.
if (obtenerSesion() === null || typeof io !== "function") {
  window.location.replace("index.html");
  throw new Error("No hay una sala activa en esta pestaña.");
}

// Texto que explica cómo terminó la ronda, según el motivo del servidor.
const MOTIVOS = Object.freeze({
  captura: "El atrapador atrapó al corredor.",
  "tiempo-agotado": "Se agotó el tiempo: el corredor sobrevivió.",
});

// Cuenta regresiva hasta la siguiente ronda, que empieza cuando el servidor
// cambia la fase de la sala (la conexión redirige a game.html solo).
let inicioCuentaMs = null;

/**
 * Describe a un jugador solo por su nombre, por ejemplo "Filibustero".
 * @param {any} datosEstado - Estado que manda el servidor.
 * @param {"corredor"|"atrapador"} rol
 * @returns {string}
 */
function describirJugador(datosEstado, rol) {
  return datosEstado.jugadores[rol].nombre;
}

/**
 * Muestra el estado de la ronda que manda el servidor: nombres, puntajes
 * acumulados, ganador y motivo.
 * @param {any} datosEstado - Estado que manda el servidor.
 */
function mostrarEstado(datosEstado) {
  tituloResumen.textContent =
    `Resumen de la ronda ${datosEstado.ronda.actual} de ${datosEstado.ronda.total}`;
  nombreCorredor.textContent = datosEstado.jugadores.corredor.nombre;
  nombreAtrapador.textContent = datosEstado.jugadores.atrapador.nombre;
  puntajeCorredor.textContent = String(datosEstado.puntajes.corredor);
  puntajeAtrapador.textContent = String(datosEstado.puntajes.atrapador);

  const { ganador, motivoFinal } = datosEstado.ronda;

  if (ganador !== null) {
    ganadorRonda.textContent = describirJugador(datosEstado, ganador);
  }

  motivoRonda.textContent = MOTIVOS[motivoFinal] ?? "";
}

/** Escribe en pantalla los segundos que faltan para la siguiente ronda. */
function actualizarCuenta() {
  const transcurridoMs = performance.now() - inicioCuentaMs;
  const restanteMs = Math.max(0, ESPERA_ENTRE_RONDAS_MS - transcurridoMs);
  cuentaRegresiva.textContent = String(Math.ceil(restanteMs / 1000));
}

/** Inicia la cuenta regresiva una sola vez, al entrar en la fase fin-ronda. */
function iniciarCuenta() {
  if (inicioCuentaMs !== null) {
    return;
  }

  inicioCuentaMs = performance.now();
  actualizarCuenta();
  setInterval(actualizarCuenta, 250);
}

// Al conectar se reanuda la sala; cuando el servidor cambie la fase a
// "jugando", la propia conexión redirige a game.html.
conectar();

alRecibir(EVENTOS_SERVIDOR.estado, (instantanea) => {
  mostrarEstado(instantanea);

  if (instantanea.fase === FASES.finRonda) {
    iniciarCuenta();
  }
});

alRecibir(EVENTOS_SERVIDOR.sala, (sala) => {
  if (sala?.fase === FASES.finRonda) {
    iniciarCuenta();
  }
});
