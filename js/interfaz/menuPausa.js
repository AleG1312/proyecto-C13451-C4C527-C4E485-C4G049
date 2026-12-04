// Menú local de la partida: se abre con Escape y solo afecta a esta pestaña.
// No pausa al otro jugador porque no se envía nada al servidor.

/**
 * Elementos del modal del menú y la opción que tiene el foco.
 * @typedef {Object} MenuPartida
 * @property {HTMLDialogElement} modal - Ventana del menú.
 * @property {HTMLButtonElement[]} opciones - Reanudar y abandonar.
 * @property {number} opcionActiva - Índice de la opción enfocada.
 */

const CANTIDAD_OPCIONES = 2;

/**
 * Busca el modal y sus dos opciones en el documento.
 * @returns {MenuPartida}
 */
function obtenerMenu() {
  const modal = document.querySelector("#modal-pausa");
  const opciones = Array.from(
    document.querySelectorAll(".modal-pausa__opcion"),
  );

  if (!(modal instanceof HTMLDialogElement) ||
      opciones.length !== CANTIDAD_OPCIONES ||
      opciones.some((opcion) => !(opcion instanceof HTMLButtonElement))) {
    throw new Error("No se encontraron los controles del menú de la partida.");
  }

  return {
    modal,
    opciones: /** @type {HTMLButtonElement[]} */ (opciones),
    opcionActiva: 0,
  };
}

/**
 * Mueve el foco a la opción anterior o siguiente, de forma circular.
 * @param {MenuPartida} menu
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
 * @param {MenuPartida} menu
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
 * Configura el modal local y devuelve la acción usada por la tecla Escape.
 * @param {() => void} alAbandonar - Abandona la sala y vuelve al inicio.
 * @returns {{alternar: () => void, estaAbierto: () => boolean}}
 */
export function configurarMenuPausa(alAbandonar) {
  const menu = obtenerMenu();

  /** Abre el modal si no está abierto. */
  function abrir() {
    if (menu.modal.open) {
      return;
    }

    menu.opcionActiva = 0;
    menu.modal.showModal();
    menu.opciones[menu.opcionActiva].focus();
  }

  /** Cierra el modal si está abierto. */
  function cerrar() {
    if (menu.modal.open) {
      menu.modal.close();
    }
  }

  menu.opciones.forEach((opcion) => {
    opcion.addEventListener("click", () => {
      const accion = opcion.dataset.accion;

      if (accion === "reanudar") {
        cerrar();
      } else if (accion === "abandonar") {
        alAbandonar();
      }
    });
  });

  window.addEventListener("keydown", (evento) => {
    if (menu.modal.open) {
      navegarConTeclado(evento, menu);
    }
  });

  // El navegador no debe cerrar el modal por su cuenta: Escape lo alterna.
  menu.modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();
  });

  /** Cambia entre menú abierto y cerrado. */
  function alternar() {
    if (menu.modal.open) {
      cerrar();
    } else {
      abrir();
    }
  }

  return { alternar, estaAbierto: () => menu.modal.open };
}
