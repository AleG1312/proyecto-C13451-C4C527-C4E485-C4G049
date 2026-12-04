// Contrato de mensajes entre el navegador y el servidor.
// Lo importan ambos lados (el servidor con "../js/red/protocolo.js"), así que
// no puede usar el DOM ni APIs de Node.

/** Mensajes que el navegador envía al servidor. */
export const EVENTOS_CLIENTE = Object.freeze({
  // { nombre, configuracion: { totalRondas, duracionSegundos } }
  crearSala: "crear-sala",
  // { codigo, nombre }
  unirse: "unirse",
  // { codigo, idJugador }
  reconectar: "reconectar",
  // sin datos; solo el anfitrión puede hacerlo
  iniciar: "iniciar",
  // { tipo, activa } o { tipo: "disparo", x, y }; ver ACCIONES
  accion: "accion",
  // sin datos; regresa a la sala de espera al terminar la partida
  volverASala: "volver-a-sala",
  // sin datos; abandona la sala
  salir: "salir",
});

/** Mensajes que el servidor envía al navegador. */
export const EVENTOS_SERVIDOR = Object.freeze({
  // Sala vista por quien la recibe:
  // { codigo, idJugador, rol, esAnfitrion, fase, pausada, configuracion,
  //   jugadores: [{ nombre, rol, conectado, anfitrion, propio }],
  //   historial: [{ fecha, nombres, puntajes, ganador }] }
  // Solo trae el idJugador propio, que sirve como clave para reconectarse.
  sala: "sala",
  // Instantánea de la partida, unas 30 veces por segundo
  estado: "estado",
  // { codigo, mensaje }; ver ERRORES
  error: "error",
});

/** Errores que el servidor puede reportar, con el texto para mostrar. */
export const ERRORES = Object.freeze({
  SALA_INEXISTENTE: "No existe una sala con ese código.",
  SALA_LLENA: "La sala ya tiene a sus dos jugadores.",
  PARTIDA_EN_CURSO: "La partida de esa sala ya comenzó.",
  NO_AUTORIZADO: "No tienes permiso para hacer eso.",
  JUGADA_INVALIDA: "Esa acción no es válida en este momento.",
});

/**
 * Arma el contenido de un mensaje "error".
 * @param {keyof typeof ERRORES} codigo
 * @returns {{codigo: string, mensaje: string}}
 */
export function crearError(codigo) {
  return { codigo, mensaje: ERRORES[codigo] };
}

/**
 * Acciones abstractas del jugador. El servidor las traduce a las teclas de
 * CONTROLES según el rol de quien las envía.
 * - Las mantenidas llegan con `activa: true` al presionar y `false` al soltar.
 * - "disparo" trae el punto apuntado en coordenadas del canvas.
 */
export const ACCIONES = Object.freeze({
  mantenidas: Object.freeze(["izquierda", "derecha", "salto", "descenso"]),
  habilidad: "habilidad",
  disparo: "disparo",
});

/** Fases de una sala, que también deciden en qué pantalla va el jugador. */
export const FASES = Object.freeze({
  espera: "espera",
  jugando: "jugando",
  finRonda: "fin-ronda",
  finPartida: "fin-partida",
});

/** Pantalla que corresponde a cada fase de la sala. */
export const PANTALLA_POR_FASE = Object.freeze({
  [FASES.espera]: "lobby.html",
  [FASES.jugando]: "game.html",
  [FASES.finRonda]: "fin_de_ronda.html",
  [FASES.finPartida]: "fin_de_partida.html",
});

export const LIMITE_JUGADORES = 2;
// Espera entre el fin de una ronda y el inicio de la siguiente; la pantalla
// de fin de ronda la usa para su cuenta regresiva.
export const ESPERA_ENTRE_RONDAS_MS = 5000;
export const LARGO_CODIGO = 4;
export const LARGO_MAXIMO_NOMBRE = 16;
export const RONDAS_VALIDAS = Object.freeze([1, 3, 5, 7]);
export const DURACIONES_VALIDAS = Object.freeze([60, 90, 120]);

// Sin letras ni números que se confundan al dictarlos (O/0, I/1).
const CARACTERES_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Genera un código de sala aleatorio, por ejemplo "K7QM".
 * @returns {string}
 */
export function generarCodigoSala() {
  let codigo = "";

  for (let posicion = 0; posicion < LARGO_CODIGO; posicion += 1) {
    const indice = Math.floor(Math.random() * CARACTERES_CODIGO.length);
    codigo += CARACTERES_CODIGO[indice];
  }

  return codigo;
}

/**
 * Limpia un código escrito por el jugador ("  k7qm " pasa a "K7QM").
 * @param {unknown} codigo
 * @returns {string|null} El código normalizado, o null si no es válido.
 */
export function normalizarCodigo(codigo) {
  if (typeof codigo !== "string") {
    return null;
  }

  const limpio = codigo.trim().toUpperCase();
  const patron = new RegExp(`^[${CARACTERES_CODIGO}]{${LARGO_CODIGO}}$`);
  return patron.test(limpio) ? limpio : null;
}

/**
 * Limpia el nombre de un jugador.
 * @param {unknown} nombre
 * @returns {string|null} El nombre recortado, o null si queda vacío.
 */
export function normalizarNombre(nombre) {
  if (typeof nombre !== "string") {
    return null;
  }

  const limpio = nombre.trim().slice(0, LARGO_MAXIMO_NOMBRE);
  return limpio === "" ? null : limpio;
}

/**
 * Comprueba que la configuración de una sala use valores permitidos.
 * @param {unknown} configuracion
 * @returns {configuracion is {totalRondas: number, duracionSegundos: number}}
 */
export function esConfiguracionValida(configuracion) {
  return typeof configuracion === "object" &&
    configuracion !== null &&
    RONDAS_VALIDAS.includes(configuracion.totalRondas) &&
    DURACIONES_VALIDAS.includes(configuracion.duracionSegundos);
}

/**
 * Comprueba la forma de una acción recibida, sin mirar el rol ni la fase.
 * @param {unknown} accion
 * @returns {boolean}
 */
export function esAccionValida(accion) {
  if (typeof accion !== "object" || accion === null) {
    return false;
  }

  if (ACCIONES.mantenidas.includes(accion.tipo)) {
    return typeof accion.activa === "boolean";
  }

  if (accion.tipo === ACCIONES.disparo) {
    return Number.isFinite(accion.x) && Number.isFinite(accion.y);
  }

  return accion.tipo === ACCIONES.habilidad;
}
