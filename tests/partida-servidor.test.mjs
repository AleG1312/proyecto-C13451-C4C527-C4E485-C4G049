import assert from "node:assert/strict";
import test from "node:test";
import { CONTROLES } from "../js/entrada/controles.js";
import { crearEstadoPartida } from "../js/estado/estadoPartida.js";
import {
  EVENTOS_CLIENTE,
  EVENTOS_SERVIDOR,
  FASES,
} from "../js/red/protocolo.js";
import {
  crearGestorPartidas,
  crearInstantanea,
} from "../servidor/partida.js";
import { crearGestorSalas } from "../servidor/salas.js";

function crearSocketFalso(id) {
  const manejadores = new Map();
  const emisiones = [];
  return {
    id,
    data: {},
    emisiones,
    on: (evento, manejar) => manejadores.set(evento, manejar),
    emit: (evento, datos) => emisiones.push({ evento, datos }),
    join: () => {},
    leave: () => {},
    recibir: (evento, datos) => manejadores.get(evento)(datos),
  };
}

function crearSalasConDosJugadores(ganchos) {
  const anfitrion = crearSocketFalso("socket-anfitrion");
  const invitado = crearSocketFalso("socket-invitado");
  const sockets = new Map([
    [anfitrion.id, anfitrion],
    [invitado.id, invitado],
  ]);
  const io = {
    sockets: { sockets },
    to: (id) => ({
      emit: (evento, datos) => sockets.get(id)?.emit(evento, datos),
    }),
  };
  const salas = crearGestorSalas(io, ganchos);
  salas.atender(anfitrion);
  salas.atender(invitado);
  anfitrion.recibir(EVENTOS_CLIENTE.crearSala, {
    nombre: "Ana",
    configuracion: { totalRondas: 1, duracionSegundos: 60 },
  });
  const vista = anfitrion.emisiones
    .filter(({ evento }) => evento === EVENTOS_SERVIDOR.sala)
    .at(-1).datos;
  invitado.recibir(EVENTOS_CLIENTE.unirse, {
    codigo: vista.codigo,
    nombre: "Beto",
  });
  return {
    anfitrion,
    invitado,
    sala: salas.obtenerSala(vista.codigo),
  };
}

function crearEscenario() {
  let ahora = 0;
  const intervalos = [];
  const esperas = [];
  const instantaneas = [];
  const intervalosCancelados = [];
  const resultados = [];
  const sala = {
    codigo: "ABCD",
    fase: FASES.jugando,
    configuracion: { totalRondas: 3, duracionSegundos: 60 },
    jugadores: [
      {
        id: "jugador-corredor",
        nombre: "Ana",
        rol: "corredor",
        conectado: true,
        idSocket: "socket-corredor",
      },
      {
        id: "jugador-atrapador",
        nombre: "Beto",
        rol: "atrapador",
        conectado: true,
        idSocket: "socket-atrapador",
      },
    ],
    partida: null,
  };
  const servicios = {
    obtenerSala: (codigo) => codigo === sala.codigo ? sala : undefined,
    estaPausada: (destino) =>
      destino.jugadores.some((jugador) => !jugador.conectado),
    cambiarFase: (destino, fase) => {
      destino.fase = fase;
    },
    registrarResultado: (_sala, estado) => resultados.push(estado),
  };
  const gestor = crearGestorPartidas(
    { to: () => ({ emit: (_evento, datos) => instantaneas.push(datos) }) },
    servicios,
    {
      ahora: () => ahora,
      setInterval: (funcion) => {
        intervalos.push(funcion);
        return intervalos.length;
      },
      clearInterval: (intervalo) => intervalosCancelados.push(intervalo),
      setTimeout: (funcion, demora) => {
        esperas.push({ funcion, demora });
        return esperas.length;
      },
      clearTimeout: () => {},
    },
  );
  gestor.alIniciar(sala);

  function crearSocket(rol) {
    const jugador = sala.jugadores.find((otro) => otro.rol === rol);
    const manejadores = new Map();
    const emisiones = [];
    const socket = {
      id: jugador.idSocket,
      data: { codigo: sala.codigo, idJugador: jugador.id },
      on: (evento, manejar) => manejadores.set(evento, manejar),
      emit: (evento, datos) => emisiones.push({ evento, datos }),
    };
    gestor.atender(socket);
    return {
      jugador,
      emisiones,
      actuar: (accion) => manejadores.get(EVENTOS_CLIENTE.accion)(accion),
    };
  }

  return {
    sala,
    gestor,
    crearSocket,
    instantaneas,
    intervalosCancelados,
    resultados,
    avanzar: (deltaMs) => {
      ahora += deltaMs;
      intervalos[0]();
    },
    ejecutarEspera: () => esperas[0].funcion(),
    obtenerDemora: () => esperas[0]?.demora,
    obtenerAhora: () => ahora,
  };
}

test("alIniciar usa la configuracion y los nombres de la sala", () => {
  const { sala } = crearEscenario();
  const estado = sala.partida.estado;

  assert.equal(estado.ronda.total, sala.configuracion.totalRondas);
  assert.equal(
    estado.tiempo.duracionRondaMs,
    sala.configuracion.duracionSegundos * 1000,
  );
  assert.equal(estado.jugadores.corredor.nombre, "Ana");
  assert.equal(estado.jugadores.atrapador.nombre, "Beto");
  assert.equal(estado.fase, FASES.jugando);
});

test("las salas mantienen estados, jugadores, entradas y puntajes separados", () => {
  let siguienteIntervalo = 0;
  const gestor = crearGestorPartidas(
    { to: () => ({ emit: () => {} }) },
    { estaPausada: () => false },
    {
      ahora: () => 0,
      setInterval: () => {
        siguienteIntervalo += 1;
        return siguienteIntervalo;
      },
      clearInterval: () => {},
      clearTimeout: () => {},
    },
  );
  const crearSala = (codigo, corredor, atrapador) => ({
    codigo,
    fase: FASES.jugando,
    configuracion: { totalRondas: 3, duracionSegundos: 60 },
    jugadores: [
      { rol: "atrapador", nombre: atrapador, conectado: true },
      { rol: "corredor", nombre: corredor, conectado: true },
    ],
    partida: null,
  });
  const primera = crearSala("AAAA", "Ana", "Beto");
  const segunda = crearSala("BBBB", "Carmen", "Diego");

  gestor.alIniciar(primera);
  gestor.alIniciar(segunda);

  const estadoPrimero = primera.partida.estado;
  const estadoSegundo = segunda.partida.estado;
  assert.notEqual(estadoPrimero, estadoSegundo);
  assert.notEqual(estadoPrimero.jugadores, estadoSegundo.jugadores);
  assert.notEqual(estadoPrimero.entradas, estadoSegundo.entradas);
  assert.notEqual(
    estadoPrimero.entradas.teclasPresionadas,
    estadoSegundo.entradas.teclasPresionadas,
  );
  assert.notEqual(estadoPrimero.puntajes, estadoSegundo.puntajes);

  estadoPrimero.jugadores.corredor.nombre = "Modificado";
  estadoPrimero.entradas.teclasPresionadas.add(CONTROLES.corredor.derecha);
  estadoPrimero.puntajes.corredor = 2;
  assert.equal(estadoSegundo.jugadores.corredor.nombre, "Carmen");
  assert.equal(estadoSegundo.entradas.teclasPresionadas.size, 0);
  assert.equal(estadoSegundo.puntajes.corredor, 0);

  gestor.alDetener(primera);
  gestor.alDetener(segunda);
});

test("la instantanea es pequena, independiente y serializable", () => {
  const estado = crearEstadoPartida();
  const puerta = estado.mapa.puertas[0];
  puerta.abierta = false;
  puerta.cierraEnMs = 1200;
  puerta.abreEnMs = 5200;

  const instantanea = crearInstantanea(estado);
  const serializada = JSON.stringify(instantanea);

  assert.equal(typeof serializada, "string");
  assert.ok(serializada.length > 0);
  assert.deepEqual(JSON.parse(serializada), instantanea);
  assert.equal(
    Object.values(instantanea).some((valor) => valor instanceof Set),
    false,
  );
  assert.equal(Object.hasOwn(instantanea, "mapa"), false);
  assert.equal(Object.hasOwn(instantanea, "entradas"), false);
  assert.equal(Object.hasOwn(instantanea, "intervalo"), false);
  assert.equal(Object.hasOwn(instantanea, "esperaSiguienteRonda"), false);
  assert.deepEqual(instantanea.puertas[0], {
    id: puerta.id,
    abierta: false,
    cierraEnMs: 1200,
    abreEnMs: 5200,
  });

  instantanea.jugadores.corredor.nombre = "Copia";
  instantanea.puertas[0].abierta = true;
  assert.notEqual(estado.jugadores.corredor.nombre, "Copia");
  assert.equal(puerta.abierta, false);
});

test("las acciones mantenidas agregan y eliminan una unica tecla", () => {
  const { sala, crearSocket } = crearEscenario();
  const corredor = crearSocket("corredor");
  const estado = sala.partida.estado;
  const tecla = CONTROLES.corredor.salto;

  estado.tiempo.transcurridoMs = 100;
  corredor.actuar({ tipo: "salto", activa: true });
  assert.deepEqual([...estado.entradas.teclasPresionadas], [tecla]);
  assert.equal(estado.entradas.saltosSolicitados.corredor, 100);

  estado.tiempo.transcurridoMs = 200;
  corredor.actuar({ tipo: "salto", activa: true });
  assert.equal(estado.entradas.teclasPresionadas.size, 1);
  assert.equal(estado.entradas.saltosSolicitados.corredor, 100);

  corredor.actuar({ tipo: "salto", activa: false });
  corredor.actuar({ tipo: "salto", activa: false });
  assert.equal(estado.entradas.teclasPresionadas.size, 0);
});

test("cada rol solo puede solicitar su habilidad", () => {
  const { sala, crearSocket } = crearEscenario();
  const corredor = crearSocket("corredor");
  const atrapador = crearSocket("atrapador");
  const estado = sala.partida.estado;

  corredor.actuar({ tipo: "habilidad" });
  assert.equal(estado.entradas.dashSolicitado, true);
  estado.entradas.dashSolicitado = false;
  corredor.actuar({ tipo: "disparo", x: 100, y: 100 });
  assert.equal(estado.entradas.disparoSolicitado, false);
  assert.equal(corredor.emisiones.at(-1).datos.codigo, "JUGADA_INVALIDA");

  atrapador.actuar({ tipo: "disparo", x: 100, y: 100 });
  assert.deepEqual(estado.entradas.puntero, { x: 100, y: 100 });
  assert.equal(estado.entradas.disparoSolicitado, true);
  atrapador.actuar({ tipo: "habilidad" });
  assert.equal(estado.entradas.dashSolicitado, false);
  assert.equal(atrapador.emisiones.at(-1).datos.codigo, "JUGADA_INVALIDA");
});

test("rechaza identidades invalidas, desconectados y fases incorrectas", () => {
  const { sala, gestor, crearSocket } = crearEscenario();
  const corredor = crearSocket("corredor");
  const estado = sala.partida.estado;

  corredor.jugador.conectado = false;
  corredor.actuar({ tipo: "derecha", activa: true });
  assert.equal(corredor.emisiones.at(-1).datos.codigo, "NO_AUTORIZADO");
  assert.equal(estado.entradas.teclasPresionadas.size, 0);

  corredor.jugador.conectado = true;
  sala.fase = FASES.finRonda;
  corredor.actuar({ tipo: "derecha", activa: true });
  assert.equal(corredor.emisiones.at(-1).datos.codigo, "JUGADA_INVALIDA");
  assert.equal(estado.entradas.teclasPresionadas.size, 0);

  const manejadores = new Map();
  const emisiones = [];
  const ajeno = {
    id: "socket-ajeno",
    data: { codigo: sala.codigo, idJugador: "ajeno" },
    on: (evento, manejar) => manejadores.set(evento, manejar),
    emit: (evento, datos) => emisiones.push({ evento, datos }),
  };
  gestor.atender(ajeno);
  manejadores.get(EVENTOS_CLIENTE.accion)({ tipo: "derecha", activa: true });
  assert.equal(emisiones.at(-1).datos.codigo, "NO_AUTORIZADO");
});

test("una desconexion congela el reloj y las posiciones sin acumular tiempo", () => {
  const escenario = crearEscenario();
  const { sala } = escenario;
  const partida = sala.partida;
  const posiciones = structuredClone(partida.estado.jugadores);
  sala.jugadores[1].conectado = false;

  escenario.avanzar(1000);

  assert.equal(partida.estado.tiempo.transcurridoMs, 0);
  assert.deepEqual(partida.estado.jugadores, posiciones);
  assert.equal(partida.ultimoInstanteMs, 1000);

  sala.jugadores[1].conectado = true;
  escenario.avanzar(16);
  assert.equal(partida.estado.tiempo.transcurridoMs, 16);
});

test("al desconectar limpia las entradas pendientes del jugador", () => {
  const { sala, gestor, crearSocket } = crearEscenario();
  const corredor = crearSocket("corredor");
  const estado = sala.partida.estado;

  corredor.actuar({ tipo: "derecha", activa: true });
  corredor.actuar({ tipo: "habilidad" });
  gestor.alDesconectar(sala, corredor.jugador);

  assert.equal(estado.entradas.teclasPresionadas.size, 0);
  assert.equal(estado.entradas.dashSolicitado, false);
  assert.equal(estado.entradas.saltosSolicitados.corredor, null);
});

test("el fin de ronda espera y prepara una sola ronda nueva", () => {
  const escenario = crearEscenario();
  const { sala, instantaneas } = escenario;
  const partida = sala.partida;
  partida.estado.tiempo.restanteMs = 1;

  escenario.avanzar(16);

  assert.equal(partida.estado.fase, FASES.finRonda);
  assert.equal(sala.fase, FASES.finRonda);
  assert.equal(escenario.obtenerDemora(), 5000);
  assert.equal(instantaneas.at(-1).fase, FASES.finRonda);

  escenario.ejecutarEspera();

  assert.equal(partida.estado.ronda.actual, 2);
  assert.equal(partida.estado.fase, FASES.jugando);
  assert.equal(sala.fase, FASES.jugando);
  assert.equal(partida.ultimoInstanteMs, escenario.obtenerAhora());
  assert.equal(partida.esperaSiguienteRonda, null);
  assert.equal(instantaneas.at(-1).fase, FASES.jugando);
});

test("una espera cancelada no prepara la ronda siguiente", () => {
  const escenario = crearEscenario();
  const partida = escenario.sala.partida;
  partida.estado.tiempo.restanteMs = 1;
  escenario.avanzar(16);

  escenario.gestor.alDetener(escenario.sala);
  escenario.ejecutarEspera();

  assert.equal(partida.estado.ronda.actual, 1);
  assert.equal(partida.estado.fase, FASES.finRonda);
});

test("el fin de partida registra una vez, detiene y conserva el estado", () => {
  const escenario = crearEscenario();
  const { sala, resultados, intervalosCancelados, instantaneas } = escenario;
  const partida = sala.partida;
  partida.estado.ronda.total = 1;
  partida.estado.tiempo.restanteMs = 1;

  escenario.avanzar(16);

  assert.equal(instantaneas.at(-1).fase, FASES.finPartida);
  assert.equal(resultados.length, 1);
  assert.equal(resultados[0], partida.estado);
  assert.equal(partida.resultadoRegistrado, true);
  assert.equal(partida.intervalo, null);
  assert.deepEqual(intervalosCancelados, [1]);
  assert.equal(sala.fase, FASES.finPartida);
  assert.equal(sala.partida, partida);
  assert.equal(sala.partida.estado, partida.estado);

  escenario.avanzar(16);
  assert.equal(resultados.length, 1);
});

test("al reconectar durante una fase final recibe el estado vigente", () => {
  const escenario = crearEscenario();
  const { sala, gestor } = escenario;
  const partida = sala.partida;
  partida.estado.ronda.total = 1;
  partida.estado.tiempo.restanteMs = 1;
  escenario.avanzar(16);
  const recibidas = [];

  gestor.alReconectar(sala, sala.jugadores[0], {
    emit: (evento, datos) => recibidas.push({ evento, datos }),
  });

  assert.equal(recibidas.length, 1);
  assert.equal(recibidas[0].datos.fase, FASES.finPartida);
  assert.equal(Object.hasOwn(recibidas[0].datos, "mapa"), false);
});

test("alDetener es idempotente y solo cancela recursos de su sala", () => {
  const intervalosCancelados = [];
  const esperasCanceladas = [];
  const gestor = crearGestorPartidas(
    { to: () => ({ emit: () => {} }) },
    {},
    {
      clearInterval: (intervalo) => intervalosCancelados.push(intervalo),
      clearTimeout: (espera) => esperasCanceladas.push(espera),
    },
  );
  const salaObjetivo = {
    partida: {
      intervalo: "intervalo-objetivo",
      esperaSiguienteRonda: "espera-objetivo",
    },
  };
  const otraSala = {
    partida: {
      intervalo: "intervalo-ajeno",
      esperaSiguienteRonda: "espera-ajena",
    },
  };

  gestor.alDetener(salaObjetivo);
  gestor.alDetener(salaObjetivo);
  gestor.alDetener({ partida: null });

  assert.deepEqual(intervalosCancelados, ["intervalo-objetivo"]);
  assert.deepEqual(esperasCanceladas, ["espera-objetivo"]);
  assert.equal(salaObjetivo.partida.intervalo, null);
  assert.equal(salaObjetivo.partida.esperaSiguienteRonda, null);
  assert.equal(otraSala.partida.intervalo, "intervalo-ajeno");
  assert.equal(otraSala.partida.esperaSiguienteRonda, "espera-ajena");
});

test("si alIniciar falla la sala vuelve a espera con un error controlado", () => {
  let detenciones = 0;
  const errorOriginal = console.error;
  console.error = () => {};

  try {
    const escenario = crearSalasConDosJugadores({
      alIniciar: (sala) => {
        sala.partida = { intervalo: "parcial" };
        throw new Error("fallo simulado");
      },
      alDetener: () => {
        detenciones += 1;
      },
    });

    escenario.anfitrion.recibir(EVENTOS_CLIENTE.iniciar);

    assert.equal(detenciones, 1);
    assert.equal(escenario.sala.fase, FASES.espera);
    assert.equal(escenario.sala.partida, null);
    const error = escenario.anfitrion.emisiones
      .filter(({ evento }) => evento === EVENTOS_SERVIDOR.error)
      .at(-1).datos;
    assert.equal(error.codigo, "JUGADA_INVALIDA");
  } finally {
    console.error = errorOriginal;
  }
});

test("volver a la sala detiene la partida antes de descartarla", () => {
  let partidaAlDetener = null;
  const escenario = crearSalasConDosJugadores({
    alIniciar: (sala) => {
      sala.partida = { estado: {} };
    },
    alDetener: (sala) => {
      partidaAlDetener = sala.partida;
    },
  });
  escenario.anfitrion.recibir(EVENTOS_CLIENTE.iniciar);
  escenario.sala.fase = FASES.finPartida;

  escenario.anfitrion.recibir(EVENTOS_CLIENTE.volverASala);

  assert.deepEqual(partidaAlDetener, { estado: {} });
  assert.equal(escenario.sala.partida, null);
  assert.equal(escenario.sala.fase, FASES.espera);
});
