import { guardarConfiguracionPartida } from "./estado/configuracionPartida.js";
import { obtenerNombre } from "./estado/almacenamiento.js";
import {
  EVENTOS_CLIENTE,
  EVENTOS_SERVIDOR,
  esConfiguracionValida,
  normalizarNombre,
} from "./red/protocolo.js";
import { alRecibir, conectar, enviar, obtenerMensajeError } from "./red/conexion.js";

const formulario = document.querySelector(".formulario-sala");
const selectorRondas = document.querySelector("#rondas");
const selectorDuracion = document.querySelector("#duracion");
const botonCrear = document.querySelector(".formulario-sala__crear");
const textoError = document.querySelector(".formulario-sala__error");

if (!(formulario instanceof HTMLFormElement) ||
    !(selectorRondas instanceof HTMLSelectElement) ||
    !(selectorDuracion instanceof HTMLSelectElement) ||
    !(botonCrear instanceof HTMLButtonElement) ||
    !(textoError instanceof HTMLParagraphElement)) {
  throw new Error("No se encontró el formulario de configuración de sala.");
}

// Sin nombre no se puede crear la sala: se pide en el inicio.
const nombre = normalizarNombre(obtenerNombre());

if (nombre === null) {
  window.location.replace("index.html");
}

/** @param {string} mensaje */
function mostrarError(mensaje) {
  textoError.textContent = mensaje;
  textoError.hidden = false;
  botonCrear.disabled = false;
}

/**
 * Pide al servidor una sala nueva con las opciones elegidas.
 * La respuesta "sala" guarda la sesión y lleva a la sala de espera.
 * @param {SubmitEvent} evento
 */
function crearSala(evento) {
  evento.preventDefault();
  textoError.hidden = true;

  const configuracion = {
    totalRondas: Number(selectorRondas.value),
    duracionSegundos: Number(selectorDuracion.value),
  };

  if (!esConfiguracionValida(configuracion)) {
    mostrarError("Elige una cantidad de rondas y una duración válidas.");
    return;
  }

  if (typeof io !== "function") {
    mostrarError("No hay conexión con el servidor. Ábrelo con npm start.");
    return;
  }

  // Se conserva también aquí mientras game.html siga corriendo la partida local.
  guardarConfiguracionPartida(configuracion.totalRondas, configuracion.duracionSegundos);

  botonCrear.disabled = true;
  enviar(EVENTOS_CLIENTE.crearSala, { nombre, configuracion });
}

if (typeof io === "function") {
  // Crear una sala reemplaza a la anterior, así que no se reanuda.
  conectar({ reanudar: false });
  alRecibir(EVENTOS_SERVIDOR.error, (error) => {
    mostrarError(obtenerMensajeError(error));
  });
}

formulario.addEventListener("submit", crearSala);
