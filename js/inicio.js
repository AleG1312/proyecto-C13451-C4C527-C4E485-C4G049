import { guardarNombre, obtenerNombre } from "./estado/almacenamiento.js";
import {
  EVENTOS_CLIENTE,
  EVENTOS_SERVIDOR,
  normalizarCodigo,
  normalizarNombre,
} from "./red/protocolo.js";
import { alRecibir, conectar, enviar, obtenerMensajeError } from "./red/conexion.js";

const formulario = document.querySelector(".ingreso");
const campoNombre = document.querySelector("#nombre");
const campoCodigo = document.querySelector("#codigo");
const botonUnirse = document.querySelector(".ingreso__unirse");
const textoError = document.querySelector(".ingreso__error");
const enlaceCrear = document.querySelector(".menu-principal__enlace--principal");

if (!(formulario instanceof HTMLFormElement) ||
    !(campoNombre instanceof HTMLInputElement) ||
    !(campoCodigo instanceof HTMLInputElement) ||
    !(botonUnirse instanceof HTMLButtonElement) ||
    !(textoError instanceof HTMLParagraphElement) ||
    !(enlaceCrear instanceof HTMLAnchorElement)) {
  throw new Error("No se encontró el formulario de inicio.");
}

/**
 * Muestra un error debajo del formulario y enfoca el campo que lo causó.
 * @param {string} mensaje
 * @param {HTMLInputElement} [campo]
 */
function mostrarError(mensaje, campo) {
  textoError.textContent = mensaje;
  textoError.hidden = false;
  botonUnirse.disabled = false;
  campo?.focus();
}

/**
 * Valida y guarda el nombre escrito.
 * @returns {string|null}
 */
function leerNombre() {
  const nombre = normalizarNombre(campoNombre.value);

  if (nombre === null) {
    mostrarError("Escribe tu nombre para jugar.", campoNombre);
    return null;
  }

  guardarNombre(nombre);
  return nombre;
}

/** @returns {boolean} Indica si el script de Socket.IO cargó. */
function hayServidor() {
  if (typeof io === "function") {
    return true;
  }

  mostrarError("No hay conexión con el servidor. Ábrelo con npm start.");
  return false;
}

/** @param {SubmitEvent} evento */
function unirseASala(evento) {
  evento.preventDefault();
  textoError.hidden = true;

  const nombre = leerNombre();

  if (nombre === null) {
    return;
  }

  const codigo = normalizarCodigo(campoCodigo.value);

  if (codigo === null) {
    mostrarError("El código tiene 4 letras o números.", campoCodigo);
    return;
  }

  if (!hayServidor()) {
    return;
  }

  botonUnirse.disabled = true;
  prepararConexion();
  enviar(EVENTOS_CLIENTE.unirse, { codigo, nombre });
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
    mostrarError(obtenerMensajeError(error), campoCodigo);
  });
}

campoNombre.value = obtenerNombre();
campoNombre.addEventListener("change", () => {
  const nombre = normalizarNombre(campoNombre.value);

  if (nombre !== null) {
    guardarNombre(nombre);
  }
});

// Crear sala también necesita el nombre, que la configuración lee guardado.
enlaceCrear.addEventListener("click", (evento) => {
  textoError.hidden = true;

  if (leerNombre() === null) {
    evento.preventDefault();
  }
});

formulario.addEventListener("submit", unirseASala);
