// Teclas acordadas para que ambos jugadores puedan actuar al mismo tiempo.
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

// Teclas cuyo comportamiento normal interferiría con la partida.
const TECLAS_DEL_JUEGO = new Set([
  ...Object.values(CONTROLES.corredor),
  ...Object.values(CONTROLES.atrapador),
  CONTROLES.pausa,
]);

/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

/**
 * Guarda el instante del intento de salto (jump buffering) o pide un dash.
 * Cada pulsación genera un solo intento; las repeticiones se ignoran.
 * @param {EstadoPartida} estado
 * @param {string} codigo - Código de la tecla presionada.
 */
function registrarAccion(estado, codigo) {
  const { saltosSolicitados } = estado.entradas;

  if (codigo === CONTROLES.corredor.salto) {
    saltosSolicitados.corredor = estado.tiempo.transcurridoMs;
  } else if (codigo === CONTROLES.atrapador.salto) {
    saltosSolicitados.atrapador = estado.tiempo.transcurridoMs;
  } else if (codigo === CONTROLES.corredor.dash) {
    estado.entradas.dashSolicitado = true;
  }
}

/**
 * Atiende una tecla presionada: pausa, acciones y teclas mantenidas.
 * @param {KeyboardEvent} evento
 * @param {EstadoPartida} estado
 * @param {() => void} alternarPausa
 */
function atenderTeclaPresionada(evento, estado, alternarPausa) {
  if (TECLAS_DEL_JUEGO.has(evento.code)) {
    evento.preventDefault();
  }

  if (evento.code === CONTROLES.pausa && !evento.repeat) {
    alternarPausa();
    return;
  }

  if (estado.fase !== "jugando") {
    return;
  }

  if (!evento.repeat) {
    registrarAccion(estado, evento.code);
  }

  estado.entradas.teclasPresionadas.add(evento.code);
}

/**
 * Suelta todas las teclas y saltos pendientes, por ejemplo al perder el foco.
 * @param {EstadoPartida} estado
 */
function soltarTeclas(estado) {
  estado.entradas.teclasPresionadas.clear();
  estado.entradas.saltosSolicitados.corredor = null;
  estado.entradas.saltosSolicitados.atrapador = null;
}

/**
 * Convierte la posición del puntero a coordenadas internas del canvas.
 * @param {PointerEvent} evento
 * @param {HTMLCanvasElement} canvas
 * @param {EstadoPartida} estado
 */
function actualizarPuntero(evento, canvas, estado) {
  const limites = canvas.getBoundingClientRect();
  estado.entradas.puntero.x =
    ((evento.clientX - limites.left) * canvas.width) / limites.width;
  estado.entradas.puntero.y =
    ((evento.clientY - limites.top) * canvas.height) / limites.height;
}

/**
 * Registra los controles de teclado y ratón mediante eventos.
 * @param {EstadoPartida} estado
 * @param {HTMLCanvasElement} canvas
 * @param {() => void} alternarPausa
 */
export function registrarControles(estado, canvas, alternarPausa) {
  window.addEventListener("keydown", (evento) => {
    atenderTeclaPresionada(evento, estado, alternarPausa);
  });

  window.addEventListener("keyup", (evento) => {
    estado.entradas.teclasPresionadas.delete(evento.code);
  });

  // Evita que una tecla quede activa si la ventana pierde el foco.
  window.addEventListener("blur", () => soltarTeclas(estado));

  canvas.addEventListener("pointermove", (evento) => {
    actualizarPuntero(evento, canvas, estado);
  });

  canvas.addEventListener("pointerdown", (evento) => {
    if (evento.button === 0 && estado.fase === "jugando") {
      estado.entradas.disparoSolicitado = true;
    }
  });
}
