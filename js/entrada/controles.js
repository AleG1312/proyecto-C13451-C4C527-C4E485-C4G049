import { enviar } from "../red/conexion.js";
import { ACCIONES, EVENTOS_CLIENTE } from "../red/protocolo.js";

// Teclas acordadas para que ambos jugadores puedan actuar al mismo tiempo.
// El servidor las traduce a acciones según el rol de quien las envía; aquí
// solo se envían acciones abstractas, nunca se modifica el estado local.
export const CONTROLES = Object.freeze({
  corredor: Object.freeze({
    izquierda: "KeyA",
    derecha: "KeyD",
    salto: "KeyW",
    descenso: "KeyS",
    dash: "ShiftLeft",
  }),
  atrapador: Object.freeze({
    izquierda: "ArrowLeft",
    derecha: "ArrowRight",
    salto: "ArrowUp",
    descenso: "ArrowDown",
    disparo: "boton-principal-raton",
  }),
  pausa: "Escape",
});

/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

/**
 * Menú local que se abre con Escape.
 * @typedef {Object} MenuLocal
 * @property {() => void} alternar - Abre o cierra el menú.
 * @property {() => boolean} estaAbierto - Indica si el menú está visible.
 */

// Acción mantenida ("izquierda", "derecha"...) que corresponde a cada tecla.
const ACCION_POR_TECLA = new Map([
  [CONTROLES.corredor.izquierda, "izquierda"],
  [CONTROLES.corredor.derecha, "derecha"],
  [CONTROLES.corredor.salto, "salto"],
  [CONTROLES.corredor.descenso, "descenso"],
  [CONTROLES.atrapador.izquierda, "izquierda"],
  [CONTROLES.atrapador.derecha, "derecha"],
  [CONTROLES.atrapador.salto, "salto"],
  [CONTROLES.atrapador.descenso, "descenso"],
]);

// Teclas cuyo comportamiento normal interferiría con la partida.
const TECLAS_DEL_JUEGO = new Set([
  ...ACCION_POR_TECLA.keys(),
  CONTROLES.corredor.dash,
  CONTROLES.pausa,
]);

// Última posición del puntero dentro del canvas, para los disparos.
const puntero = { x: 0, y: 0 };

/**
 * Envía una acción abstracta al servidor, que es quien decide si vale.
 * @param {Object} accion - Una acción de ACCIONES.
 */
function enviarAccion(accion) {
  enviar(EVENTOS_CLIENTE.accion, accion);
}

/**
 * Atiende una tecla presionada: abre el menú local o manda la acción.
 * @param {KeyboardEvent} evento
 * @param {EstadoPartida} estado
 * @param {MenuLocal} menu
 */
function atenderTeclaPresionada(evento, estado, menu) {
  if (TECLAS_DEL_JUEGO.has(evento.code)) {
    evento.preventDefault();
  }

  if (evento.code === CONTROLES.pausa && !evento.repeat) {
    menu.alternar();
    return;
  }

  // Con el menú abierto no se juega; las teclas se sueltan al cerrar.
  if (menu.estaAbierto() || estado.fase !== "jugando" || evento.repeat) {
    return;
  }

  if (evento.code === CONTROLES.corredor.dash) {
    enviarAccion({ tipo: ACCIONES.habilidad });
    return;
  }

  const tipo = ACCION_POR_TECLA.get(evento.code);

  if (tipo !== undefined) {
    enviarAccion({ tipo, activa: true });
  }
}

/**
 * Atiende una tecla soltada: libera la acción mantenida en el servidor,
 * aunque el menú esté abierto o la ronda ya no siga activa.
 * @param {KeyboardEvent} evento
 */
function atenderTeclaSoltada(evento) {
  const tipo = ACCION_POR_TECLA.get(evento.code);

  if (tipo !== undefined) {
    enviarAccion({ tipo, activa: false });
  }
}

/** Suelta todas las acciones mantenidas, por ejemplo al perder el foco. */
function soltarAcciones() {
  for (const tipo of new Set(ACCION_POR_TECLA.values())) {
    enviarAccion({ tipo, activa: false });
  }
}

/**
 * Convierte la posición del puntero a coordenadas internas del canvas.
 * @param {PointerEvent} evento
 * @param {HTMLCanvasElement} canvas
 */
function actualizarPuntero(evento, canvas) {
  const limites = canvas.getBoundingClientRect();
  puntero.x = ((evento.clientX - limites.left) * canvas.width) / limites.width;
  puntero.y = ((evento.clientY - limites.top) * canvas.height) / limites.height;
}

/**
 * Registra los controles de teclado y ratón: cada pulsación se traduce a una
 * acción abstracta que se envía al servidor con el mensaje "accion".
 * @param {EstadoPartida} estado
 * @param {HTMLCanvasElement} canvas
 * @param {MenuLocal} menu
 */
export function registrarControles(estado, canvas, menu) {
  window.addEventListener("keydown", (evento) => {
    atenderTeclaPresionada(evento, estado, menu);
  });

  window.addEventListener("keyup", (evento) => {
    atenderTeclaSoltada(evento);
  });

  // Evita que una tecla quede activa en el servidor si la ventana pierde el foco.
  window.addEventListener("blur", soltarAcciones);

  canvas.addEventListener("pointermove", (evento) => {
    actualizarPuntero(evento, canvas);
  });

  canvas.addEventListener("pointerdown", (evento) => {
    if (evento.button !== 0 || menu.estaAbierto() || estado.fase !== "jugando") {
      return;
    }

    enviarAccion({ tipo: ACCIONES.disparo, x: puntero.x, y: puntero.y });
  });
}
