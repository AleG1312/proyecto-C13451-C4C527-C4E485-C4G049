import assert from "node:assert/strict";
import test from "node:test";
import { CONTROLES } from "../js/entrada/controles.js";
import { crearEstadoPartida } from "../js/estado/estadoPartida.js";
import { EVENTOS_CLIENTE, FASES } from "../js/red/protocolo.js";
import {
  crearGestorPartidas,
  crearInstantanea,
} from "../servidor/partida.js";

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
    estaPausada: () => false,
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
