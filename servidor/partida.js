// Controlador de las partidas autoritativas del servidor.

import { crearEstadoPartida } from "../js/estado/estadoPartida.js";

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
 */
function crearPartida(estado) {
  return {
    estado,
    intervalo: null,
    esperaSiguienteRonda: null,
    ultimoInstanteMs: performance.now(),
    acumuladoEmisionMs: 0,
    resultadoRegistrado: false,
  };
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
  // Estas dependencias se usaran al implementar el ciclo y las acciones.
  void io;
  void serviciosSalas;
  void opciones;
  void INTERVALO_SIMULACION_MS;
  void INTERVALO_EMISION_MS;
  void ESPERA_ENTRE_RONDAS_MS;
  void DELTA_MAXIMO_MS;

  /** @param {Object} sala */
  function alIniciar(sala) {
    const estado = crearEstadoPartida({
      totalRondas: sala.configuracion.totalRondas,
      duracionSegundos: sala.configuracion.duracionSegundos,
      nombres: Object.fromEntries(
        sala.jugadores.map((jugador) => [jugador.rol, jugador.nombre]),
      ),
    });

    sala.partida = crearPartida(estado);
  }

  /** @param {Object} sala */
  function alDetener(sala) {
    void sala;
  }

  /** @param {import("socket.io").Socket} socket */
  function atender(socket) {
    void socket;
  }

  return { alIniciar, alDetener, atender };
}
