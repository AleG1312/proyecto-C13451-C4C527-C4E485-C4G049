/** @typedef {import("./tipos.js").EstadoPartida} EstadoPartida */
/** @typedef {import("./tipos.js").Jugador} Jugador */
/** @typedef {import("./tipos.js").Vector} Vector */

import { construirMapa, obtenerPosicionesIniciales } from "../juego/mapa.js";

// Dimensiones del canvas del juego y de la zona de colisión de los jugadores.
// Los jugadores miden menos que una celda del mapa (40x45) para caber con
// margen en las puertas y en los corredores de una celda de alto.
const ANCHO_MAPA_PX = 960;
const ALTO_MAPA_PX = 540;
const ANCHO_JUGADOR_PX = 24;
const ALTO_JUGADOR_PX = 24;

/**
 * Opciones con las que se crea una partida nueva.
 * @typedef {Object} OpcionesPartida
 * @property {number} [totalRondas] - Rondas de la partida (1, 3, 5 o 7).
 * @property {number} [duracionSegundos] - Duración de cada ronda.
 * @property {{corredor?: string, atrapador?: string}} [nombres]
 */

/**
 * Crea los datos de un jugador en su punto de inicio.
 * @param {"corredor"|"atrapador"} rol
 * @param {Vector} posicionInicial
 * @param {string} nombre
 * @returns {Jugador}
 */
function crearJugador(rol, posicionInicial, nombre) {
  const esCorredor = rol === "corredor";

  return {
    id: esCorredor ? "jugador-1" : "jugador-2",
    nombre,
    rol,
    posicionInicial: { ...posicionInicial },
    posicion: { ...posicionInicial },
    velocidad: { x: 0, y: 0 },
    ancho: ANCHO_JUGADOR_PX,
    alto: ALTO_JUGADOR_PX,
    apariencia: esCorredor
      ? {
          imagen: "assets/players/juan_santamaria_der_0.png",
          prefijo: "juan_santamaria",
        }
      : {
          imagen: "assets/players/filibustero_der_0.png",
          prefijo: "filibustero",
        },
    estaEnSuelo: true,
    ultimoSueloEnMs: 0,
    ultimoSaltoEnMs: 0,
    dashEnCurso: null,
    ralentizadoHastaMs: 0,
    habilidades: esCorredor
      ? { dash: { recargaMs: 3000, disponibleDesdeMs: 0 } }
      : { disparo: { recargaMs: 2000, disponibleDesdeMs: 0 } },
  };
}

/**
 * Crea un estado de partida nuevo e independiente.
 * El servidor crea uno por sala; nada se comparte entre partidas.
 * @param {OpcionesPartida} [opciones]
 * @returns {EstadoPartida}
 */
export function crearEstadoPartida(opciones = {}) {
  const {
    totalRondas = 3,
    duracionSegundos = 60,
    nombres = {},
  } = opciones;
  const duracionMs = duracionSegundos * 1000;
  const mapa = construirMapa(ANCHO_MAPA_PX, ALTO_MAPA_PX);
  const posiciones = obtenerPosicionesIniciales(mapa, ALTO_JUGADOR_PX);

  return {
    // Fase que determina qué acciones están permitidas.
    fase: "preparacion",

    // Datos físicos, efectos y habilidades de ambos jugadores.
    jugadores: {
      corredor: crearJugador(
        "corredor",
        posiciones.corredor,
        nombres.corredor ?? "Chonetico",
      ),
      atrapador: crearJugador(
        "atrapador",
        posiciones.atrapador,
        nombres.atrapador ?? "Filibustero",
      ),
    },

    // Dimensiones y elementos físicos del escenario.
    mapa,

    // Valores temporales de la ronda actual, expresados en milisegundos.
    tiempo: {
      duracionRondaMs: duracionMs,
      restanteMs: duracionMs,
      transcurridoMs: 0,
    },

    // Progreso y resultado de la ronda actual.
    ronda: {
      actual: 1,
      total: totalRondas,
      ganador: null,
      motivoFinal: null,
    },

    // Cantidad de rondas ganadas por cada rol.
    puntajes: {
      corredor: 0,
      atrapador: 0,
    },

    // Identificador del ganador cuando termina la partida.
    ganadorPartida: null,

    // Último disparo del atrapador, para dibujar su trazo durante un instante.
    ultimoDisparo: null,

    // Distingue una partida terminada desde el menú de pausa.
    finalizacionManual: false,

    // Eventos recientes que la interfaz convierte en sonidos y animaciones.
    realimentacion: {
      eventos: [],
      ultimoId: 0,
    },

    // Entradas activas que las mecánicas consultan en cada actualización.
    entradas: {
      teclasPresionadas: new Set(),
      saltosSolicitados: {
        corredor: null,
        atrapador: null,
      },
      puntero: { x: 0, y: 0 },
      disparoSolicitado: false,
      dashSolicitado: false,
    },
  };
}

/**
 * Estado de la partida local que todavía usa game.html.
 * Se mantiene mientras main.js no reciba el estado desde el servidor.
 * @type {EstadoPartida}
 */
export const estadoPartida = crearEstadoPartida();
