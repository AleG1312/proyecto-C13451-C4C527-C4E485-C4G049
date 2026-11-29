// Módulo del mapa: define el layout del escenario en una cuadrícula de 24x12
// celdas y construye las paredes, plataformas, puertas y las posiciones
// iniciales de ambos jugadores a partir de él.

/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").Rectangulo} Rectangulo */
/** @typedef {import("../estado/tipos.js").Puerta} Puerta */
/** @typedef {import("../estado/tipos.js").Vector} Vector */

/**
 * Celda del layout donde aparece un jugador al iniciar la ronda.
 * @typedef {Object} CeldaMapa
 * @property {number} columna - Índice horizontal de la celda (0 a 23).
 * @property {number} fila - Índice vertical de la celda (0 a 11).
 */

// Layout inicial del mapa en una cuadrícula de 24x12 celdas.
// "#" pared, "-" plataforma, "|" puerta, " " espacio vacío.
const LAYOUT_MAPA = [
  "########################",
  "#                 |    #",
  "#  ###----### ## ###---#",
  "#   |      |       #   #",
  "#--###    ###--##--#  ##",
  "#                    ###",
  "#-#####  #  #  #  ######",
  "#                     ##",
  "#--#           #####   #",
  "#     ##-##    |   ## ##",
  "###   |   |  ###   |   #",
  "########################",
];

const CELDAS_ANCHO = 24;
const CELDAS_ALTO = 12;
const SIMBOLO_PARED = "#";
const SIMBOLO_PLATAFORMA = "-";
const SIMBOLO_PUERTA = "|";

// Celdas de aparición: corredor abajo a la izquierda y atrapador abajo a la derecha.
// Ambas quedan sobre el piso con espacio libre alrededor (el jugador mide
// 32x40, menos que una celda de 40x45, así que cabe en corredores de una celda).
const CELDA_INICIAL_CORREDOR = { columna: 4, fila: 10 };
const CELDA_INICIAL_ATRAPADOR = { columna: 17, fila: 10 };

/**
 * Calcula el tamaño en píxeles de cada celda según las dimensiones del mapa.
 * @param {number} anchoMapa - Ancho total del mapa en píxeles.
 * @param {number} altoMapa - Alto total del mapa en píxeles.
 * @returns {{ancho: number, alto: number}}
 */
function obtenerTamanoCelda(anchoMapa, altoMapa) {
  return {
    ancho: anchoMapa / CELDAS_ANCHO,
    alto: altoMapa / CELDAS_ALTO,
  };
}

/**
 * Crea el rectángulo que cubre una corrida horizontal de celdas.
 * @param {number} columnaInicio - Primera columna de la corrida.
 * @param {number} fila - Fila de la corrida.
 * @param {number} cantidadCeldas - Celdas abarcadas por la corrida.
 * @param {{ancho: number, alto: number}} tamanoCelda
 * @returns {Rectangulo}
 */
function crearRectangulo(columnaInicio, fila, cantidadCeldas, tamanoCelda) {
  return {
    x: columnaInicio * tamanoCelda.ancho,
    y: fila * tamanoCelda.alto,
    ancho: cantidadCeldas * tamanoCelda.ancho,
    alto: tamanoCelda.alto,
  };
}

/**
 * Agrupa las celdas de un símbolo en rectángulos por corridas horizontales.
 * @param {string[]} layout - Filas del mapa en texto.
 * @param {string} simbolo - Símbolo que se desea extraer.
 * @param {{ancho: number, alto: number}} tamanoCelda
 * @returns {Rectangulo[]}
 */
function extraerRectangulos(layout, simbolo, tamanoCelda) {
  const rectangulos = [];

  layout.forEach((fila, indiceFila) => {
    let columnaInicio = -1;

    for (let columna = 0; columna <= fila.length; columna += 1) {
      const esSimbolo = columna < fila.length && fila[columna] === simbolo;

      if (esSimbolo && columnaInicio === -1) {
        columnaInicio = columna;
      } else if (!esSimbolo && columnaInicio !== -1) {
        rectangulos.push(
          crearRectangulo(
            columnaInicio,
            indiceFila,
            columna - columnaInicio,
            tamanoCelda,
          ),
        );
        columnaInicio = -1;
      }
    }
  });

  return rectangulos;
}

/**
 * Crea las puertas del layout; todas empiezan abiertas y el corredor
 * puede cerrarlas quedándose encima (ver juego/puertas.js).
 * @param {string[]} layout - Filas del mapa en texto.
 * @param {{ancho: number, alto: number}} tamanoCelda
 * @returns {Puerta[]}
 */
function extraerPuertas(layout, tamanoCelda) {
  const puertas = [];

  layout.forEach((fila, indiceFila) => {
    for (let columna = 0; columna < fila.length; columna += 1) {
      if (fila[columna] !== SIMBOLO_PUERTA) {
        continue;
      }

      puertas.push({
        ...crearRectangulo(columna, indiceFila, 1, tamanoCelda),
        id: `puerta-${columna}-${indiceFila}`,
        abierta: true,
        cierraEnMs: null,
        abreEnMs: null,
      });
    }
  });

  return puertas;
}

/**
 * Construye el mapa completo (paredes, plataformas y puertas) a partir del layout.
 * @param {number} anchoMapa - Ancho total del mapa en píxeles.
 * @param {number} altoMapa - Alto total del mapa en píxeles.
 * @returns {Mapa}
 */
export function construirMapa(anchoMapa, altoMapa) {
  const tamanoCelda = obtenerTamanoCelda(anchoMapa, altoMapa);

  return {
    ancho: anchoMapa,
    alto: altoMapa,
    paredes: extraerRectangulos(LAYOUT_MAPA, SIMBOLO_PARED, tamanoCelda),
    plataformas: extraerRectangulos(LAYOUT_MAPA, SIMBOLO_PLATAFORMA, tamanoCelda),
    puertas: extraerPuertas(LAYOUT_MAPA, tamanoCelda),
  };
}

/**
 * Convierte la celda inicial de un jugador en píxeles, apoyado sobre la fila de abajo.
 * @param {CeldaMapa} celda - Celda de aparición.
 * @param {Mapa} mapa - Mapa ya construido.
 * @param {number} altoJugador - Alto de la zona de colisión del jugador.
 * @returns {Vector}
 */
function calcularPosicionInicial(celda, mapa, altoJugador) {
  const tamanoCelda = obtenerTamanoCelda(mapa.ancho, mapa.alto);

  return {
    x: celda.columna * tamanoCelda.ancho,
    y: (celda.fila + 1) * tamanoCelda.alto - altoJugador,
  };
}

/**
 * Devuelve las posiciones iniciales de ambos jugadores en píxeles.
 * @param {Mapa} mapa - Mapa ya construido.
 * @param {number} altoJugador - Alto de la zona de colisión de cada jugador.
 * @returns {{corredor: Vector, atrapador: Vector}}
 */
export function obtenerPosicionesIniciales(mapa, altoJugador) {
  return {
    corredor: calcularPosicionInicial(CELDA_INICIAL_CORREDOR, mapa, altoJugador),
    atrapador: calcularPosicionInicial(CELDA_INICIAL_ATRAPADOR, mapa, altoJugador),
  };
}
