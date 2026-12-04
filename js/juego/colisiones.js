// Módulo de colisiones: conversión de jugadores a rectángulos, detección de
// solapamiento y obstáculos sólidos del mapa (paredes y puertas cerradas; las
// plataformas no bloquean y las balas solo atraviesan puertas abiertas).

/** @typedef {import("../estado/tipos.js").Rectangulo} Rectangulo */
/** @typedef {import("../estado/tipos.js").Jugador} Jugador */
/** @typedef {import("../estado/tipos.js").Mapa} Mapa */

// Los bordes del mapa actúan como límites infranqueables.
const LIMITE_INICIAL_MAPA = 0;

/**
 * Convierte la zona de colisión de un jugador en un rectángulo.
 * @param {Jugador} jugador
 * @returns {Rectangulo}
 */
export function obtenerRectangulo(jugador) {
  return {
    x: jugador.posicion.x,
    y: jugador.posicion.y,
    ancho: jugador.ancho,
    alto: jugador.alto,
  };
}

/**
 * Indica si dos rectángulos se superponen.
 * @param {Rectangulo} primero
 * @param {Rectangulo} segundo
 * @returns {boolean}
 */
export function seSolapan(primero, segundo) {
  return primero.x < segundo.x + segundo.ancho &&
    primero.x + primero.ancho > segundo.x &&
    primero.y < segundo.y + segundo.alto &&
    primero.y + primero.alto > segundo.y;
}

/**
 * Elementos que bloquean el paso: paredes y, salvo que se indique lo contrario,
 * las puertas cerradas. Las plataformas nunca bloquean y las puertas abiertas
 * tampoco: la bala solo se frena con paredes y puertas cerradas.
 * @param {Mapa} mapa
 * @param {boolean} incluirPuertas - False para tratar las puertas como aire.
 * @returns {Rectangulo[]}
 */
export function obtenerObstaculos(mapa, incluirPuertas = true) {
  const obstaculos = [...mapa.paredes];

  if (incluirPuertas) {
    obstaculos.push(...mapa.puertas.filter((puerta) => !puerta.abierta));
  }

  return obstaculos;
}

/**
 * Devuelve todos los obstáculos sólidos que se solapan con un rectángulo.
 * @param {Rectangulo} rectangulo
 * @param {Mapa} mapa
 * @param {boolean} incluirPuertas - False para ignorar las puertas.
 * @returns {Rectangulo[]}
 */
export function obtenerColisiones(rectangulo, mapa, incluirPuertas = true) {
  return obtenerObstaculos(mapa, incluirPuertas).filter((obstaculo) =>
    seSolapan(rectangulo, obstaculo)
  );
}

/**
 * Indica si un rectángulo sale del mapa o toca un obstáculo.
 * @param {Rectangulo} rectangulo
 * @param {Mapa} mapa
 * @param {boolean} incluirPuertas - False para ignorar las puertas.
 * @returns {boolean}
 */
export function chocaConObstaculo(rectangulo, mapa, incluirPuertas = true) {
  const fueraDelMapa =
    rectangulo.x < LIMITE_INICIAL_MAPA ||
    rectangulo.y < LIMITE_INICIAL_MAPA ||
    rectangulo.x + rectangulo.ancho > mapa.ancho ||
    rectangulo.y + rectangulo.alto > mapa.alto;

  if (fueraDelMapa) {
    return true;
  }

  return obtenerColisiones(rectangulo, mapa, incluirPuertas).length > 0;
}