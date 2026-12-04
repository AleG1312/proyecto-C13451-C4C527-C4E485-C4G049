// Clave privada usada para conservar la partida entre páginas.
const CLAVE_ESTADO = "national-campaign:estado-partida";

/**
 * Guarda una copia del estado en la sesión actual del navegador.
 * @param {import("./tipos.js").EstadoPartida} estado
 */
export function guardarEstadoPartida(estado) {
  // Las entradas activas no deben mantenerse al cambiar de pantalla.
  const copia = {
    ...estado,
    entradas: {
      teclasPresionadas: [],
      saltosSolicitados: {
        corredor: null,
        atrapador: null,
      },
      puntero: { ...estado.entradas.puntero },
      disparoSolicitado: false,
      dashSolicitado: false,
    },
  };

  sessionStorage.setItem(CLAVE_ESTADO, JSON.stringify(copia));
}

/**
 * Recupera el progreso guardado dentro del objeto compartido.
 * @param {import("./tipos.js").EstadoPartida} estado
 * @returns {boolean} Indica si se encontró un estado válido.
 */
export function restaurarEstadoPartida(estado) {
  const contenido = sessionStorage.getItem(CLAVE_ESTADO);

  if (contenido === null) {
    return false;
  }

  try {
    const estadoGuardado = JSON.parse(contenido);

    if (estadoGuardado.jugadores === undefined ||
        estadoGuardado.ronda === undefined) {
      return false;
    }

    // Los recursos y dimensiones actuales prevalecen sobre partidas antiguas.
    const configuraciones = Object.fromEntries(
      Object.entries(estado.jugadores).map(([rol, jugador]) => [rol, {
        apariencia: jugador.apariencia,
        ancho: jugador.ancho,
        alto: jugador.alto,
        posicionInicial: { ...jugador.posicionInicial },
      }]),
    );
    Object.assign(estado, estadoGuardado);
    Object.entries(configuraciones).forEach(([rol, configuracion]) => {
      const jugador = estado.jugadores[rol];
      // Conserva el centro horizontal y los pies al reducir la caja guardada.
      jugador.posicion.x += (jugador.ancho - configuracion.ancho) / 2;
      jugador.posicion.y += jugador.alto - configuracion.alto;
      Object.assign(jugador, configuracion);
    });
    estado.entradas.teclasPresionadas = new Set();
    estado.entradas.saltosSolicitados = {
      corredor: null,
      atrapador: null,
    };
    estado.entradas.disparoSolicitado = false;
    estado.entradas.dashSolicitado = false;
    return true;
  } catch {
    // Un estado ilegible se descarta para permitir una partida nueva.
    sessionStorage.removeItem(CLAVE_ESTADO);
    return false;
  }
}

/** Elimina el progreso anterior antes de crear otra partida. */
export function eliminarEstadoPartida() {
  sessionStorage.removeItem(CLAVE_ESTADO);
}
