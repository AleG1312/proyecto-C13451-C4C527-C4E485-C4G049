/** @typedef {import("./tipos.js").EstadoPartida} EstadoPartida */

import { construirMapa, obtenerPosicionesIniciales } from "../juego/mapa.js";

// Dimensiones del canvas del juego y de la zona de colisión de los jugadores.
// Los jugadores miden menos que una celda del mapa (40x45) para caber con
// margen en las puertas y en los corredores de una celda de alto.
const ANCHO_MAPA_PX = 960;
const ALTO_MAPA_PX = 540;
const ANCHO_JUGADOR_PX = 24;
const ALTO_JUGADOR_PX = 24;

const mapaInicial = construirMapa(ANCHO_MAPA_PX, ALTO_MAPA_PX);
const posicionesIniciales = obtenerPosicionesIniciales(
  mapaInicial,
  ALTO_JUGADOR_PX,
);

/**
 * Estado compartido de la partida.
 * Todos los módulos deben consultar o actualizar esta única fuente de verdad.
 * @type {EstadoPartida}
 */
export const estadoPartida = {
  // Fase que determina qué acciones están permitidas.
  fase: "preparacion",

  // Datos físicos, efectos y habilidades de ambos jugadores.
  jugadores: {
    corredor: {
      id: "jugador-1",
      nombre: "Chonetico",
      rol: "corredor",
      posicionInicial: { ...posicionesIniciales.corredor },
      posicion: { ...posicionesIniciales.corredor },
      velocidad: { x: 0, y: 0 },
      ancho: ANCHO_JUGADOR_PX,
      alto: ALTO_JUGADOR_PX,
      apariencia: {
        imagen: "assets/players/juan_santamaria_der_0.png",
        prefijo: "juan_santamaria",
      },
      estaEnSuelo: true,
      ultimoSueloEnMs: 0,
      ultimoSaltoEnMs: 0,
      dashEnCurso: null,
      ralentizadoHastaMs: 0,
      habilidades: {
        dash: {
          recargaMs: 3000,
          disponibleDesdeMs: 0,
        },
      },
    },
    atrapador: {
      id: "jugador-2",
      nombre: "Filibustero",
      rol: "atrapador",
      posicionInicial: { ...posicionesIniciales.atrapador },
      posicion: { ...posicionesIniciales.atrapador },
      velocidad: { x: 0, y: 0 },
      ancho: ANCHO_JUGADOR_PX,
      alto: ALTO_JUGADOR_PX,
      apariencia: {
        imagen: "assets/players/filibustero_der_0.png",
        prefijo: "filibustero",
      },
      estaEnSuelo: true,
      ultimoSueloEnMs: 0,
      ultimoSaltoEnMs: 0,
      dashEnCurso: null,
      ralentizadoHastaMs: 0,
      habilidades: {
        disparo: {
          recargaMs: 2000,
          disponibleDesdeMs: 0,
        },
      },
    },
  },

  // Dimensiones y elementos físicos del escenario.
  mapa: mapaInicial,

  // Valores temporales de la ronda actual, expresados en milisegundos.
  tiempo: {
    duracionRondaMs: 60000,
    restanteMs: 60000,
    transcurridoMs: 0,
  },

  // Progreso y resultado de la ronda actual.
  ronda: {
    actual: 1,
    total: 3,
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

  // Entradas activas que las mecánicas consultarán en cada actualización.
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
