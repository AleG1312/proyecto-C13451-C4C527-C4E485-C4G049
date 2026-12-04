// Salas del juego: crear, unirse, sala de espera, anfitrión, reconexión y
// salida. El servidor es la única fuente de verdad: los navegadores solo
// piden cambios y reciben la sala completa con el mensaje "sala".

import { randomUUID } from "node:crypto";
import {
  EVENTOS_CLIENTE,
  EVENTOS_SERVIDOR,
  FASES,
  LIMITE_JUGADORES,
  crearError,
  esConfiguracionValida,
  generarCodigoSala,
  normalizarCodigo,
  normalizarNombre,
} from "../js/red/protocolo.js";

// Tiempo que se guarda el lugar de un jugador desconectado.
const ESPERA_RECONEXION_MS = 60_000;
// El primero en entrar corre y el segundo atrapa.
const ROLES = Object.freeze(["corredor", "atrapador"]);
const MAXIMO_HISTORIAL_SALA = 10;

/**
 * @typedef {Object} JugadorSala
 * @property {string} id - Secreto para reconectarse; solo lo conoce su dueño.
 * @property {string} nombre
 * @property {"corredor"|"atrapador"} rol
 * @property {boolean} conectado
 * @property {string|null} idSocket
 * @property {ReturnType<typeof setTimeout>|null} temporizador
 */

/**
 * @typedef {Object} ResultadoSala
 * @property {string} fecha - Fecha ISO de cuando terminó.
 * @property {{corredor: string, atrapador: string}} nombres
 * @property {{corredor: number, atrapador: number}} puntajes
 * @property {"corredor"|"atrapador"|null} ganador - null si se abandonó.
 */

/**
 * @typedef {Object} Sala
 * @property {string} codigo
 * @property {string} anfitrion - Id del jugador que puede iniciar.
 * @property {string} fase - Una de FASES.
 * @property {{totalRondas: number, duracionSegundos: number}} configuracion
 * @property {JugadorSala[]} jugadores
 * @property {ResultadoSala[]} historial - El más reciente primero.
 * @property {unknown} partida - Lo administra partida.js; null fuera de juego.
 */

/**
 * Funciones que la partida (servidor/partida.js) conecta a las salas.
 * @typedef {Object} GanchosPartida
 * @property {(sala: Sala) => void} [alIniciar] - El anfitrión inició la partida.
 * @property {(sala: Sala) => void} [alDetener] - La partida se cortó porque alguien salió.
 * @property {(sala: Sala, jugador: JugadorSala) => void} [alDesconectar]
 * @property {(sala: Sala, jugador: JugadorSala, socket: import("socket.io").Socket) => void} [alReconectar]
 */

/**
 * Crea el administrador de salas de un servidor de Socket.IO.
 * @param {import("socket.io").Server} io
 * @param {GanchosPartida} [ganchos]
 */
export function crearGestorSalas(io, ganchos = {}) {
  /** @type {Map<string, Sala>} */
  const salas = new Map();
  const {
    alIniciar = () => {},
    alDetener = () => {},
    alDesconectar = () => {},
    alReconectar = () => {},
  } = ganchos;

  /**
   * La sala tal como la ve un jugador: sin los ids secretos de los demás.
   * @param {Sala} sala
   * @param {JugadorSala} jugador
   */
  function vistaSala(sala, jugador) {
    return {
      codigo: sala.codigo,
      idJugador: jugador.id,
      rol: jugador.rol,
      esAnfitrion: sala.anfitrion === jugador.id,
      fase: sala.fase,
      pausada: estaPausada(sala),
      configuracion: { ...sala.configuracion },
      jugadores: sala.jugadores.map((otro) => ({
        nombre: otro.nombre,
        rol: otro.rol,
        conectado: otro.conectado,
        anfitrion: sala.anfitrion === otro.id,
        propio: otro.id === jugador.id,
      })),
      historial: sala.historial.map((resultado) => structuredClone(resultado)),
    };
  }

  /**
   * Envía la sala actualizada a cada jugador conectado.
   * @param {Sala} sala
   */
  function emitirSala(sala) {
    for (const jugador of sala.jugadores) {
      if (jugador.conectado && jugador.idSocket !== null) {
        io.to(jugador.idSocket).emit(EVENTOS_SERVIDOR.sala, vistaSala(sala, jugador));
      }
    }
  }

  /**
   * @param {Sala} sala
   * @returns {boolean} Si falta algún jugador, la partida debe esperar.
   */
  function estaPausada(sala) {
    return sala.jugadores.some((jugador) => !jugador.conectado);
  }

  /**
   * Cambia la fase de la sala y avisa a los jugadores (lo usa partida.js).
   * @param {Sala} sala
   * @param {string} fase
   */
  function cambiarFase(sala, fase) {
    sala.fase = fase;
    emitirSala(sala);
  }

  /**
   * Guarda el resultado de una partida terminada en la sala.
   * @param {Sala} sala
   * @param {import("../js/estado/tipos.js").EstadoPartida} estado
   */
  function registrarResultado(sala, estado) {
    const nombreDe = (rol) =>
      sala.jugadores.find((jugador) => jugador.rol === rol)?.nombre ??
      estado.jugadores[rol].nombre;

    sala.historial.unshift({
      fecha: new Date().toISOString(),
      nombres: { corredor: nombreDe("corredor"), atrapador: nombreDe("atrapador") },
      puntajes: { ...estado.puntajes },
      ganador: estado.ganadorPartida,
    });
    sala.historial.length = Math.min(sala.historial.length, MAXIMO_HISTORIAL_SALA);
  }

  function generarCodigoLibre() {
    let codigo = generarCodigoSala();

    while (salas.has(codigo)) {
      codigo = generarCodigoSala();
    }

    return codigo;
  }

  /**
   * @param {Sala} sala
   * @returns {"corredor"|"atrapador"|undefined}
   */
  function obtenerRolLibre(sala) {
    return ROLES.find((rol) => !sala.jugadores.some((jugador) => jugador.rol === rol));
  }

  /**
   * Une un socket con su jugador. Si el jugador tenía otro socket (por
   * ejemplo, la pestaña de la pantalla anterior), ese deja de representarlo.
   * @param {import("socket.io").Socket} socket
   * @param {Sala} sala
   * @param {JugadorSala} jugador
   */
  function asociar(socket, sala, jugador) {
    if (jugador.temporizador !== null) {
      clearTimeout(jugador.temporizador);
      jugador.temporizador = null;
    }

    if (jugador.idSocket !== null && jugador.idSocket !== socket.id) {
      const anterior = io.sockets.sockets.get(jugador.idSocket);
      anterior?.leave(sala.codigo);

      if (anterior !== undefined) {
        anterior.data = {};
      }
    }

    jugador.idSocket = socket.id;
    jugador.conectado = true;
    socket.data = { codigo: sala.codigo, idJugador: jugador.id };
    socket.join(sala.codigo);
  }

  /**
   * Busca la sala y el jugador que este socket representa ahora mismo.
   * @param {import("socket.io").Socket} socket
   * @returns {{sala: Sala, jugador: JugadorSala}|null}
   */
  function obtenerLugar(socket) {
    const sala = salas.get(socket.data?.codigo);
    const jugador = sala?.jugadores.find((otro) => otro.id === socket.data?.idJugador);

    if (sala === undefined || jugador === undefined || jugador.idSocket !== socket.id) {
      return null;
    }

    return { sala, jugador };
  }

  /**
   * Saca a un jugador de su sala. Si la partida estaba en curso, se corta y
   * la sala vuelve a la espera; si la sala queda vacía, se elimina.
   * @param {Sala} sala
   * @param {JugadorSala} jugador
   */
  function quitarJugador(sala, jugador) {
    if (jugador.temporizador !== null) {
      clearTimeout(jugador.temporizador);
    }

    sala.jugadores = sala.jugadores.filter((otro) => otro !== jugador);

    if (jugador.idSocket !== null) {
      const socket = io.sockets.sockets.get(jugador.idSocket);
      socket?.leave(sala.codigo);

      if (socket !== undefined) {
        socket.data = {};
      }
    }

    if (sala.fase !== FASES.espera) {
      alDetener(sala);
      sala.partida = null;
      sala.fase = FASES.espera;
    }

    if (sala.jugadores.length === 0) {
      salas.delete(sala.codigo);
      console.log(`Sala ${sala.codigo} cerrada`);
      return;
    }

    if (sala.anfitrion === jugador.id) {
      sala.anfitrion = sala.jugadores[0].id;
    }

    emitirSala(sala);
  }

  /** @param {import("socket.io").Socket} socket */
  function abandonarSalaActual(socket) {
    const lugar = obtenerLugar(socket);

    if (lugar !== null) {
      quitarJugador(lugar.sala, lugar.jugador);
    }
  }

  /**
   * @param {string} nombre
   * @param {"corredor"|"atrapador"} rol
   * @returns {JugadorSala}
   */
  function crearJugadorSala(nombre, rol) {
    return {
      id: randomUUID(),
      nombre,
      rol,
      conectado: false,
      idSocket: null,
      temporizador: null,
    };
  }

  /**
   * Registra los mensajes de un navegador recién conectado.
   * @param {import("socket.io").Socket} socket
   */
  function atender(socket) {
    /** @param {Parameters<typeof crearError>[0]} codigo */
    const enviarError = (codigo) => {
      socket.emit(EVENTOS_SERVIDOR.error, crearError(codigo));
    };

    /**
     * Registra un mensaje sin dejar que un dato malformado tumbe el servidor.
     * @param {string} evento
     * @param {(datos: any, responder?: Function) => void} atenderEvento
     */
    const escuchar = (evento, atenderEvento) => {
      socket.on(evento, (datos, responder) => {
        try {
          atenderEvento(datos, responder);
        } catch (error) {
          console.error(`Error al atender "${evento}":`, error);
          enviarError("JUGADA_INVALIDA");
        }
      });
    };

    escuchar(EVENTOS_CLIENTE.crearSala, (datos) => {
      const nombre = normalizarNombre(datos?.nombre);
      const configuracion = {
        totalRondas: datos?.configuracion?.totalRondas,
        duracionSegundos: datos?.configuracion?.duracionSegundos,
      };

      if (nombre === null || !esConfiguracionValida(configuracion)) {
        enviarError("JUGADA_INVALIDA");
        return;
      }

      abandonarSalaActual(socket);

      const jugador = crearJugadorSala(nombre, ROLES[0]);
      /** @type {Sala} */
      const sala = {
        codigo: generarCodigoLibre(),
        anfitrion: jugador.id,
        fase: FASES.espera,
        configuracion,
        jugadores: [jugador],
        historial: [],
        partida: null,
      };

      salas.set(sala.codigo, sala);
      asociar(socket, sala, jugador);
      console.log(`Sala ${sala.codigo} creada por ${nombre}`);
      emitirSala(sala);
    });

    escuchar(EVENTOS_CLIENTE.unirse, (datos) => {
      const codigo = normalizarCodigo(datos?.codigo);
      const nombre = normalizarNombre(datos?.nombre);

      if (codigo === null || nombre === null) {
        enviarError("JUGADA_INVALIDA");
        return;
      }

      const sala = salas.get(codigo);

      if (sala === undefined) {
        enviarError("SALA_INEXISTENTE");
        return;
      }

      const lugar = obtenerLugar(socket);

      if (lugar?.sala === sala) {
        emitirSala(sala);
        alReconectar(sala, lugar.jugador, socket);
        return;
      }

      // Quien perdió su sesión puede recuperar su lugar con el mismo nombre.
      const ausente = sala.jugadores.find(
        (jugador) => !jugador.conectado && jugador.nombre === nombre,
      );

      if (ausente !== undefined) {
        abandonarSalaActual(socket);
        asociar(socket, sala, ausente);
        emitirSala(sala);
        alReconectar(sala, ausente, socket);
        return;
      }

      if (sala.fase !== FASES.espera) {
        enviarError("PARTIDA_EN_CURSO");
        return;
      }

      const rol = obtenerRolLibre(sala);

      if (sala.jugadores.length >= LIMITE_JUGADORES || rol === undefined) {
        enviarError("SALA_LLENA");
        return;
      }

      abandonarSalaActual(socket);

      const jugador = crearJugadorSala(nombre, rol);
      sala.jugadores.push(jugador);
      asociar(socket, sala, jugador);
      console.log(`${nombre} entró a la sala ${codigo}`);
      emitirSala(sala);
    });

    escuchar(EVENTOS_CLIENTE.reconectar, (datos) => {
      const sala = salas.get(normalizarCodigo(datos?.codigo));

      if (sala === undefined) {
        enviarError("SALA_INEXISTENTE");
        return;
      }

      const jugador = sala.jugadores.find((otro) => otro.id === datos?.idJugador);

      if (jugador === undefined) {
        enviarError("NO_AUTORIZADO");
        return;
      }

      asociar(socket, sala, jugador);
      emitirSala(sala);
      alReconectar(sala, jugador, socket);
    });

    escuchar(EVENTOS_CLIENTE.iniciar, () => {
      const lugar = obtenerLugar(socket);

      if (lugar === null || lugar.sala.anfitrion !== lugar.jugador.id) {
        enviarError("NO_AUTORIZADO");
        return;
      }

      const { sala } = lugar;
      const listos = sala.jugadores.length === LIMITE_JUGADORES && !estaPausada(sala);

      if (sala.fase !== FASES.espera || !listos) {
        enviarError("JUGADA_INVALIDA");
        return;
      }

      sala.fase = FASES.jugando;
      try {
        alIniciar(sala);
      } catch (error) {
        alDetener(sala);
        sala.partida = null;
        sala.fase = FASES.espera;
        console.error(`No se pudo iniciar la sala ${sala.codigo}:`, error);
        enviarError("JUGADA_INVALIDA");
        emitirSala(sala);
        return;
      }

      console.log(`Sala ${sala.codigo}: partida iniciada`);
      emitirSala(sala);
    });

    escuchar(EVENTOS_CLIENTE.volverASala, () => {
      const lugar = obtenerLugar(socket);

      if (lugar === null) {
        enviarError("NO_AUTORIZADO");
        return;
      }

      // Si el otro jugador ya volvió, la sala ya está en espera.
      if (lugar.sala.fase === FASES.espera) {
        emitirSala(lugar.sala);
        return;
      }

      if (lugar.sala.fase !== FASES.finPartida) {
        enviarError("JUGADA_INVALIDA");
        return;
      }

      alDetener(lugar.sala);
      lugar.sala.partida = null;
      cambiarFase(lugar.sala, FASES.espera);
    });

    // Responde al terminar para que el navegador pueda cambiar de página
    // sin cortar el mensaje a medio enviar.
    escuchar(EVENTOS_CLIENTE.salir, (_datos, responder) => {
      abandonarSalaActual(socket);

      if (typeof responder === "function") {
        responder();
      }
    });

    socket.on("disconnect", () => {
      const lugar = obtenerLugar(socket);

      if (lugar === null) {
        return;
      }

      const { sala, jugador } = lugar;
      jugador.conectado = false;
      jugador.idSocket = null;
      alDesconectar(sala, jugador);
      // Al cambiar de pantalla se reconecta en un instante; si no vuelve a
      // tiempo, pierde su lugar y la partida termina.
      jugador.temporizador = setTimeout(() => {
        jugador.temporizador = null;
        console.log(`${jugador.nombre} no volvió a la sala ${sala.codigo}`);
        quitarJugador(sala, jugador);
      }, ESPERA_RECONEXION_MS);
      emitirSala(sala);
    });
  }

  return {
    atender,
    obtenerSala: (codigo) => salas.get(codigo),
    emitirSala,
    cambiarFase,
    estaPausada,
    registrarResultado,
  };
}
