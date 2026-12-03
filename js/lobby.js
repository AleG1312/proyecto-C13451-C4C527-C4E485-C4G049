import { guardarConfiguracionPartida } from "./estado/configuracionPartida.js";
import { eliminarEstadoPartida } from "./estado/persistencia.js";
import { borrarSesion, obtenerSesion } from "./estado/almacenamiento.js";
import { EVENTOS_CLIENTE, EVENTOS_SERVIDOR, LIMITE_JUGADORES } from "./red/protocolo.js";
import {
  alRecibir,
  conectar,
  enviar,
  obtenerMensajeError,
  salirDeSala,
} from "./red/conexion.js";

const codigoSala = document.querySelector(".lobby-encabezado__codigo strong");
const botonVolver = document.querySelector(".lobby-encabezado__volver");
const botonConfiguracion = document.querySelector(".lobby-encabezado__configuracion");
const textoConfiguracion = document.querySelector(".inicio-partida__configuracion");
const textoEstado = document.querySelector(".inicio-partida__estado");
const botonInicio = document.querySelector(".inicio-partida__boton");
const textoError = document.querySelector(".inicio-partida__error");
const seccionHistorial = document.querySelector(".historial-sala");
const cuerpoHistorial = document.querySelector(".historial-sala__tabla tbody");
const tarjetas = {
  corredor: document.querySelector(".jugador--corredor"),
  atrapador: document.querySelector(".jugador--atrapador"),
};

if (!(codigoSala instanceof HTMLElement) ||
    !(botonVolver instanceof HTMLAnchorElement) ||
    !(botonConfiguracion instanceof HTMLAnchorElement) ||
    !(textoConfiguracion instanceof HTMLParagraphElement) ||
    !(textoEstado instanceof HTMLParagraphElement) ||
    !(botonInicio instanceof HTMLButtonElement) ||
    !(textoError instanceof HTMLParagraphElement) ||
    !(seccionHistorial instanceof HTMLElement) ||
    !(cuerpoHistorial instanceof HTMLTableSectionElement) ||
    !(tarjetas.corredor instanceof HTMLElement) ||
    !(tarjetas.atrapador instanceof HTMLElement)) {
  throw new Error("No se encontraron los controles de la sala de espera.");
}

const NUMERO_POR_ROL = Object.freeze({ corredor: 1, atrapador: 2 });

// Sin sesión no hay sala a la cual volver: se entra desde el inicio.
if (obtenerSesion() === null || typeof io !== "function") {
  window.location.replace("index.html");
  throw new Error("No hay una sala activa en esta pestaña.");
}

// La sala siempre abre una partida nueva: una partida abandonada a medias
// no debe continuar con su configuración anterior.
eliminarEstadoPartida();

/**
 * Muestra a un jugador en su tarjeta, o la deja libre si no hay nadie.
 * @param {"corredor"|"atrapador"} rol
 * @param {any} jugador - Jugador de la sala, o undefined.
 */
function mostrarJugador(rol, jugador) {
  const tarjeta = tarjetas[rol];
  const nombre = tarjeta.querySelector(".jugador__nombre");
  const estado = tarjeta.querySelector(".jugador__estado");
  const numero = `#${NUMERO_POR_ROL[rol]}`;

  if (jugador === undefined) {
    nombre.textContent = `${numero}: Esperando jugador…`;
    estado.textContent = "Libre";
    tarjeta.classList.remove("jugador--desconectado");
    return;
  }

  const etiquetas = [];

  if (jugador.propio) {
    etiquetas.push("tú");
  }

  if (jugador.anfitrion) {
    etiquetas.push("anfitrión");
  }

  const sufijo = etiquetas.length > 0 ? ` (${etiquetas.join(", ")})` : "";
  nombre.textContent = `${numero}: ${jugador.nombre}${sufijo}`;
  // El estado se dice con texto, no solo con el color de la tarjeta.
  estado.textContent = jugador.conectado ? "Conectado" : "Desconectado";
  tarjeta.classList.toggle("jugador--desconectado", !jugador.conectado);
}

/**
 * Llena la tabla con las partidas que ya se jugaron en la sala.
 * @param {any[]} historial - El más reciente primero.
 */
function mostrarHistorial(historial) {
  seccionHistorial.hidden = historial.length === 0;
  cuerpoHistorial.replaceChildren(...historial.map((resultado, indice) => {
    const fila = document.createElement("tr");
    const { nombres, puntajes, ganador } = resultado;
    const celdas = [
      String(historial.length - indice),
      nombres.corredor,
      nombres.atrapador,
      `${puntajes.corredor} - ${puntajes.atrapador}`,
      ganador === null ? "Abandonada" : nombres[ganador],
    ];

    for (const texto of celdas) {
      const celda = document.createElement("td");
      celda.textContent = texto;
      fila.append(celda);
    }

    return fila;
  }));
}

/**
 * Indica qué falta para empezar y habilita "Iniciar" solo al anfitrión.
 * @param {any} sala
 */
function mostrarInicio(sala) {
  const { totalRondas, duracionSegundos } = sala.configuracion;
  const conectados = sala.jugadores.filter((jugador) => jugador.conectado).length;
  const completa = sala.jugadores.length === LIMITE_JUGADORES;
  const listos = completa && conectados === LIMITE_JUGADORES;

  textoConfiguracion.textContent =
    `${totalRondas} ${totalRondas === 1 ? "ronda" : "rondas"} de ${duracionSegundos} s.`;

  if (!completa) {
    textoEstado.textContent =
      `Comparte el código ${sala.codigo} para que entre el otro jugador.`;
  } else if (!listos) {
    textoEstado.textContent = "Un jugador se desconectó. Se espera a que vuelva.";
  } else if (sala.esAnfitrion) {
    textoEstado.textContent = "Todo listo. Inicia la partida cuando quieras.";
  } else {
    textoEstado.textContent = "Todo listo. Esperando a que el anfitrión inicie.";
  }

  botonInicio.hidden = !sala.esAnfitrion;
  botonInicio.disabled = !listos;
  botonConfiguracion.classList.toggle(
    "lobby-encabezado__configuracion--oculta",
    !sala.esAnfitrion,
  );
}

/** @param {any} sala */
function mostrarSala(sala) {
  codigoSala.textContent = sala.codigo;
  mostrarJugador("corredor", sala.jugadores.find((jugador) => jugador.rol === "corredor"));
  mostrarJugador("atrapador", sala.jugadores.find((jugador) => jugador.rol === "atrapador"));
  mostrarInicio(sala);
  mostrarHistorial(sala.historial);

  // Mientras game.html corra la partida local, usa la configuración de la sala.
  guardarConfiguracionPartida(sala.configuracion.totalRondas, sala.configuracion.duracionSegundos);
}

/** @param {{codigo?: string, mensaje?: string}} error */
function mostrarError(error) {
  // La sala ya no existe o el jugador perdió su lugar: se vuelve al inicio.
  if (error?.codigo === "SALA_INEXISTENTE" || error?.codigo === "NO_AUTORIZADO") {
    borrarSesion();
    window.location.replace("index.html");
    return;
  }

  textoError.textContent = obtenerMensajeError(error);
  textoError.hidden = false;
}

/**
 * Sale de la sala y luego abre la página del enlace.
 * @param {MouseEvent} evento
 */
async function salirHacia(evento) {
  evento.preventDefault();
  const destino = /** @type {HTMLAnchorElement} */ (evento.currentTarget).href;
  await salirDeSala();
  window.location.assign(destino);
}

conectar();
alRecibir(EVENTOS_SERVIDOR.sala, (sala) => {
  textoError.hidden = true;
  mostrarSala(sala);
});
alRecibir(EVENTOS_SERVIDOR.error, mostrarError);

botonInicio.addEventListener("click", () => {
  botonInicio.disabled = true;
  enviar(EVENTOS_CLIENTE.iniciar);
});
botonVolver.addEventListener("click", salirHacia);
botonConfiguracion.addEventListener("click", salirHacia);
