import { obtenerObstaculos, obtenerRectangulo } from "./colisiones.js";
import { estaDisponible, iniciarRecarga, ralentizar } from "./recargas.js";
import { notificar } from "../estado/realimentacion.js";

/** @typedef {import("../estado/tipos.js").Vector} Vector */
/** @typedef {import("../estado/tipos.js").Rectangulo} Rectangulo */
/** @typedef {import("../estado/tipos.js").Jugador} Jugador */
/** @typedef {import("../estado/tipos.js").Mapa} Mapa */
/** @typedef {import("../estado/tipos.js").EstadoPartida} EstadoPartida */

// Duración de la ralentización del corredor al recibir un disparo.
const RALENTIZACION_CORREDOR_MS = 2000;

/**
 * Calcula el centro del jugador, usado como origen del disparo.
 * @param {Jugador} jugador
 * @returns {Vector}
 */
function calcularOrigen(jugador) {
  return {
    x: jugador.posicion.x + jugador.ancho / 2,
    y: jugador.posicion.y + jugador.alto / 2,
  };
}

/**
 * Calcula la dirección normalizada desde el origen hacia el puntero.
 * @param {Vector} origen
 * @param {Vector} puntero
 * @returns {Vector|null} Dirección o null si el puntero está en el origen.
 */
function calcularDireccion(origen, puntero) {
  const dx = puntero.x - origen.x;
  const dy = puntero.y - origen.y;
  const largo = Math.hypot(dx, dy);

  if (largo === 0) {
    return null;
  }

  return { x: dx / largo, y: dy / largo };
}

/**
 * Distancia a la que el rayo toca un rectángulo, o null si no lo toca.
 * @param {Vector} origen
 * @param {Vector} direccion
 * @param {Rectangulo} rectangulo
 * @returns {number|null}
 */
function distanciaHastaRectangulo(origen, direccion, rectangulo) {
  let entrada = 0;
  let salida = Infinity;

  for (const [eje, tamano] of [["x", "ancho"], ["y", "alto"]]) {
    const inicio = rectangulo[eje];
    const fin = rectangulo[eje] + rectangulo[tamano];

    if (direccion[eje] === 0) {
      if (origen[eje] < inicio || origen[eje] > fin) {
        return null;
      }
      continue;
    }

    const primerCruce = (inicio - origen[eje]) / direccion[eje];
    const segundoCruce = (fin - origen[eje]) / direccion[eje];
    entrada = Math.max(entrada, Math.min(primerCruce, segundoCruce));
    salida = Math.min(salida, Math.max(primerCruce, segundoCruce));
  }

  return entrada <= salida ? entrada : null;
}

/**
 * Distancia hasta el borde del mapa; la bala no puede salir del escenario.
 * @param {Vector} origen
 * @param {Vector} direccion
 * @param {Mapa} mapa
 * @returns {number}
 */
function distanciaHastaBorde(origen, direccion, mapa) {
  const limites = { x: mapa.ancho, y: mapa.alto };
  const distancias = ["x", "y"]
    .filter((eje) => direccion[eje] !== 0)
    .map((eje) => {
      const borde = direccion[eje] > 0 ? limites[eje] : 0;
      return (borde - origen[eje]) / direccion[eje];
    });

  return Math.min(...distancias);
}

/**
 * Distancia hasta el obstáculo sólido más cercano: paredes y puertas
 * cerradas. Las puertas abiertas y las plataformas no frenan la bala.
 * @param {Vector} origen
 * @param {Vector} direccion
 * @param {Mapa} mapa
 * @returns {number} Infinity si no hay obstáculos en la trayectoria.
 */
function distanciaHastaObstaculo(origen, direccion, mapa) {
  const distancias = obtenerObstaculos(mapa, true)
    .map((obstaculo) => distanciaHastaRectangulo(origen, direccion, obstaculo))
    .filter((distancia) => distancia !== null);

  return distancias.length > 0 ? Math.min(...distancias) : Infinity;
}

/**
 * Calcula hasta dónde llega la bala y, si acierta, ralentiza al corredor.
 * @param {EstadoPartida} estado
 * @param {Vector} origen
 * @param {Vector} direccion
 * @param {number} ahoraMs
 * @returns {{acerto: boolean, distancia: number}}
 */
function resolverTrayectoria(estado, origen, direccion, ahoraMs) {
  const { corredor } = estado.jugadores;
  const alcance = Math.min(
    distanciaHastaBorde(origen, direccion, estado.mapa),
    distanciaHastaObstaculo(origen, direccion, estado.mapa),
  );
  const impacto = distanciaHastaRectangulo(
    origen,
    direccion,
    obtenerRectangulo(corredor),
  );
  const acerto = impacto !== null && impacto < alcance;

  if (acerto) {
    ralentizar(corredor, ahoraMs, RALENTIZACION_CORREDOR_MS);
  }

  notificar(estado, acerto ? "disparo-acierto" : "disparo-fallo");
  return { acerto, distancia: acerto ? impacto : alcance };
}

/**
 * Resuelve un disparo solicitado; si acierta, ralentiza al corredor.
 * @param {EstadoPartida} estado
 * @param {number} ahoraMs
 */
export function actualizarDisparo(estado, ahoraMs) {
  if (!estado.entradas.disparoSolicitado) {
    return;
  }

  estado.entradas.disparoSolicitado = false;

  const { atrapador } = estado.jugadores;
  const habilidadDisparo = atrapador.habilidades.disparo;
  const origen = calcularOrigen(atrapador);
  const direccion = calcularDireccion(origen, estado.entradas.puntero);

  if (!estaDisponible(habilidadDisparo, ahoraMs)) {
    notificar(estado, "disparo-recarga");
    return;
  }

  if (direccion === null) {
    return;
  }

  const { acerto, distancia } = resolverTrayectoria(
    estado,
    origen,
    direccion,
    ahoraMs,
  );
  estado.ultimoDisparo = {
    origen,
    acerto,
    instanteMs: ahoraMs,
    destino: {
      x: origen.x + direccion.x * distancia,
      y: origen.y + direccion.y * distancia,
    },
  };

  iniciarRecarga(habilidadDisparo, ahoraMs);
}
