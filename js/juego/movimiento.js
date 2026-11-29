// Módulo de movimiento: física por ejes de ambos jugadores (gravedad,
// aceleración y fricción horizontal, salto con coyote time y jump buffering
// de 50ms, plataformas de un solo sentido con descenso) y colisión con
// paredes y puertas.

import { CONTROLES } from "../entrada/controles.js";
import { obtenerColisiones, obtenerRectangulo } from "./colisiones.js";
import { obtenerFactorVelocidad } from "./recargas.js";

/** @typedef {import("../estado/tipos.js").Jugador} Jugador */
/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").Rectangulo} Rectangulo */

// Valores compartidos para un movimiento con aceleración en ambos personajes.
// Aceleración alta y fricción rígida para que el cambio de dirección no se
// sienta deslizante.
const VELOCIDAD_MAXIMA_HORIZONTAL = 240;
const ACELERACION_HORIZONTAL = 4000;
const DESACELERACION_HORIZONTAL = 6000;
const GRAVEDAD = 1400;
const ALTURA_SALTO_EN_TAMANOS = 2.5;

// Ventana de n ms para coyote time: permite saltar hasta n ms después de dejar 
// el suelo, y guarda un intento de salto hasta n ms antes de tocar el suelo. 
// También exige que el último apoyo haya ocurrido al menos COYOTE_TIME_MS 
// después del último salto, para no permitir un doble salto en el apex.
const COYOTE_TIME_MS = 75;

// Ventana de n ms para jump buffering: Cada salto se toma como una ventana de 
// tiempo en la cual, si el jugador no está tocando el salto, tiene n ms para 
// tocar el suelo y saltar automáticamente
const JUMP_BUFF_MS = 125;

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
 * Actualiza la velocidad horizontal con aceleración: con tecla presionada
 * acelera hasta la velocidad máxima; sin tecla aplica fricción (una constante
 * de realentización) hasta detenerse por completo.
 * @param {Jugador} jugador
 * @param {number} direccion - -1, 0 o 1 según las teclas activas.
 * @param {number} deltaSegundos
 * @param {number} factorVelocidad - Multiplicador por ralentización.
 */
function actualizarVelocidadHorizontal(jugador, direccion, deltaSegundos, factorVelocidad) {
  const velocidadMaxima = VELOCIDAD_MAXIMA_HORIZONTAL * factorVelocidad;

  if (direccion !== 0) {
    jugador.velocidad.x += direccion * ACELERACION_HORIZONTAL * deltaSegundos;
    jugador.velocidad.x = Math.max(
      -velocidadMaxima,
      Math.min(jugador.velocidad.x, velocidadMaxima),
    );
    return;
  }

  const reduccion = DESACELERACION_HORIZONTAL * deltaSegundos;

  if (Math.abs(jugador.velocidad.x) <= reduccion) {
    jugador.velocidad.x = 0;
  } else {
    jugador.velocidad.x -= Math.sign(jugador.velocidad.x) * reduccion;
  }
}

/**
 * Indica si el jugador puede saltar ahora: estando apoyado, o dentro del
 * coyote time (50ms desde el último apoyo), siempre que ese apoyo haya
 * ocurrido al menos 50ms después del último salto (evita el doble salto
 * en el apex, donde la velocidad vertical pasa por cero).
 * @param {Jugador} jugador
 * @param {number} ahoraMs
 * @returns {boolean}
 */
function puedeSaltar(jugador, ahoraMs) {
  if (jugador.estaEnSuelo) {
    return true;
  }

  const dentroDeCoyote = ahoraMs - jugador.ultimoSueloEnMs <= COYOTE_TIME_MS;
  const apoyoLejosDelUltimoSalto = ahoraMs - jugador.ultimoSaltoEnMs >=
    COYOTE_TIME_MS;

  return dentroDeCoyote && apoyoLejosDelUltimoSalto;
}

/**
 * Aplica el salto si hay un intento dentro de la ventana de buffering
 * (JUMP_BUFF_MS) y el jugador puede saltar ahora (suelo o coyote time).
 * @param {Jugador} jugador
 * @param {number|null} solicitudSaltoEnMs - Instante en que se presionó salto.
 * @param {number} ahoraMs
 */
function intentarSaltar(jugador, solicitudSaltoEnMs, ahoraMs) {
  if (solicitudSaltoEnMs === null) {
    return;
  }

  const dentroDeBuffer = ahoraMs - solicitudSaltoEnMs <= JUMP_BUFF_MS;

  if (!dentroDeBuffer || !puedeSaltar(jugador, ahoraMs)) {
    return;
  }

  // La velocidad inicial produce una altura de 2.5 veces el personaje.
  const alturaSalto = jugador.alto * ALTURA_SALTO_EN_TAMANOS;
  jugador.velocidad.y = -Math.sqrt(2 * GRAVEDAD * alturaSalto);
  jugador.estaEnSuelo = false;
  jugador.ultimoSaltoEnMs = ahoraMs;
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
 * @param {boolean} incluirPuertas - False para ignorar las puertas.
 */
function resolverColisionHorizontal(jugador, mapa, incluirPuertas) {
  const colisiones = obtenerColisiones(
    obtenerRectangulo(jugador),
    mapa,
    incluirPuertas,
  );

  if (colisiones.length === 0) {
    return;
  }

  if (jugador.velocidad.x > 0) {
    jugador.posicion.x = Math.min(...colisiones.map((obstaculo) => obstaculo.x)) -
      jugador.ancho;
  } else if (jugador.velocidad.x < 0) {
    jugador.posicion.x = Math.max(...colisiones.map((obstaculo) => obstaculo.x + obstaculo.ancho));
  } else {
    expulsarHorizontal(jugador, colisiones);
  }
}

/**
 * Mueve al jugador en X y resuelve los choques contra obstáculos sólidos.
 * @param {Jugador} jugador
 * @param {number} deltaSegundos
 * @param {Mapa} mapa
 * @param {boolean} incluirPuertas - False para ignorar las puertas.
 */
function moverHorizontal(jugador, deltaSegundos, mapa, incluirPuertas) {
  jugador.posicion.x += jugador.velocidad.x * deltaSegundos;
  limitarHorizontalmente(jugador, mapa);
  resolverColisionHorizontal(jugador, mapa, incluirPuertas);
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
 * @param {boolean} incluirPuertas - False para ignorar las puertas.
 */
function resolverColisionVertical(jugador, mapa, incluirPuertas) {
  const caja = obtenerRectangulo(jugador);
  const colisiones = obtenerColisiones(caja, mapa, incluirPuertas);

  if (colisiones.length === 0) {
    jugador.estaEnSuelo = false;
    return;
  }

  if (jugador.velocidad.y >= 0) {
    // Cayendo: se apoya sobre el obstáculo más alto por cuya parte superior entró.
    const porArriba = colisiones.filter((obstaculo) => entroPorArriba(caja, obstaculo));
    const candidatos = porArriba.length > 0 ? porArriba : colisiones;
    jugador.posicion.y = Math.min(...candidatos.map((obstaculo) => obstaculo.y)) -
      jugador.alto;
    jugador.velocidad.y = 0;
    jugador.estaEnSuelo = true;
  } else {
    // Subiendo: se golpea la cabeza en el obstáculo más bajo por cuya base entró.
    const porAbajo = colisiones.filter((obstaculo) => !entroPorArriba(caja, obstaculo));
    const candidatos = porAbajo.length > 0 ? porAbajo : colisiones;
    jugador.posicion.y = Math.max(...candidatos.map((obstaculo) => obstaculo.y + obstaculo.alto));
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
 * @param {boolean} incluirPuertas - False para ignorar las puertas.
 */
function moverVertical(jugador, deltaSegundos, mapa, ignorarPlataformas, incluirPuertas) {
  const piesAntes = jugador.posicion.y + jugador.alto;
  jugador.posicion.y += jugador.velocidad.y * deltaSegundos;
  jugador.posicion.y = Math.max(
    0,
    Math.min(jugador.posicion.y, mapa.alto - jugador.alto),
  );
  resolverColisionVertical(jugador, mapa, incluirPuertas);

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
 * @param {number|null} solicitudSaltoEnMs - Instante del último intento de salto.
 * @param {number} deltaSegundos
 * @param {Mapa} mapa
 * @param {number} factorVelocidad
 * @param {number} ahoraMs
 */
function moverJugador(
  jugador,
  controles,
  teclas,
  solicitudSaltoEnMs,
  deltaSegundos,
  mapa,
  factorVelocidad,
  ahoraMs,
) {
  const direccion = obtenerDireccion(teclas, controles);
  actualizarVelocidadHorizontal(jugador, direccion, deltaSegundos, factorVelocidad);

  // Al presionar abajo todas las plataformas se ignoran (se pueden descender).
  const ignorarPlataformas = teclas.has(controles.descenso);
  // Las puertas cerradas bloquean siempre, también durante un dash.
  const incluirPuertas = true;

  intentarSaltar(jugador, solicitudSaltoEnMs, ahoraMs);
  jugador.velocidad.y += GRAVEDAD * deltaSegundos;

  moverHorizontal(jugador, deltaSegundos, mapa, incluirPuertas);
  moverVertical(jugador, deltaSegundos, mapa, ignorarPlataformas, incluirPuertas);

  // Se registra el último instante apoyado para el coyote time.
  if (jugador.estaEnSuelo) {
    jugador.ultimoSueloEnMs = ahoraMs;
  }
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
    const solicitud = estado.entradas.saltosSolicitados[rol];

    moverJugador(
      jugador,
      CONTROLES[rol],
      estado.entradas.teclasPresionadas,
      solicitud,
      deltaSegundos,
      estado.mapa,
      obtenerFactorVelocidad(jugador, ahoraMs),
      ahoraMs,
    );

    // El intento se consume si ya saltó o si expiró la ventana de buffering.
    const expiro = solicitud !== null && ahoraMs - solicitud > COYOTE_TIME_MS;

    if (jugador.ultimoSaltoEnMs === ahoraMs || expiro) {
      estado.entradas.saltosSolicitados[rol] = null;
    }
  }
}
