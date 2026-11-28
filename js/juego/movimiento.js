import { CONTROLES } from "../entrada/controles.js";
import { obtenerColisiones, obtenerRectangulo } from "./colisiones.js";
import { obtenerFactorVelocidad } from "./recargas.js";

/** @typedef {import("../estado/tipos.js").Jugador} Jugador */
/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").Rectangulo} Rectangulo */

// Valores compartidos para un movimiento uniforme en ambos personajes.
const VELOCIDAD_HORIZONTAL = 240;
const GRAVEDAD = 1400;
const ALTURA_SALTO_EN_TAMANOS = 2.5;

/**
 * Obtiene la dirección horizontal indicada por las teclas activas.
 * @param {Set<string>} teclas
 * @param {{izquierda: string, derecha: string}} controles
 */
function obtenerDireccion(teclas, controles) {
  const izquierda = teclas.has(controles.izquierda) ? -1 : 0;
  const derecha = teclas.has(controles.derecha) ? 1 : 0;
  return izquierda + derecha;
}

/**
 * Aplica el salto si el jugador está apoyado sobre una superficie.
 * @param {Jugador} jugador
 * @param {boolean} saltoSolicitado
 */
function intentarSaltar(jugador, saltoSolicitado) {
  if (!saltoSolicitado || !jugador.estaEnSuelo) {
    return;
  }

  // La velocidad inicial produce una altura de 2.5 veces el personaje.
  const alturaSalto = jugador.alto * ALTURA_SALTO_EN_TAMANOS;
  jugador.velocidad.y = -Math.sqrt(2 * GRAVEDAD * alturaSalto);
  jugador.estaEnSuelo = false;
}

/**
 * Mantiene al jugador dentro de los límites horizontales del mapa.
 * @param {Jugador} jugador
 * @param {Mapa} mapa
 */
function limitarHorizontalmente(jugador, mapa) {
  jugador.posicion.x = Math.max(
    0,
    Math.min(jugador.posicion.x, mapa.ancho - jugador.ancho),
  );
}

/**
 * Empuja al jugador fuera de un obstáculo por el lado de menor penetración.
 * Sirve cuando quedó dentro de un obstáculo sin moverse en X,
 * por ejemplo cuando una puerta se cierra sobre él.
 * @param {Jugador} jugador
 * @param {Rectangulo[]} colisiones
 */
function expulsarHorizontal(jugador, colisiones) {
  const caja = obtenerRectangulo(jugador);
  let menorDelta = null;

  for (const obstaculo of colisiones) {
    const porIzquierda = -(caja.x + caja.ancho - obstaculo.x);
    const porDerecha = obstaculo.x + obstaculo.ancho - caja.x;
    const delta = Math.abs(porIzquierda) < Math.abs(porDerecha)
      ? porIzquierda
      : porDerecha;

    if (menorDelta === null || Math.abs(delta) < Math.abs(menorDelta)) {
      menorDelta = delta;
    }
  }

  if (menorDelta !== null) {
    jugador.posicion.x += menorDelta;
  }
}

/**
 * Coloca al jugador junto al borde del obstáculo según su dirección horizontal.
 * @param {Jugador} jugador
 * @param {Mapa} mapa
 */
function resolverColisionHorizontal(jugador, mapa) {
  const colisiones = obtenerColisiones(obtenerRectangulo(jugador), mapa);

  if (colisiones.length === 0) {
    return;
  }

  if (jugador.velocidad.x > 0) {
    jugador.posicion.x = Math.min(...colisiones.map((o) => o.x)) -
      jugador.ancho;
  } else if (jugador.velocidad.x < 0) {
    jugador.posicion.x = Math.max(...colisiones.map((o) => o.x + o.ancho));
  } else {
    expulsarHorizontal(jugador, colisiones);
  }
}

/**
 * Mueve al jugador en X y resuelve los choques contra obstáculos sólidos.
 * @param {Jugador} jugador
 * @param {number} deltaSegundos
 * @param {Mapa} mapa
 */
function moverHorizontal(jugador, deltaSegundos, mapa) {
  jugador.posicion.x += jugador.velocidad.x * deltaSegundos;
  limitarHorizontalmente(jugador, mapa);
  resolverColisionHorizontal(jugador, mapa);
  limitarHorizontalmente(jugador, mapa);
}

/**
 * Indica si el jugador entró al obstáculo por su parte superior,
 * es decir, que la superposición por arriba es menor que por abajo.
 * @param {Rectangulo} caja - Zona de colisión actual del jugador.
 * @param {Rectangulo} obstaculo
 * @returns {boolean}
 */
function entroPorArriba(caja, obstaculo) {
  const porArriba = caja.y + caja.alto - obstaculo.y;
  const porAbajo = obstaculo.y + obstaculo.alto - caja.y;
  return porArriba <= porAbajo;
}

/**
 * Coloca al jugador sobre o debajo del obstáculo según su dirección vertical.
 * Al caer se apoya encima; al subir se golpea la cabeza debajo.
 * @param {Jugador} jugador
 * @param {Mapa} mapa
 */
function resolverColisionVertical(jugador, mapa) {
  const caja = obtenerRectangulo(jugador);
  const colisiones = obtenerColisiones(caja, mapa);

  if (colisiones.length === 0) {
    jugador.estaEnSuelo = false;
    return;
  }

  if (jugador.velocidad.y >= 0) {
    // Cayendo: se apoya sobre el obstáculo más alto por cuya parte superior entró.
    const porArriba = colisiones.filter((o) => entroPorArriba(caja, o));
    const candidatos = porArriba.length > 0 ? porArriba : colisiones;
    jugador.posicion.y = Math.min(...candidatos.map((o) => o.y)) -
      jugador.alto;
    jugador.velocidad.y = 0;
    jugador.estaEnSuelo = true;
  } else {
    // Subiendo: se golpea la cabeza en el obstáculo más bajo por cuya base entró.
    const porAbajo = colisiones.filter((o) => !entroPorArriba(caja, o));
    const candidatos = porAbajo.length > 0 ? porAbajo : colisiones;
    jugador.posicion.y = Math.max(...candidatos.map((o) => o.y + o.alto));
    jugador.velocidad.y = 0;
  }
}

/**
 * Apoya al jugador sobre la primera plataforma que cruza cayendo.
 * Las plataformas solo sostienen por arriba: al subir se atraviesan y,
 * si el jugador presiona abajo, se ignoran todas para poder descender.
 * @param {Jugador} jugador
 * @param {Mapa} mapa
 * @param {number} piesAntes - Borde inferior del jugador antes de moverse en Y.
 * @param {boolean} ignorarPlataformas - True cuando se presiona el botón de abajo.
 */
function resolverApoyoPlataformas(jugador, mapa, piesAntes, ignorarPlataformas) {
  if (ignorarPlataformas) {
    return;
  }

  const caja = obtenerRectangulo(jugador);
  let primera = null;

  for (const plataforma of mapa.plataformas) {
    const cruzoDesdeArriba = piesAntes <= plataforma.y &&
      caja.y + caja.alto > plataforma.y;
    const solapaEnX = caja.x < plataforma.x + plataforma.ancho &&
      caja.x + caja.ancho > plataforma.x;

    if (cruzoDesdeArriba && solapaEnX &&
        (primera === null || plataforma.y < primera.y)) {
      primera = plataforma;
    }
  }

  if (primera !== null) {
    jugador.posicion.y = primera.y - jugador.alto;
    jugador.velocidad.y = 0;
    jugador.estaEnSuelo = true;
  }
}

/**
 * Mueve al jugador en Y y resuelve apoyos, choques de cabeza y el piso del mapa.
 * @param {Jugador} jugador
 * @param {number} deltaSegundos
 * @param {Mapa} mapa
 * @param {boolean} ignorarPlataformas - True cuando se presiona el botón de abajo.
 */
function moverVertical(jugador, deltaSegundos, mapa, ignorarPlataformas) {
  const piesAntes = jugador.posicion.y + jugador.alto;
  jugador.posicion.y += jugador.velocidad.y * deltaSegundos;
  jugador.posicion.y = Math.max(
    0,
    Math.min(jugador.posicion.y, mapa.alto - jugador.alto),
  );
  resolverColisionVertical(jugador, mapa);

  if (jugador.velocidad.y >= 0) {
    resolverApoyoPlataformas(jugador, mapa, piesAntes, ignorarPlataformas);
  }

  // El borde inferior del mapa también funciona como suelo.
  if (jugador.posicion.y + jugador.alto >= mapa.alto &&
      jugador.velocidad.y >= 0) {
    jugador.posicion.y = mapa.alto - jugador.alto;
    jugador.velocidad.y = 0;
    jugador.estaEnSuelo = true;
  }
}

/**
 * Actualiza el movimiento lateral y la trayectoria vertical de un jugador.
 * @param {Jugador} jugador
 * @param {{izquierda: string, derecha: string}} controles
 * @param {Set<string>} teclas
 * @param {boolean} saltoSolicitado
 * @param {number} deltaSegundos
 * @param {Mapa} mapa
 * @param {number} factorVelocidad
 */
function moverJugador(
  jugador,
  controles,
  teclas,
  saltoSolicitado,
  deltaSegundos,
  mapa,
  factorVelocidad,
) {
  const direccion = obtenerDireccion(teclas, controles);
  jugador.velocidad.x = direccion * VELOCIDAD_HORIZONTAL * factorVelocidad;

  // Al presionar abajo todas las plataformas se ignoran (se pueden descender).
  const ignorarPlataformas = teclas.has(controles.descenso);

  intentarSaltar(jugador, saltoSolicitado);
  jugador.velocidad.y += GRAVEDAD * deltaSegundos;

  moverHorizontal(jugador, deltaSegundos, mapa);
  moverVertical(jugador, deltaSegundos, mapa, ignorarPlataformas);
}

/**
 * Mueve a ambos jugadores a partir de las entradas del cuadro actual.
 * @param {import("../estado/tipos.js").EstadoPartida} estado
 * @param {number} deltaMs
 */
export function actualizarMovimiento(estado, deltaMs) {
  const deltaSegundos = deltaMs / 1000;
  const ahoraMs = estado.tiempo.transcurridoMs;

  for (const rol of ["corredor", "atrapador"]) {
    const jugador = estado.jugadores[rol];

    moverJugador(
      jugador,
      CONTROLES[rol],
      estado.entradas.teclasPresionadas,
      estado.entradas.saltosSolicitados[rol],
      deltaSegundos,
      estado.mapa,
      obtenerFactorVelocidad(jugador, ahoraMs),
    );

    // El intento se consume aunque el personaje estuviera en el aire.
    estado.entradas.saltosSolicitados[rol] = false;
  }
}
