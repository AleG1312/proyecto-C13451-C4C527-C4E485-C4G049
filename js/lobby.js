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
const textoConfiguracion = document.querySelector(".inicio-partida__configuracion");
const textoEstado = document.querySelector(".inicio-partida__estado");
const botonInicio = document.querySelector(".inicio-partida__boton");
const textoError = document.querySelector(".inicio-partida__error");
const botonResultados = document.querySelector(".inicio-partida__resultados");
const dialogoHistorial = document.querySelector(".historial-sala");
const cuerpoHistorial = document.querySelector(".historial-sala__tabla tbody");
const tarjetas = {
  corredor: document.querySelector(".jugador--corredor"),
  atrapador: document.querySelector(".jugador--atrapador"),
};

if (!(codigoSala instanceof HTMLElement) ||
    !(botonVolver instanceof HTMLAnchorElement) ||
    !(textoConfiguracion instanceof HTMLParagraphElement) ||
    !(textoEstado instanceof HTMLParagraphElement) ||
    !(botonInicio instanceof HTMLButtonElement) ||
    !(textoError instanceof HTMLParagraphElement) ||
    !(botonResultados instanceof HTMLButtonElement) ||
    !(dialogoHistorial instanceof HTMLDialogElement) ||
    !(cuerpoHistorial instanceof HTMLTableSectionElement) ||
    !(tarjetas.corredor instanceof HTMLElement) ||
    !(tarjetas.atrapador instanceof HTMLElement)) {
  throw new Error("No se encontraron los controles de la sala de espera.");
}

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

  if (jugador === undefined) {
    nombre.textContent = "Esperando jugador…";
    estado.textContent = "Libre";
    tarjeta.classList.remove("jugador--desconectado");
    return;
  }

  const sufijo = jugador.propio ? " (Tú)" : "";
  nombre.textContent = `${jugador.nombre}${sufijo}`;
  // El estado se dice con texto, no solo con el color de la tarjeta.
  estado.textContent = jugador.conectado ? "Conectado" : "Desconectado";
  tarjeta.classList.toggle("jugador--desconectado", !jugador.conectado);
}

/**
 * Llena la tabla con las partidas que ya se jugaron en la sala. La tabla
 * vive en un diálogo; en la sala solo aparece el botón que lo abre.
 * @param {any[]} historial - El más reciente primero.
 */
function mostrarHistorial(historial) {
  botonResultados.hidden = historial.length === 0;
  if (historial.length === 0 && dialogoHistorial.open) {
    dialogoHistorial.close();
  }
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
    textoEstado.textContent = "Esperando al otro jugador.";
  } else if (!listos) {
    textoEstado.textContent = "Un jugador se desconectó.";
  } else if (sala.esAnfitrion) {
    textoEstado.textContent = "Inicia la partida cuando quieras.";
  } else {
    textoEstado.textContent = "Esperando a que el anfitrión inicie.";
  }

  botonInicio.hidden = !sala.esAnfitrion;
  botonInicio.disabled = !listos;
}

/** @param {any} sala */
function mostrarSala(sala) {
  codigoSala.textContent = sala.codigo;
  mostrarJugador("corredor", sala.jugadores.find((jugador) => jugador.rol === "corredor"));
  mostrarJugador("atrapador", sala.jugadores.find((jugador) => jugador.rol === "atrapador"));
  mostrarInicio(sala);
  mostrarHistorial(sala.historial);

  // Mientras game.html corra la partida local, usa la configuración de la
  // sala y los nombres de sus jugadores.
  const nombres = Object.fromEntries(
    sala.jugadores.map((jugador) => [jugador.rol, jugador.nombre]),
  );
  guardarConfiguracionPartida(
    sala.configuracion.totalRondas,
    sala.configuracion.duracionSegundos,
    nombres,
  );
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
botonResultados.addEventListener("click", () => dialogoHistorial.showModal());
botonVolver.addEventListener("click", salirHacia);
