import {
  ERRORES,
  EVENTOS_CLIENTE,
  EVENTOS_SERVIDOR,
  PANTALLA_POR_FASE,
} from "./protocolo.js";
import {
  borrarSesion,
  guardarSesion,
  obtenerSesion,
} from "../estado/almacenamiento.js";

// `io` lo define /socket.io/socket.io.js, que el servidor sirve solo.
// Cada página lo carga con un <script> normal antes de sus módulos.

/** @type {any} */
let socket = null;

/**
 * Opciones de conexión de una pantalla.
 * @typedef {Object} OpcionesConexion
 * @property {boolean} [reanudar] - Al conectarse, vuelve a la sala guardada.
 * @property {boolean} [seguirFase] - Cambia de pantalla cuando cambia la fase de la sala.
 */

/** @returns {string} Nombre del archivo de la pantalla actual. */
function obtenerPantallaActual() {
  const archivo = window.location.pathname.split("/").pop();
  return archivo === "" ? "index.html" : archivo;
}

/**
 * Lleva al jugador a la pantalla de una fase si no está ya en ella.
 * @param {string} fase
 */
export function irAPantallaDeFase(fase) {
  const destino = PANTALLA_POR_FASE[fase];

  if (destino !== undefined && destino !== obtenerPantallaActual()) {
    window.location.assign(destino);
  }
}

/**
 * Abre la conexión con el servidor (una sola por página).
 * @param {OpcionesConexion} [opciones]
 * @returns {any} El socket de Socket.IO.
 */
export function conectar(opciones = {}) {
  if (socket !== null) {
    return socket;
  }

  const { reanudar = true, seguirFase = true } = opciones;
  socket = io();

  // "connect" también ocurre tras cada reconexión automática de Socket.IO,
  // así que el servidor vuelve a asociar este socket con el jugador.
  socket.on("connect", () => {
    const sesion = obtenerSesion();

    if (reanudar && sesion !== null) {
      socket.emit(EVENTOS_CLIENTE.reconectar, sesion);
    }
  });

  // Toda respuesta de sala trae el id del jugador: se guarda para reconectar.
  socket.on(EVENTOS_SERVIDOR.sala, (sala) => {
    if (typeof sala?.codigo === "string" && typeof sala?.idJugador === "string") {
      guardarSesion({ codigo: sala.codigo, idJugador: sala.idJugador });
    }

    if (seguirFase) {
      irAPantallaDeFase(sala?.fase);
    }
  });

  return socket;
}

/**
 * Envía un mensaje al servidor.
 * @param {string} evento - Uno de EVENTOS_CLIENTE.
 * @param {unknown} [datos]
 */
export function enviar(evento, datos) {
  conectar().emit(evento, datos);
}

/**
 * Escucha un mensaje del servidor.
 * @param {string} evento - Uno de EVENTOS_SERVIDOR.
 * @param {(datos: any) => void} atender
 */
export function alRecibir(evento, atender) {
  conectar().on(evento, atender);
}

/**
 * Abandona la sala y olvida la sesión de esta pestaña. Espera a que el
 * servidor confirme (o un segundo como máximo) para que el aviso no se
 * pierda al cambiar de página.
 * @returns {Promise<void>}
 */
export function salirDeSala() {
  borrarSesion();

  return new Promise((resolver) => {
    conectar().timeout(1000).emit(EVENTOS_CLIENTE.salir, null, () => resolver());
  });
}

/**
 * Convierte un error del servidor en un texto para el jugador.
 * @param {{codigo?: string, mensaje?: string}} error
 * @returns {string}
 */
export function obtenerMensajeError(error) {
  return ERRORES[error?.codigo] ?? error?.mensaje ?? "Ocurrió un error inesperado.";
}
