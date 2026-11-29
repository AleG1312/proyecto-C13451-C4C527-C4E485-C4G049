import { CONTROLES } from "../entrada/controles.js";
import { chocaConObstaculo, obtenerRectangulo } from "./colisiones.js";
import { estaDisponible, estaRalentizado, iniciarRecarga } from "./recargas.js";
import { notificar } from "../estado/realimentacion.js";

/** @typedef {import("../estado/tipos.js").Vector} Vector */
/** @typedef {import("../estado/tipos.js").Jugador} Jugador */
/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

// Distancia total del dash y duración del efecto.
const DISTANCIA_DASH_PX = 160;
const DURACION_DASH_MS = 250;

// Si el corredor está ralentizado (le acertó el disparo), el dash rinde la mitad.
const FACTOR_DASH_RALENTIZADO = 0.5;

// Distancia con la que se comprueba, antes de empezar, si hay espacio.
const PASO_COMPROBACION_PX = 1;

/**
 * Calcula la dirección del dash según las teclas activas del corredor.
 * @param {Set<string>} teclas
 * @returns {Vector|null} Dirección normalizada o null si no hay ninguna.
 */
function obtenerDireccionDash(teclas) {
  const { izquierda, derecha, salto, descenso } = CONTROLES.corredor;
  const ejeX = Number(teclas.has(derecha)) - Number(teclas.has(izquierda));
  const ejeY = Number(teclas.has(descenso)) - Number(teclas.has(salto));
  const magnitud = Math.hypot(ejeX, ejeY);

  if (magnitud === 0) {
    return null;
  }

  return { x: ejeX / magnitud, y: ejeY / magnitud };
}

/**
 * Velocidad instantánea del dash en el progreso indicado (0 a 1).
 * Perfil sinusoidal: cero al inicio y al final, máxima a la mitad. La
 * constante π/2 hace que la integral de 0 a 1 valga 1, así que el dash
 * recorre exactamente DISTANCIA_DASH_PX en DURACION_DASH_MS.
 * @param {number} progreso - Fracción de la duración transcurrida (0 a 1).
 * @returns {number} Velocidad en píxeles por milisegundo.
 */
function velocidadDash(progreso) {
  const factor = Math.sin(Math.PI * progreso);
  return (DISTANCIA_DASH_PX * Math.PI / (2 * DURACION_DASH_MS)) * factor;
}

/**
 * Mueve al corredor en un eje durante el dash si no choca con una pared.
 * Las puertas se ignoran: durante el dash funcionan como aire.
 * @param {Jugador} corredor
 * @param {"x"|"y"} eje
 * @param {number} paso
 * @param {Mapa} mapa
 * @returns {boolean} Indica si logró moverse en ese eje.
 */
function avanzarEnEje(corredor, eje, paso, mapa) {
  if (paso === 0) {
    return false;
  }

  const caja = obtenerRectangulo(corredor);
  caja[eje] += paso;

  if (chocaConObstaculo(caja, mapa, false)) {
    return false;
  }

  corredor.posicion[eje] = caja[eje];
  return true;
}

/**
 * Avanza el dash en curso un cuadro, según el perfil sinusoidal del tiempo.
 * Si choca con una pared en ambos ejes, el dash se corta.
 * @param {Jugador} corredor
 * @param {number} ahoraMs
 * @param {number} deltaMs
 * @param {Mapa} mapa
 */
function avanzarDash(corredor, ahoraMs, deltaMs, mapa) {
  const dash = corredor.dashEnCurso;

  if (dash === null) {
    return;
  }

  const progreso = (ahoraMs - dash.inicioMs) / dash.duracionMs;

  if (progreso >= 1) {
    corredor.dashEnCurso = null;
    return;
  }

  // Estar ralentizado reduce la aceleración del dash a la mitad.
  const factorRalentizacion = estaRalentizado(corredor, ahoraMs)
    ? FACTOR_DASH_RALENTIZADO
    : 1;
  const paso = velocidadDash(progreso) * deltaMs * factorRalentizacion;
  const movioX = avanzarEnEje(corredor, "x", dash.direccion.x * paso, mapa);
  const movioY = avanzarEnEje(corredor, "y", dash.direccion.y * paso, mapa);

  if (paso > 0 && !movioX && !movioY) {
    corredor.dashEnCurso = null;
    return;
  }

  // Si el dash tuvo componente vertical, el corredor queda en el aire.
  if (dash.direccion.y !== 0) {
    corredor.estaEnSuelo = false;
    corredor.velocidad.y = 0;
  }
}

/**
 * Indica si el corredor puede avanzar al menos un poco en la dirección del
 * dash (por ejemplo, no hay espacio si apunta hacia el suelo estando en él).
 * @param {Jugador} corredor
 * @param {Vector} direccion
 * @param {Mapa} mapa
 * @returns {boolean}
 */
function hayEspacioParaDash(corredor, direccion, mapa) {
  return ["x", "y"].some((eje) => {
    if (direccion[eje] === 0) {
      return false;
    }

    const caja = obtenerRectangulo(corredor);
    caja[eje] += Math.sign(direccion[eje]) * PASO_COMPROBACION_PX;
    return !chocaConObstaculo(caja, mapa, false);
  });
}

/**
 * Inicia un dash con la dirección indicada y gasta su recarga.
 * @param {Jugador} corredor
 * @param {Vector} direccion
 * @param {number} ahoraMs
 */
function iniciarDash(corredor, direccion, ahoraMs) {
  corredor.dashEnCurso = {
    inicioMs: ahoraMs,
    duracionMs: DURACION_DASH_MS,
    direccion,
  };

  if (direccion.y !== 0) {
    corredor.estaEnSuelo = false;
    corredor.velocidad.y = 0;
  }

  iniciarRecarga(corredor.habilidades.dash, ahoraMs);
}

/**
 * Atiende la solicitud de dash e impulsa al corredor mientras el dash está
 * activo, con aceleración sinusoidal. Las puertas no frenan el dash.
 * @param {EstadoPartida} estado
 * @param {number} ahoraMs
 * @param {number} deltaMs
 */
export function actualizarDash(estado, ahoraMs, deltaMs) {
  const corredor = estado.jugadores.corredor;

  if (corredor.dashEnCurso !== null) {
    avanzarDash(corredor, ahoraMs, deltaMs, estado.mapa);
    estado.entradas.dashSolicitado = false;
    return;
  }

  if (!estado.entradas.dashSolicitado) {
    return;
  }

  estado.entradas.dashSolicitado = false;

  if (!estaDisponible(corredor.habilidades.dash, ahoraMs)) {
    notificar(estado, "dash-recarga");
    return;
  }

  const direccion = obtenerDireccionDash(estado.entradas.teclasPresionadas);

  if (direccion === null) {
    notificar(estado, "dash-sin-direccion");
    return;
  }

  // Si no hay espacio para moverse no se gasta la recarga.
  if (!hayEspacioParaDash(corredor, direccion, estado.mapa)) {
    notificar(estado, "dash-bloqueado");
    return;
  }

  // La estela se dibuja desde aquí hasta donde va llegando el corredor.
  notificar(estado, "dash", corredor.posicion);
  iniciarDash(corredor, direccion, ahoraMs);
}
