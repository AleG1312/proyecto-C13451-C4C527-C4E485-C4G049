// Controlador de las partidas autoritativas del servidor.

import { crearEstadoPartida } from "../js/estado/estadoPartida.js";
import { avanzarPartida } from "../js/juego/avanzarPartida.js";
import { prepararSiguienteRonda } from "../js/juego/rondas.js";
import { CONTROLES } from "../js/entrada/controles.js";
import {
  ACCIONES,
  EVENTOS_CLIENTE,
  EVENTOS_SERVIDOR,
  FASES,
  crearError,
  esAccionValida,
} from "../js/red/protocolo.js";

const ACTUALIZACIONES_POR_SEGUNDO = 60;
const EMISIONES_POR_SEGUNDO = 30;
const INTERVALO_SIMULACION_MS = 1000 / ACTUALIZACIONES_POR_SEGUNDO;
const INTERVALO_EMISION_MS = 1000 / EMISIONES_POR_SEGUNDO;
const ESPERA_ENTRE_RONDAS_MS = 5000;
const DELTA_MAXIMO_MS = 50;

/**
 * Crea los datos internos que el servidor administra para una partida.
 * Estos recursos no forman parte del estado que se enviara a los clientes.
 * @param {import("../js/estado/tipos.js").EstadoPartida} estado
 * @param {() => number} ahora
 */
function crearPartida(estado, ahora) {
  return {
    estado,
    intervalo: null,
    esperaSiguienteRonda: null,
    ultimoInstanteMs: ahora(),
    acumuladoEmisionMs: 0,
    resultadoRegistrado: false,
  };
}

/**
 * Construye una copia serializable con solo el estado que cambia durante la
 * partida. El mapa estatico y las entradas permanecen en el servidor.
 * @param {import("../js/estado/tipos.js").EstadoPartida} estado
 */
export function crearInstantanea(estado) {
  return structuredClone({
    fase: estado.fase,
    jugadores: estado.jugadores,
    tiempo: estado.tiempo,
    ronda: estado.ronda,
    puntajes: estado.puntajes,
    ganadorPartida: estado.ganadorPartida,
    ultimoDisparo: estado.ultimoDisparo,
    finalizacionManual: estado.finalizacionManual,
    realimentacion: estado.realimentacion,
    puertas: estado.mapa.puertas.map((puerta) => ({
      id: puerta.id,
      abierta: puerta.abierta,
      cierraEnMs: puerta.cierraEnMs,
      abreEnMs: puerta.abreEnMs,
    })),
  });
}

/**
 * Crea el controlador de partidas del servidor.
 * @param {import("socket.io").Server} io
 * @param {Object} serviciosSalas
 * @param {(codigo: string) => Object|undefined} serviciosSalas.obtenerSala
 * @param {(sala: Object) => void} serviciosSalas.emitirSala
 * @param {(sala: Object, fase: string) => void} serviciosSalas.cambiarFase
 * @param {(sala: Object) => boolean} serviciosSalas.estaPausada
 * @param {(sala: Object, estado: Object) => void} serviciosSalas.registrarResultado
 * @param {Object} [opciones]
 */
export function crearGestorPartidas(io, serviciosSalas, opciones = {}) {
  const reloj = {
    setInterval: opciones.setInterval ?? globalThis.setInterval,
    clearInterval: opciones.clearInterval ?? globalThis.clearInterval,
    setTimeout: opciones.setTimeout ?? globalThis.setTimeout,
    clearTimeout: opciones.clearTimeout ?? globalThis.clearTimeout,
    ahora: opciones.ahora ?? (() => performance.now()),
  };
  const esperaEntreRondasMs = opciones.esperaEntreRondasMs ??
    ESPERA_ENTRE_RONDAS_MS;

  void INTERVALO_EMISION_MS;

  /** @param {Object} sala */
  function emitirEstado(sala) {
    io.to(sala.codigo).emit(
      EVENTOS_SERVIDOR.estado,
      crearInstantanea(sala.partida.estado),
    );
  }

  /**
   * Borra las entradas que pertenecen a un jugador desconectado.
   * @param {import("../js/estado/tipos.js").EstadoPartida} estado
   * @param {"corredor"|"atrapador"} rol
   */
  function limpiarEntradasJugador(estado, rol) {
    Object.values(CONTROLES[rol]).forEach((tecla) => {
      estado.entradas.teclasPresionadas.delete(tecla);
    });
    estado.entradas.saltosSolicitados[rol] = null;

    if (rol === "corredor") {
      estado.entradas.dashSolicitado = false;
    } else {
      estado.entradas.disparoSolicitado = false;
    }
  }

  /**
   * Aplica una accion ya autenticada y validada.
   * @param {import("../js/estado/tipos.js").EstadoPartida} estado
   * @param {{rol: "corredor"|"atrapador"}} jugador
   * @param {Object} accion
   * @returns {boolean} Si la accion corresponde al rol del jugador.
   */
  function aplicarAccion(estado, jugador, accion) {
    if (ACCIONES.mantenidas.includes(accion.tipo)) {
      const tecla = CONTROLES[jugador.rol][accion.tipo];
      const yaEstabaActiva = estado.entradas.teclasPresionadas.has(tecla);

      if (accion.activa) {
        estado.entradas.teclasPresionadas.add(tecla);

        if (accion.tipo === "salto" && !yaEstabaActiva) {
          estado.entradas.saltosSolicitados[jugador.rol] =
            estado.tiempo.transcurridoMs;
        }
      } else {
        estado.entradas.teclasPresionadas.delete(tecla);
      }
      return true;
    }

    if (accion.tipo === ACCIONES.habilidad) {
      if (jugador.rol !== "corredor") {
        return false;
      }
      estado.entradas.dashSolicitado = true;
      return true;
    }

    if (jugador.rol !== "atrapador" || accion.tipo !== ACCIONES.disparo) {
      return false;
    }

    const dentroDelMapa = accion.x >= 0 && accion.x <= estado.mapa.ancho &&
      accion.y >= 0 && accion.y <= estado.mapa.alto;

    if (!dentroDelMapa) {
      return false;
    }

    estado.entradas.puntero = { x: accion.x, y: accion.y };
    estado.entradas.disparoSolicitado = true;
    return true;
  }

  /**
   * Refleja una transicion producida por la simulacion una sola vez.
   * @param {Object} sala
   * @param {Object} partida
   * @param {"fin-ronda"|"fin-partida"} resultado
   */
  function procesarTransicion(sala, partida, resultado) {
    emitirEstado(sala);

    if (resultado === FASES.finRonda) {
      serviciosSalas.cambiarFase(sala, FASES.finRonda);

      if (partida.esperaSiguienteRonda !== null) {
        return;
      }

      const espera = reloj.setTimeout(() => {
        const esperaVigente = sala.partida === partida &&
          partida.esperaSiguienteRonda === espera;

        if (!esperaVigente) {
          return;
        }

        partida.esperaSiguienteRonda = null;
        prepararSiguienteRonda(partida.estado);
        partida.estado.fase = FASES.jugando;
        partida.ultimoInstanteMs = reloj.ahora();
        partida.acumuladoEmisionMs = 0;
        emitirEstado(sala);
        serviciosSalas.cambiarFase(sala, FASES.jugando);
      }, esperaEntreRondasMs);
      partida.esperaSiguienteRonda = espera;
      return;
    }

    if (!partida.resultadoRegistrado) {
      serviciosSalas.registrarResultado(sala, partida.estado);
      partida.resultadoRegistrado = true;
    }

    if (partida.intervalo !== null) {
      reloj.clearInterval(partida.intervalo);
      partida.intervalo = null;
    }
    serviciosSalas.cambiarFase(sala, FASES.finPartida);
  }

  /**
   * Avanza una partida si el intervalo todavia le pertenece a la sala.
   * @param {Object} sala
   * @param {Object} partida
   */
  function actualizarPartida(sala, partida) {
    if (sala.partida !== partida) {
      return;
    }

    const instanteActualMs = reloj.ahora();
    const deltaMs = Math.max(0, instanteActualMs - partida.ultimoInstanteMs);
    partida.ultimoInstanteMs = instanteActualMs;
    partida.acumuladoEmisionMs += deltaMs;

    let resultado = null;
    const pausada = serviciosSalas.estaPausada(sala);

    if (pausada) {
      sala.jugadores
        .filter((jugador) => !jugador.conectado)
        .forEach((jugador) => {
          limpiarEntradasJugador(partida.estado, jugador.rol);
        });
    }

    const puedeAvanzar = !pausada &&
      sala.fase === FASES.jugando &&
      partida.estado.fase === FASES.jugando;

    if (puedeAvanzar) {
      resultado = avanzarPartida(
        partida.estado,
        Math.min(deltaMs, DELTA_MAXIMO_MS),
      );
    }

    if (resultado === FASES.finRonda || resultado === FASES.finPartida) {
      partida.acumuladoEmisionMs = 0;
      procesarTransicion(sala, partida, resultado);
      return;
    }

    if (partida.acumuladoEmisionMs >= INTERVALO_EMISION_MS) {
      partida.acumuladoEmisionMs %= INTERVALO_EMISION_MS;
      emitirEstado(sala);
    }
  }

  /** @param {Object} sala */
  function alIniciar(sala) {
    alDetener(sala);

    const nombreDe = (rol) =>
      sala.jugadores.find((jugador) => jugador.rol === rol)?.nombre;
    const estado = crearEstadoPartida({
      totalRondas: sala.configuracion.totalRondas,
      duracionSegundos: sala.configuracion.duracionSegundos,
      nombres: {
        corredor: nombreDe("corredor"),
        atrapador: nombreDe("atrapador"),
      },
    });
    estado.fase = "jugando";

    const partida = crearPartida(estado, reloj.ahora);
    sala.partida = partida;

    emitirEstado(sala);

    partida.intervalo = reloj.setInterval(() => {
      actualizarPartida(sala, partida);
    }, INTERVALO_SIMULACION_MS);
  }

  /** @param {Object} sala */
  function alDetener(sala) {
    const partida = sala.partida;

    if (partida?.intervalo !== null && partida?.intervalo !== undefined) {
      reloj.clearInterval(partida.intervalo);
      partida.intervalo = null;
    }

    if (partida?.esperaSiguienteRonda !== null &&
        partida?.esperaSiguienteRonda !== undefined) {
      reloj.clearTimeout(partida.esperaSiguienteRonda);
      partida.esperaSiguienteRonda = null;
    }
  }

  /** @param {import("socket.io").Socket} socket */
  function atender(socket) {
    socket.on(EVENTOS_CLIENTE.accion, (accion) => {
      const sala = serviciosSalas.obtenerSala(socket.data?.codigo);
      const jugador = sala?.jugadores.find(
        (otro) => otro.id === socket.data?.idJugador,
      );

      const identidadValida = jugador !== undefined &&
        jugador.conectado && jugador.idSocket === socket.id;

      if (!identidadValida) {
        socket.emit(EVENTOS_SERVIDOR.error, crearError("NO_AUTORIZADO"));
        return;
      }

      const estado = sala.partida?.estado;
      const faseValida = estado !== undefined &&
        sala.fase === FASES.jugando && estado.fase === FASES.jugando;

      if (!faseValida || !esAccionValida(accion) ||
          !aplicarAccion(estado, jugador, accion)) {
        socket.emit(EVENTOS_SERVIDOR.error, crearError("JUGADA_INVALIDA"));
      }
    });
  }

  /**
   * @param {Object} sala
   * @param {{rol: "corredor"|"atrapador"}} jugador
   */
  function alDesconectar(sala, jugador) {
    if (sala.partida?.estado !== undefined) {
      limpiarEntradasJugador(sala.partida.estado, jugador.rol);
    }
  }

  /**
   * Reenvia el estado vigente a quien vuelve durante una transicion o al final.
   * @param {Object} sala
   * @param {Object} _jugador
   * @param {import("socket.io").Socket} socket
   */
  function alReconectar(sala, _jugador, socket) {
    const esFaseFinal = sala.fase === FASES.finRonda ||
      sala.fase === FASES.finPartida;

    if (esFaseFinal && sala.partida?.estado !== undefined) {
      socket.emit(
        EVENTOS_SERVIDOR.estado,
        crearInstantanea(sala.partida.estado),
      );
    }
  }

  return {
    alIniciar,
    alDetener,
    alDesconectar,
    alReconectar,
    atender,
  };
}
