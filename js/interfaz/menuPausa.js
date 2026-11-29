/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

/**
 * Elementos del modal de pausa y la opción que tiene el foco.
 * @typedef {Object} MenuPausa
 * @property {HTMLDialogElement} modal - Ventana de la pausa.
 * @property {HTMLButtonElement[]} opciones - Reanudar, menú y finalizar.
 * @property {number} opcionActiva - Índice de la opción enfocada.
 */

const CANTIDAD_OPCIONES = 3;

/**
 * Busca el modal y sus tres opciones en el documento.
 * @returns {MenuPausa}
 */
function obtenerMenu() {
  const modal = document.querySelector("#modal-pausa");
  const opciones = Array.from(
    document.querySelectorAll(".modal-pausa__opcion"),
  );

  if (!(modal instanceof HTMLDialogElement) ||
      opciones.length !== CANTIDAD_OPCIONES ||
      opciones.some((opcion) => !(opcion instanceof HTMLButtonElement))) {
    throw new Error("No se encontraron los controles del menú de pausa.");
  }

  return {
    modal,
    opciones: /** @type {HTMLButtonElement[]} */ (opciones),
    opcionActiva: 0,
  };
}

/**
 * Detiene las entradas activas de ambos jugadores.
 * @param {EstadoPartida} estado
 */
function limpiarEntradas(estado) {
  estado.entradas.teclasPresionadas.clear();
  estado.entradas.saltosSolicitados.corredor = null;
  estado.entradas.saltosSolicitados.atrapador = null;
  estado.entradas.disparoSolicitado = false;
  estado.entradas.dashSolicitado = false;
}

/**
 * Abre el modal solo durante una ronda activa.
 * @param {EstadoPartida} estado
 * @param {MenuPausa} menu
 */
function pausar(estado, menu) {
  if (estado.fase !== "jugando") {
    return;
  }

  estado.fase = "pausado";
  limpiarEntradas(estado);
  menu.opcionActiva = 0;
  menu.modal.showModal();
  menu.opciones[menu.opcionActiva].focus();
}

/**
 * Cierra el modal y continúa la ronda.
 * @param {EstadoPartida} estado
 * @param {MenuPausa} menu
 */
function reanudar(estado, menu) {
  if (estado.fase !== "pausado") {
    return;
  }

  estado.fase = "jugando";
  menu.modal.close();
}

/**
 * Ejecuta la acción indicada en el atributo data-accion de una opción.
 * @param {string|undefined} accion
 * @param {() => void} reanudarPartida
 * @param {() => void} finalizarPartida
 */
function ejecutarAccion(accion, reanudarPartida, finalizarPartida) {
  if (accion === "reanudar") {
    reanudarPartida();
  } else if (accion === "menu") {
    window.location.assign("index.html");
  } else if (accion === "finalizar") {
    finalizarPartida();
  }
}

/**
 * Mueve el foco a la opción anterior o siguiente, de forma circular.
 * @param {MenuPausa} menu
 * @param {number} cambio - 1 para bajar, -1 para subir.
 */
function moverFoco(menu, cambio) {
  const total = menu.opciones.length;
  menu.opcionActiva = (menu.opcionActiva + cambio + total) % total;
  menu.opciones[menu.opcionActiva].focus();
}

/**
 * Permite recorrer el menú con las flechas y elegir con Enter.
 * @param {KeyboardEvent} evento
 * @param {MenuPausa} menu
 */
function navegarConTeclado(evento, menu) {
  if (evento.code === "ArrowDown" || evento.code === "ArrowUp") {
    evento.preventDefault();
    moverFoco(menu, evento.code === "ArrowDown" ? 1 : -1);
  } else if (evento.code === "Enter") {
    evento.preventDefault();
    menu.opciones[menu.opcionActiva].click();
  }
}

/**
 * Configura el modal y devuelve la acción usada por la tecla Escape.
 * @param {EstadoPartida} estado
 * @param {() => void} finalizarPartida
 * @returns {{alternar: () => void}}
 */
export function configurarMenuPausa(estado, finalizarPartida) {
  const menu = obtenerMenu();
  const reanudarPartida = () => reanudar(estado, menu);

  menu.opciones.forEach((opcion) => {
    opcion.addEventListener("click", () => {
      ejecutarAccion(opcion.dataset.accion, reanudarPartida, finalizarPartida);
    });
  });

  window.addEventListener("keydown", (evento) => {
    if (estado.fase === "pausado") {
      navegarConTeclado(evento, menu);
    }
  });

  // Impide que el navegador cierre el modal sin reanudar el estado.
  menu.modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();
    reanudarPartida();
  });

  /** Cambia entre pausa y juego activo. */
  function alternar() {
    if (estado.fase === "jugando") {
      pausar(estado, menu);
    } else {
      reanudarPartida();
    }
  }

  return { alternar };
}
