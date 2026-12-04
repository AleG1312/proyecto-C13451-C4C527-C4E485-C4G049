// Datos que el navegador conserva del jugador.
// - localStorage: nombre e historial de partidas (sobreviven a cerrar el navegador).
// - sessionStorage: la sala actual de esta pestaña, para reconectarse al
//   cambiar de pantalla o recargar.

const CLAVE_NOMBRE = "national-campaign:nombre";
const CLAVE_HISTORIAL = "national-campaign:historial";
const CLAVE_SESION = "national-campaign:sesion";
const MAXIMO_HISTORIAL = 20;

/**
 * Resultado de una partida terminada, desde el punto de vista del jugador.
 * @typedef {Object} ResultadoGuardado
 * @property {string} fecha - Fecha ISO de cuando terminó.
 * @property {string} codigo - Código de la sala.
 * @property {string} rival - Nombre del otro jugador.
 * @property {"corredor"|"atrapador"} rol - Rol que tuvo el jugador.
 * @property {number} propios - Rondas ganadas por el jugador.
 * @property {number} rivales - Rondas ganadas por el rival.
 * @property {boolean} gano
 */

/**
 * Sala a la que pertenece esta pestaña.
 * @typedef {Object} Sesion
 * @property {string} codigo
 * @property {string} idJugador
 */

/**
 * Lee y convierte un JSON guardado; si está dañado, lo descarta.
 * @param {Storage} almacen
 * @param {string} clave
 * @returns {unknown}
 */
function leerJson(almacen, clave) {
  try {
    const contenido = almacen.getItem(clave);
    return contenido === null ? null : JSON.parse(contenido);
  } catch {
    almacen.removeItem(clave);
    return null;
  }
}

/** Nombre con el que juega quien no escribió uno. */
export const NOMBRE_INVITADO = "Invitado";

/** @returns {string} Nombre guardado, o cadena vacía si no hay. */
export function obtenerNombreGuardado() {
  return localStorage.getItem(CLAVE_NOMBRE) ?? "";
}

/** @returns {string} Nombre guardado, o "Invitado" si no hay. */
export function obtenerNombre() {
  return obtenerNombreGuardado() || NOMBRE_INVITADO;
}

/**
 * Guarda el nombre; uno vacío lo borra y el jugador vuelve a ser "Invitado".
 * @param {string} nombre
 */
export function guardarNombre(nombre) {
  if (nombre === "") {
    localStorage.removeItem(CLAVE_NOMBRE);
  } else {
    localStorage.setItem(CLAVE_NOMBRE, nombre);
  }
}

/** @returns {ResultadoGuardado[]} Partidas guardadas, la más reciente primero. */
export function obtenerHistorial() {
  const historial = leerJson(localStorage, CLAVE_HISTORIAL);
  return Array.isArray(historial) ? historial : [];
}

/**
 * Agrega una partida al historial y conserva solo las más recientes.
 * @param {ResultadoGuardado} resultado
 */
export function registrarResultado(resultado) {
  const historial = [resultado, ...obtenerHistorial()].slice(0, MAXIMO_HISTORIAL);
  localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
}

/** @returns {Sesion|null} */
export function obtenerSesion() {
  const sesion = leerJson(sessionStorage, CLAVE_SESION);

  if (typeof sesion?.codigo !== "string" ||
      typeof sesion?.idJugador !== "string") {
    return null;
  }

  return sesion;
}

/** @param {Sesion} sesion */
export function guardarSesion(sesion) {
  sessionStorage.setItem(CLAVE_SESION, JSON.stringify({
    codigo: sesion.codigo,
    idJugador: sesion.idJugador,
  }));
}

export function borrarSesion() {
  sessionStorage.removeItem(CLAVE_SESION);
}
