import {
  NOMBRE_INVITADO,
  guardarNombre,
  obtenerNombre,
  obtenerNombreGuardado,
} from "./estado/almacenamiento.js";
import {
  EVENTOS_CLIENTE,
  EVENTOS_SERVIDOR,
  normalizarCodigo,
  normalizarNombre,
} from "./red/protocolo.js";
import { alRecibir, conectar, enviar, obtenerMensajeError } from "./red/conexion.js";

const botonUsuario = document.querySelector(".usuario");
const textoUsuario = document.querySelector(".usuario__nombre");
const dialogoNombre = document.querySelector("#dialogo-nombre");
const formularioNombre = document.querySelector("#formulario-nombre");
const campoNombre = document.querySelector("#nombre");

const botonAbrirUnirse = document.querySelector(".menu-principal__unirse");
const dialogoUnirse = document.querySelector("#dialogo-unirse");
const formularioUnirse = document.querySelector("#formulario-unirse");
const campoCodigo = document.querySelector("#codigo");
const botonUnirse = document.querySelector(".dialogo__unirse");
const textoError = document.querySelector(".dialogo__error");

if (!(botonUsuario instanceof HTMLButtonElement) ||
    !(textoUsuario instanceof HTMLSpanElement) ||
    !(dialogoNombre instanceof HTMLDialogElement) ||
    !(formularioNombre instanceof HTMLFormElement) ||
    !(campoNombre instanceof HTMLInputElement) ||
    !(botonAbrirUnirse instanceof HTMLButtonElement) ||
    !(dialogoUnirse instanceof HTMLDialogElement) ||
    !(formularioUnirse instanceof HTMLFormElement) ||
    !(campoCodigo instanceof HTMLInputElement) ||
    !(botonUnirse instanceof HTMLButtonElement) ||
    !(textoError instanceof HTMLParagraphElement)) {
  throw new Error("No se encontraron los controles de la pantalla de inicio.");
}

/** @returns {string} Nombre válido con el que se juega ("Invitado" si no hay). */
function nombreActual() {
  return normalizarNombre(obtenerNombre()) ?? NOMBRE_INVITADO;
}

/** Muestra en el botón del avatar el nombre con el que se juega. */
function mostrarNombre() {
  const nombre = nombreActual();
  textoUsuario.textContent = nombre;
  botonUsuario.setAttribute("aria-label", `Cambiar nombre: ${nombre}`);
}

// Los botones "Cancelar" de ambos cuadros solo los cierran.
for (const dialogo of [dialogoNombre, dialogoUnirse]) {
  dialogo.querySelector(".dialogo__cancelar")?.addEventListener("click", () => {
    dialogo.close();
  });
}

botonUsuario.addEventListener("click", () => {
  campoNombre.value = obtenerNombreGuardado();
  dialogoNombre.showModal();
  campoNombre.select();
});

formularioNombre.addEventListener("submit", (evento) => {
  evento.preventDefault();
  // Un nombre vacío o de solo espacios se borra: el jugador queda como Invitado.
  guardarNombre(normalizarNombre(campoNombre.value) ?? "");
  mostrarNombre();
  dialogoNombre.close();
});

/**
 * Muestra un error dentro del cuadro de unirse y enfoca el código.
 * @param {string} mensaje
 */
function mostrarError(mensaje) {
  textoError.textContent = mensaje;
  textoError.hidden = false;
  botonUnirse.disabled = false;
  campoCodigo.focus();
}

/** @returns {boolean} Indica si el script de Socket.IO cargó. */
function hayServidor() {
  if (typeof io === "function") {
    return true;
  }

  mostrarError("No hay conexión con el servidor. Ábrelo con npm start.");
  return false;
}

let conexionLista = false;

/** Conecta con el servidor la primera vez que se intenta entrar a una sala. */
function prepararConexion() {
  if (conexionLista) {
    return;
  }

  conexionLista = true;
  // Desde el inicio no se reanuda la sala anterior: se entra a la nueva.
  // La respuesta "sala" guarda la sesión y lleva a la sala de espera.
  conectar({ reanudar: false });
  alRecibir(EVENTOS_SERVIDOR.error, (error) => {
    mostrarError(obtenerMensajeError(error));
  });
}

botonAbrirUnirse.addEventListener("click", () => {
  textoError.hidden = true;
  botonUnirse.disabled = false;
  dialogoUnirse.showModal();
  campoCodigo.focus();
});

formularioUnirse.addEventListener("submit", (evento) => {
  evento.preventDefault();
  textoError.hidden = true;

  const codigo = normalizarCodigo(campoCodigo.value);

  if (codigo === null) {
    mostrarError("El código tiene 4 letras o números.");
    return;
  }

  if (!hayServidor()) {
    return;
  }

  botonUnirse.disabled = true;
  prepararConexion();
  enviar(EVENTOS_CLIENTE.unirse, { codigo, nombre: nombreActual() });
});

mostrarNombre();
