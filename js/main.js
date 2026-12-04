import { estadoPartida } from "./estado/estadoPartida.js";
import { obtenerSesion } from "./estado/almacenamiento.js";
import { registrarControles } from "./entrada/controles.js";
import { actualizarTemporizador } from "./interfaz/temporizador.js";
import { actualizarIndicadorRonda } from "./interfaz/indicadorRonda.js";
import { actualizarMarcador, mostrarNombres } from "./interfaz/marcador.js";
import { crearRenderizadorPartida } from "./interfaz/renderizarPartida.js";
import { configurarMenuPausa } from "./interfaz/menuPausa.js";
import { iniciarBucleDibujo } from "./juego/cicloJuego.js";
import { actualizarIndicadoresHabilidades } from "./interfaz/indicadorHabilidades.js";
import { atenderEventosNuevos } from "./interfaz/efectos.js";
import { prepararSonidos } from "./interfaz/sonidos.js";
import { igualarAnchoJugadores } from "./interfaz/anchoJugadores.js";
import { alRecibir, conectar, salirDeSala } from "./red/conexion.js";
import { EVENTOS_SERVIDOR } from "./red/protocolo.js";

// Sin sesión no hay sala a la cual volver: se entra desde el inicio.
if (obtenerSesion() === null || typeof io !== "function") {
  window.location.replace("index.html");
  throw new Error("No hay una sala activa en esta pestaña.");
}

const avisoEspera = document.querySelector("#aviso-espera");

if (!(avisoEspera instanceof HTMLParagraphElement)) {
  throw new Error("No se encontró el aviso de espera de la partida.");
}

/**
 * Aplica la instantánea que manda el servidor sobre el estado local.
 * El estado local conserva el mapa y las entradas; solo cambian los datos
 * que llegan por la red. Las puertas vienen aparte porque el mapa es local.
 * @param {any} instantanea - Estado que emite el servidor.
 */
function aplicarInstantanea(instantanea) {
  const { puertas, ...datos } = instantanea;
  Object.assign(estadoPartida, datos);

  if (Array.isArray(puertas)) {
    puertas.forEach((puerta) => {
      const local = estadoPartida.mapa.puertas.find(
        (otra) => otra.id === puerta.id,
      );

      if (local !== undefined) {
        Object.assign(local, puerta);
      }
    });
  }

  actualizarIndicadorRonda(estadoPartida);
  mostrarNombres(estadoPartida);
  actualizarMarcador(estadoPartida);
  actualizarTemporizador(estadoPartida);
  actualizarIndicadoresHabilidades(
    estadoPartida,
    estadoPartida.tiempo.transcurridoMs,
  );
}

/**
 * Muestra "Esperando a X" mientras la sala esté pausada por un jugador
 * desconectado; el servidor es quien pone la partida en pausa.
 * @param {any} sala - Vista de la sala que manda el servidor.
 */
function actualizarAvisoEspera(sala) {
  const ausente = Array.isArray(sala?.jugadores)
    ? sala.jugadores.find((jugador) => !jugador.conectado)
    : undefined;

  if (sala?.pausada === true && ausente !== undefined) {
    avisoEspera.textContent = `Esperando a ${ausente.nombre}…`;
    avisoEspera.hidden = false;
  } else {
    avisoEspera.hidden = true;
  }
}

/**
 * Abandona la sala: avisa al servidor, borra la sesión y vuelve al inicio.
 * @returns {Promise<void>}
 */
async function abandonarPartida() {
  await salirDeSala();
  window.location.assign("index.html");
}

/**
 * Busca el canvas del juego en el documento.
 * @returns {HTMLCanvasElement}
 */
function obtenerCanvas() {
  const canvas = document.querySelector("#juego");

  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("No se encontró el canvas del juego.");
  }

  return canvas;
}

/** Inicia los controles, el menú local y el ciclo que solo dibuja el estado. */
async function iniciarJuego() {
  const canvas = obtenerCanvas();
  const menu = configurarMenuPausa(abandonarPartida);
  registrarControles(estadoPartida, canvas, menu);
  const renderizarCanvas = await crearRenderizadorPartida(canvas, estadoPartida);

  /** Dibuja el canvas y atiende los eventos nuevos que llegaron del servidor. */
  function renderizar() {
    renderizarCanvas();
    atenderEventosNuevos(estadoPartida);
  }

  prepararSonidos();
  igualarAnchoJugadores();
  actualizarIndicadorRonda(estadoPartida);
  mostrarNombres(estadoPartida);
  actualizarMarcador(estadoPartida);
  actualizarTemporizador(estadoPartida);

  // Al conectar se reanuda la sala guardada; si la fase cambió, la propia
  // conexión lleva a la pantalla que corresponde (fin de ronda, fin de partida).
  conectar();
  alRecibir(EVENTOS_SERVIDOR.estado, aplicarInstantanea);
  alRecibir(EVENTOS_SERVIDOR.sala, actualizarAvisoEspera);

  renderizar();
  iniciarBucleDibujo(renderizar);
}

// El módulo se carga al final del documento, cuando el canvas ya existe.
iniciarJuego();
