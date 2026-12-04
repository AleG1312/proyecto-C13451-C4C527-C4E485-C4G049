import { CONTROLES } from "../entrada/controles.js";

const DURACION_CUADRO_MS = 150;

/**
 * Conserva la orientación y el reloj visual sin modificar la física.
 * Las teclas horizontales animan incluso contra paredes o durante un salto.
 * @param {"corredor"|"atrapador"} rol
 * @returns {(estado: import("../estado/tipos.js").EstadoPartida) => string}
 */
export function crearSelectorCuadro(rol) {
  let rondaAnterior = null;
  let direccion;
  let inicioMovimientoMs = null;
  let cuadro;

  return function seleccionarCuadro(estado) {
    if (rondaAnterior !== estado.ronda.actual) {
      rondaAnterior = estado.ronda.actual;
      direccion = rol === "corredor" ? "der" : "izq";
      inicioMovimientoMs = null;
      cuadro = `${direccion}_0`;
    }

    // La pausa conserva el cuadro y el reloj de la ronda no avanza.
    if (estado.fase !== "jugando") {
      return cuadro;
    }

    const teclas = estado.entradas.teclasPresionadas;
    const controles = CONTROLES[rol];
    const ejeX = Number(teclas.has(controles.derecha)) -
      Number(teclas.has(controles.izquierda));

    // Sin tecla horizontal, o con ambas a la vez, se conserva la orientación.
    if (ejeX === 0) {
      inicioMovimientoMs = null;
      cuadro = `${direccion}_0`;
      return cuadro;
    }

    const nuevaDireccion = ejeX > 0 ? "der" : "izq";
    const ahoraMs = estado.tiempo.transcurridoMs;

    if (inicioMovimientoMs === null || direccion !== nuevaDireccion) {
      direccion = nuevaDireccion;
      inicioMovimientoMs = ahoraMs;
    }

    const indice = 1 + Math.floor(
      (ahoraMs - inicioMovimientoMs) / DURACION_CUADRO_MS,
    ) % 2;
    cuadro = `${direccion}_${indice}`;
    return cuadro;
  };
}
