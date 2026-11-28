import { guardarConfiguracionPartida } from "./estado/configuracionPartida.js";

const formulario = document.querySelector(".formulario-sala");
const selectorRondas = document.querySelector("#rondas");
const selectorDuracion = document.querySelector("#duracion");

if (!(formulario instanceof HTMLFormElement) ||
    !(selectorRondas instanceof HTMLSelectElement) ||
    !(selectorDuracion instanceof HTMLSelectElement)) {
  throw new Error("No se encontró el formulario de configuración de sala.");
}

/**
 * Guarda las opciones elegidas antes de ir a la sala de espera.
 * Así la partida las recibe aunque el servidor descarte los parámetros de
 * la URL (por ejemplo, al redirigir lobby.html a /lobby).
 */
function guardarOpcionesElegidas() {
  guardarConfiguracionPartida(
    Number(selectorRondas.value),
    Number(selectorDuracion.value),
  );
}

// No se cancela el envío: el formulario sigue llevando a lobby.html.
formulario.addEventListener("submit", guardarOpcionesElegidas);
