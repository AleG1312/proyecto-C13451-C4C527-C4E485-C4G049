import {
  obtenerHistorial,
  obtenerSesion,
  registrarResultado,
} from "./estado/almacenamiento.js";
import {
  alRecibir,
  conectar,
  enviar,
  salirDeSala,
} from "./red/conexion.js";
import { EVENTOS_CLIENTE, EVENTOS_SERVIDOR } from "./red/protocolo.js";

const podio = document.querySelector(".podio");
const ganadorPartida = document.querySelector("#ganador-partida");
const elementosPuestos = {
  primero: {
    nombre: document.querySelector("#primer-puesto-nombre"),
    imagen: document.querySelector("#primer-puesto-imagen"),
    puntaje: document.querySelector("#primer-puesto-puntaje"),
    lugar: document.querySelector("#primer-puesto-lugar"),
  },
  segundo: {
    nombre: document.querySelector("#segundo-puesto-nombre"),
    imagen: document.querySelector("#segundo-puesto-imagen"),
    puntaje: document.querySelector("#segundo-puesto-puntaje"),
    lugar: document.querySelector("#segundo-puesto-lugar"),
  },
};
const botonVolverSala = document.querySelector("#boton-volver-sala");
const botonSalir = document.querySelector("#boton-salir");
const tablaSala = document.querySelector("#tabla-sala tbody");
const vacioSala = document.querySelector("#vacio-sala");
const tablaLocal = document.querySelector("#tabla-local tbody");
const vacioLocal = document.querySelector("#vacio-local");

if (!(podio instanceof HTMLElement) ||
    !(ganadorPartida instanceof HTMLSpanElement) ||
    !(elementosPuestos.primero.nombre instanceof HTMLHeadingElement) ||
    !(elementosPuestos.primero.imagen instanceof HTMLImageElement) ||
    !(elementosPuestos.primero.puntaje instanceof HTMLSpanElement) ||
    !(elementosPuestos.primero.lugar instanceof HTMLParagraphElement) ||
    !(elementosPuestos.segundo.nombre instanceof HTMLHeadingElement) ||
    !(elementosPuestos.segundo.imagen instanceof HTMLImageElement) ||
    !(elementosPuestos.segundo.puntaje instanceof HTMLSpanElement) ||
    !(elementosPuestos.segundo.lugar instanceof HTMLParagraphElement) ||
    !(botonVolverSala instanceof HTMLButtonElement) ||
    !(botonSalir instanceof HTMLButtonElement) ||
    !(tablaSala instanceof HTMLTableSectionElement) ||
    !(vacioSala instanceof HTMLParagraphElement) ||
    !(tablaLocal instanceof HTMLTableSectionElement) ||
    !(vacioLocal instanceof HTMLParagraphElement)) {
  throw new Error("No se encontraron los datos del marcador final.");
}

// Sin sesión no hay sala a la cual volver: se entra desde el inicio.
if (obtenerSesion() === null || typeof io !== "function") {
  window.location.replace("index.html");
  throw new Error("No hay una sala activa en esta pestaña.");
}

/** @type {any} Última instantánea de la partida que mandó el servidor. */
let estado = null;

/** @type {any} Última vista de la sala que mandó el servidor. */
let sala = null;

// Evita registrar dos veces el mismo resultado si se recarga la página.
let resultadoRegistrado = false;

/**
 * Muestra los datos del jugador en una posición del podio.
 * @param {"primero"|"segundo"} puesto
 * @param {"corredor"|"atrapador"} rol
 */
function mostrarPuesto(puesto, rol) {
  const elementos = elementosPuestos[puesto];
  const jugador = estado.jugadores[rol];

  elementos.nombre.textContent = jugador.nombre;
  elementos.imagen.src = jugador.apariencia.imagen;
  elementos.imagen.alt = `Imagen de ${jugador.nombre}`;
  elementos.puntaje.textContent = String(estado.puntajes[rol]);
}

/** Muestra el ganador de la partida y el podio según el estado del servidor. */
function mostrarPodio() {
  if (estado === null) {
    return;
  }

  // En empate el primer puesto no va en dorado (ver css/fin_de_partida.css).
  podio.classList.toggle("podio--empate", estado.ganadorPartida === null);

  if (estado.ganadorPartida === null) {
    ganadorPartida.textContent = "Empate";
    mostrarPuesto("primero", "corredor");
    mostrarPuesto("segundo", "atrapador");
    elementosPuestos.primero.lugar.textContent = "Empate";
    elementosPuestos.segundo.lugar.textContent = "Empate";
  } else {
    const ganador = estado.ganadorPartida;
    const segundo = ganador === "corredor" ? "atrapador" : "corredor";

    ganadorPartida.textContent = estado.jugadores[ganador].nombre;
    mostrarPuesto("primero", ganador);
    mostrarPuesto("segundo", segundo);
  }
}

/**
 * Rondas que ganó este jugador en un resultado de la sala, buscando su rol
 * por nombre; -1 si su nombre no aparece (no participó en esa partida).
 * @param {any} resultado - Entrada del historial de la sala.
 * @param {string} nombrePropio
 * @returns {number}
 */
function puntosPropiosSala(resultado, nombrePropio) {
  const rol = Object.keys(resultado.nombres).find(
    (cual) => resultado.nombres[cual] === nombrePropio,
  );
  return rol === undefined ? -1 : resultado.puntajes[rol];
}

/**
 * Crea una fila de tabla con un texto por celda.
 * @param {string[]} celdas
 * @returns {HTMLTableRowElement}
 */
function crearFila(celdas) {
  const fila = document.createElement("tr");

  for (const texto of celdas) {
    const celda = document.createElement("td");
    celda.textContent = texto;
    fila.append(celda);
  }

  return fila;
}

/** Muestra los mejores marcadores de la sala, de más a menos rondas propias. */
function mostrarHistorialSala() {
  if (sala === null) {
    return;
  }

  const propio = sala.jugadores.find((jugador) => jugador.propio);
  const nombrePropio = propio?.nombre ?? "";
  const historial = [...sala.historial].sort(
    (primero, segundo) => puntosPropiosSala(segundo, nombrePropio) - puntosPropiosSala(primero, nombrePropio),
  );

  vacioSala.hidden = historial.length > 0;
  tablaSala.replaceChildren(...historial.map((resultado, indice) => {
    const { nombres, puntajes, ganador } = resultado;
    return crearFila([
      String(historial.length - indice),
      nombres.corredor,
      nombres.atrapador,
      `${puntajes.corredor} - ${puntajes.atrapador}`,
      ganador === null ? "Abandonada" : nombres[ganador],
    ]);
  }));
}

/** Muestra los mejores marcadores guardados en localStorage. */
function mostrarHistorialLocal() {
  const historial = [...obtenerHistorial()].sort(
    (primero, segundo) => segundo.propios - primero.propios || segundo.fecha.localeCompare(primero.fecha),
  );

  vacioLocal.hidden = historial.length > 0;
  tablaLocal.replaceChildren(...historial.map((resultado) => crearFila([
    resultado.fecha.slice(0, 10),
    resultado.codigo,
    resultado.rival,
    resultado.rol === "corredor" ? "Corredor" : "Atrapador",
    `${resultado.propios} - ${resultado.rivales}`,
    resultado.gano ? "Victoria" : "Derrota",
  ])));
}

/**
 * Guarda el resultado de esta partida en el historial local (localStorage),
 * una sola vez, con los datos de la sala y del estado del servidor.
 */
function registrarResultadoLocal() {
  if (resultadoRegistrado || estado === null || sala === null ||
      sala.rol === undefined) {
    return;
  }

  const otroRol = sala.rol === "corredor" ? "atrapador" : "corredor";
  const rival = sala.jugadores.find((jugador) => jugador.rol === otroRol)
    ?.nombre ?? "";
  const resultado = {
    fecha: new Date().toISOString(),
    codigo: sala.codigo,
    rival,
    rol: sala.rol,
    propios: estado.puntajes[sala.rol],
    rivales: estado.puntajes[otroRol],
    gano: estado.ganadorPartida === sala.rol,
  };
  const ultimo = obtenerHistorial()[0];

  // Si se recargó la página, el resultado ya quedó guardado.
  const yaEsta = ultimo !== undefined &&
    ultimo.codigo === resultado.codigo &&
    ultimo.rival === resultado.rival &&
    ultimo.rol === resultado.rol &&
    ultimo.propios === resultado.propios &&
    ultimo.rivales === resultado.rivales &&
    ultimo.gano === resultado.gano;

  if (!yaEsta) {
    registrarResultado(resultado);
  }

  resultadoRegistrado = true;
  mostrarHistorialLocal();
}

// Al conectar se reanuda la sala; si la fase cambia a "espera", la propia
// conexión redirige a lobby.html.
conectar();

alRecibir(EVENTOS_SERVIDOR.estado, (instantanea) => {
  estado = instantanea;
  mostrarPodio();
  registrarResultadoLocal();
});

alRecibir(EVENTOS_SERVIDOR.sala, (vistaSala) => {
  sala = vistaSala;
  mostrarHistorialSala();
  registrarResultadoLocal();
});

// Vuelve a la sala de espera: el servidor cambia la fase y avisa a ambos.
botonVolverSala.addEventListener("click", () => {
  botonVolverSala.disabled = true;
  enviar(EVENTOS_CLIENTE.volverASala);
});

// Sale de la sala: avisa al servidor, borra la sesión y vuelve al inicio.
botonSalir.addEventListener("click", async () => {
  botonSalir.disabled = true;
  await salirDeSala();
  window.location.assign("index.html");
});
